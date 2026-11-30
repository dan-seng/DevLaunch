import ts from "typescript";
import { posix } from "node:path";
import { isBuiltin } from "node:module";
import type { AnalysisBudget } from "./budget";
import type { AnalysisDiagnostic } from "./types";
import { fromVirtual, toVirtual, VIRTUAL_ROOT, isSourceFile } from "./snapshot";
import type { ParsedReference } from "./parser";

interface Project { options: ts.CompilerOptions; valid: boolean; configPath?: string }
const DEFAULT_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.Latest, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true, resolveJsonModule: true,
};

export function createResolver(files: Map<string, string>, budget: AnalysisBudget,
  report: (diagnostic: AnalysisDiagnostic) => void, knownPaths: Set<string>) {
  const directories = new Set([VIRTUAL_ROOT]);
  for (const path of files.keys()) {
    let dir = posix.dirname(toVirtual(path));
    while (dir.startsWith(VIRTUAL_ROOT)) { directories.add(dir); dir = posix.dirname(dir); }
  }
  const host: ts.ModuleResolutionHost = {
    fileExists(path) { budget.hostOperation(); const relative = fromVirtual(path); return relative !== undefined && files.has(relative); },
    readFile(path) { budget.hostOperation(); const relative = fromVirtual(path); return relative === undefined ? undefined : files.get(relative); },
    directoryExists(path) {
      budget.hostOperation();
      const normalized = posix.normalize(path);
      return directories.has(normalized === "/" ? normalized : normalized.replace(/\/+$/, ""));
    },
    getCurrentDirectory: () => VIRTUAL_ROOT,
    realpath: (path) => posix.normalize(path),
    useCaseSensitiveFileNames: true,
  };
  const invalidPackages = new Set<string>();
  const projects = new Map<string, Project>();
  const caches = new Map<Project, ts.ModuleResolutionCache>();
  const manifests = new Map<string, { name?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string>; peerDependencies?: Record<string, string>; optionalDependencies?: Record<string, string> }>();
  for (const [path, content] of files) {
    if (posix.basename(path) !== "package.json") continue;
    try {
      const parsed = JSON.parse(content);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      manifests.set(posix.dirname(path), parsed);
    } catch { invalidPackages.add(posix.dirname(path)); report({ code: "invalid-package", path, message: "Cannot parse package.json for module conventions and external dependency classification" }); }
  }

  function projectFor(path: string): Project {
    let dir = posix.dirname(path);
    let configPath: string | undefined;
    while (true) {
      for (const name of ["tsconfig.json", "jsconfig.json"]) {
        const candidate = dir === "." ? name : `${dir}/${name}`;
        if (knownPaths.has(candidate)) { configPath = candidate; break; }
      }
      if (configPath || dir === ".") break;
      dir = posix.dirname(dir);
    }
    const key = configPath ?? "<default>";
    const cached = projects.get(key);
    if (cached) return cached;
    let project: Project = { options: { ...DEFAULT_OPTIONS }, valid: true, configPath };
    if (configPath && !files.has(configPath)) {
      report({ code: "missing-config", path: configPath, message: "Snapshot configuration is unavailable; refusing default resolution" });
      project.valid = false;
    } else if (configPath) {
      const errors: ts.Diagnostic[] = [];
      const parsed = ts.getParsedCommandLineOfConfigFile(toVirtual(configPath), {}, {
        ...host,
        fileExists: host.fileExists,
        readFile: host.readFile,
        useCaseSensitiveFileNames: true,
        getCurrentDirectory: () => VIRTUAL_ROOT,
        // We only consume compiler options; root-file inclusion never controls snapshot access.
        readDirectory: () => [...files.keys()].filter(isSourceFile).map(toVirtual),
        onUnRecoverableConfigFileDiagnostic: (diagnostic) => errors.push(diagnostic),
      });
      errors.push(...(parsed?.errors ?? []).filter((error) => error.code !== 18002 && error.code !== 18003));
      for (const error of errors) report({ code: "config-error", path: configPath, message: ts.flattenDiagnosticMessageText(error.messageText, " ").replaceAll(`${VIRTUAL_ROOT}/`, "") });
      project = { options: { ...parsed?.options, allowJs: true }, valid: !!parsed && !errors.length, configPath };
      // References need a project build/output model; do not treat them as runtime edges.
      if (parsed?.projectReferences?.length) report({ code: "project-references", path: configPath, message: "Project references are not mapped; source imports are resolved using each file's nearest config" });
    }
    projects.set(key, project);
    return project;
  }

  function aliasMatches(specifier: string, project: Project) {
    return Object.keys(project.options.paths ?? {}).some((pattern) => {
      const star = pattern.indexOf("*");
      return star === -1 ? specifier === pattern : specifier.startsWith(pattern.slice(0, star)) && specifier.endsWith(pattern.slice(star + 1));
    });
  }
  function externalPackage(specifier: string, path: string): boolean {
    const name = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
    // A local workspace package needs a verified workspace/export mapping, not an external label.
    if ([...manifests.values()].some((manifest) => manifest.name === name)) return false;
    let dir = posix.dirname(path);
    while (true) {
      const manifest = manifests.get(dir);
      if (manifest) {
        const version = { ...manifest.dependencies, ...manifest.devDependencies, ...manifest.peerDependencies, ...manifest.optionalDependencies }[name];
        if (typeof version === "string") return !/^(workspace:|file:|link:)/.test(version);
      }
      if (dir === ".") return false;
      dir = posix.dirname(dir);
    }
  }

  function resolve(path: string, source: ts.SourceFile, parsed: ParsedReference, project: Project):
    { status: "internal"; path: string } | { status: "unresolved" | "external" | "unsupported"; reason: string } {
    const { reference, literal } = parsed;
    if (reference.unsupportedReason || reference.specifier === null) return { status: "unsupported", reason: reference.unsupportedReason ?? "Unknown module specifier" };
    const specifier = reference.specifier;
    let packageDir = posix.dirname(path);
    while (true) {
      const packagePath = packageDir === "." ? "package.json" : `${packageDir}/package.json`;
      if (invalidPackages.has(packageDir) || (knownPaths.has(packagePath) && !files.has(packagePath))) return { status: "unresolved", reason: "Package configuration is invalid or unavailable" };
      if (packageDir === ".") break;
      packageDir = posix.dirname(packageDir);
    }
    if (!project.valid) return { status: "unresolved", reason: "Project configuration is incomplete or invalid" };
    if (specifier.startsWith("/") || specifier.includes("\\")) return { status: "unsupported", reason: "Absolute or platform-specific module paths are not supported" };
    if (isBuiltin(specifier) && (specifier.startsWith("node:") || !aliasMatches(specifier, project))) return { status: "external", reason: "Node.js built-in module" };
    if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(specifier)) return { status: "unsupported", reason: "URL and loader-specific imports are not supported" };
    // A snapshot can contain assets that are not part of the TS/JS graph (for
    // example CSS imported by a framework entry point). Recognize exact,
    // snapshot-backed relative asset paths so they do not make a code map
    // partial or appear to be missing source dependencies.
    if (specifier.startsWith(".") && knownPaths.has(posix.normalize(posix.join(posix.dirname(path), specifier)))) {
      const target = posix.normalize(posix.join(posix.dirname(path), specifier));
      if (!isSourceFile(target)) return { status: "external", reason: "Snapshot asset outside the TypeScript and JavaScript dependency map" };
    }
    let cache = caches.get(project);
    if (!cache) { cache = ts.createModuleResolutionCache(VIRTUAL_ROOT, (name) => name, project.options); caches.set(project, cache); }
    const mode = reference.syntax === "require" || reference.syntax === "import-equals" ? ts.ModuleKind.CommonJS
      : reference.syntax === "dynamic" ? ts.ModuleKind.ESNext
        : literal ? ts.getModeForUsageLocation(source, literal, project.options) : undefined;
    const resolved = ts.resolveModuleName(specifier, toVirtual(path), project.options, host, cache, undefined, mode).resolvedModule;
    if (resolved) {
      const target = fromVirtual(resolved.resolvedFileName);
      if (target && files.has(target) && isSourceFile(target)) return { status: "internal", path: target };
      return { status: "unsupported", reason: "Resolved target is outside supported TS/JS snapshot source" };
    }
    if (!specifier.startsWith(".") && !specifier.startsWith("#") && !aliasMatches(specifier, project) && externalPackage(specifier, path)) {
      return { status: "external", reason: "Dependency declared in package.json; package source is not in the snapshot" };
    }
    return { status: "unresolved", reason: "No matching snapshot source (missing file, alias, workspace mapping, or incompatible module convention)" };
  }
  return {
    projectFor, resolve,
    impliedFormat: (path: string, project: Project) => ts.getImpliedNodeFormatForFile(toVirtual(path), undefined, host, project.options),
  };
}
