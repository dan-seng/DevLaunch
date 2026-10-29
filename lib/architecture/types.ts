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
