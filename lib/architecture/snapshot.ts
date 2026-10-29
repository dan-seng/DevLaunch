import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { posix } from "node:path";
import type { RepositorySnapshot } from "../repository-snapshot";
import { isRepositoryPath, resolveRepositoryFile } from "../repository-path";
import type { AnalysisDiagnostic } from "./types";
import type { AnalysisBudget } from "./budget";

export const VIRTUAL_ROOT = "/__devlaunch_snapshot__";
export const isSourceFile = (path: string) => /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/i.test(path);
export const toVirtual = (path: string) => `${VIRTUAL_ROOT}/${path}`;
export function fromVirtual(path: string): string | undefined {
  const normalized = posix.normalize(path);
  return normalized.startsWith(`${VIRTUAL_ROOT}/`) ? normalized.slice(VIRTUAL_ROOT.length + 1) : undefined;
}

export function loadSnapshot(root: string, snapshot: RepositorySnapshot, budget: AnalysisBudget,
  report: (diagnostic: AnalysisDiagnostic) => void) {
  const files = new Map<string, string>();
  let bytes = 0;
  const seen = new Set<string>();
  const entries = [...snapshot.files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  for (const entry of entries) {
    budget.check();
    if (!isRepositoryPath(entry.path) || seen.has(entry.path)) {
      report({ code: "invalid-manifest", path: entry.path, message: "Invalid or duplicate manifest path" });
      continue;
    }
    seen.add(entry.path);
    // Include JSON for config inheritance, package exports and module conventions.
    if (!isSourceFile(entry.path) && !entry.path.endsWith(".json")) continue;
    if (files.size >= budget.limits.maxFiles) { report({ code: "file-limit", message: "Snapshot analysis file limit reached" }); break; }
    let descriptor: number | undefined;
    try {
      const path = resolveRepositoryFile(root, entry.path);
      if (!path) throw new Error("Missing file or path outside snapshot");
      descriptor = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
      const stat = fstatSync(descriptor);
      if (!stat.isFile() || stat.size > budget.limits.maxFileBytes) throw new Error("Not a regular file or exceeds file size limit");
      if (bytes + stat.size > budget.limits.maxTotalBytes) { report({ code: "byte-limit", message: "Snapshot analysis byte limit reached" }); break; }
      const buffer = Buffer.alloc(stat.size);
      let offset = 0;
      while (offset < buffer.length) {
        budget.check();
        const count = readSync(descriptor, buffer, offset, buffer.length - offset, offset);
        if (!count) throw new Error("Snapshot file changed while reading");
        offset += count;
      }
      const sha = createHash("sha1").update(`blob ${buffer.length}\0`).update(buffer).digest("hex");
      if (entry.bytes !== buffer.length || entry.sha !== sha) throw new Error("Snapshot file does not match its recorded Git blob");
      files.set(entry.path, new TextDecoder("utf-8", { fatal: true }).decode(buffer));
      bytes += buffer.length;
    } catch (error) {
      report({ code: "unreadable-file", path: entry.path, message: error instanceof Error ? error.message : "Cannot read snapshot file" });
    } finally {
      if (descriptor !== undefined) closeSync(descriptor);
    }
  }
  return { files, bytes };
}
