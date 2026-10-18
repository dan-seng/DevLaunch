export interface RepositorySnapshot {
  schemaVersion: 1;
  repositoryId: string;
  revision: string;
  files: { path: string; sha: string; bytes: number }[];
  skipped: { path: string; reason: string }[];
  warnings: string[];
  partial: boolean;
  downloadedBytes: number;
}
