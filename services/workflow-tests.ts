import { parse } from "yaml";

const testCommand = /^(?:(?:npm|yarn|pnpm|bun) (?:run )?test|npx (?:vitest|jest|playwright test)|node --test|pytest|python3? -m pytest|go test|cargo test|dotnet test)(?:\s|$)/;

// Inspect explicit GitHub Actions steps only. Never execute repository code.
export function isWorkflowPath(path: string) {
  return /^\.github\/workflows\/[^/]+\.ya?ml$/i.test(path);
}

export function testWorkflowPaths(files: { path: string; content: string | null }[]): string[] {
  return files.filter(({ path, content }) => {
    if (!isWorkflowPath(path) || !content || content.length > 128_000) return false;
    try {
      const workflow = parse(content, { maxAliasCount: 0 });
      return Object.values(workflow?.jobs ?? {}).some((job) => {
        if (!job || typeof job !== "object" || !("steps" in job) || !Array.isArray(job.steps)) return false;
        return job.steps.some(step => typeof step?.run === "string" && testCommand.test(step.run.trim()));
      });
    } catch {
      return false;
    }
  }).map(file => file.path).sort();
}
