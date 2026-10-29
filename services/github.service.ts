import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import type { RepoMetadata } from "../lib/analysis-types";
import type { RepositorySnapshot } from "../lib/repository-snapshot";
import { isAnalysisId, isRepositoryPath } from "../lib/repository-path";

export const TEMP_BASE = process.env.VERCEL ? "/tmp/devlaunch" : join(process.cwd(), "temp");
const DEFAULT_LIMITS = { files: 5000, bytes: 200 * 1024 * 1024, fileBytes: 1024 * 1024, timeoutMs: 120000, downloadConcurrency: 8 };

function parseRepoUrl(value: string): { owner: string; repo: string } | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "github.com" || url.port || url.username || url.password || url.search || url.hash) return null;
    const match = url.pathname.match(/^\/([\w-]+)\/([\w.-]+)\/?$/);
    if (!match) return null;
    const repo = match[2].replace(/\.git$/, "");
    return repo && repo !== "." && repo !== ".." ? { owner: match[1], repo } : null;
  } catch { return null; }
}

export async function validateRepository(url: string): Promise<{ valid: boolean; error?: string }> {
  return parseRepoUrl(url) ? { valid: true } : { valid: false, error: "Invalid GitHub URL." };
}

async function boundedBody(response: Response, maximum: number, onBytes?: (count: number) => void): Promise<Buffer> {
  if (!response.body) throw new Error("Missing response body");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximum) throw new Error("Response exceeds byte limit");
      onBytes?.(value.byteLength);
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function githubJson(url: string, signal: AbortSignal) {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers, signal, redirect: "error", cache: "no-store" });
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`GitHub API error: ${res.status}`);
  }
  return JSON.parse((await boundedBody(res, 16 * 1024 * 1024)).toString("utf8"));
}

function metadata(data: Record<string, unknown>): RepoMetadata {
  if (data.private !== false) throw new Error("Only public repositories are supported.");
  if (typeof data.default_branch !== "string" || typeof data.full_name !== "string" || typeof data.name !== "string") throw new Error("Invalid repository metadata");
  return {
    name: data.name, fullName: data.full_name, defaultBranch: data.default_branch,
    description: typeof data.description === "string" ? data.description : "",
    stars: typeof data.stargazers_count === "number" ? data.stargazers_count : 0,
    language: typeof data.language === "string" ? data.language : "",
    owner: data.full_name.split("/")[0],
  };
}

export async function getRepositoryMetadata(url: string): Promise<RepoMetadata> {
  const parsed = parseRepoUrl(url);
  if (!parsed) throw new Error("Invalid repository URL");
  return metadata(await githubJson(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, AbortSignal.timeout(30000)));
}

export async function cloneRepository(url: string, customId?: string, options: {
  basePath?: string; limits?: Partial<typeof DEFAULT_LIMITS>;
} = {}): Promise<{ path: string; repoPath: string; metadata: RepoMetadata; snapshot: RepositorySnapshot }> {
  const parsed = parseRepoUrl(url);
  if (!parsed) throw new Error("Invalid repository URL");
  const id = customId || `analysis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  if (!isAnalysisId(id)) throw new Error("Invalid analysis ID");
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  for (const limit of Object.values(limits)) if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error("Invalid ingestion limit");
  if (limits.downloadConcurrency > 16) throw new Error("Invalid ingestion concurrency limit");
  const signal = AbortSignal.timeout(limits.timeoutMs);
  const api = `https://api.github.com/repos/${parsed.owner}/${parsed.repo}`;
  const meta = metadata(await githubJson(api, signal));
  const commit = await githubJson(`${api}/commits/${encodeURIComponent(meta.defaultBranch)}`, signal);
  if (typeof commit.sha !== "string" || !/^[a-f0-9]{40}$/.test(commit.sha)) throw new Error("Invalid commit SHA");
  const tree = await githubJson(`${api}/git/trees/${commit.sha}?recursive=1`, signal);
  if (!Array.isArray(tree.tree)) throw new Error("Invalid repository tree");
  const snapshot: RepositorySnapshot = {
    schemaVersion: 1, repositoryId: meta.fullName.toLowerCase(), revision: commit.sha,
    files: [], skipped: [], warnings: tree.truncated ? ["GitHub returned a truncated tree."] : [],
    partial: !!tree.truncated, downloadedBytes: 0,
  };
  const sessionPath = join(options.basePath ?? TEMP_BASE, id);
  mkdirSync(dirname(sessionPath), { recursive: true });
  mkdirSync(sessionPath); // Never merge a new snapshot into an existing session.
  const repoPath = join(sessionPath, "source");
  try {
    mkdirSync(repoPath);
    let receivedBytes = 0;
    let reservedBytes = 0;
    let attempted = 0;
    const seen = new Set<string>();
    const pending: { path: string; entry: (typeof tree.tree)[number] }[] = [];
    for (const entry of tree.tree) {
      if (entry.type === "tree") continue;
      const path = typeof entry.path === "string" ? entry.path : "<invalid>";
      const skip = (reason: string) => { snapshot.skipped.push({ path, reason }); snapshot.partial = true; };
      if (!isRepositoryPath(path) || path === "<invalid>" || seen.has(path)) { skip("Invalid or duplicate path"); continue; }
      seen.add(path);
      if (entry.type !== "blob" || !["100644", "100755"].includes(entry.mode)) { skip("Unsupported tree entry (symlink or submodule)"); continue; }
      if (attempted >= limits.files) { skip("Snapshot download limit reached"); continue; }
      if (typeof entry.sha !== "string" || !/^[a-f0-9]{40}$/.test(entry.sha)) { skip("Invalid blob SHA"); continue; }
      if (typeof entry.size === "number" && entry.size > limits.fileBytes) { skip("File exceeds size limit"); continue; }
      attempted++;
      pending.push({ path, entry });
    }
    let cursor = 0;
    const downloadNext = async () => {
      while (cursor < pending.length) {
        const item = pending[cursor++];
        const skip = (reason: string) => { snapshot.skipped.push({ path: item.path, reason }); snapshot.partial = true; };
        if (signal.aborted) { skip("Snapshot download deadline exceeded"); continue; }
        const availableBytes = limits.bytes - receivedBytes - reservedBytes;
        if (availableBytes <= 0) { skip("Snapshot download limit reached"); continue; }
        const declaredSize = Number.isSafeInteger(item.entry.size) && (item.entry.size as number) >= 0 ? item.entry.size as number : limits.fileBytes;
        const allowance = Math.min(limits.fileBytes, declaredSize, availableBytes);
        reservedBytes += allowance;
        try {
          const response = await fetch(`https://raw.githubusercontent.com/${parsed.owner}/${parsed.repo}/${commit.sha}/${item.path.split("/").map(encodeURIComponent).join("/")}`, { signal, redirect: "error", cache: "no-store" });
          if (!response.ok) { await response.body?.cancel(); skip(`Download failed (HTTP ${response.status})`); continue; }
          const content = await boundedBody(response, allowance);
          const file = join(repoPath, item.path);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, content, { flag: "wx" });
          snapshot.files.push({ path: item.path, sha: item.entry.sha as string, bytes: content.byteLength });
          receivedBytes += content.byteLength;
          snapshot.downloadedBytes += content.byteLength;
        } catch {
          skip(signal.aborted ? "Snapshot download deadline exceeded" : "Download failed or exceeded byte limit");
        } finally {
          reservedBytes -= allowance;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(limits.downloadConcurrency, pending.length) }, downloadNext));
    snapshot.files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    snapshot.skipped.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
    if (snapshot.skipped.length) snapshot.warnings.push(`${snapshot.skipped.length} repository entries were skipped.`);
    return { path: repoPath, repoPath, metadata: meta, snapshot };
  } catch (error) {
    rmSync(sessionPath, { recursive: true, force: true });
    throw error;
  }
}

export function deleteRepository(path: string) {
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
}
