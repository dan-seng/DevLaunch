import type { ArchitectureGraph } from "./types";

export interface ArchitectureJobResponse {
  analysisId: string;
  revision: string;
  status: "idle" | "queued" | "running" | "ready" | "partial" | "failed";
  graph?: ArchitectureGraph;
  error?: string;
}
