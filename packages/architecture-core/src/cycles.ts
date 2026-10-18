import type { ArchitectureEdge, ArchitectureGraph, ArchitectureNode } from "./types";

// Iterative Kosaraju: linear traversal without recursive stack growth or cycle enumeration.
export function findCycles(nodes: ArchitectureNode[], edges: ArchitectureEdge[], check: () => void): ArchitectureGraph["cycles"] {
  const outgoing = new Map(nodes.map((node) => [node.id, [] as string[]]));
  const incoming = new Map(nodes.map((node) => [node.id, [] as string[]]));
  for (const edge of edges) { outgoing.get(edge.from)?.push(edge.to); incoming.get(edge.to)?.push(edge.from); }
  const visited = new Set<string>();
  const order: string[] = [];
  for (const { id } of nodes) {
    if (visited.has(id)) continue;
    visited.add(id);
    const stack: [string, number][] = [[id, 0]];
    while (stack.length) {
      check();
      const frame = stack[stack.length - 1];
      const adjacent = outgoing.get(frame[0])!;
      if (frame[1] < adjacent.length) {
        const next = adjacent[frame[1]++];
        if (!visited.has(next)) { visited.add(next); stack.push([next, 0]); }
      } else { order.push(frame[0]); stack.pop(); }
    }
  }
  const component = new Map<string, number>();
  const groups: string[][] = [];
  for (const id of order.reverse()) {
    if (component.has(id)) continue;
    const index = groups.length;
    const group: string[] = [];
    const stack = [id];
    component.set(id, index);
    while (stack.length) {
      check();
      const current = stack.pop()!;
      group.push(current);
      for (const next of incoming.get(current)!) {
        if (!component.has(next)) { component.set(next, index); stack.push(next); }
      }
    }
    groups.push(group.sort());
  }
  const groupEdges = groups.map(() => [] as ArchitectureEdge[]);
  for (const edge of edges) {
    const index = component.get(edge.from)!;
    if (index === component.get(edge.to)) groupEdges[index].push(edge);
  }
  return groups.flatMap((nodeIds, index) => {
    const internal = groupEdges[index];
    return nodeIds.length > 1 || internal.some((edge) => edge.from === edge.to)
      ? [{ nodeIds, edgeIds: internal.map((edge) => edge.id).sort(), includesTypeOnly: internal.some((edge) => edge.typeOnly) }] : [];
  }).sort((a, b) => a.nodeIds[0] < b.nodeIds[0] ? -1 : 1);
}
