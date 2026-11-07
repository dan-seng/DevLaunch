const GENERATED_DIRECTORIES = new Set([
  "node_modules", "vendor", ".git", ".next", ".nuxt", ".output", "dist", "build", "coverage", ".cache", "__pycache__",
]);
const LOCKFILES = new Set([
  "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock", "bun.lockb",
  "cargo.lock", "composer.lock", "poetry.lock", "uv.lock", "pdm.lock", "pipfile.lock", "go.sum",
]);

export function isRepositoryEvidencePath(path: string): boolean {
  const parts = path.replaceAll("\\", "/").toLowerCase().split("/");
  const name = parts.at(-1) ?? "";
  if (parts.some((part) => GENERATED_DIRECTORIES.has(part))) return false;
  // Browser "Save page as" directories contain copies of source and dev tooling.
  if (parts.slice(0, -1).some((part) => /_files$/.test(part))) return false;
  if (LOCKFILES.has(name) || /(?:\.min\.(?:js|css)|\.map|\.tsbuildinfo)$/.test(name)) return false;
  if (/\.(?:png|jpe?g|gif|webp|avif|ico|svg|woff2?|ttf|mp[34]|zip|pdf|exe|wasm)$/.test(name)) return false;
  return true;
}

export function repositoryEvidenceWeight(path: string): number {
  if (/\.(?:[cm]?[jt]sx?|py|java|go|rs|rb|php|cs|kt|swift|dart|vue|svelte)$/i.test(path)) return 1.35;
  return 1;
}
