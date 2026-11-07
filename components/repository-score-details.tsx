import type { AnalysisResult } from "@/lib/analysis-types";
import { computeRepositoryHealth } from "@/lib/repository-health";

export function RepositoryScoreDetails({ analysis }: { analysis: AnalysisResult }) {
  const checks = analysis.healthChecks ?? computeRepositoryHealth(analysis.structure, analysis.repositoryReadmeExcerpt ?? "", analysis.entryPoints).healthChecks;
  const earned = checks.reduce((sum, check) => sum + check.points, 0);
  const possible = checks.reduce((sum, check) => sum + check.possiblePoints, 0);
  return <details className="mt-5 border-t border-outline-variant pt-4">
    <summary className="cursor-pointer text-sm font-medium text-on-surface">Score breakdown · {earned}/{possible} applicable points</summary>
    <dl className="mt-3 grid gap-x-8 gap-y-2 text-xs sm:grid-cols-2">
      {checks.map((check) => <div key={check.id} className="flex justify-between gap-3"><dt className="text-on-surface-variant">{check.title}</dt><dd className="shrink-0 tabular-nums">{check.possiblePoints ? `${check.points}/${check.possiblePoints}` : "Not applicable"}</dd></div>)}
    </dl>
    <p className="mt-3 text-xs leading-5 text-on-surface-variant">Earned points divided by applicable points, rounded to 100. Tests and configuration are detected, not executed or validated. This is not a security audit or production-readiness rating.</p>
  </details>;
}
