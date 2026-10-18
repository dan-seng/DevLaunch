import { realpathSync } from "node:fs";
import { isAbsolute, relative, resolve } from "node:path";

export function isAnalysisId(id: string): boolean {
  return /^analysis_\d+_[a-z0-9]{1,32}$/.test(id);
}

export function isRepositoryPath(path: string): boolean {
  return path.length > 0 && !/[\\\x00-\x1f:]/.test(path) &&
    path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

export function resolveRepositoryFile(root: string, path: string): string | null {
  if (!isRepositoryPath(path)) return null;
  try {
    const base = realpathSync(root);
    const file = realpathSync(resolve(base, path));
    const rel = relative(base, file);
    return rel && rel !== ".." && !rel.startsWith("../") && !isAbsolute(rel) ? file : null;
  } catch {
    return null;
  }
}
