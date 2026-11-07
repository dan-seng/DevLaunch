"use client";
import { ArrowUpRight, FileCode2 } from "lucide-react";
import { Sparkles } from "lucide-react";
import { useState } from "react";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { findPotentialImpact } from "@devlaunch/architecture-core/impact";
import type { ArchitectureGraph, ArchitectureNode, SourceLocation } from "@devlaunch/architecture-core";
import { MarkdownRenderer } from "../markdown-renderer";

export function NodeInspector({ graph, node, select, open, analysisId, revision }: {
  graph: ArchitectureGraph; node: ArchitectureNode | undefined; analysisId: string; revision: string;
  select: (id: string) => void; open: (path: string, line?: number) => void;
}) {
  const [loadingPath, setLoadingPath] = useState<string | null>(null);
  const explanationKey = node ? `devlaunch:file-explanation:${analysisId}:${revision}:${encodeURIComponent(node.path)}` : `devlaunch:file-explanation:${analysisId}:${revision}:none`;
  const [explanation, setExplanation] = useLocalStorage<{ path: string; answer: string; citations: { id: string; path: string; startLine: number; endLine: number }[] } | null>(explanationKey, null);
  const [explanationError, setExplanationError] = useState<{ path: string; message: string } | null>(null);
  const explain = async (path: string) => {
    setLoadingPath(path);
    setExplanationError(null);
    try {
      const apiKey = localStorage.getItem("devlaunch-gemini-key");
      const response = await fetch(`/api/v1/analysis/${encodeURIComponent(analysisId)}/architecture/explain?revision=${encodeURIComponent(revision)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { "x-api-key": apiKey } : {}) },
        body: JSON.stringify({ path }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Could not explain this file.");
      const result = { path, answer: body.answer, citations: body.citations };
      setExplanation(result);
      setExplanation(result);
    } catch (error) {
      setExplanationError({ path, message: error instanceof Error ? error.message : "Could not explain this file." });
    } finally {
      setLoadingPath(null);
    }
  };
  if (!node) return <aside className="border-t border-outline-variant p-5 xl:border-l xl:border-t-0">
    <FileCode2 size={22} className="mb-4 text-on-surface-variant" aria-hidden="true" />
    <h3 className="font-semibold">Inspect a file</h3>
    <p className="mt-2 text-sm leading-6 text-on-surface-variant">Expand a folder, then select a file to see what it imports and which files depend on it.</p>
    <p className="mt-5 text-xs leading-5 text-on-surface-variant">Arrows point from a file to its dependency. Dashed connections are type-only imports. These are source relationships, not runtime calls.</p>
  </aside>;
  const outgoing = graph.edges.filter((edge) => edge.from === node.id);
  const incoming = graph.edges.filter((edge) => edge.to === node.id);
  const findings = graph.imports.filter((entry) => entry.from === node.id);
  const impact = findPotentialImpact(graph.nodes, graph.edges, node.id);
  const impactNode = (id: string) => graph.nodes.find((item) => item.id === id);
  const edgeById = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const source = (location: SourceLocation) => <button className="architecture-link mt-1 text-left text-xs" onClick={() => open(location.path, location.startLine)}>{location.path}:{location.startLine} ↗</button>;
  return <aside className="max-h-[660px] overflow-y-auto border-t border-outline-variant p-5 xl:border-l xl:border-t-0" aria-label="File dependencies">
    <h3 className="break-all text-sm font-semibold">{node.path}</h3>
    <button className="architecture-button my-4 w-full justify-center" onClick={() => open(node.path)}>Open in Explorer <ArrowUpRight size={15} aria-hidden="true" /></button>
    <section className="mb-6 rounded-lg border border-outline-variant p-3">
      <button className="architecture-button w-full justify-center" disabled={loadingPath === node.path} onClick={() => void explain(node.path)}><Sparkles size={14} aria-hidden="true" />{loadingPath === node.path ? "Generating grounded explanation…" : explanation?.path === node.path ? "Refresh explanation" : "Explain this file"}</button>
      {explanationError?.path === node.path && <p role="alert" className="mt-3 text-xs text-error">{explanationError.message}</p>}
      {explanation?.path === node.path && <div className="mt-3">
        <MarkdownRenderer text={explanation.answer} />
        <h4 className="mt-4 text-xs font-semibold">Source evidence</h4>
        <ul className="mt-2 space-y-1">{explanation.citations.map((citation) => <li key={citation.id}><button className="architecture-link break-all text-left text-xs" onClick={() => open(citation.path, citation.startLine)}>[{citation.id}] {citation.path}:{citation.startLine}-{citation.endLine} ↗</button></li>)}</ul>
      </div>}
    </section>
    {([['Imports', outgoing, 'to'], ['Imported by', incoming, 'from']] as const).map(([title, edges, direction]) => <section key={title} className="mb-6">
      <h4 className="mb-2 text-sm font-semibold">{title} <span className="text-on-surface-variant">{edges.length}</span></h4>
      {edges.length === 0 ? <p className="text-xs text-on-surface-variant">None in this snapshot.</p> : <ul className="space-y-3">
        {edges.slice(0, 100).map((edge) => <li key={edge.id} className="break-all border-b border-outline-variant pb-3 text-xs">
          <button className="architecture-link text-left" onClick={() => select(edge[direction])}>{graph.nodes.find((item) => item.id === edge[direction])?.path}</button>
          <p className="mt-1 text-on-surface-variant">{edge.kind === 'reexports' ? 'Reexport' : 'Import'}{edge.typeOnly ? ' · type only' : ''}</p>
          {source(edge.source)}
        </li>)}
        {edges.length > 100 && <li className="text-xs text-on-surface-variant">Showing the first 100 relationships.</li>}
      </ul>}
    </section>)}
    <details className="mb-6 rounded-lg border border-outline-variant p-3" open={impact.items.length > 0}>
      <summary className="cursor-pointer text-sm font-semibold">Potential change impact · {impact.items.length}{impact.truncated ? '+' : ''}</summary>
      <p className="mt-2 text-xs leading-5 text-on-surface-variant">These files depend on this file directly or through other imports, so they may be affected by a change. This is potential impact, not a prediction. {graph.partial && 'The snapshot is partial, so some dependents may be missing.'}</p>
      {impact.items.length === 0 ? <p className="mt-3 text-xs text-on-surface-variant">No dependent files found in this snapshot.</p> : <ul className="mt-3 space-y-4">
        {impact.items.slice(0, 100).map((item) => {
          const affected = impactNode(item.nodeId);
          if (!affected) return null;
          return <li key={item.nodeId} className="border-b border-outline-variant pb-3 text-xs">
            <button className="architecture-link break-all text-left font-medium" onClick={() => select(item.nodeId)}>{affected.path}</button>
            <p className="mt-1 text-on-surface-variant">{item.depth === 1 ? 'Direct dependent' : `${item.depth} import steps away`}</p>
            <ul className="mt-2 space-y-1">{item.edgeIds.map((edgeId) => {
              const edge = edgeById.get(edgeId);
              return edge && <li key={edgeId}><button className="architecture-link break-all text-left" onClick={() => open(edge.source.path, edge.source.startLine)}>{edge.source.path}:{edge.source.startLine} · {edge.typeOnly ? 'type import' : edge.kind === 'reexports' ? 'reexport' : 'import'} ↗</button></li>;
            })}</ul>
          </li>;
        })}
        {(impact.items.length > 100 || impact.truncated) && <li className="text-xs text-on-surface-variant">Showing the first 100 dependents. The analysis limit may also truncate this list.</li>}
      </ul>}
    </details>
    {!!findings.length && <section><h4 className="mb-3 text-sm font-semibold">Other imports · {findings.length}</h4>
      <ul className="space-y-3">{findings.slice(0, 100).map((entry, index) => <li key={index} className="break-all text-xs">
        <p>{entry.specifier ?? 'Computed import'} · {entry.status}</p><p className="mt-1 text-on-surface-variant">{entry.reason}</p>{source(entry.source)}
      </li>)}</ul>
    </section>}
  </aside>;
}
