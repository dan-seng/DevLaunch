import type { RepositorySnapshot } from "./repository-snapshot";

export const REPOSITORY_SUMMARY_VERSION = 3;

export interface AnalysisResult {
  scoring?: { version: number; revision: string; complete: boolean };
  analysisId: string;
  projectName: string;
  repository?: RepoMetadata;
  repositoryReadmeExcerpt?: string;
  summary: string;
  summaryVersion?: number;
  frameworks: {
    frontend: string | null;
    backend: string | null;
    database: string | null;
    authentication: string | null;
    deployment: string | null;
  };
  languages: string[];
  languageDistribution: { name: string; weight: number }[];
  statistics: {
    files: number;
    folders: number;
    linesOfCode: number;
    totalSize: number;
  };
  structure: FileNode[];
  insights: Insights;
  healthChecks?: RepositoryHealthCheck[];
  dependencies: string[];
  entryPoints: string[];
  readme: string;
  repoPath: string;
  snapshot?: RepositorySnapshot;
}

export interface FileNode {
  name: string;
  type: "file" | "folder";
  path: string;
  size?: number;
  children?: FileNode[];
}

export interface Insights {
  health: number;
  maintainability: number;
  documentation: number;
  architecture: number;
}

export interface RepositoryHealthCheck {
  id: string;
  title: string;
  status: "pass" | "partial" | "needs-attention" | "not-applicable";
  points: number;
  possiblePoints: number;
  detail: string;
  impact: string;
  recommendation: string;
  evidence: string[];
}

export interface RepoMetadata {
  name: string;
  fullName: string;
  description: string;
  stars: number;
  language: string;
  owner: string;
  defaultBranch: string;
}
