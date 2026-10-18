import type { ArchitectureGraph } from "./types";

export type PullRequestChangeStatus = "added" | "modified" | "removed" | "renamed" | "changed" | "mixed";
export interface MapNode { id: string; path: string; folder: boolean; count: number; changeStatus?: PullRequestChangeStatus; changedCount?: number }
export interface MapEdge { id: string; source: string; target: string; kind: "imports" | "reexports"; typeOnly: boolean; count: number }
export function projectGraph(graph: ArchitectureGraph, options: {
  expanded: Set<string>; query: string; kind: "all" | "imports" | "reexports";
  includeTypes: boolean; cycle: number | null; page: number;
}) {
  const cycle = options.cycle === null ? null : new Set(graph.cycles[options.cycle]?.nodeIds ?? []);
  const query = options.query.trim().toLowerCase();
  const grouped = new Map<string, MapNode>();
  const owner = new Map<string, string>();
  for (const node of graph.nodes) {
    if ((cycle && !cycle.has(node.id)) || (query && !node.path.toLowerCase().includes(query))) continue;
    let folder: string | undefined;
    if (!query) {
      const parts = node.path.split("/");
      for (let depth = 1; depth < parts.length; depth++) {
        const candidate = parts.slice(0, depth).join("/");
        if (!options.expanded.has(candidate)) { folder = candidate; break; }
      }
    }
    const id = folder ? `folder:${folder}` : node.id;
    owner.set(node.id, id);
    const previous = grouped.get(id);
    if (previous) previous.count++;
    else grouped.set(id, { id, path: folder ?? node.path, folder: !!folder, count: 1 });
  }
  const all = [...grouped.values()].sort((a, b) => Number(b.folder) - Number(a.folder) || a.path.localeCompare(b.path));
  const pages = Math.max(1, Math.ceil(all.length / 60));
  const page = Math.max(0, Math.min(options.page, pages - 1));
  const nodes = all.slice(page * 60, (page + 1) * 60);
  const visible = new Set(nodes.map((node) => node.id));
  const edges = new Map<string, MapEdge>();
  let hiddenEdges = 0;
  for (const edge of graph.edges) {
    if ((!options.includeTypes && edge.typeOnly) || (options.kind !== "all" && edge.kind !== options.kind)) continue;
    const source = owner.get(edge.from), target = owner.get(edge.to);
    if (!source || !target) continue;
    if (!visible.has(source) || !visible.has(target)) { hiddenEdges++; continue; }
    if (source === target && source.startsWith("folder:")) continue;
    const id = `${source}|${target}|${edge.kind}|${edge.typeOnly}`;
    const previous = edges.get(id);
    if (previous) previous.count++;
    else if (edges.size < 180) edges.set(id, { id, source, target, kind: edge.kind, typeOnly: edge.typeOnly, count: 1 });
    else hiddenEdges++;
  }
  return { nodes, edges: [...edges.values()], page, pages, total: all.length, hiddenEdges };
}
