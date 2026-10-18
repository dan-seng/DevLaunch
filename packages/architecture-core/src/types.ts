export interface SourceLocation {
  path: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

export type ImportSyntax = "static" | "dynamic" | "require" | "import-equals" | "import-type";

export interface DependencyReference {
  specifier: string | null;
  kind: "imports" | "reexports";
  syntax: ImportSyntax;
  typeOnly: boolean;
  source: SourceLocation;
  unsupportedReason?: string;
}

export interface ArchitectureNode {
  id: string;
  kind: "file";
  label: string;
  path: string;
}

export interface ArchitectureEdge extends DependencyReference {
  id: string;
  from: string;
  to: string;
  evidence: "verified";
}

export type NextRouteMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export interface ArchitectureRouteNode {
  id: string;
  kind: "route";
  label: string;
  routePath: string;
  routeType: "page" | "handler" | "controller";
  framework: "nextjs" | "nestjs";
  method?: string;
}

export interface ArchitectureRouteEdge {
  id: string;
  from: string;
  to: string;
  kind: "implements";
  evidence: "verified";
  source: SourceLocation;
}

export type NestComponentKind = "module" | "controller" | "provider";

export interface ArchitectureNestNode {
  id: string;
  kind: "nest-component";
  componentKind: NestComponentKind;
  name: string;
  path: string;
}

export interface ArchitectureNestEdge {
  id: string;
  from: string;
  to: string;
  relation: "registers" | "imports" | "injects";
  confidence: "verified" | "inferred";
  source: SourceLocation;
}

export interface ArchitectureHandlerNode {
  id: string;
  kind: "handler";
  name: string;
  path: string;
  owner?: string;
}

export interface ArchitectureCallEdge {
  id: string;
  from: string;
  to: string;
  relation: "handles" | "calls";
  confidence: "verified" | "inferred";
  source: SourceLocation;
}

export interface ImportFinding extends DependencyReference {
  from: string;
  status: "external" | "unresolved" | "unsupported";
  reason: string;
}

export interface AnalysisDiagnostic {
  code: string;
  message: string;
  path?: string;
  source?: SourceLocation;
}

export interface ArchitectureGraph {
  schemaVersion: 1;
  analyzerVersion: string;
  compilerVersion: string;
  repositoryId: string;
  revision: string;
  inputFingerprint: string;
  status: "ready" | "partial" | "empty" | "unsupported";
  nodes: ArchitectureNode[];
  edges: ArchitectureEdge[];
  routeNodes: ArchitectureRouteNode[];
  routeEdges: ArchitectureRouteEdge[];
  nestNodes: ArchitectureNestNode[];
  nestEdges: ArchitectureNestEdge[];
  handlerNodes: ArchitectureHandlerNode[];
  callEdges: ArchitectureCallEdge[];
  imports: ImportFinding[];
  cycles: { nodeIds: string[]; edgeIds: string[]; includesTypeOnly: boolean }[];
  diagnostics: AnalysisDiagnostic[];
  warnings: string[];
  partial: boolean;
  statistics: { manifestFiles: number; supportedFiles: number; analyzedFiles: number; sourceBytes: number };
}

export interface AnalysisLimits {
  maxFiles: number;
  maxFileBytes: number;
  maxTotalBytes: number;
  maxReferences: number;
  maxDiagnostics: number;
  maxAstNodes: number;
  maxHostOperations: number;
  maxDurationMs: number;
}
