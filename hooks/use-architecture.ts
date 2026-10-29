"use client";
import { useEffect, useState } from "react";
import type { ArchitectureJobResponse } from "@/lib/architecture/job-types";

export function useArchitecture(analysisId: string, revision: string | undefined) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ attempt: number; data?: ArchitectureJobResponse; error?: string }>();
  useEffect(() => {
    if (!revision) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let polls = 0;
    const url = `/api/v1/analysis/${encodeURIComponent(analysisId)}/architecture?revision=${encodeURIComponent(revision)}`;
    const request = async (start: boolean) => {
      try {
        const response = await fetch(`${url}${start && attempt ? "&retry=1" : ""}`, {
          method: start ? "POST" : "GET", signal: controller.signal, cache: "no-store",
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Could not load this map. Please try again.");
        const data = body as ArchitectureJobResponse;
        if (data.analysisId !== analysisId || data.revision !== revision) throw new Error("This map belongs to another snapshot. Scan the repository again.");
        if (controller.signal.aborted) return;
        setResult({ attempt, data });
        if (["queued", "running", "idle"].includes(data.status)) {
          if (++polls > 120) throw new Error("The map is taking too long. Please try again.");
          // A restarted process can lose its queue; restart the bounded job once the API reports idle.
          timer = setTimeout(() => void request(data.status === "idle"), 1000);
        }
      } catch (error) {
        if (!controller.signal.aborted) setResult({ attempt, error: error instanceof Error ? error.message : "Could not load the map." });
      }
    };
    void request(true);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [analysisId, revision, attempt]);
  return { data: result?.attempt === attempt ? result.data : undefined, error: result?.attempt === attempt ? result.error : undefined,
    retry: () => setAttempt((value) => value + 1) };
}
