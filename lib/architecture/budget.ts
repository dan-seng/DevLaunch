import type { AnalysisLimits } from "./types";

export const DEFAULT_LIMITS: AnalysisLimits = {
  maxFiles: 5000, maxFileBytes: 1024 * 1024, maxTotalBytes: 32 * 1024 * 1024,
  maxReferences: 50000, maxDiagnostics: 200, maxAstNodes: 2000000,
  maxHostOperations: 1000000, maxDurationMs: 10000,
};

export class AnalysisLimitError extends Error {}

export function createBudget(overrides: Partial<AnalysisLimits>) {
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  for (const value of Object.values(limits)) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new Error("Analysis limits must be positive safe integers");
  }
  const started = performance.now();
  let operations = 0;
  return {
    limits,
    check() {
      if (performance.now() - started > limits.maxDurationMs) throw new AnalysisLimitError("Analysis time budget exceeded");
    },
    hostOperation() {
      this.check();
      if (++operations > limits.maxHostOperations) throw new AnalysisLimitError("Resolver operation limit exceeded");
    },
  };
}
export type AnalysisBudget = ReturnType<typeof createBudget>;
