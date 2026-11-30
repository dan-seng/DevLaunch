import ts from "typescript";
import { createHash } from "node:crypto";
import { AnalysisLimitError, type AnalysisBudget } from "./budget";
import type { ArchitectureEdge, ArchitectureNestEdge, ArchitectureNestNode, NestComponentKind, SourceLocation } from "./types";

type Diagnostic = { code: string; message: string; path?: string; source?: SourceLocation };
type ClassRecord = { path: string; source: ts.SourceFile; declaration: ts.ClassDeclaration; name: string };
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

function location(source: ts.SourceFile, node: ts.Node, path: string): SourceLocation {
  const start = source.getLineAndCharacterOfPosition(node.getStart(source));
  const end = source.getLineAndCharacterOfPosition(node.getEnd());
  return { path, startLine: start.line + 1, startColumn: start.character + 1, endLine: end.line + 1, endColumn: end.character + 1 };
}

function decorators(node: ts.Node): readonly ts.Decorator[] {
  return ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : [];
}

function decoratorName(decorator: ts.Decorator): string | undefined {
  const expression = ts.isCallExpression(decorator.expression) ? decorator.expression.expression : decorator.expression;
  return ts.isIdentifier(expression) ? expression.text : ts.isPropertyAccessExpression(expression) ? expression.name.text : undefined;
}

function propertyName(name: ts.PropertyName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) return name.text;
  return undefined;
}

function references(expression: ts.Expression): { name: string; node: ts.Node }[] {
  const result: { name: string; node: ts.Node }[] = [];
  const stack: ts.Node[] = [expression];
  while (stack.length) {
    const node = stack.pop()!;
    if (ts.isIdentifier(node)) result.push({ name: node.text, node });
    else if (ts.isPropertyAccessExpression(node)) stack.push(node.expression);
    else if (ts.isArrayLiteralExpression(node)) stack.push(...node.elements);
    else if (ts.isObjectLiteralExpression(node)) {
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property)) continue;
        const key = propertyName(property.name);
        if (key === "useClass") stack.push(property.initializer);
      }
    }
  }
  return result;
}

function moduleArrays(record: ClassRecord, budget: AnalysisBudget) {
  const decorator = decorators(record.declaration).find((item) => decoratorName(item) === "Module");
  if (!decorator || !ts.isCallExpression(decorator.expression) || !decorator.expression.arguments[0] || !ts.isObjectLiteralExpression(decorator.expression.arguments[0])) return null;
  const result: { controllers: { name: string; node: ts.Node }[]; providers: { name: string; node: ts.Node }[]; imports: { name: string; node: ts.Node }[] } = { controllers: [], providers: [], imports: [] };
  for (const property of decorator.expression.arguments[0].properties) {
    budget.check();
    if (!ts.isPropertyAssignment(property)) continue;
    const key = propertyName(property.name);
    if (key === "controllers" || key === "providers" || key === "imports") result[key].push(...references(property.initializer));
  }
  return result;
}

export function buildNestGraph(
  files: Map<string, string>, repositoryId: string, revision: string,
  fileId: (path: string) => string, importEdges: ArchitectureEdge[], budget: AnalysisBudget,
  report: (diagnostic: Diagnostic) => void,
): { nodes: ArchitectureNestNode[]; edges: ArchitectureNestEdge[] } {
  const records: ClassRecord[] = [];
  for (const [path, content] of files) {
    budget.check();
    if (!/\.(?:ts|tsx|js|jsx)$/.test(path)) continue;
    const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, path.endsWith(".tsx") || path.endsWith(".jsx") ? ts.ScriptKind.TSX : path.endsWith(".js") ? ts.ScriptKind.JS : ts.ScriptKind.TS);
    if ((source as ts.SourceFile & { parseDiagnostics: readonly ts.Diagnostic[] }).parseDiagnostics.length) continue;
    const stack: ts.Node[] = [...source.statements];
    let count = 0;
    while (stack.length) {
      budget.check();
      if (++count > budget.limits.maxAstNodes) throw new AnalysisLimitError("AST node limit exceeded");
      const current = stack.pop()!;
      for (const child of current.getChildren(source)) stack.push(child);
    }
    for (const statement of source.statements) {
      if (ts.isClassDeclaration(statement) && statement.name) records.push({ path, source, declaration: statement, name: statement.name.text });
    }
  }

  const byPathName = new Map(records.map((record) => [`${record.path}\0${record.name}`, record]));
  const idPaths = new Map<string, string>();
  for (const path of files.keys()) idPaths.set(fileId(path), path);
  const resolve = (from: string, localName: string): ClassRecord | undefined => {
    const local = byPathName.get(`${from}\0${localName}`);
    if (local) return local;
    const source = records.find((record) => record.path === from)?.source;
    if (!source) return undefined;
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier) || !statement.importClause) continue;
      const clause = statement.importClause;
      const binding = clause.name?.text === localName ? { imported: "default" } : clause.namedBindings && ts.isNamedImports(clause.namedBindings)
        ? clause.namedBindings.elements.find((element) => element.name.text === localName) && { imported: clause.namedBindings.elements.find((element) => element.name.text === localName)!.propertyName?.text ?? localName }
        : undefined;
      if (!binding) continue;
      const specifier = statement.moduleSpecifier.text;
      const dependency = importEdges.find((edge) => edge.from === fileId(from) && edge.specifier === specifier);
      const targetPath = dependency ? idPaths.get(dependency.to) : undefined;
      if (targetPath) return byPathName.get(`${targetPath}\0${binding.imported}`);
    }
    return undefined;
  };

  const kinds = new Map<ClassRecord, NestComponentKind>();
  for (const record of records) {
    const names = decorators(record.declaration).map(decoratorName);
    if (names.includes("Controller")) kinds.set(record, "controller");
    else if (names.includes("Module")) kinds.set(record, "module");
    else if (names.includes("Injectable")) kinds.set(record, "provider");
  }
  const relationCandidates: { from: ClassRecord; to: ClassRecord; relation: "registers" | "imports" | "injects"; confidence: "verified" | "inferred"; source: SourceLocation }[] = [];
  for (const moduleRecord of records.filter((record) => decorators(record.declaration).some((item) => decoratorName(item) === "Module"))) {
    const arrays = moduleArrays(moduleRecord, budget);
    if (!arrays) continue;
    for (const [field, relation, kind] of [["controllers", "registers", "controller"], ["providers", "registers", "provider"], ["imports", "imports", "module"]] as const) {
      for (const reference of arrays[field]) {
        const target = resolve(moduleRecord.path, reference.name);
        if (!target) continue;
        kinds.set(target, kind);
        relationCandidates.push({ from: moduleRecord, to: target, relation, confidence: "verified", source: location(moduleRecord.source, reference.node, moduleRecord.path) });
      }
    }
  }

  const nodeIds = new Map<ClassRecord, string>();
  const nodes: ArchitectureNestNode[] = [];
  for (const [record, componentKind] of kinds) {
    const id = `nest:${hash([repositoryId, revision, record.path, record.name, componentKind])}`;
    nodeIds.set(record, id);
    nodes.push({ id, kind: "nest-component", componentKind, name: record.name, path: record.path });
  }

  for (const consumer of records) {
    const consumerId = nodeIds.get(consumer);
    if (!consumerId) continue;
    for (const member of consumer.declaration.members) {
      if (!ts.isConstructorDeclaration(member)) continue;
      for (const parameter of member.parameters) {
        let token: string | undefined;
        let confidence: "verified" | "inferred" = "inferred";
        for (const decorator of decorators(parameter)) {
          if (decoratorName(decorator) !== "Inject" || !ts.isCallExpression(decorator.expression)) continue;
          const argument = decorator.expression.arguments[0];
          if (argument && ts.isIdentifier(argument)) { token = argument.text; confidence = "verified"; }
        }
        if (!token && parameter.type && ts.isTypeReferenceNode(parameter.type) && ts.isIdentifier(parameter.type.typeName)) token = parameter.type.typeName.text;
        if (!token) continue;
        const target = resolve(consumer.path, token);
        const targetId = target && nodeIds.get(target);
        if (!target || !targetId) continue;
        relationCandidates.push({ from: consumer, to: target, relation: "injects", confidence, source: location(consumer.source, parameter, consumer.path) });
      }
    }
  }

  const edges: ArchitectureNestEdge[] = relationCandidates.flatMap((candidate) => {
    const from = nodeIds.get(candidate.from); const to = nodeIds.get(candidate.to);
    return from && to ? [{ id: `nest-edge:${hash([from, to, candidate.relation, candidate.source])}`, from, to, relation: candidate.relation, confidence: candidate.confidence, source: candidate.source }] : [];
  });
  nodes.sort((a, b) => a.path.localeCompare(b.path) || a.name.localeCompare(b.name));
  edges.sort((a, b) => a.id.localeCompare(b.id));
  if (!nodes.length && records.some((record) => decorators(record.declaration).some((item) => ["Controller", "Module", "Injectable"].includes(decoratorName(item) ?? "")))) {
    report({ code: "nestjs-mapping-empty", message: "NestJS decorators were found but no supported controller, module, or provider relationships could be mapped." });
  }
  return { nodes, edges };
}

