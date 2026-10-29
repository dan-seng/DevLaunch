"use client";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, FolderClosed, LoaderCircle, RotateCcw, Search } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import type { ArchitectureGraph } from "@/lib/architecture/types";
import { projectGraph, type MapNode } from "@/lib/architecture/projection";
import { useArchitecture } from "@/hooks/use-architecture";
import { NodeInspector } from "./architecture/node-inspector";
const MapCanvas = dynamic(() => import("./architecture/map-canvas"), { ssr: false, loading: () => <p className="p-8 text-sm" role="status">Loading map controls…</p> });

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
      : data?.graph ? <GraphExplorer key={data.graph.inputFingerprint} graph={data.graph} open={open} />
      : <div role="status" className="flex min-h-80 flex-col items-center justify-center gap-4 rounded-xl border border-outline-variant bg-surface-container-low p-8 text-center">
        <LoaderCircle size={28} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <h2 className="font-medium">{data?.status === "queued" ? "Your map is queued" : "Building your dependency map"}</h2>
        <p className="max-w-md text-sm leading-6 text-on-surface-variant">Reading imports from the existing snapshot. Large repositories may take a little longer.</p>
      </div>}
  </section>;
}

function GraphExplorer({ graph, open }: { graph: ArchitectureGraph; open: (path: string, line?: number) => void }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "imports" | "reexports">("all");
  const [includeTypes, setIncludeTypes] = useState(true);
  const [cycle, setCycle] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const projection = useMemo(() => projectGraph(graph, { expanded, query, kind, includeTypes, cycle, page }), [graph, expanded, query, kind, includeTypes, cycle, page]);
  const select = (node: MapNode) => {
    if (node.folder) { setExpanded((previous) => new Set([...previous, node.path])); setPage(0); }
    else setSelected(node.id);
  };
  if (!graph.nodes.length) return <div className="architecture-notice">
    <h2 className="font-semibold">{graph.status === "unsupported" ? "No supported source files" : graph.status === "empty" ? "This snapshot is empty" : "No source could be mapped"}</h2>
    <p className="mt-2 text-sm">{graph.partial ? "The snapshot could not be fully analyzed. Review the findings below or try a new scan." : "Architecture Map currently supports TypeScript and JavaScript files."}</p>
    <Diagnostics graph={graph} />
  </div>;
  return <>
    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-on-surface-variant" aria-label="Map summary">
      <span>{graph.nodes.length} files</span><span>{graph.edges.length} verified connections</span><span>{graph.cycles.length} cycle groups</span>
    </div>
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
          {projection.nodes.length ? <MapCanvas nodes={projection.nodes} edges={projection.edges} selected={selected} onSelect={select} /> : <p className="flex h-80 items-center justify-center p-6 text-sm">No files match these filters. Try a different path or cycle.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant p-3 text-xs text-on-surface-variant">
            <span>{projection.nodes.length} of {projection.total} items · expand folders to explore</span>
            {projection.pages > 1 && <div className="flex items-center gap-2"><button className="architecture-button" aria-label="Previous map page" disabled={projection.page === 0} onClick={() => setPage(projection.page - 1)}><ChevronLeft size={14} /></button><span>{projection.page + 1} / {projection.pages}</span><button className="architecture-button" aria-label="Next map page" disabled={projection.page + 1 === projection.pages} onClick={() => setPage(projection.page + 1)}><ChevronRight size={14} /></button></div>}
          </div>
          {projection.hiddenEdges > 0 && <p className="px-4 pb-3 text-xs text-on-surface-variant">{projection.hiddenEdges} connections are outside this view or its display limit. Search or inspect a file to see its relationships.</p>}
          <details className="border-t border-outline-variant p-4 text-xs"><summary className="cursor-pointer">Browse visible items as a list</summary><ul className="mt-3 grid gap-2 sm:grid-cols-2">{projection.nodes.map((node) => <li key={node.id}><button className="architecture-link break-all text-left" onClick={() => select(node)}>{node.folder ? 'Expand folder: ' : 'Inspect: '}{node.path}</button></li>)}</ul></details>
        </div>
        <NodeInspector graph={graph} node={graph.nodes.find((node) => node.id === selected)} select={setSelected} open={open} />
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
