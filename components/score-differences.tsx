import type { AnalysisResult, RepositoryHealthCheck } from "@/lib/analysis-types";

function Evidence({ check }: { check?: RepositoryHealthCheck }) {
  if (!check) return <p>No recorded check</p>;
  return <div className="min-w-0">
    <strong>{check.possiblePoints ? `${check.points}/${check.possiblePoints} pts` : "Not applicable"}</strong>
    <p className="mt-1 text-[#9CB0C4]">{check.detail}</p>
    <p className="mt-1 break-all font-mono text-xs text-[#9CB0C4]">{check.evidence.join(", ")}</p>
  </div>;
}

export function ScoreDifferences({ results: [a, b] }: { results: [AnalysisResult, AnalysisResult] }) {
  const comparable = a.scoring?.complete && b.scoring?.complete && a.scoring.version === b.scoring.version
    && a.healthChecks?.length && b.healthChecks?.length;
  const checks = (result: AnalysisResult) => new Map(result.healthChecks?.map(check => [check.id, check]));
  const left = checks(a), right = checks(b);
  const differences = [...new Set([...left.keys(), ...right.keys()])].filter(id =>
    left.get(id)?.points !== right.get(id)?.points || left.get(id)?.possiblePoints !== right.get(id)?.possiblePoints);
  return <section className="border-b border-[#293747] p-4 text-sm sm:p-5">
    <h2 className="font-bold">What explains the scores?</h2>
    {!comparable ? <p className="mt-2 text-[#9CB0C4]">Rescan both repositories with the same rules and complete snapshots for a verified breakdown.</p>
      : differences.length ? <><p className="mt-1 text-[#9CB0C4]">Each score is earned points divided by applicable points. These checks differ.</p>
        {differences.map(id => <div key={id} className="mt-3 border-t border-[#293747] pt-3">
          <h3 className="mb-2 font-semibold">{(left.get(id) ?? right.get(id))?.title}</h3>
          <div className="grid grid-cols-2 gap-4">{[a,b].map((repo,i) => <div key={i} className="min-w-0"><p className="mb-1 break-all text-xs text-[#1FD073]">{repo.repository?.fullName ?? repo.projectName}</p><Evidence check={(i ? right : left).get(id)} /></div>)}</div>
        </div>)}</> : <p className="mt-2 text-[#9CB0C4]">Both repositories earned the same points on every applicable check.</p>}
  </section>;
}
