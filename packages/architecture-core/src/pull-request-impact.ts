import { findPotentialImpact } from "./impact";
import type { ArchitectureGraph } from "./types";

export interface PullRequestChangedFile {
  path: string;
  previousPath?: string;
  status: "added" | "modified" | "removed" | "renamed" | "changed";
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
}

export interface PullRequestImpact {
  baseMatchesSnapshot: boolean;
  changedFiles: PullRequestChangedFile[];
  overlay: { path: string; status: PullRequestChangedFile["status"] }[];
  impactedFiles: { path: string; distance: number; changedBy: string[]; evidence: { path: string; line: number }[] }[];
  mappedChangedFiles: number;
  summary: string;
}

export function analyzePullRequestImpact(
  graph: ArchitectureGraph, files: PullRequestChangedFile[], snapshotRevision: string, baseSha: string,
): PullRequestImpact {
  const overlay = new Map<string, PullRequestChangedFile["status"]>();
  const baselinePaths: string[] = [];
  for (const file of files) {
    overlay.set(file.path, file.status);
    if (file.status === "renamed" && file.previousPath) {
      overlay.set(file.previousPath, "removed");
      baselinePaths.push(file.previousPath);
    } else if (file.status !== "added") baselinePaths.push(file.path);
  }
  const nodesByPath = new Map(graph.nodes.map((node) => [node.path, node]));
  const changedPaths = new Set(baselinePaths);
  const mapped = baselinePaths.map((path) => nodesByPath.get(path)).filter((node) => node !== undefined);
  const impact = new Map<string, { distance: number; changedBy: Set<string>; evidence: Map<string, { path: string; line: number }> }>();
  const edgeById = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const baseMatchesSnapshot = snapshotRevision === baseSha;

  if (baseMatchesSnapshot) for (const changed of mapped) {
    const result = findPotentialImpact(graph.nodes, graph.edges, changed.id, 5000);
    for (const item of result.items) {
      const node = graph.nodes.find((candidate) => candidate.id === item.nodeId);
      if (!node || changedPaths.has(node.path)) continue;
      const entry = impact.get(node.path) ?? { distance: item.depth, changedBy: new Set<string>(), evidence: new Map<string, { path: string; line: number }>() };
      entry.distance = Math.min(entry.distance, item.depth);
      entry.changedBy.add(changed.path);
      for (const edgeId of item.edgeIds) {
        const edge = edgeById.get(edgeId);
        if (edge) entry.evidence.set(`${edge.source.path}:${edge.source.startLine}`, { path: edge.source.path, line: edge.source.startLine });
      }
      impact.set(node.path, entry);
    }
  }

  const impactedFiles = [...impact.entries()].map(([path, value]) => ({
    path, distance: value.distance, changedBy: [...value.changedBy].sort(), evidence: [...value.evidence.values()].sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line).slice(0, 12),
  })).sort((a, b) => a.distance - b.distance || a.path.localeCompare(b.path));
  const changedCount = files.length;
  const mappedCount = mapped.length;
  let summary = `This pull request changes ${changedCount} file${changedCount === 1 ? "" : "s"}; ${mappedCount} match files in the analyzed snapshot.`;
  if (!baseMatchesSnapshot) {
    summary += ` Potential impact was not calculated because the analyzed commit (${snapshotRevision.slice(0, 8)}) does not match the pull request base (${baseSha.slice(0, 8)}).`;
  } else if (impactedFiles.length) {
    const direct = impactedFiles.filter((item) => item.distance === 1).length;
    summary += ` The dependency graph identifies ${impactedFiles.length} additional file${impactedFiles.length === 1 ? "" : "s"} as potential impact (${direct} direct, ${impactedFiles.length - direct} transitive).`;
  } else {
    summary += " No additional dependents were found in the analyzed graph.";
  }
  if (graph.partial) summary += " The architecture snapshot is partial, so dependencies may be missing.";
  summary += " This is a source-dependency estimate, not a prediction of runtime impact.";
  return { baseMatchesSnapshot, changedFiles: files, overlay: [...overlay.entries()].map(([path, status]) => ({ path, status })).sort((a, b) => a.path.localeCompare(b.path)), impactedFiles, mappedChangedFiles: mappedCount, summary };
}
