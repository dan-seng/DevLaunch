import ts from "typescript";
import { createHash } from "node:crypto";
import { AnalysisLimitError, type AnalysisBudget } from "./budget";
import type { ArchitectureCallEdge, ArchitectureEdge, ArchitectureHandlerNode, ArchitectureNestNode, ArchitectureRouteEdge, ArchitectureRouteNode, SourceLocation } from "./types";

type Callable = { path: string; source: ts.SourceFile; node: ts.FunctionDeclaration | ts.MethodDeclaration | ts.ArrowFunction | ts.FunctionExpression; name: string; owner?: string };
type Diagnostic = { code: string; message: string; path?: string; source?: SourceLocation };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const verbs = new Map([["Get", "GET"], ["Post", "POST"], ["Put", "PUT"], ["Patch", "PATCH"], ["Delete", "DELETE"], ["Head", "HEAD"], ["Options", "OPTIONS"], ["All", "ALL"]]);

function location(source: ts.SourceFile, node: ts.Node, path: string): SourceLocation {
  const start = source.getLineAndCharacterOfPosition(node.getStart(source));
  const end = source.getLineAndCharacterOfPosition(node.getEnd());
  return { path, startLine: start.line + 1, startColumn: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1 };
}
function decorators(node: ts.Node): readonly ts.Decorator[] { return ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : []; }
function decoratorName(decorator: ts.Decorator) {
  const expression = ts.isCallExpression(decorator.expression) ? decorator.expression.expression : decorator.expression;
  return ts.isIdentifier(expression) ? expression.text : ts.isPropertyAccessExpression(expression) ? expression.name.text : undefined;
}
function literalArg(decorator: ts.Decorator): string | undefined {
  if (!ts.isCallExpression(decorator.expression)) return "";
  const arg = decorator.expression.arguments[0];
  return !arg ? "" : ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg) ? arg.text : undefined;
}
function normalizePath(...parts: string[]) {
  const value = parts.map((part) => part.replace(/^\/+|\/+$/g, "")).filter(Boolean).join("/");
  return `/${value}`;
}
function importedName(source: ts.SourceFile, localName: string): { specifier: string; imported: string } | undefined {
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || !statement.importClause) continue;
    const clause = statement.importClause;
    if (clause.name?.text === localName) return { specifier: statement.moduleSpecifier.text, imported: "default" };
    if (clause.namedBindings && ts.isNamedImports(clause.namedBindings)) {
      const binding = clause.namedBindings.elements.find((element) => element.name.text === localName);
      if (binding) return { specifier: statement.moduleSpecifier.text, imported: binding.propertyName?.text ?? localName };
    }
  }
  return undefined;
}

export function buildRelationshipGraph(
  files: Map<string, string>, repositoryId: string, revision: string, fileId: (path: string) => string,
  importEdges: ArchitectureEdge[], initialRoutes: ArchitectureRouteNode[], initialRouteEdges: ArchitectureRouteEdge[],
  nestNodes: ArchitectureNestNode[], budget: AnalysisBudget, report: (diagnostic: Diagnostic) => void,
): { handlers: ArchitectureHandlerNode[]; routes: ArchitectureRouteNode[]; routeEdges: ArchitectureRouteEdge[]; edges: ArchitectureCallEdge[] } {
  const parsed = new Map<string, ts.SourceFile>();
  const callables: Callable[] = [];
  const classes = new Map<string, ts.ClassDeclaration>();
  const idPaths = new Map<string, string>();
  for (const path of files.keys()) idPaths.set(fileId(path), path);
  for (const [path, content] of files) {
    budget.check();
    if (!/\.(?:ts|tsx|js|jsx)$/.test(path)) continue;
    const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") || path.endsWith(".jsx") ? ts.ScriptKind.TSX : path.endsWith(".js") ? ts.ScriptKind.JS : ts.ScriptKind.TS);
    if ((source as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length) continue;
    parsed.set(path, source);
    const stack: ts.Node[] = [...source.statements];
    let count = 0;
    while (stack.length) {
      budget.check();
      if (++count > budget.limits.maxAstNodes) throw new AnalysisLimitError("AST node limit exceeded");
      const node = stack.pop()!;
      if (ts.isClassDeclaration(node) && node.name) classes.set(`${path}\0${node.name.text}`, node);
      if (ts.isFunctionDeclaration(node) && node.name) callables.push({ path, source, node, name: node.name.text });
      if (ts.isClassDeclaration(node) && node.name) {
        for (const member of node.members) {
          if (ts.isMethodDeclaration(member) && member.name && (ts.isIdentifier(member.name) || ts.isStringLiteral(member.name))) callables.push({ path, source, node: member, name: member.name.text, owner: node.name.text });
        }
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
        callables.push({ path, source, node: node.initializer, name: node.name.text });
      }
      for (const child of node.getChildren(source)) stack.push(child);
    }
  }

  const ids = new Map<Callable, string>();
  const handlers: ArchitectureHandlerNode[] = [];
  for (const callable of callables) {
    const id = `handler:${hash([repositoryId, revision, callable.path, callable.owner ?? null, callable.name, callable.node.getStart(callable.source)])}`;
    ids.set(callable, id);
    handlers.push({ id, kind: "handler", name: callable.name, path: callable.path, ...(callable.owner ? { owner: callable.owner } : {}) });
  }
  const byPathOwnerName = (path: string, owner: string | undefined, name: string) => callables.filter((item) => item.path === path && item.owner === owner && item.name === name);
  const dependency = (path: string, specifier: string) => importEdges.find((edge) => edge.from === fileId(path) && edge.specifier === specifier);
  const resolveClass = (path: string, name: string) => {
    const imported = importedName(parsed.get(path)!, name);
    if (imported) {
      const edge = dependency(path, imported.specifier);
      const targetPath = edge && idPaths.get(edge.to);
      return targetPath ? classes.get(`${targetPath}\0${imported.imported}`) : undefined;
    }
    return classes.get(`${path}\0${name}`);
  };
  const callEdges: ArchitectureCallEdge[] = [];
  const addEdge = (from: string, to: string, relation: "handles" | "calls", confidence: "verified" | "inferred", source: SourceLocation) => {
    callEdges.push({ id: `call:${hash([from, to, relation, source])}`, from, to, relation, confidence, source });
  };

  const routes = [...initialRoutes];
  const routeEdges = [...initialRouteEdges];
  const routeFilePath = (routeId: string) => {
    const edge = routeEdges.find((item) => item.from === routeId);
    return edge ? idPaths.get(edge.to) : undefined;
  };
  for (const route of initialRoutes) {
    const path = routeFilePath(route.id);
    const source = path && parsed.get(path);
    if (!path || !source) continue;
    let target: Callable | undefined;
    if (route.routeType === "handler" && route.method) {
      target = byPathOwnerName(path, undefined, route.method)[0];
      if (!target) {
        for (const statement of source.statements) {
          if (!ts.isExportDeclaration(statement) || !statement.exportClause || !ts.isNamedExports(statement.exportClause)) continue;
          const exported = statement.exportClause.elements.find((element) => element.name.text === route.method);
          if (!exported) continue;
          const localName = exported.propertyName?.text ?? exported.name.text;
          if (statement.moduleSpecifier && ts.isStringLiteral(statement.moduleSpecifier)) {
            const edge = dependency(path, statement.moduleSpecifier.text);
            const targetPath = edge && idPaths.get(edge.to);
            if (targetPath) target = byPathOwnerName(targetPath, undefined, localName)[0];
          } else target = byPathOwnerName(path, undefined, localName)[0];
          if (target) break;
        }
      }
    } else if (route.routeType === "page") {
      for (const statement of source.statements) {
        if (ts.isFunctionDeclaration(statement) && statement.modifiers?.some((item) => item.kind === ts.SyntaxKind.DefaultKeyword) && statement.name) target = byPathOwnerName(path, undefined, statement.name.text)[0];
        if (ts.isExportAssignment(statement) && ts.isIdentifier(statement.expression)) target = byPathOwnerName(path, undefined, statement.expression.text)[0];
      }
    }
    const handlerId = target && ids.get(target);
    const routeSource = routeEdges.find((edge) => edge.from === route.id)?.source;
    if (handlerId && routeSource) addEdge(route.id, handlerId, "handles", "verified", routeSource);
  }

  // Nest controller decorators bind endpoint nodes directly to their class methods.
  for (const [path, source] of parsed) {
    for (const statement of source.statements) {
      if (!ts.isClassDeclaration(statement) || !statement.name || !nestNodes.some((node) => node.path === path && node.name === statement.name!.text && node.componentKind === "controller")) continue;
      const controllerDecorator = decorators(statement).find((item) => decoratorName(item) === "Controller");
      if (!controllerDecorator) continue;
      const prefix = literalArg(controllerDecorator);
      if (prefix === undefined) { report({ code: "nestjs-controller-route-unsupported", path, source: location(source, controllerDecorator, path), message: "Controller route prefix is dynamic and cannot be mapped statically." }); continue; }
      for (const member of statement.members) {
        if (!ts.isMethodDeclaration(member) || !member.name || !ts.isIdentifier(member.name)) continue;
        for (const decorator of decorators(member)) {
          const method = verbs.get(decoratorName(decorator) ?? "");
          if (!method) continue;
          const suffix = literalArg(decorator);
          if (suffix === undefined) { report({ code: "nestjs-route-path-unsupported", path, source: location(source, decorator, path), message: "Controller method route path is dynamic and was omitted." }); continue; }
          const routePath = normalizePath(prefix, suffix);
          const key = [repositoryId, revision, path, statement.name.text, member.name.text, method, routePath];
          const id = `route:${hash(key)}`;
          const route: ArchitectureRouteNode = { id, kind: "route", framework: "nestjs", routeType: "controller", method, routePath, label: `${method} ${routePath}` };
          const sourceLocation = location(source, decorator, path);
          routes.push(route);
          routeEdges.push({ id: `route-edge:${hash(key)}`, from: id, to: fileId(path), kind: "implements", evidence: "verified", source: sourceLocation });
          const callable = byPathOwnerName(path, statement.name.text, member.name.text)[0];
          const handlerId = callable && ids.get(callable);
          if (handlerId) addEdge(id, handlerId, "handles", "verified", sourceLocation);
        }
      }
    }
  }

  function shadowed(callable: Callable, name: string): boolean {
    if (callable.node.parameters.some((parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === name)) return true;
    const stack: ts.Node[] = callable.node.body ? [callable.node.body] : [];
    while (stack.length) {
      const current = stack.pop()!;
      if (current !== callable.node.body && (ts.isFunctionLike(current) || ts.isClassDeclaration(current))) continue;
      if (ts.isVariableDeclaration(current) && ts.isIdentifier(current.name) && current.name.text === name) return true;
      for (const child of current.getChildren(callable.source)) stack.push(child);
    }
    return false;
  }

  for (const callable of callables) {
    budget.check();
    if (!callable.node.body) continue;
    const from = ids.get(callable)!;
    const stack: ts.Node[] = [callable.node.body];
    while (stack.length) {
      budget.check();
      const current = stack.pop()!;
      if (current !== callable.node.body && (ts.isFunctionLike(current) || ts.isClassDeclaration(current))) continue;
      if (ts.isCallExpression(current)) {
        const expression = current.expression;
        let target: Callable | undefined;
        let confidence: "verified" | "inferred" = "verified";
        if (ts.isIdentifier(expression) && !shadowed(callable, expression.text)) {
          target = byPathOwnerName(callable.path, undefined, expression.text)[0];
          if (!target) {
            const imported = importedName(callable.source, expression.text);
            const edge = imported && dependency(callable.path, imported.specifier);
            const targetPath = edge && idPaths.get(edge.to);
            if (targetPath) target = byPathOwnerName(targetPath, undefined, imported!.imported)[0];
          }
        } else if (ts.isPropertyAccessExpression(expression)) {
          const methodName = expression.name.text;
          if (expression.expression.kind === ts.SyntaxKind.ThisKeyword && callable.owner) {
            target = byPathOwnerName(callable.path, callable.owner, methodName)[0];
          } else if (ts.isPropertyAccessExpression(expression.expression) && expression.expression.expression.kind === ts.SyntaxKind.ThisKeyword && callable.owner) {
            const property = expression.expression.name.text;
            const owner = classes.get(`${callable.path}\0${callable.owner}`);
            const parameter = owner?.members.find((member) => ts.isConstructorDeclaration(member))?.parameters.find((item) => ts.isIdentifier(item.name) && item.name.text === property);
            const type = parameter?.type;
            if (type && ts.isTypeReferenceNode(type) && ts.isIdentifier(type.typeName)) {
              const service = resolveClass(callable.path, type.typeName.text);
              if (service?.name) {
                const servicePath = [...classes.entries()].find(([, value]) => value === service)?.[0].split("\0")[0];
                if (servicePath) target = byPathOwnerName(servicePath, service.name.text, methodName)[0];
              }
              confidence = "inferred";
            }
          }
        }
        const to = target && ids.get(target);
        if (to) addEdge(from, to, "calls", confidence, location(callable.source, current, callable.path));
      }
      for (const child of current.getChildren(callable.source)) stack.push(child);
    }
  }
  routes.sort((a, b) => a.framework.localeCompare(b.framework) || a.routePath.localeCompare(b.routePath) || a.label.localeCompare(b.label));
  routeEdges.sort((a, b) => a.id.localeCompare(b.id));
  callEdges.sort((a, b) => a.id.localeCompare(b.id));
  return { handlers, routes, routeEdges, edges: callEdges };
}

