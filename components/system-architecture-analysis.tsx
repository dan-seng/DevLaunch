"use client";

import { LoaderCircle } from "lucide-react";
import { useArchitecture } from "@/hooks/use-architecture";
import type { AnalysisResult } from "@/lib/analysis-types";
import type { ArchitectureGraph } from "@/lib/architecture/types";

export function SystemArchitectureAnalysis({ analysis, openSource }: {
  analysis: AnalysisResult;
  openSource: (path: string, line?: number) => void;
}) {
  const { data, error, retry } = useArchitecture(analysis.analysisId, analysis.snapshot?.revision);

  if (!analysis.snapshot) return <Notice>Start a new scan to generate architecture diagrams from a recorded source snapshot.</Notice>;
  if (error || data?.status === "failed") return <Notice>{error || data?.error || "Automated architecture analysis failed."}<button className="architecture-link ml-2" onClick={retry}>Retry</button></Notice>;
  if (!data?.graph) return <div role="status" className="flex min-h-48 items-center justify-center gap-3 rounded-xl border border-outline-variant bg-surface-container-low p-6 text-sm text-on-surface-variant"><LoaderCircle size={18} className="animate-spin motion-reduce:animate-none" />{data?.status === "queued" ? "Architecture analysis is queued…" : "Analyzing source imports, routes, and module relationships…"}</div>;

  return <GraphSummary graph={data.graph} openSource={openSource} />;
}

function Notice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4 text-sm text-on-surface-variant">{children}</div>;
}

function GraphSummary({ graph, openSource }: { graph: ArchitectureGraph; openSource: (path: string, line?: number) => void }) {
  const groups = new Map<string, Set<string>>();
  const dirOf = (path: string) => {
    const parts = path.split("/");
    return parts.length > 1 ? parts.slice(0, Math.min(2, parts.length - 1)).join("/") : "(root)";
  };
  const nodePath = new Map(graph.nodes.map((node) => [node.id, node.path]));
  const nodeGroup = new Map<string, string>();
  for (const node of graph.nodes) {
    const dir = dirOf(node.path);
    if (!groups.has(dir)) groups.set(dir, new Set());
    groups.get(dir)!.add(node.id);
    nodeGroup.set(node.id, dir);
  }
  const modules = [...groups].map(([name, ids]) => ({ name, ids, size: ids.size }))
    .sort((a, b) => b.size - a.size || a.name.localeCompare(b.name)).slice(0, 6);
  const visible = new Set(modules.map((item) => item.name));
  const moduleLinks = new Map<string, number>();
  for (const edge of graph.edges) {
    const from = nodeGroup.get(edge.from), to = nodeGroup.get(edge.to);
    if (!from || !to || from === to || !visible.has(from) || !visible.has(to)) continue;
    const key = `${from}\0${to}`;
    moduleLinks.set(key, (moduleLinks.get(key) ?? 0) + 1);
  }
  const positions = modules.map((item, index) => ({ ...item, x: 125 + (index % 3) * 250, y: 75 + Math.floor(index / 3) * 145 }));
  const byName = new Map(positions.map((item) => [item.name, item]));
  const links = [...moduleLinks].map(([key, count]) => {
    const [from, to] = key.split("\0");
    return { from: byName.get(from)!, to: byName.get(to)!, count };
  });

  const handles = graph.callEdges.filter((edge) => edge.relation === "handles");
  const calls = graph.callEdges.filter((edge) => edge.relation === "calls");
  const routeGroups = graph.routeNodes.slice(0, 5).map((route) => {
    const fileEdge = graph.routeEdges.find((edge) => edge.from === route.id);
    const filePath = fileEdge ? nodePath.get(fileEdge.to) : undefined;
    const handlerEdges = handles.filter((edge) => edge.from === route.id);
    const handlers = handlerEdges.map((edge) => graph.handlerNodes.find((node) => node.id === edge.to)).filter((item) => item !== undefined);
    const downstream = handlers.flatMap((handler) => calls.filter((edge) => edge.from === handler.id).map((edge) => graph.handlerNodes.find((node) => node.id === edge.to))).filter((item) => item !== undefined);
    return { route, filePath, handlers, downstream };
  });
  const connected = new Map<string, number>();
  graph.edges.forEach((edge) => { connected.set(edge.from, (connected.get(edge.from) ?? 0) + 1); connected.set(edge.to, (connected.get(edge.to) ?? 0) + 1); });
  const central = [...connected].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, count]) => ({ path: nodePath.get(id), count })).filter((item): item is { path: string; count: number } => Boolean(item.path));
  const unresolved = graph.imports.filter((item) => item.status !== "external").length;

  return <div className="space-y-5">
    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-on-surface-variant"><span>{graph.statistics.analyzedFiles} source files analyzed</span><span>{graph.edges.length} verified imports</span><span>{graph.routeNodes.length} detected routes</span><span>{graph.cycles.length} dependency cycles</span><span>{unresolved} unresolved imports</span></div>

    <section className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-low">
      <div className="border-b border-outline-variant px-4 py-3"><h3 className="text-sm font-semibold text-on-surface">Module dependency diagram</h3><p className="mt-1 text-xs text-on-surface-variant">Automated grouping of analyzed source files. Arrows show verified imports from one directory to another.</p></div>
      <div className="overflow-x-auto p-3"><svg viewBox="0 0 750 300" role="img" aria-label="Source module dependency diagram built from verified imports" className="h-auto min-w-[600px] w-full">
        <defs><marker id="system-architecture-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="var(--overview-source)" /></marker></defs>
        {links.map((link) => { const dx = link.to.x - link.from.x, dy = link.to.y - link.from.y, length = Math.hypot(dx, dy) || 1; const sx = link.from.x + dx / length * 67, sy = link.from.y + dy / length * 29, ex = link.to.x - dx / length * 67, ey = link.to.y - dy / length * 29; return <g key={`${link.from.name}:${link.to.name}`}><title>{link.from.name} imports {link.to.name}: {link.count} verified edges</title><line x1={sx} y1={sy} x2={ex} y2={ey} stroke="var(--overview-source)" strokeOpacity=".7" strokeWidth={Math.min(4, 1 + link.count / 3)} markerEnd="url(#system-architecture-arrow)"/><text x={(sx + ex) / 2} y={(sy + ey) / 2 - 5} textAnchor="middle" fill="var(--on-surface-variant)" fontSize="11">{link.count}</text></g>; })}
        {positions.map((item) => <g key={item.name}><rect x={item.x - 68} y={item.y - 29} width="136" height="58" rx="9" fill="var(--surface-container-high)" stroke="var(--outline-variant)"/><text x={item.x} y={item.y - 2} textAnchor="middle" fill="var(--on-surface)" fontSize="12" fontWeight="600">{item.name.length > 18 ? `${item.name.slice(0, 16)}…` : item.name}</text><text x={item.x} y={item.y + 16} textAnchor="middle" fill="var(--on-surface-variant)" fontSize="11">{item.size} files</text></g>)}
        {!links.length && <text x="375" y="150" textAnchor="middle" fill="var(--on-surface-variant)" fontSize="13">No cross-directory imports among the largest directories</text>}
      </svg></div>
      <div className="border-t border-outline-variant px-4 py-2 text-[11px] text-on-surface-variant">Showing {modules.length} directories with the most analyzed files · edge labels are import counts</div>
    </section>

    <section className="grid gap-5 lg:grid-cols-2">
      <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4"><h3 className="text-sm font-semibold">Request and call flow</h3><p className="mb-4 mt-1 text-xs text-on-surface-variant">Routes, handlers, and function calls that the analyzer could resolve from source.</p>
        {routeGroups.length ? <div className="space-y-3">{routeGroups.map(({ route, filePath, handlers: routeHandlers, downstream }) => <div key={route.id} className="rounded-lg border border-outline-variant bg-surface-container p-3"><div className="flex flex-wrap items-center gap-2"><span className="rounded bg-overview-ai/10 px-2 py-1 text-xs font-medium text-overview-ai">{route.method || route.routeType}</span><strong className="text-xs">{route.routePath}</strong><span className="text-[10px] text-on-surface-variant">{route.framework}</span></div><div className="mt-2 flex flex-wrap items-center gap-2 text-xs"><span className="text-on-surface-variant">Route file</span>{filePath && <button className="architecture-link break-all text-left" onClick={() => openSource(filePath, graph.routeEdges.find((edge) => edge.from === route.id)?.source.startLine)}>{filePath}</button>}{routeHandlers.map((handler) => <span key={handler.id} className="contents"><span aria-hidden="true" className="text-overview-source">→</span><button className="architecture-link" onClick={() => openSource(handler.path)}>{handler.owner ? `${handler.owner}.` : ""}{handler.name}</button></span>)}{downstream.slice(0, 2).map((handler) => <span key={handler.id} className="contents"><span aria-hidden="true" className="text-overview-source">→</span><button className="architecture-link" onClick={() => openSource(handler.path)}>{handler.owner ? `${handler.owner}.` : ""}{handler.name}</button></span>)}</div></div>)}</div> : <p className="rounded-lg border border-dashed border-outline-variant p-4 text-xs text-on-surface-variant">No supported application routes were identified in this snapshot. Route detection currently covers Next.js and NestJS conventions.</p>}
      </div>
      <div className="rounded-xl border border-outline-variant bg-surface-container-low p-4"><h3 className="text-sm font-semibold">Most connected modules</h3><p className="mb-4 mt-1 text-xs text-on-surface-variant">Highest incoming plus outgoing verified import counts.</p>{central.length ? <ol className="space-y-2">{central.map((item) => <li key={item.path} className="flex items-start justify-between gap-3 border-b border-outline-variant/60 pb-2 last:border-0"><button className="architecture-link min-w-0 break-all text-left text-xs" onClick={() => openSource(item.path)}>{item.path}</button><span className="shrink-0 text-xs tabular-nums text-on-surface-variant">{item.count} links</span></li>)}</ol> : <p className="text-xs text-on-surface-variant">No verified internal imports were found.</p>}</div>
    </section>
    {graph.partial && <p className="rounded-lg border border-overview-attention/40 bg-overview-attention/10 p-3 text-xs text-on-surface-variant">This analysis is partial. Some files or imports could not be processed, so missing links should not be read as proof that modules are independent.</p>}
  </div>;
}
