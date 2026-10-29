"use client";
import { ArrowUpRight, FileCode2 } from "lucide-react";
import type { ArchitectureGraph, ArchitectureNode, SourceLocation } from "@/lib/architecture/types";

export function NodeInspector({ graph, node, select, open }: {
  graph: ArchitectureGraph; node: ArchitectureNode | undefined;
  select: (id: string) => void; open: (path: string, line?: number) => void;
}) {
  if (!node) return <aside className="border-t border-outline-variant p-5 xl:border-l xl:border-t-0">
    <FileCode2 size={22} className="mb-4 text-on-surface-variant" aria-hidden="true" />
    <h3 className="font-semibold">Inspect a file</h3>
    <p className="mt-2 text-sm leading-6 text-on-surface-variant">Expand a folder, then select a file to see what it imports and which files depend on it.</p>
    <p className="mt-5 text-xs leading-5 text-on-surface-variant">Arrows point from a file to its dependency. Dashed connections are type-only imports. These are source relationships, not runtime calls.</p>
  </aside>;
  const outgoing = graph.edges.filter((edge) => edge.from === node.id);
  const incoming = graph.edges.filter((edge) => edge.to === node.id);
  const findings = graph.imports.filter((entry) => entry.from === node.id);
  const source = (location: SourceLocation) => <button className="architecture-link mt-1 text-left text-xs" onClick={() => open(location.path, location.startLine)}>{location.path}:{location.startLine} ↗</button>;
  return <aside className="max-h-[660px] overflow-y-auto border-t border-outline-variant p-5 xl:border-l xl:border-t-0" aria-label="File dependencies">
    <h3 className="break-all text-sm font-semibold">{node.path}</h3>
    <button className="architecture-button my-4 w-full justify-center" onClick={() => open(node.path)}>Open in Explorer <ArrowUpRight size={15} aria-hidden="true" /></button>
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
    {!!findings.length && <section><h4 className="mb-3 text-sm font-semibold">Other imports · {findings.length}</h4>
      <ul className="space-y-3">{findings.slice(0, 100).map((entry, index) => <li key={index} className="break-all text-xs">
        <p>{entry.specifier ?? 'Computed import'} · {entry.status}</p><p className="mt-1 text-on-surface-variant">{entry.reason}</p>{source(entry.source)}
      </li>)}</ul>
    </section>}
  </aside>;
}
