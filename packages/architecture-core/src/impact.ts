import type { ArchitectureEdge, ArchitectureNode } from "./types";

export interface PotentialImpactItem {
  nodeId: string;
  depth: number;
  edgeIds: string[];
}

export function findPotentialImpact(
  nodes: ArchitectureNode[], edges: ArchitectureEdge[], targetId: string, limit = 5000,
): { items: PotentialImpactItem[]; truncated: boolean } {
  const byTarget = new Map<string, ArchitectureEdge[]>();
  for (const edge of edges) {
    const related = byTarget.get(edge.to) ?? [];
    related.push(edge);
    byTarget.set(edge.to, related);
  }
  for (const related of byTarget.values()) related.sort((a, b) => a.source.path.localeCompare(b.source.path) || a.source.startLine - b.source.startLine || a.id.localeCompare(b.id));
  const known = new Set(nodes.map((node) => node.id));
  const visited = new Set([targetId]);
  const queue: PotentialImpactItem[] = [{ nodeId: targetId, depth: 0, edgeIds: [] }];
  const items: PotentialImpactItem[] = [];
  let cursor = 0;
  while (cursor < queue.length) {
    const current = queue[cursor++];
    for (const edge of byTarget.get(current.nodeId) ?? []) {
      if (!known.has(edge.from) || visited.has(edge.from)) continue;
      if (items.length >= limit) return { items, truncated: true };
      visited.add(edge.from);
      const item = { nodeId: edge.from, depth: current.depth + 1, edgeIds: [edge.id, ...current.edgeIds] };
      items.push(item);
      queue.push(item);
    }
  }
  return { items, truncated: false };
}
