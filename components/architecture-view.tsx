"use client";
import dynamic from "next/dynamic";
import { type FormEvent, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FolderClosed, GitPullRequest, LoaderCircle, RotateCcw, Search } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import type { ArchitectureGraph } from "@/lib/architecture/types";
import { projectGraph, type MapNode, type PullRequestChangeStatus } from "@/lib/architecture/projection";
import { useArchitecture } from "@/hooks/use-architecture";
import { NodeInspector } from "./architecture/node-inspector";
const MapCanvas = dynamic(() => import("./architecture/map-canvas"), { ssr: false, loading: () => <p className="p-8 text-sm" role="status">Loading map controls…</p> });

interface PullRequestComparison {
  pullRequest: { url: string; number: number; title: string; baseSha: string; headSha: string };
  baseMatchesSnapshot: boolean;
  changedFiles: { path: string; previousPath?: string; status: string; additions: number; deletions: number; changes: number }[];
  overlay: { path: string; status: Exclude<PullRequestChangeStatus, "mixed"> }[];
  impactedFiles: { path: string; distance: number; changedBy: string[]; evidence: { path: string; line: number }[] }[];
  mappedChangedFiles: number;
  summary: string;
}

export function ArchitectureView({ analysis, open }: { analysis: AnalysisResult; open: (path: string, line?: number) => void }) {
  const { data, error, retry } = useArchitecture(analysis.analysisId, analysis.snapshot?.revision);
  return <section className="architecture-view space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold">Architecture Map</h1>
        <p className="mt-2 text-sm text-on-surface-variant">Explore how files connect in {analysis.projectName}.</p>
        {analysis.snapshot && <p className="mt-2 text-xs text-on-surface-variant">Commit {analysis.snapshot.revision.slice(0, 8)} · TS / JS dependencies</p>}
      </div>
      {(data?.graph || error || data?.status === "failed") && <button className="architecture-button" onClick={retry}><RotateCcw size={14} aria-hidden="true" />Rebuild map</button>}
    </header>
    {!analysis.snapshot ? <div className="architecture-notice">This older analysis has no recorded commit. Start a new scan to explore its architecture.</div>
      : error || data?.status === "failed" ? <div role="alert" className="architecture-notice">{error || data?.error}</div>
      : data?.graph ? <GraphExplorer key={data.graph.inputFingerprint} graph={data.graph} analysisId={analysis.analysisId} revision={analysis.snapshot!.revision} open={open} />
      : <div role="status" className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-8 text-center">
        <LoaderCircle size={28} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <h2 className="font-medium">{data?.status === "queued" ? "Your map is queued" : "Building your dependency map"}</h2>
        <p className="max-w-md text-sm leading-6 text-on-surface-variant">Reading imports from the existing snapshot. Large repositories may take a little longer.</p>
      </div>}
  </section>;
}

function GraphExplorer({ graph, analysisId, revision, open }: { graph: ArchitectureGraph; analysisId: string; revision: string; open: (path: string, line?: number) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "imports" | "reexports">("all");
  const [includeTypes, setIncludeTypes] = useState(true);
  const [cycle, setCycle] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [pullRequestUrl, setPullRequestUrl] = useState("");
  const [pullRequestComparison, setPullRequestComparison] = useState<PullRequestComparison | null>(null);
  const [pullRequestError, setPullRequestError] = useState("");
  const [pullRequestLoading, setPullRequestLoading] = useState(false);
  const projection = useMemo(() => projectGraph(graph, { expanded, query, kind, includeTypes, cycle, page }), [graph, expanded, query, kind, includeTypes, cycle, page]);
  const projectedNodes = useMemo<MapNode[]>(() => {
    if (!pullRequestComparison) return projection.nodes;
    const statusByPath = new Map(pullRequestComparison.overlay.map((item) => [item.path, item.status]));
    return projection.nodes.map((node) => {
      if (!node.folder) {
        const status = statusByPath.get(node.path);
        return status ? { ...node, changeStatus: status, changedCount: 1 } : node;
      }
      const statuses = graph.nodes.filter((file) => file.path.startsWith(`${node.path}/`)).map((file) => statusByPath.get(file.path)).filter((status) => status !== undefined);
      if (!statuses.length) return node;
      const changeStatus: PullRequestChangeStatus = new Set(statuses).size === 1 ? statuses[0]! : "mixed";
      return { ...node, changeStatus, changedCount: statuses.length };
    });
  }, [graph.nodes, projection.nodes, pullRequestComparison]);
  const comparePullRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPullRequestLoading(true);
    setPullRequestError("");
    try {
      const response = await fetch(`/api/v1/analysis/${encodeURIComponent(analysisId)}/architecture/pull-request?revision=${encodeURIComponent(revision)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: pullRequestUrl.trim() }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not compare this pull request.");
      setPullRequestComparison(body as PullRequestComparison);
    } catch (error) {
      setPullRequestError(error instanceof Error ? error.message : "Could not compare this pull request.");
      setPullRequestComparison(null);
    } finally { setPullRequestLoading(false); }
  };
  const select = (node: MapNode) => {
    if (node.folder) {
      setExpanded((previous) => {
        const next = new Set(previous);
        if (node.expanded) {
          for (const path of next) if (path === node.path || path.startsWith(`${node.path}/`)) next.delete(path);
        } else next.add(node.path);
        return next;
      });
      setPage(0);
    }
    else setSelected(node.id);
  };
  if (!graph.nodes.length) return <div className="architecture-notice">
    <h2 className="font-semibold">{graph.status === "unsupported" ? "No supported source files" : graph.status === "empty" ? "This snapshot is empty" : "No source could be mapped"}</h2>
    <p className="mt-2 text-sm">{graph.partial ? "The snapshot could not be fully analyzed. Review the findings below or try a new scan." : "Architecture Map currently supports TypeScript and JavaScript files."}</p>
    <Diagnostics graph={graph} />
  </div>;
  return <>
    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-on-surface-variant" aria-label="Map summary">
      <span>{graph.nodes.length} files</span><span>{graph.edges.length} verified connections</span><span>{graph.cycles.length} cycle groups</span><span>{graph.routeNodes.length} routes</span><span>{graph.nestNodes.length} NestJS components</span>
    </div>
    <section className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={comparePullRequest}>
        <label className="min-w-64 flex-1 text-xs"><span className="mb-2 block">GitHub pull request</span><input className="architecture-input w-full" type="url" value={pullRequestUrl} onChange={(event) => setPullRequestUrl(event.target.value)} placeholder="https://github.com/owner/repo/pull/123" required /></label>
        <button className="architecture-button" type="submit" disabled={pullRequestLoading || !pullRequestUrl.trim()}><GitPullRequest size={14} aria-hidden="true" />{pullRequestLoading ? "Comparing PR…" : "Compare PR"}</button>
        {pullRequestComparison && <button className="architecture-button" type="button" onClick={() => setPullRequestComparison(null)}>Clear overlay</button>}
      </form>
      {pullRequestError && <p className="mt-3 text-sm text-error" role="alert">{pullRequestError}</p>}
      {pullRequestComparison && <div className="mt-4 space-y-4">
        <div><h2 className="font-semibold">PR #{pullRequestComparison.pullRequest.number}: {pullRequestComparison.pullRequest.title}</h2><p className="mt-1 text-xs text-on-surface-variant">Compared {pullRequestComparison.pullRequest.baseSha.slice(0, 8)} → {pullRequestComparison.pullRequest.headSha.slice(0, 8)} · <a className="architecture-link" href={pullRequestComparison.pullRequest.url} target="_blank" rel="noreferrer">Open on GitHub ↗</a></p></div>
        <p className="text-sm leading-6">{pullRequestComparison.summary}</p>
        <p className="text-xs text-on-surface-variant">Potential impact follows dependencies in the analyzed snapshot. It is not a prediction of runtime effects.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div><h3 className="mb-2 text-sm font-semibold">Changed files · {pullRequestComparison.changedFiles.length}</h3><ul className="max-h-60 space-y-2 overflow-y-auto">{pullRequestComparison.changedFiles.map((file) => {
            const mappedPath = graph.nodes.some((node) => node.path === file.path) ? file.path : file.previousPath;
            return <li key={`${file.status}:${file.path}`} className="flex items-start justify-between gap-3 text-xs"><span className="min-w-0 break-all">{mappedPath ? <button className="architecture-link text-left" onClick={() => open(mappedPath)}>{file.previousPath ? `${file.previousPath} → ` : ""}{file.path}</button> : <>{file.previousPath ? `${file.previousPath} → ` : ""}{file.path}</>} <span className="text-on-surface-variant">· {file.status}</span></span><span className="shrink-0 text-on-surface-variant">+{file.additions} −{file.deletions}</span></li>;
          })}</ul></div>
          <div><h3 className="mb-2 text-sm font-semibold">Potentially affected files · {pullRequestComparison.impactedFiles.length}</h3>{!pullRequestComparison.baseMatchesSnapshot ? <p className="text-xs text-on-surface-variant">Re-scan the PR base commit to calculate impact against the matching dependency graph.</p> : pullRequestComparison.impactedFiles.length ? <ul className="max-h-60 space-y-2 overflow-y-auto">{pullRequestComparison.impactedFiles.map((item) => <li key={item.path} className="text-xs"><button className="architecture-link break-all text-left" onClick={() => { const node = graph.nodes.find((candidate) => candidate.path === item.path); if (node) setSelected(node.id); }}>{item.path}</button><span className="ml-2 text-on-surface-variant">{item.distance === 1 ? "direct" : `${item.distance} steps`}</span><div className="mt-1 flex flex-wrap gap-x-2">{item.evidence.slice(0, 3).map((evidence) => <button key={`${evidence.path}:${evidence.line}`} className="architecture-link text-left text-[10px]" onClick={() => open(evidence.path, evidence.line)}>{evidence.path}:{evidence.line}</button>)}</div></li>)}</ul> : <p className="text-xs text-on-surface-variant">No additional dependents were found in this graph.</p>}</div>
        </div>
        <div className="flex flex-wrap gap-3 text-[10px] text-on-surface-variant" aria-label="Pull request map legend"><span>Green · added</span><span>Amber · modified</span><span>Red · removed</span><span>Blue · renamed</span><span>Purple · mixed folder changes</span></div>
      </div>}
    </section>
    {graph.routeNodes.length > 0 && <details className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
      <summary className="cursor-pointer font-medium">Application routes · {graph.routeNodes.length}</summary>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {graph.routeNodes.map((route) => {
          const evidence = graph.routeEdges.find((edge) => edge.from === route.id);
          const file = graph.nodes.find((node) => node.id === evidence?.to);
          const handlerLinks = graph.callEdges.filter((edge) => edge.from === route.id && edge.relation === "handles");
          return <li key={route.id} className="rounded-lg border border-outline-variant p-3 text-sm">
            <strong className="break-all">{route.label}</strong>
            {file && evidence && <button className="architecture-link mt-2 block break-all text-left text-xs" onClick={() => open(file.path, evidence.source.startLine)}>{file.path}:{evidence.source.startLine}</button>}
            {handlerLinks.map((edge) => {
              const handler = graph.handlerNodes.find((node) => node.id === edge.to);
              return handler && <button key={edge.id} className="architecture-link mt-2 block break-all text-left text-xs" onClick={() => open(handler.path, edge.source.startLine)}>→ {handler.owner ? `${handler.owner}.` : ""}{handler.name} · {edge.confidence}</button>;
            })}
          </li>;
        })}
      </ul>
    </details>}
    {graph.nestNodes.length > 0 && <details className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
      <summary className="cursor-pointer font-medium">NestJS components · {graph.nestNodes.length} · {graph.nestEdges.length} relationships</summary>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {graph.nestNodes.map((component) => {
          const outgoing = graph.nestEdges.filter((edge) => edge.from === component.id);
          return <li key={component.id} className="rounded-lg border border-outline-variant p-3 text-sm">
            <strong>{component.name}</strong><span className="ml-2 text-xs text-on-surface-variant">{component.componentKind}</span>
            <button className="architecture-link mt-2 block break-all text-left text-xs" onClick={() => open(component.path)}>{component.path}</button>
            {outgoing.map((edge) => {
              const target = graph.nestNodes.find((node) => node.id === edge.to);
              return target && <button key={edge.id} className="architecture-link mt-2 block break-all text-left text-xs" onClick={() => open(edge.source.path, edge.source.startLine)}>{edge.relation} {target.name} · {edge.confidence}</button>;
            })}
          </li>;
        })}
      </ul>
      <p className="mt-3 text-xs text-on-surface-variant">Module metadata links are verified from source. Constructor type links are inferred from parameter types; explicit class tokens use @Inject.</p>
    </details>}
    {graph.callEdges.some((edge) => edge.relation === "calls") && <details className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
      <summary className="cursor-pointer font-medium">Resolved call relationships · {graph.callEdges.filter((edge) => edge.relation === "calls").length}</summary>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {graph.callEdges.filter((edge) => edge.relation === "calls").map((edge) => {
          const from = graph.handlerNodes.find((node) => node.id === edge.from);
          const to = graph.handlerNodes.find((node) => node.id === edge.to);
          return from && to && <li key={edge.id} className="rounded-lg border border-outline-variant p-3 text-xs">
            <button className="architecture-link break-all text-left" onClick={() => open(edge.source.path, edge.source.startLine)}>{from.owner ? `${from.owner}.` : ""}{from.name} → {to.owner ? `${to.owner}.` : ""}{to.name}</button>
            <span className="ml-2 text-on-surface-variant">{edge.confidence}</span>
          </li>;
        })}
      </ul>
    </details>}
    {graph.partial && <div className="architecture-notice" role="status"><strong>Partial map.</strong> Some snapshot files or imports could not be included. Missing connections are not proof of independence. <a className="architecture-link" href="#architecture-findings">Review findings</a></div>}
    <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
      <div className="flex flex-wrap items-end gap-3 border-b border-outline-variant p-4">
        <label className="min-w-48 flex-1 text-xs"><span className="mb-2 block">Find a file</span><span className="relative block"><Search size={15} className="absolute left-3 top-3" aria-hidden="true" /><input className="architecture-input w-full pl-9" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search paths…" /></span></label>
        <label className="text-xs"><span className="mb-2 block">Connections</span><select className="architecture-input" value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="all">All kinds</option><option value="imports">Imports</option><option value="reexports">Reexports</option></select></label>
        <label className="text-xs"><span className="mb-2 block">Cycles</span><select className="architecture-input max-w-60" value={cycle ?? "all"} onChange={(event) => { setCycle(event.target.value === "all" ? null : Number(event.target.value)); setPage(0); }}><option value="all">All files</option>{graph.cycles.map((item, index) => <option key={index} value={index}>Cycle {index + 1} · {item.nodeIds.length} files{item.includesTypeOnly ? ' · includes types' : ''}</option>)}</select></label>
        <label className="flex h-10 items-center gap-2 text-xs"><input type="checkbox" checked={includeTypes} onChange={(event) => setIncludeTypes(event.target.checked)} />Type-only</label>
        <button className="architecture-button" disabled={!expanded.size} onClick={() => { setExpanded(new Set()); setPage(0); }}><FolderClosed size={14} aria-hidden="true" />Collapse folders</button>
      </div>
      <div className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {projectedNodes.length ? <MapCanvas nodes={projectedNodes} edges={projection.edges} selected={selected} onSelect={select} /> : <p className="flex h-80 items-center justify-center p-6 text-sm">No files match these filters. Try a different path or cycle.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant p-3 text-xs text-on-surface-variant">
            <span>{projection.nodes.length} visible items · folders stay connected while expanded</span>
            {projection.pages > 1 && <div className="flex items-center gap-2"><button className="architecture-button" aria-label="Previous map page" disabled={projection.page === 0} onClick={() => setPage(projection.page - 1)}><ChevronLeft size={14} /></button><span>{projection.page + 1} / {projection.pages}</span><button className="architecture-button" aria-label="Next map page" disabled={projection.page + 1 === projection.pages} onClick={() => setPage(projection.page + 1)}><ChevronRight size={14} /></button></div>}
          </div>
          {projection.hiddenEdges > 0 && <p className="px-4 pb-3 text-xs text-on-surface-variant">{projection.hiddenEdges} connections are outside this view or its display limit. Search or inspect a file to see its relationships.</p>}
          <details className="border-t border-outline-variant p-4 text-xs"><summary className="cursor-pointer">Browse visible items as a list</summary><ul className="mt-3 grid gap-2 sm:grid-cols-2">{projection.nodes.map((node) => <li key={node.id}><button className="architecture-link break-all text-left" onClick={() => select(node)}>{node.folder ? `${node.expanded ? "Collapse" : "Expand"} folder: ` : "Inspect: "}{node.path}</button></li>)}</ul></details>
        </div>
        <NodeInspector graph={graph} node={graph.nodes.find((node) => node.id === selected)} select={setSelected} open={open} analysisId={analysisId} revision={revision} />
      </div>
    </div>
    <Diagnostics graph={graph} />
  </>;
}
function Diagnostics({ graph }: { graph: ArchitectureGraph }) {
  const unresolved = graph.imports.filter((entry) => entry.status !== "external");
  return <details id="architecture-findings" className="rounded-lg border border-outline-variant p-4 text-sm">
    <summary className="cursor-pointer font-medium">Analysis findings · {graph.warnings.length + graph.diagnostics.length + unresolved.length}</summary>
    <div className="mt-4 space-y-3 text-xs leading-5">
      {graph.warnings.map((warning, index) => <p key={index}>{warning}</p>)}
      {graph.diagnostics.slice(0, 50).map((item, index) => <p key={index} className="break-words"><strong>{item.path || item.code}</strong> — {item.message}</p>)}
      {unresolved.slice(0, 50).map((item, index) => <p key={`import-${index}`} className="break-words"><strong>{item.source.path}:{item.source.startLine}</strong> · {item.specifier || 'Computed import'} — {item.reason}</p>)}
      {(unresolved.length > 50 || graph.diagnostics.length > 50) && <p>Showing the first 50 findings of each kind. Inspect individual files for their import details.</p>}
      {!graph.warnings.length && !graph.diagnostics.length && !unresolved.length && <p>No unresolved imports or parser findings in this snapshot.</p>}
    </div>
  </details>;
}
