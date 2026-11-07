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
    const cacheKey = `devlaunch:architecture-graph:${analysisId}:${revision}`;
    let cachedData: ArchitectureJobResponse | undefined;
    if (attempt === 0) {
      try {
        const raw = window.localStorage.getItem(cacheKey);
        if (raw) {
          const cached = JSON.parse(raw) as ArchitectureJobResponse;
          if (cached.analysisId === analysisId && cached.revision === revision && cached.graph && ["ready", "partial"].includes(cached.status)) {
            cachedData = cached;
          }
        }
      } catch { /* Ignore invalid or unavailable browser cache and rebuild from the snapshot. */ }
    } else {
      try { window.localStorage.removeItem(cacheKey); } catch { /* Browser storage may be unavailable. */ }
    }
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
        if (data.graph && ["ready", "partial"].includes(data.status)) {
          try { window.localStorage.setItem(cacheKey, JSON.stringify(data)); } catch { /* Large graphs or disabled storage should not block the analysis. */ }
        }
        if (["queued", "running", "idle"].includes(data.status)) {
          if (++polls > 120) throw new Error("The map is taking too long. Please try again.");
          // A restarted process can lose its queue; restart the bounded job once the API reports idle.
          timer = setTimeout(() => void request(data.status === "idle"), 1000);
        }
      } catch (error) {
        if (!controller.signal.aborted) setResult({ attempt, error: error instanceof Error ? error.message : "Could not load the map." });
      }
    };
    if (cachedData) {
      const cached = cachedData;
      const restoreCache = async () => {
        await Promise.resolve();
        if (!controller.signal.aborted) setResult({ attempt, data: cached });
      };
      void restoreCache();
    } else {
      void request(true);
    }
    return () => { controller.abort(); clearTimeout(timer); };
  }, [analysisId, revision, attempt]);
  return { data: result?.attempt === attempt ? result.data : undefined, error: result?.attempt === attempt ? result.error : undefined,
    retry: () => setAttempt((value) => value + 1) };
}
