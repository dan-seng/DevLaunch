import { join } from "path";
import { architectureJobs } from "./architecture-jobs";
import { isAnalysisId, resolveRepositoryFile } from "../lib/repository-path";
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync, mkdirSync } from "fs";
import { validateRepository, cloneRepository, deleteRepository, TEMP_BASE } from "./github.service";
import { walkDirectory, countFiles, countLinesOfCode, readFile } from "./file.service";
import { detectFramework } from "./framework.service";
import { detectLanguages } from "./language.service";
import { repositoryIndexService } from "./repositoryIndex.service";
import { generateSummary, chatWithRepo, generateReadme } from "./ai.service";
import type { AnalysisResult, FileNode, Insights } from "@/lib/analysis-types";

const ANALYSIS_STORE = new Map<string, AnalysisResult>();

function getStorePath(analysisId: string): string {
  if (!isAnalysisId(analysisId)) throw new Error("Invalid analysis ID");
  return join(TEMP_BASE, analysisId, ".analysis.json");
}

function saveToDisk(analysisId: string, data: AnalysisResult) {
  try {
    const dir = join(TEMP_BASE, analysisId);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(getStorePath(analysisId), JSON.stringify(data, null, 2));
  } catch { /* skip */ }
}

function loadFromDisk(analysisId: string): AnalysisResult | null {
  try {
    const path = getStorePath(analysisId);
    if (!existsSync(path)) return null;
    return JSON.parse(readFileSync(path, "utf-8")) as AnalysisResult;
  } catch {
    return null;
  }
}

function getFromStore(analysisId: string): AnalysisResult | undefined {
  if (!isAnalysisId(analysisId)) return undefined;
  return ANALYSIS_STORE.get(analysisId) || loadFromDisk(analysisId) || undefined;
}

function setInStore(analysisId: string, data: AnalysisResult) {
  ANALYSIS_STORE.set(analysisId, data);
  saveToDisk(analysisId, data);
}

export interface ContextFile {
  projectName: string;
  languages: string[];
  languageDistribution: { name: string; weight: number }[];
  frameworks: Record<string, string | null>;
  files: number;
  folders: number;
  linesOfCode: number;
  topFolders: string[];
  entryPoints: string[];
  dependencies: string[];
}

function generateId(): string {
  return `analysis_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readConfigFiles(rootPath: string): string[] {
  const configFiles: string[] = [];
  const configNames = [
    "package.json", "requirements.txt", "pom.xml", "build.gradle",
    "Cargo.toml", "go.mod", "composer.json", "pyproject.toml",
    "next.config.js", "next.config.ts", "vite.config.ts", "vite.config.js",
    "docker-compose.yml", "Dockerfile", ".github/workflows",
  ];

  for (const name of configNames) {
    const fullPath = join(rootPath, name);
    if (existsSync(fullPath)) {
      try {
        const content = readFileSync(fullPath, "utf-8");
        configFiles.push(content);
      } catch { /* skip unreadable */ }
    }
  }

  return configFiles;
}

function findEntryPoints(rootPath: string): string[] {
  const entries: string[] = [];
  const patterns = [
    "package.json", "main.ts", "main.js", "index.ts", "index.js",
    "app/page.tsx", "app/page.jsx", "src/main.ts", "src/main.js",
    "src/index.ts", "src/index.js", "manage.py", "Application.java",
    "main.py", "main.go", "main.rs", "lib/main.dart",
  ];

  for (const pattern of patterns) {
    if (existsSync(join(rootPath, pattern))) {
      entries.push(pattern);
    }
  }

  return entries;
}

function findDependencies(rootPath: string): string[] {
  const deps: string[] = [];
  const pkgPath = join(rootPath, "package.json");

  if (existsSync(pkgPath)) {
    try {
      const content = readFileSync(pkgPath, "utf-8");
      const pkg = JSON.parse(content);
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
      deps.push(...Object.keys(allDeps));
    } catch { /* skip */ }
  }

  return deps.slice(0, 50);
}

function computeInsights(structure: FileNode[], deps: string[]): Insights {
  const { files, folders } = countFiles(structure);

  let hasTests = false;
  let hasReadme = false;
  const walk = (nodes: FileNode[]) => {
    for (const n of nodes) {
      if (n.type === "file") {
        const lower = n.name.toLowerCase();
        if (/\.(test|spec|e2e)\./.test(lower) || lower.includes("__tests__") || lower === "jest.config" || lower === "vitest.config") hasTests = true;
        if (/^readme/i.test(lower)) hasReadme = true;
      }
      if (n.children) walk(n.children);
    }
  };
  walk(structure);

  const health = Math.min(100, Math.max(10, Math.round(
    50
    + (hasReadme ? 15 : -10)
    + (hasTests ? 15 : -10)
    + (files >= 5 && files <= 100 ? 15 : files < 3 ? -15 : 5)
    + (folders >= 2 ? 5 : -5)
    + (deps.length >= 3 && deps.length <= 30 ? 10 : deps.length > 50 ? -10 : deps.length > 0 ? 3 : -10)
  )));

  const maintainability = Math.min(100, Math.max(10, Math.round(
    health
    + (hasTests ? 10 : -10)
    + (deps.length <= 30 ? 5 : -10)
    + (files >= 3 && files <= 200 ? 5 : -10)
  )));

  const documentation = Math.min(100, Math.max(10,
    hasReadme ? Math.round(health * 0.85) : Math.round(health * 0.35)
  ));

  const architecture = Math.min(100, Math.max(10, Math.round(
    health
    + (folders >= 2 ? 5 : -5)
    + (deps.length <= 30 ? 5 : -5)
    + (files >= 3 && files <= 150 ? 5 : -5)
  )));

  return { health, maintainability, documentation, architecture };
}

function collectFilePaths(nodes: FileNode[], paths: string[]) {
  for (const node of nodes) {
    if (node.type === "file") {
      paths.push(node.path);
    }
    if (node.children) collectFilePaths(node.children, paths);
  }
}

function collectFileContents(rootPath: string, nodes: FileNode[]): { path: string; content: string | null }[] {
  const files: { path: string; content: string | null }[] = [];
  for (const node of nodes) {
    if (node.type === "file") {
      const fullPath = join(rootPath, node.path);
      const content = readFile(fullPath);
      files.push({ path: node.path, content });
    }
    if (node.children) {
      files.push(...collectFileContents(rootPath, node.children));
    }
  }
  return files;
}

function getTopFolders(structure: FileNode[]): string[] {
  return structure
    .filter((n) => n.type === "folder")
    .map((n) => n.name);
}

export async function analyzeRepository(
  url: string,
  onProgress?: (step: number) => void,
): Promise<AnalysisResult> {
  onProgress?.(0);
  const validation = await validateRepository(url);
  if (!validation.valid) {
    throw new Error(validation.error || "Invalid repository");
  }

  const analysisId = generateId();

  onProgress?.(1);
  const { path: repoPath, metadata: repoMeta, snapshot } = await cloneRepository(url, analysisId);

  onProgress?.(2);
  const structure = walkDirectory(repoPath);
  const { files, folders } = countFiles(structure);
  const linesOfCode = countLinesOfCode(repoPath);

  onProgress?.(3);
  const configFiles = readConfigFiles(repoPath);
  const frameworks = detectFramework(configFiles);
  const filePaths: string[] = [];
  collectFilePaths(structure, filePaths);
  const languageDistribution = detectLanguages(filePaths);
  const languages = languageDistribution.map((l) => l.name);

  const entryPoints = findEntryPoints(repoPath);
  const dependencies = findDependencies(repoPath);

  onProgress?.(4);
  const insights = computeInsights(structure, dependencies);
  const topFolders = getTopFolders(structure);

  onProgress?.(5);
  const allFiles = collectFileContents(repoPath, structure);
  repositoryIndexService.buildIndex(allFiles);

  // save context file for on-demand AI report generation
  const context: ContextFile = {
    projectName: repoMeta.name,
    languages,
    languageDistribution,
    frameworks: { ...frameworks },
    files,
    folders,
    linesOfCode,
    topFolders,
    entryPoints,
    dependencies,
  };
  writeFileSync(join(TEMP_BASE, analysisId, "context.json"), JSON.stringify(context, null, 2));

  const result: AnalysisResult = {
    analysisId,
    projectName: repoMeta.name,
    summary: "",
    readme: "",
    frameworks,
    languages,
    languageDistribution,
    statistics: {
      files,
      folders,
      linesOfCode,
      totalSize: snapshot.downloadedBytes,
    },
    structure,
    insights,
    dependencies,
    entryPoints,
    repoPath,
    snapshot,
  };

  setInStore(analysisId, result);

  return result;
}

export function getAnalysis(analysisId: string): AnalysisResult | undefined {
  return getFromStore(analysisId);
}

export function readAnalysisFile(analysis: AnalysisResult, path: string): string | null {
  const allowed = analysis.snapshot
    ? analysis.snapshot.files.some((file) => file.path === path)
    : (() => { const paths: string[] = []; collectFilePaths(analysis.structure, paths); return paths.includes(path); })();
  if (!allowed) return null;
  const resolved = resolveRepositoryFile(analysis.repoPath, path);
  return resolved ? readFile(resolved) : null;
}

export function deleteAnalysis(analysisId: string) {
  if (!isAnalysisId(analysisId)) return;
  architectureJobs.cancel(analysisId);
  ANALYSIS_STORE.delete(analysisId);
  deleteRepository(join(TEMP_BASE, analysisId));
}

const PRUNE_AGE_MS = 60 * 60 * 1000; // 1 hour

export function pruneOldAnalyses(): number {
  const tempDir = TEMP_BASE;
  if (!existsSync(tempDir)) return 0;

  const now = Date.now();
  let pruned = 0;

  for (const entry of readdirSync(tempDir)) {
    if (!isAnalysisId(entry)) continue;
    const entryPath = join(tempDir, entry);

    try {
      const analysisFilePath = join(entryPath, ".analysis.json");
      const targetPath = existsSync(analysisFilePath) ? analysisFilePath : entryPath;
      const { mtimeMs } = statSync(targetPath);

      if (now - mtimeMs > PRUNE_AGE_MS) {
        deleteAnalysis(entry);
        pruned++;
      }
    } catch {
      try {
        deleteAnalysis(entry);
        pruned++;
      } catch { /* skip */ }
    }
  }

  return pruned;
}

export async function askQuestion(
  analysisId: string,
  question: string,
  apiKey?: string,
): Promise<string> {
  const analysis = getFromStore(analysisId);
  if (!analysis) throw new Error("Analysis session expired or not found. Please re-scan the repository.");

  // find relevant files via index
  const relevantPaths = repositoryIndexService.query(question);

  const contextFiles: { path: string; content: string }[] = [];
  for (const filePath of relevantPaths) {
    const content = readAnalysisFile(analysis, filePath);
    if (content) {
      contextFiles.push({ path: filePath, content });
    }
  }

  // If no files matched the keyword query, fall back to first N files
  if (contextFiles.length === 0) {
    const allPaths: string[] = [];
    collectFilePaths(analysis.structure, allPaths);
    for (const filePath of allPaths.slice(0, 10)) {
      const content = readAnalysisFile(analysis, filePath);
      if (content) {
        contextFiles.push({ path: filePath, content });
      }
    }
  }

  return chatWithRepo(question, contextFiles, {
    projectName: analysis.projectName,
    languages: analysis.languages,
    frameworks: analysis.frameworks,
  }, apiKey);
}

export async function generateSummaryForAnalysis(analysisId: string, apiKey?: string): Promise<string> {
  const analysis = getFromStore(analysisId);
  if (!analysis) throw new Error("Analysis session expired or not found. Please re-scan the repository.");

  if (analysis.summary) return analysis.summary;

  const contextPath = analysis.snapshot
    ? join(TEMP_BASE, analysisId, "context.json")
    : join(analysis.repoPath, "context.json");
  let context: ContextFile;
  try {
    context = JSON.parse(readFileSync(contextPath, "utf-8"));
  } catch {
    context = {
      projectName: analysis.projectName,
      languages: analysis.languages,
      languageDistribution: analysis.languageDistribution,
      frameworks: analysis.frameworks,
      files: analysis.statistics.files,
      folders: analysis.statistics.folders,
      linesOfCode: analysis.statistics.linesOfCode,
      topFolders: analysis.structure.filter((n) => n.type === "folder").map((n) => n.name),
      entryPoints: analysis.entryPoints,
      dependencies: analysis.dependencies,
    };
  }

  const summary = await generateSummary(context, apiKey);
  analysis.summary = summary;
  setInStore(analysisId, analysis);
  return summary;
}

export async function generateProjectReadme(analysisId: string, apiKey?: string): Promise<string> {
  const analysis = getFromStore(analysisId);
  if (!analysis) throw new Error("Analysis session expired or not found. Please re-scan the repository.");

  if (analysis.readme) return analysis.readme;

  const structureStr = JSON.stringify(analysis.structure, null, 2);

  const readme = await generateReadme({
    projectName: analysis.projectName,
    description: analysis.summary.slice(0, 200),
    languages: analysis.languages,
    frameworks: analysis.frameworks,
    structure: structureStr,
    dependencies: analysis.dependencies,
    entryPoints: analysis.entryPoints,
    statistics: analysis.statistics,
  }, apiKey);

  analysis.readme = readme;
  setInStore(analysisId, analysis);
  return readme;
}

// Run initial prune on server start, then every hour
// Only in Node.js environments with writable filesystem (not Vercel serverless)
if (typeof window === "undefined" && process.env.NEXT_RUNTIME === "nodejs" && !process.env.VERCEL) {
  try {
    pruneOldAnalyses();
    setInterval(pruneOldAnalyses, PRUNE_AGE_MS).unref();
  } catch {
    // serverless environments (Vercel) have a read-only filesystem
  }
}
