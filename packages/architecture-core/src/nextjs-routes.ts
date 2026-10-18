import ts from "typescript";
import { createHash } from "node:crypto";
import { AnalysisLimitError, type AnalysisBudget } from "./budget";
import type { ArchitectureRouteEdge, ArchitectureRouteNode, NextRouteMethod, SourceLocation } from "./types";

const extensions = /\.(?:js|jsx|ts|tsx)$/;
const methods = new Set<NextRouteMethod>(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function location(source: ts.SourceFile, node: ts.Node, path: string): SourceLocation {
  const start = source.getLineAndCharacterOfPosition(node.getStart(source));
  const end = source.getLineAndCharacterOfPosition(node.getEnd());
  return { path, startLine: start.line + 1, startColumn: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1 };
}

function isExported(node: { modifiers?: ts.NodeArray<ts.ModifierLike> }) {
  return !!node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword);
}

function routePathFor(filePath: string): { routePath: string; routeType: "page" | "handler"; unsupported: string | null } | null {
  const parts = filePath.split("/");
  let appIndex = -1;
  if (parts[0] === "app") appIndex = 0;
  else if (parts[0] === "src" && parts[1] === "app") appIndex = 1;
  if (appIndex < 0 || !extensions.test(filePath)) return null;
  const filename = parts.at(-1)!;
  const stem = filename.slice(0, filename.lastIndexOf("."));
  if (stem !== "page" && stem !== "route") return null;
  const segments = parts.slice(appIndex + 1, -1);
  if (segments.some((segment) => ["(.)", "(..)", "(...)", "(....)"].some((marker) => segment.startsWith(marker)))) {
    return { routePath: "", routeType: stem === "page" ? "page" : "handler", unsupported: "Intercepting route conventions are not mapped yet." };
  }
  const visible = segments.filter((segment) => !/^\([^/]+\)$/.test(segment) && !segment.startsWith("@"));
  return { routePath: visible.length ? `/${visible.join("/")}` : "/", routeType: stem === "page" ? "page" : "handler", unsupported: null };
}

function pageExport(source: ts.SourceFile): ts.Node | undefined {
  for (const statement of source.statements) {
    if (ts.isExportAssignment(statement) && !statement.isExportEquals) return statement;
    if ((ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) && statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) return statement;
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      const exported = statement.exportClause.elements.find((element) => (element.propertyName ?? element.name).text === "default");
      if (exported) return exported;
    }
  }
  return undefined;
}

function handlerExports(source: ts.SourceFile): { method: NextRouteMethod; node: ts.Node }[] {
  const found: { method: NextRouteMethod; node: ts.Node }[] = [];
  for (const statement of source.statements) {
    if (ts.isFunctionDeclaration(statement) && isExported(statement) && statement.name && methods.has(statement.name.text as NextRouteMethod)) {
      found.push({ method: statement.name.text as NextRouteMethod, node: statement });
    } else if (ts.isVariableStatement(statement) && isExported(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name) && methods.has(declaration.name.text as NextRouteMethod)) found.push({ method: declaration.name.text as NextRouteMethod, node: declaration });
      }
    } else if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) {
        const name = element.name.text;
        if (methods.has(name as NextRouteMethod)) found.push({ method: name as NextRouteMethod, node: element });
      }
    }
  }
  return found;
}

export function buildNextRouteGraph(
  files: Map<string, string>, repositoryId: string, revision: string,
  fileId: (path: string) => string, budget: AnalysisBudget,
  report: (diagnostic: { code: string; message: string; path?: string; source?: SourceLocation }) => void,
): { nodes: ArchitectureRouteNode[]; edges: ArchitectureRouteEdge[] } {
  const candidates: { path: string; routePath: string; routeType: "page" | "handler"; method?: NextRouteMethod; source: SourceLocation }[] = [];
  for (const [path, content] of files) {
    budget.check();
    const route = routePathFor(path);
    if (!route) continue;
    if (route.unsupported) { report({ code: "next-route-unsupported", path, message: route.unsupported }); continue; }
    const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") || path.endsWith(".jsx") ? ts.ScriptKind.TSX : path.endsWith(".js") ? ts.ScriptKind.JS : ts.ScriptKind.TS);
    if ((source as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length) continue;
    const stack: ts.Node[] = [...source.statements];
    let astNodes = 0;
    while (stack.length) {
      budget.check();
      if (++astNodes > budget.limits.maxAstNodes) throw new AnalysisLimitError("AST node limit exceeded");
      const current = stack.pop()!;
      for (const child of current.getChildren(source)) stack.push(child);
    }
    if (route.routeType === "page") {
      const evidence = pageExport(source);
      if (!evidence) { report({ code: "next-page-default-export", path, message: "Page file has no detectable default export; route was omitted." }); continue; }
      candidates.push({ path, routePath: route.routePath, routeType: "page", source: location(source, evidence, path) });
    } else {
      const exports = handlerExports(source);
      if (!exports.length) { report({ code: "next-route-handler-method", path, message: "Route handler has no detectable exported HTTP method; route was omitted." }); continue; }
      for (const item of exports) candidates.push({ path, routePath: route.routePath, routeType: "handler", method: item.method, source: location(source, item.node, path) });
    }
  }

  const routePaths = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const key = `${candidate.routePath}\0${candidate.routeType === "page" ? "page" : "handler"}`;
    const paths = routePaths.get(key) ?? new Set<string>(); paths.add(candidate.path); routePaths.set(key, paths);
  }
  const conflicts = new Set<string>();
  for (const candidate of candidates) {
    const page = routePaths.get(`${candidate.routePath}\0page`);
    const handler = routePaths.get(`${candidate.routePath}\0handler`);
    if ((page && handler) || (routePaths.get(`${candidate.routePath}\0${candidate.routeType}`)?.size ?? 0) > 1) {
      conflicts.add(candidate.routePath);
    }
  }
  for (const routePath of conflicts) report({ code: "next-route-conflict", message: `Multiple App Router files map to ${routePath}; conflicting route nodes were omitted.` });

  const nodes: ArchitectureRouteNode[] = [];
  const edges: ArchitectureRouteEdge[] = [];
  for (const item of candidates) {
    budget.check();
    if (conflicts.has(item.routePath)) continue;
    const key = [repositoryId, revision, item.path, item.routePath, item.routeType, item.method ?? null];
    const id = `route:${hash(key)}`;
    nodes.push({ id, kind: "route", framework: "nextjs", routePath: item.routePath, routeType: item.routeType, ...(item.method ? { method: item.method } : {}), label: item.routeType === "page" ? `Page ${item.routePath}` : `${item.method} ${item.routePath}` });
    edges.push({ id: `route-edge:${hash(key)}`, from: id, to: fileId(item.path), kind: "implements", evidence: "verified", source: item.source });
  }
  nodes.sort((a, b) => a.routePath.localeCompare(b.routePath) || a.label.localeCompare(b.label));
  edges.sort((a, b) => a.id.localeCompare(b.id));
  return { nodes, edges };
}

