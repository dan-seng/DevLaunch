"use client";

import { Activity, ArrowRight, Check, CircleAlert, FileCheck2, GitBranch, LoaderCircle } from "lucide-react";
import { GlassPanel } from "./glass-panel";
import type { AnalysisResult, RepositoryHealthCheck } from "@/lib/analysis-types";
import type { DashboardView } from "@/data/types";
import { useArchitecture } from "@/hooks/use-architecture";
import { computeRepositoryHealth } from "@/lib/repository-health";

export function InsightsView({ analysisResult, openSource, setActiveView }: {
  analysisResult: AnalysisResult;
  openSource: (path: string, line?: number) => void;
  setActiveView: (view: DashboardView) => void;
}) {
  const { insights, statistics, snapshot, analysisId } = analysisResult;
  const healthResult = analysisResult.healthChecks
    ? { insights, healthChecks: analysisResult.healthChecks }
    : computeRepositoryHealth(analysisResult.structure, analysisResult.repositoryReadmeExcerpt ?? "", analysisResult.entryPoints);
  const healthChecks = healthResult.healthChecks;
  const architecture = useArchitecture(analysisId, snapshot?.revision);
  const graph = architecture.data?.graph;
  const possiblePoints = healthChecks.filter((check) => check.possiblePoints > 0).reduce((total, check) => total + check.possiblePoints, 0);
  const earnedPoints = healthChecks.reduce((total, check) => total + check.points, 0);
  const checksWithFindings = healthChecks.filter((check) => check.status === "needs-attention" || check.status === "partial");
  const unresolved = graph?.imports.filter((item) => item.status === "unresolved") ?? [];
  const unsupported = graph?.imports.filter((item) => item.status === "unsupported") ?? [];
  const health = possiblePoints ? Math.round(earnedPoints / possiblePoints * 100) : healthResult.insights.health;
  const circumference = 2 * Math.PI * 58;
  const offset = circumference - (Math.max(0, Math.min(100, health)) / 100) * circumference;
  const statusText = (check: RepositoryHealthCheck) => analysisResult.scoring?.complete === false && check.status !== "pass" ? "Unknown" : check.status === "pass" ? "Found" : check.status === "partial" ? "Partial" : check.status === "not-applicable" ? "Not applicable" : "Missing";
  const statusTone = (check: RepositoryHealthCheck) => check.status === "pass" ? "text-overview-source bg-overview-source/10" : check.status === "partial" ? "text-overview-attention bg-overview-attention/10" : check.status === "not-applicable" ? "text-on-surface-variant bg-surface-container-high" : "text-overview-attention bg-overview-attention/10";

  return <div className="space-y-6">
    <header className="border-b border-outline-variant pb-5">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-overview-ai">Repository health checks</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-on-surface sm:text-4xl">Overall health</h1>
      <p className="mt-2 text-sm text-on-surface-variant">{analysisResult.scoring
        ? `Rules v${analysisResult.scoring.version} · Commit ${analysisResult.scoring.revision.slice(0, 8)} · ${analysisResult.scoring.complete ? "Complete snapshot" : "Incomplete snapshot: provisional score, excluded from ranking"}`
        : "Legacy scan: commit and scoring rules unverified. Rescan to qualify for ranking."}</p>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-on-surface-variant">Evidence-based checks for {analysisResult.repository?.fullName || analysisResult.projectName}. The score reflects repository signals found in this snapshot; it does not run tests, measure coverage, inspect runtime behavior, or scan for vulnerabilities.</p>
    </header>

    <section className="grid gap-5 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.6fr)]">
      <GlassPanel className="flex flex-col justify-between border border-outline-variant p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium uppercase tracking-wide text-on-surface-variant">Health score</p><h2 className="mt-1 text-lg font-semibold text-on-surface">{checksWithFindings.length ? `${checksWithFindings.length} checks need attention` : "Repository signals"}</h2></div><Activity size={19} className="text-overview-ai" /></div>
        <div className="flex items-center justify-center py-5"><div role="img" aria-label={`Repository health score ${health} out of 100`} className="relative flex size-36 items-center justify-center"><svg viewBox="0 0 140 140" className="size-full -rotate-90"><circle cx="70" cy="70" r="58" fill="none" stroke="var(--outline-variant)" strokeWidth="9"/><circle cx="70" cy="70" r="58" fill="none" stroke="var(--overview-source)" strokeWidth="9" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset}/></svg><div className="absolute text-center"><span className="block text-5xl font-semibold tabular-nums text-on-surface">{health}</span><span className="text-xs text-on-surface-variant">out of 100</span></div></div></div>
        <div className="border-t border-outline-variant pt-3 text-xs leading-relaxed text-on-surface-variant">{possiblePoints ? `${earnedPoints} of ${possiblePoints} applicable evidence points` : "No applicable checks were available."} Score is normalized across checks that apply to this repository. Dependency and cycle findings are shown separately because their analyzer runs on demand.</div>
      </GlassPanel>

      <GlassPanel className="border border-outline-variant p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2"><div><h2 className="text-lg font-semibold text-on-surface">Check results</h2><p className="mt-1 text-xs text-on-surface-variant">Each result shows its repository evidence and why it matters.</p></div><span className="rounded-full border border-outline-variant px-2.5 py-1 text-[10px] text-on-surface-variant">Static scan · no code execution</span></div>
        {healthChecks.length ? <ul className="divide-y divide-outline-variant/70">{healthChecks.map((check) => <li key={check.id} className="py-3"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-medium ${statusTone(check)}`}>{statusText(check)}</span><h3 className="text-sm font-medium text-on-surface">{check.title}</h3></div><span className="shrink-0 text-xs font-semibold tabular-nums text-on-surface">{check.possiblePoints ? `${check.points}/${check.possiblePoints} pts` : "—"}</span></div><p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{check.detail} {check.impact}</p><p className="mt-1 text-xs leading-relaxed text-on-surface-variant"><span className="font-medium text-on-surface">Next step:</span> {check.recommendation}</p>{check.evidence.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{check.evidence.map((path) => <button key={path} onClick={() => openSource(path)} className="max-w-full truncate rounded border border-outline-variant bg-surface-container-low px-2 py-1 text-left font-mono text-[10px] text-overview-source hover:underline">{path}</button>)}</div>}</li>)}</ul> : <p className="rounded-lg border border-outline-variant bg-surface-container-low p-4 text-sm text-on-surface-variant">This saved scan predates evidence-based health checks. Run a new scan to calculate results from repository files.</p>}
      </GlassPanel>
    </section>

    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
      <GlassPanel className="border border-outline-variant p-5 sm:p-6">
          <div className="mb-3 flex items-center gap-2"><GitBranch size={18} className="text-overview-ai"/><div><h2 className="text-base font-semibold text-on-surface">Internal import analysis</h2><p className="text-xs text-on-surface-variant">Additional graph diagnostics, reported separately from the weighted score</p></div></div>
        {!snapshot ? <p className="text-sm leading-relaxed text-on-surface-variant">This older scan has no recorded source snapshot; rescan to check resolved imports and cycles.</p> : architecture.error || architecture.data?.status === "failed" ? <div><p role="alert" className="text-sm text-on-surface-variant">{architecture.error || architecture.data?.error || "The import graph could not be analyzed."}</p><button className="architecture-button mt-3" onClick={architecture.retry}>Retry graph analysis <ArrowRight size={14}/></button></div> : !graph ? <p role="status" className="flex items-center gap-2 text-sm text-on-surface-variant"><LoaderCircle size={15} className="animate-spin"/>{architecture.data?.status === "queued" ? "Dependency analysis is queued…" : "Resolving imports and checking for cycles…"}</p> : <>
          {graph.status === "unsupported" ? <p className="text-sm leading-relaxed text-on-surface-variant">No TypeScript or JavaScript source files could be analyzed. Import and cycle diagnostics are unavailable for this repository.</p> : <><div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[{ label: "Verified imports", value: graph.edges.length }, { label: "Unresolved", value: unresolved.length }, { label: "Unsupported", value: unsupported.length }, { label: "Cycles", value: graph.cycles.length }].map((metric) => <div key={metric.label} className="rounded-lg border border-outline-variant bg-surface-container-low p-3"><p className="text-xl font-semibold tabular-nums text-on-surface">{metric.value}</p><p className="mt-1 text-[11px] text-on-surface-variant">{metric.label}</p></div>)}</div>
          {graph.partial && <p className="mb-3 rounded-md border border-overview-attention/30 bg-overview-attention/5 p-2.5 text-xs leading-relaxed text-on-surface-variant">This graph is partial. Missing imports are not proof that files are independent; these diagnostics are not included in the overall score.</p>}
          {!graph.partial && unresolved.length === 0 && unsupported.length === 0 ? <p className="flex items-start gap-2 text-xs leading-relaxed text-on-surface-variant"><Check size={15} className="mt-0.5 shrink-0 text-overview-source"/>No unresolved or unsupported internal imports were reported for the analyzed TypeScript and JavaScript files.</p> : <div className="space-y-3">{unresolved.length > 0 && <div><h3 className="mb-1 text-xs font-semibold text-on-surface">Unresolved imports · {unresolved.length}</h3><ul className="space-y-1.5">{unresolved.slice(0, 8).map((item, index) => <li key={`${item.source.path}:${item.source.startLine}:${index}`} className="text-xs"><button onClick={() => openSource(item.source.path, item.source.startLine)} className="architecture-link break-all text-left">{item.source.path}:{item.source.startLine}</button><p className="mt-0.5 text-on-surface-variant">{item.specifier || "Computed import"} — {item.reason}. Check the import path, alias configuration, and file extension.</p></li>)}</ul></div>}{unsupported.length > 0 && <p className="text-xs leading-relaxed text-on-surface-variant">{unsupported.length} imports use syntax or resolution patterns the analyzer cannot verify; inspect those paths before treating them as errors.</p>}</div>}
          {graph.cycles.length > 0 && <div className="mt-4 border-t border-outline-variant pt-3"><h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-on-surface"><CircleAlert size={14} className="text-overview-attention"/>Dependency cycles · {graph.cycles.length}</h3><ul className="space-y-1">{graph.cycles.slice(0, 5).map((cycle, index) => <li key={index} className="text-xs text-on-surface-variant">{cycle.nodeIds.slice(0, 4).map((id) => graph.nodes.find((node) => node.id === id)?.path).filter(Boolean).join(" → ")}{cycle.nodeIds.length > 4 ? ` → +${cycle.nodeIds.length - 4} files` : ""}{cycle.includesTypeOnly ? " · includes type-only imports" : ""}</li>)}</ul></div>}
          <button className="architecture-button mt-4" onClick={() => setActiveView("Architecture Map")}>Explore full dependency map <ArrowRight size={14}/></button>
          </>}
        </>}
      </GlassPanel>

      <GlassPanel className="border border-outline-variant p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2"><FileCheck2 size={18} className="text-overview-source"/><div><h2 className="text-base font-semibold text-on-surface">Scan scope</h2><p className="text-xs text-on-surface-variant">What this assessment can and cannot establish</p></div></div>
        <ul className="space-y-2.5 text-xs leading-relaxed text-on-surface-variant"><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-overview-source"/>Checks file presence, README headings, known test and CI conventions, lockfiles, licenses, and common entry points.</li><li className="flex gap-2"><Check size={14} className="mt-0.5 shrink-0 text-overview-source"/>Import findings cover supported TypeScript and JavaScript syntax in this snapshot.</li><li className="flex gap-2"><CircleAlert size={14} className="mt-0.5 shrink-0 text-overview-attention"/>Does not execute tests, measure coverage, check dependency advisories, or prove runtime correctness.</li>{snapshot?.partial && <li className="flex gap-2"><CircleAlert size={14} className="mt-0.5 shrink-0 text-overview-attention"/>The saved repository snapshot is partial; files outside it may change these results.</li>}</ul>
        <div className="mt-4 grid grid-cols-3 gap-2 border-t border-outline-variant pt-4">{[{ label: "Files", value: statistics.files }, { label: "Lines", value: statistics.linesOfCode }, { label: "Packages", value: analysisResult.dependencies.length }].map((metric) => <div key={metric.label}><p className="text-lg font-semibold tabular-nums text-on-surface">{metric.value.toLocaleString()}</p><p className="text-[11px] text-on-surface-variant">{metric.label}</p></div>)}</div>
      </GlassPanel>
    </section>
  </div>;
}
