import { parentPort, workerData } from "node:worker_threads";
import { analyzeSnapshot } from "./graph-builder";
import type { RepositorySnapshot } from "../repository-snapshot";

const input = workerData as { root: string; snapshot: RepositorySnapshot };
try {
  const graph = analyzeSnapshot(input.root, input.snapshot);
  parentPort?.postMessage({ graph });
} catch {
  parentPort?.postMessage({ error: "Dependency analysis failed. Try rebuilding the map or scanning the repository again." });
}
