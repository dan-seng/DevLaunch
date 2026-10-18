import ts from "typescript";
import { createHash } from "node:crypto";
import { posix } from "node:path";
import type { RepositorySnapshot } from "./repository-snapshot";
import type { AnalysisDiagnostic, AnalysisLimits, ArchitectureGraph } from "./types";
import { createBudget, AnalysisLimitError } from "./budget";
import { loadSnapshot, isSourceFile } from "./snapshot";
import { parseDependencies } from "./parser";
import { createResolver } from "./resolver";
import { findCycles } from "./cycles";
import { buildNextRouteGraph } from "./nextjs-routes";
import { buildNestGraph } from "./nestjs";
import { buildRelationshipGraph } from "./relationships";

import { ANALYZER_VERSION } from "./version";
export { ANALYZER_VERSION } from "./version";
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const resolutionConfigNames = new Set(["package.json", "tsconfig.json", "jsconfig.json"]);
function skippedFilesAffectGraph(snapshot: RepositorySnapshot) {
  return snapshot.skipped.some(({ path }) => isSourceFile(path) || resolutionConfigNames.has(posix.basename(path)));
}

/** Analyze an existing snapshot only. No network, repository execution, or host module resolution. */
export function analyzeSnapshot(root: string, snapshot: RepositorySnapshot, overrides: Partial<AnalysisLimits> = {}): ArchitectureGraph {
  if (snapshot.schemaVersion !== 1 || !snapshot.repositoryId || !/^[a-f0-9]{40}$/.test(snapshot.revision)) throw new Error("A revision-backed repository snapshot is required");
  const budget = createBudget(overrides);
  const skippedSource = skippedFilesAffectGraph(snapshot);
  const truncatedTree = snapshot.warnings.some((warning) => /tree.*truncated|truncated.*tree/i.test(warning));
  const snapshotAffectsGraph = snapshot.partial && (!snapshot.skipped.length || skippedSource || truncatedTree);
  const graph: ArchitectureGraph = {
    schemaVersion: 1, analyzerVersion: ANALYZER_VERSION, compilerVersion: ts.version, repositoryId: snapshot.repositoryId,
    revision: snapshot.revision,
    inputFingerprint: hash([ANALYZER_VERSION, ts.version, snapshot.repositoryId, snapshot.revision,
      [...snapshot.files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0), snapshot.partial, snapshot.skipped, budget.limits]),
    status: "ready", nodes: [], edges: [], routeNodes: [], routeEdges: [], nestNodes: [], nestEdges: [], handlerNodes: [], callEdges: [], imports: [], cycles: [], diagnostics: [], warnings: [], partial: snapshotAffectsGraph,
    statistics: { manifestFiles: snapshot.files.length, supportedFiles: snapshot.files.filter((file) => isSourceFile(file.path)).length, analyzedFiles: 0, sourceBytes: 0 },
  };
  let suppressed = false;
  const report = (diagnostic: AnalysisDiagnostic) => {
    graph.partial = true;
    if (graph.diagnostics.length < budget.limits.maxDiagnostics) graph.diagnostics.push(diagnostic);
    else suppressed = true;
  };
  const idFor = (path: string) => `file:${hash([snapshot.repositoryId, snapshot.revision, path])}`;
  try {
    const loaded = loadSnapshot(root, snapshot, budget, report);
    graph.statistics.sourceBytes = loaded.bytes;
    const resolver = createResolver(loaded.files, budget, report, new Set([...snapshot.files.map((file) => file.path), ...snapshot.skipped.map((file) => file.path)]));
    for (const path of loaded.files.keys()) {
      if (isSourceFile(path)) graph.nodes.push({ id: idFor(path), kind: "file", label: posix.basename(path), path });
    }
    let referenceCount = 0;
    for (const node of graph.nodes) {
      budget.check();
      try {
        const project = resolver.projectFor(node.path);
        const parsed = parseDependencies(node.path, loaded.files.get(node.path)!, project.options, resolver.impliedFormat(node.path, project), budget, report);
        if (!parsed.valid) continue;
        graph.statistics.analyzedFiles++;
        for (const reference of parsed.references) {
          budget.check();
          if (++referenceCount > budget.limits.maxReferences) throw new AnalysisLimitError("Graph import reference limit exceeded");
          const result = resolver.resolve(node.path, parsed.source, reference, project);
          if (result.status === "internal") {
            const to = idFor(result.path);
            graph.edges.push({ ...reference.reference, id: `edge:${hash([node.id, to, reference.reference])}`, from: node.id, to, evidence: "verified" });
          } else {
            graph.imports.push({ ...reference.reference, from: node.id, status: result.status, reason: result.reason });
            if (result.status !== "external") graph.partial = true;
          }
        }
      } catch (error) {
        if (error instanceof AnalysisLimitError) throw error;
        report({ code: "file-analysis-error", path: node.path, message: "Could not safely parse or resolve this file's dependencies" });
      }
    }
    const routes = buildNextRouteGraph(loaded.files, snapshot.repositoryId, snapshot.revision, idFor, budget, report);
    graph.routeNodes = routes.nodes;
    graph.routeEdges = routes.edges;
    const nest = buildNestGraph(loaded.files, snapshot.repositoryId, snapshot.revision, idFor, graph.edges, budget, report);
    graph.nestNodes = nest.nodes;
    graph.nestEdges = nest.edges;
    const relationships = buildRelationshipGraph(loaded.files, snapshot.repositoryId, snapshot.revision, idFor, graph.edges, graph.routeNodes, graph.routeEdges, graph.nestNodes, budget, report);
    graph.routeNodes = relationships.routes;
    graph.routeEdges = relationships.routeEdges;
    graph.handlerNodes = relationships.handlers;
    graph.callEdges = relationships.edges;
    graph.cycles = findCycles(graph.nodes, graph.edges, budget.check);
  } catch (error) {
    report({ code: error instanceof AnalysisLimitError ? "analysis-limit" : "analysis-failed", message: error instanceof AnalysisLimitError ? error.message : "Analysis could not safely complete" });
  }
  if (snapshot.partial) {
    graph.warnings.push(snapshotAffectsGraph
      ? "Source snapshot is incomplete; missing dependencies may be caused by skipped downloads."
      : "Skipped snapshot files are outside the TypeScript and JavaScript dependency scope and do not affect this map.");
    for (const skipped of snapshot.skipped.slice(0, 50)) {
      graph.warnings.push(`Snapshot skipped ${skipped.path}: ${skipped.reason}`);
    }
    if (snapshot.skipped.length > 50) graph.warnings.push(`${snapshot.skipped.length - 50} additional skipped snapshot entries were omitted.`);
  }
  if (suppressed) graph.warnings.push("Additional diagnostics were suppressed by the diagnostic limit.");
  if (graph.diagnostics.length || graph.imports.some((entry) => entry.status !== "external")) graph.warnings.push("Some source files or imports could not be fully analyzed. Inspect diagnostics and import findings.");
  graph.status = graph.partial ? "partial" : graph.nodes.length ? "ready" : snapshot.files.length ? "unsupported" : "empty";
  return graph;
}
