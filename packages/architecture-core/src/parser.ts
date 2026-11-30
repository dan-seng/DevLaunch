import ts from "typescript";
import type { AnalysisDiagnostic, DependencyReference, SourceLocation } from "./types";
import { AnalysisLimitError, type AnalysisBudget } from "./budget";

export function location(source: ts.SourceFile, node: ts.Node, path: string): SourceLocation {
  const start = source.getLineAndCharacterOfPosition(node.getStart(source));
  const end = source.getLineAndCharacterOfPosition(node.getEnd());
  return { path, startLine: start.line + 1, startColumn: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1 };
}

export interface ParsedReference { reference: DependencyReference; literal?: ts.StringLiteralLike }

export function parseDependencies(path: string, content: string, options: ts.CompilerOptions,
  impliedNodeFormat: ts.ResolutionMode, budget: AnalysisBudget,
  report: (diagnostic: AnalysisDiagnostic) => void) {
  const source = ts.createSourceFile(path, content, { languageVersion: ts.ScriptTarget.Latest, impliedNodeFormat }, true);
  // Public compiler API for syntactic diagnostics; no libraries, imports or config are loaded here.
  const host: ts.CompilerHost = {
    getSourceFile: (name) => name === path ? source : undefined,
    getDefaultLibFileName: () => "", writeFile: () => {}, getCurrentDirectory: () => "/",
    getDirectories: () => [], fileExists: (name) => name === path,
    readFile: (name) => name === path ? content : undefined,
    getCanonicalFileName: (name) => name, useCaseSensitiveFileNames: () => true, getNewLine: () => "\n",
  };
  const program = ts.createProgram([path], { ...options, noResolve: true, noLib: true, allowJs: true, checkJs: false }, host);
  const errors = program.getSyntacticDiagnostics(source);
  if (errors.length) {
    for (const error of errors) {
      const start = source.getLineAndCharacterOfPosition(error.start ?? 0);
      const end = source.getLineAndCharacterOfPosition(Math.min(source.end, (error.start ?? 0) + (error.length ?? 0)));
      report({ code: "parse-error", path, message: ts.flattenDiagnosticMessageText(error.messageText, " "),
        source: { path, startLine: start.line + 1, startColumn: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1 } });
    }
    return { source, references: [] as ParsedReference[], valid: false };
  }
  const nodes: ts.Node[] = [source];
  const all: ts.Node[] = [];
  let shadowsRequire = false;
  while (nodes.length) {
    budget.check();
    const node = nodes.pop()!;
    if (all.length >= budget.limits.maxAstNodes) throw new AnalysisLimitError("AST node limit exceeded");
    all.push(node);
    // Conservatively suppress require() if any local binding could shadow it.
    if (ts.isIdentifier(node) && node.text === "require" &&
      ((ts.isVariableDeclaration(node.parent) || ts.isParameter(node.parent) || ts.isFunctionDeclaration(node.parent) ||
        ts.isClassDeclaration(node.parent) || ts.isFunctionExpression(node.parent) || ts.isClassExpression(node.parent) || ts.isBindingElement(node.parent) || ts.isImportSpecifier(node.parent) ||
        ts.isImportClause(node.parent) || ts.isNamespaceImport(node.parent) || ts.isImportEqualsDeclaration(node.parent)) && node.parent.name === node)) shadowsRequire = true;
    ts.forEachChild(node, (child) => { nodes.push(child); });
  }
  const references: ParsedReference[] = [];
  const add = (node: ts.Node, value: ts.Node | undefined, kind: DependencyReference["kind"], syntax: DependencyReference["syntax"], typeOnly = false, unsupportedReason?: string) => {
    if (references.length >= budget.limits.maxReferences) throw new AnalysisLimitError("Import reference limit exceeded");
    const literal = value && ts.isStringLiteralLike(value) ? value : undefined;
    references.push({ literal, reference: {
      specifier: literal?.text ?? null, kind, syntax, typeOnly, source: location(source, node, path),
      ...(!literal || unsupportedReason ? { unsupportedReason: unsupportedReason ?? "Computed module specifier cannot be resolved statically" } : {}),
    } });
  };
  for (const node of all) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const typeOnly = !!clause?.isTypeOnly || !!(clause && !clause.name && named && ts.isNamedImports(named) && named.elements.length && named.elements.every((e) => e.isTypeOnly));
      add(node, node.moduleSpecifier, "imports", "static", typeOnly);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const typeOnly = node.isTypeOnly || !!(node.exportClause && ts.isNamedExports(node.exportClause) && node.exportClause.elements.length && node.exportClause.elements.every((e) => e.isTypeOnly));
      add(node, node.moduleSpecifier, "reexports", "static", typeOnly);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node, node.moduleReference.expression, "imports", "import-equals", node.isTypeOnly);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node, node.argument.literal, "imports", "import-type", true);
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node, node.arguments[0], "imports", "dynamic");
    } else if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "require") {
      add(node, node.arguments[0], "imports", "require", false, shadowsRequire ? "Locally bound require cannot be treated as a module loader" : node.arguments.length !== 1 ? "Unsupported require arguments" : undefined);
    }
  }
  references.sort((a, b) => a.reference.source.startLine - b.reference.source.startLine || a.reference.source.startColumn - b.reference.source.startColumn);
  return { source, references, valid: true };
}
