import type { FileNode, Insights, RepositoryHealthCheck } from "./analysis-types";

// Bump when evidence detection, weights, or normalization change.
export const HEALTH_RULE_VERSION = 2;

export function computeRepositoryHealth(structure: FileNode[], readmeContent: string, entryPoints: string[], testWorkflows: string[] = []) {
  const fileNodes: FileNode[] = [];
  const collect = (nodes: FileNode[]) => nodes.forEach((node) => { if (node.type === "file") fileNodes.push(node); if (node.children) collect(node.children); });
  collect(structure);
  const paths = fileNodes.map((node) => node.path.replaceAll("\\", "/"));
  const names = fileNodes.map((node) => node.name.toLowerCase());

  // 1. Documentation analysis
  const readmePath = fileNodes.find((node) => /^readme(?:\.[^/]*)?$/i.test(node.name))?.path;
  const headings = readmeContent.match(/^#{1,6}\s+.+$/gm)?.map((heading) => heading.toLowerCase()) ?? [];
  const installHeading = headings.some((heading) =>
    /install|getting started|get started|setup|quick start|quickstart|prerequisite|requirement|running|how to run|run locally|build|deploy/i.test(heading)
  );
  const usageHeading = headings.some((heading) =>
    /usage|example|feature|overview|about|how it works|guide|documentation|api|commands|cli|architecture|configuration|demo/i.test(heading)
  );
  const installCommands = /(?:npm|pnpm|yarn|bun|pip|cargo|go\s+(?:run|get|install)|docker|brew)\s+/i.test(readmeContent);
  const hasCodeBlocks = /```[\s\S]*?```/.test(readmeContent);
  const hasInstallGuidance = installHeading || installCommands;
  const hasUsageGuidance = usageHeading || (hasCodeBlocks && headings.length >= 2);

  // 2. Automated test detection (supports multi-language directory and naming conventions)
  const testFiles = fileNodes.filter((node) => {
    const lowerPath = node.path.replaceAll("\\", "/").toLowerCase();
    const lowerName = node.name.toLowerCase();
    if (/(?:^|\/)(?:__tests__|tests?|specs?|e2e|cypress)(\/|$)/.test(lowerPath)) {
      return /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|cs|php|rb|swift|dart|scala|sh)$/.test(lowerName) && !lowerPath.includes("fixture");
    }
    if (/\.(test|spec|e2e)\./.test(lowerName)) return true;
    if (/(?:^test_|_test\.)/.test(lowerName)) return true; // Python test_*.py, Go *_test.go
    if (/^[a-z0-9_]+test\.(?:java|kt|scala|cs|php|rb|rs)$/i.test(lowerName)) return true;
    if (/^test[a-z0-9_]+\.(?:java|kt|py)$/i.test(lowerName)) return true;
    return false;
  }).map((node) => node.path);

  const testConfigs = fileNodes.filter((node) => {
    const lowerName = node.name.toLowerCase();
    return /^(jest|vitest|playwright|cypress|karma|ava|mocha)\.config(?:\.[^/]*)?$/.test(lowerName)
      || /^\.?mocharc(?:\.[^/]*)?$/.test(lowerName)
      || /^(pytest\.ini|setup\.cfg|tox\.ini|phpunit\.xml)$/.test(lowerName);
  }).map((node) => node.path);

  // 3. CI and Developer Quality / Build Automation Tooling
  const ciFiles = paths.filter((path) =>
    /^\.github\/workflows\/.+\.ya?ml$/i.test(path) ||
    /^\.gitlab-ci\.ya?ml$/i.test(path) ||
    /^\.circleci\/config\.ya?ml$/i.test(path) ||
    /(?:^|\/)(?:Jenkinsfile|azure-pipelines\.ya?ml|bitbucket-pipelines\.ya?ml)$/i.test(path)
  );

  const toolingFiles = paths.filter((path) =>
    /(?:^|\/)(?:eslint\.config\.[^/]+|\.eslintrc(?:\.[^/]*)?|\.prettierrc(?:\.[^/]*)?|prettier\.config\.[^/]+|biome\.json|\.editorconfig|ruff\.toml|\.flake8|\.golangci\.ya?ml|Dockerfile|docker-compose\.ya?ml|compose\.ya?ml|Makefile|Taskfile|\.pre-commit-config\.yaml)$/i.test(path)
  );

  // 4. Licensing
  const licenseFiles = paths.filter((path) => /(?:^|\/)(?:license|licence|copying|notice)(?:\.[^/]*)?$/i.test(path));
  const readmeHasLicense = /#{1,6}\s+.*license|licensed under|mit license|apache 2\.0|gpl license|bsd license/i.test(readmeContent);

  // 5. Dependency Manifest & Lockfile
  const manifestNames = new Set(["package.json", "cargo.toml", "go.mod", "composer.json", "pyproject.toml", "pipfile", "pom.xml", "build.gradle", "build.gradle.kts"]);
  const hasManifest = names.some((name) => manifestNames.has(name));
  const lockNames = new Set(["pnpm-lock.yaml", "package-lock.json", "yarn.lock", "bun.lock", "bun.lockb", "cargo.lock", "go.sum", "composer.lock", "poetry.lock", "uv.lock", "pdm.lock", "pipfile.lock", "flake.lock"]);
  const lockFiles = fileNodes.filter((node) => lockNames.has(node.name.toLowerCase())).map((node) => node.path);

  // 6. Architecture & Organization
  const topLevelFolders = structure.filter((node) => node.type === "folder");
  const hasStandardSourceDir = topLevelFolders.some((f) => /^(src|app|lib|packages|pkg|internal|components|pages)$/i.test(f.name));

  const check = (input: Omit<RepositoryHealthCheck, "status">): RepositoryHealthCheck => ({
    ...input,
    status: input.possiblePoints === 0 ? "not-applicable" : input.points >= input.possiblePoints ? "pass" : input.points > 0 ? "partial" : "needs-attention",
  });

  const docPoints = (readmePath ? 9 : 0) + (hasInstallGuidance ? 8 : 0) + (hasUsageGuidance ? 8 : 0);
  const testPoints = testFiles.length ? 25 : testConfigs.length ? 15 : 0;
  const ciPoints = testWorkflows.length ? 15 : ciFiles.length ? 10 : toolingFiles.length ? 5 : 0;
  const licensePoints = licenseFiles.length ? 10 : readmeHasLicense ? 7 : 0;
  const entryPointsScore = entryPoints.length ? 10 : (hasManifest || hasStandardSourceDir) ? 7 : 0;
  const structurePoints = topLevelFolders.length >= 2 || hasStandardSourceDir ? 5 : topLevelFolders.length ? 2 : 0;

  const healthChecks: RepositoryHealthCheck[] = [
    check({
      id: "documentation",
      title: "README documentation",
      points: docPoints,
      possiblePoints: 25,
      detail: !readmePath
        ? "No README was found."
        : `README found${hasInstallGuidance ? "; setup instructions detected" : "; no setup section detected"}${hasUsageGuidance ? "; usage or feature section detected" : "; no usage or feature section detected"}.`,
      impact: "A clear README helps people understand the project, install it, and find the main workflows.",
      recommendation: !readmePath
        ? "Add a README with a project overview, setup steps, and usage examples."
        : !hasInstallGuidance || !hasUsageGuidance
          ? "Add clear setup and usage or feature sections to the README."
          : "Keep setup and usage instructions aligned with the current code.",
      evidence: readmePath ? [readmePath] : [],
    }),
    check({
      id: "tests",
      title: "Automated test files",
      points: testPoints,
      possiblePoints: 25,
      detail: testFiles.length
        ? `${testFiles.length} test file${testFiles.length === 1 ? "" : "s"} detected by path and naming conventions.`
        : testConfigs.length
          ? "Test configuration exists, but no matching test files were detected."
          : "No matching test files or test configuration were detected.",
      impact: "The scan detects test presence only; it does not execute tests or measure coverage.",
      recommendation: testFiles.length
        ? "Run the test suite in CI and add coverage around important behavior."
        : testConfigs.length
          ? "Add test cases that use the configured test runner."
          : "Add automated tests for important application behavior.",
      evidence: [...testFiles, ...testConfigs].slice(0, 12),
    }),
    check({
      id: "ci",
      title: "Continuous integration",
      points: ciPoints,
      possiblePoints: 15,
      detail: testWorkflows.length
        ? "GitHub Actions contains a recognized test command. Test results were not verified."
        : ciFiles.length
        ? "CI configuration detected; no direct test command was identified in supported GitHub Actions steps."
        : toolingFiles.length
          ? `${toolingFiles.length} code quality, linting, or container automation config${toolingFiles.length === 1 ? "" : "s"} detected.`
          : "No recognized CI workflow file or quality automation config was detected.",
      impact: "CI and automation run repeatable checks on changes before they are merged.",
      recommendation: ciFiles.length
        ? "Verify the workflow runs linting and tests for pull requests."
        : toolingFiles.length
          ? "Wire existing linting and container tooling into a GitHub Actions or CI workflow."
          : "Add a CI workflow to run checks automatically on changes.",
      evidence: [...new Set([...testWorkflows, ...ciFiles, ...toolingFiles])].slice(0, 8),
    }),
    check({
      id: "license",
      title: "License file",
      points: licensePoints,
      possiblePoints: 10,
      detail: licenseFiles.length
        ? "A license or notice file was found."
        : readmeHasLicense
          ? "License terms detected in the README."
          : "No license, copying, or notice file was detected.",
      impact: "Without a license file, reuse and distribution terms may be unclear.",
      recommendation: licenseFiles.length
        ? "Confirm the license matches the intended use of this repository."
        : readmeHasLicense
          ? "Consider adding a standalone LICENSE file for package manager and tooling detection."
          : "Add a license that reflects how you want this project to be used.",
      evidence: licenseFiles.slice(0, 5),
    }),
    check({
      id: "lockfile",
      title: "Dependency lockfile",
      points: !hasManifest ? 0 : lockFiles.length ? 10 : 0,
      possiblePoints: hasManifest ? 10 : 0,
      detail: !hasManifest
        ? "No supported dependency manifest was detected; this check does not apply."
        : lockFiles.length
          ? "A package manager lockfile was found."
          : "A dependency manifest exists, but no recognized lockfile was found.",
      impact: "Lockfiles help keep dependency versions consistent across installations.",
      recommendation: !hasManifest
        ? "No action suggested for this check."
        : lockFiles.length
          ? "Commit the lockfile and use frozen or locked installs in CI."
          : "Generate and commit the lockfile for the repository's package manager.",
      evidence: [...fileNodes.filter((node) => manifestNames.has(node.name.toLowerCase())).map((node) => node.path), ...lockFiles].slice(0, 8),
    }),
    check({
      id: "entry-points",
      title: "Recognized entry points",
      points: entryPointsScore,
      possiblePoints: 10,
      detail: entryPoints.length
        ? `${entryPoints.length} common application entry point${entryPoints.length === 1 ? "" : "s"} detected.`
        : entryPointsScore > 0
          ? "Standard project layout or manifest detected; application entry inferred from structure."
          : "No entry point matching the analyzer's supported patterns was detected.",
      impact: "Entry points make it easier to locate where execution or routing begins.",
      recommendation: entryPoints.length
        ? "Use the detected entry files as the starting point when tracing application flows."
        : "Confirm the project entry point or add a convention the analyzer recognizes.",
      evidence: entryPoints.slice(0, 8),
    }),
    check({
      id: "structure",
      title: "Top-level module layout",
      points: structurePoints,
      possiblePoints: topLevelFolders.length ? 5 : 0,
      detail: !topLevelFolders.length
        ? "No folders to assess; this layout check does not apply."
        : hasStandardSourceDir
          ? `Organized source structure detected with ${topLevelFolders.length} top-level director${topLevelFolders.length === 1 ? "y" : "ies"}.`
          : `${topLevelFolders.length} top-level directories detected.`,
      impact: "Separating code into a few clear areas can make larger repositories easier to navigate.",
      recommendation: !topLevelFolders.length || topLevelFolders.length >= 2 || hasStandardSourceDir
        ? "No restructuring is suggested by this basic directory check."
        : "For a larger flat repository, consider grouping files by feature or responsibility.",
      evidence: topLevelFolders.slice(0, 8).map((node) => node.path),
    }),
  ];
  const applicable = healthChecks.filter((item) => item.possiblePoints > 0);
  const possible = applicable.reduce((sum, item) => sum + item.possiblePoints, 0);
  const earned = applicable.reduce((sum, item) => sum + item.points, 0);
  const subscore = (ids: string[]) => {
    const rows = healthChecks.filter((item) => ids.includes(item.id) && item.possiblePoints > 0);
    const max = rows.reduce((sum, item) => sum + item.possiblePoints, 0);
    return max ? Math.round(rows.reduce((sum, item) => sum + item.points, 0) / max * 100) : 0;
  };
  const insights: Insights = {
    health: possible ? Math.round(earned / possible * 100) : 0,
    documentation: subscore(["documentation"]),
    maintainability: subscore(["tests", "ci", "lockfile"]),
    architecture: subscore(["entry-points", "structure"]),
  };
  return { insights, healthChecks };
}
