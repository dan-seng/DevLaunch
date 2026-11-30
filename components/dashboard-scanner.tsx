"use client";

import { useRef, useState, type FormEvent } from "react";
import { Compass, Loader2, Sparkles } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import ScanWorkspace from "./scan-workspace";
import { loadingSteps } from "@/data/loading-steps";
import { requestErrorMessage } from "@/lib/request-error";


function normalizeGitHubInput(input: string): string {
  const value = input.trim().replace(/^\/+/, "");
  if (!value) return "";
  if (/^(?:www\.)?github\.com\//i.test(value)) {
    return `https://${value.replace(/^www\./i, "")}`;
  }
  if (/^https?:\/\//i.test(value)) {
    return value;
  }
  return `https://github.com/${value}`;
}

export function DashboardScanner({
  onScanComplete,
}: {
  onScanComplete?: (scanId?: string | null) => void;
}) {
  const [repoInput, setRepoInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  async function runAnalysis(rawUrl: string) {
    const normalized = normalizeGitHubInput(rawUrl);
    if (!normalized) {
      setError("Enter a public GitHub repository (e.g. owner/repo).");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setScanning(true);
    setStep(0);
    setError(null);
    setResult(null);
    setScanId(null);

    try {
      const response = await fetch("/api/v1/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: normalized }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({}));
        setError(
          typeof body.error === "string"
            ? body.error
            : requestErrorMessage(response.status)
        );
        setScanning(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as {
            type: "progress" | "result" | "error";
            step?: number;
            data?: AnalysisResult;
            scanId?: string | null;
            message?: string;
          };
          if (event.type === "progress" && typeof event.step === "number") {
            setStep(event.step);
          } else if (event.type === "result" && event.data) {
            setResult(event.data);
            setScanId(event.scanId ?? null);
            onScanComplete?.(event.scanId);
          } else if (event.type === "error") {
            setError(event.message || "Repository analysis failed.");
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError("Could not complete analysis. Check the repository URL and try again.");
      }
    } finally {
      setScanning(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalysis(repoInput);
  }

  if (scanning) {
    const currentStepLabel =
      loadingSteps[Math.min(step, loadingSteps.length - 1)] ?? "Analyzing repository…";
    const pct = Math.min(95, Math.max(12, Math.round(((step + 1) / loadingSteps.length) * 100)));

    return (
      <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-8">
        <div className="mx-auto max-w-lg text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-[#1FD073]/15 text-[#1FD073]">
            <Loader2 size={24} className="animate-spin" />
          </div>
          <h2
            className="text-xl font-bold text-[#F4F7F5]"
            style={{ fontFamily: "var(--font-display), sans-serif" }}
          >
            Scanning repository…
          </h2>
          <p className="mt-2 text-sm text-[#9CB0C4]">{currentStepLabel}</p>

          <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-[#0A0E12]">
            <div
              className="h-full rounded-full bg-[#1FD073] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <button
            type="button"
            onClick={() => {
              abortRef.current?.abort();
              setScanning(false);
            }}
            className="mt-6 rounded-xl border border-[#243242] px-4 py-2 text-xs font-semibold text-[#9CB0C4] hover:text-[#F4F7F5]"
          >
            Cancel scan
          </button>
        </div>
      </section>
    );
  }

  if (result) {
    return <ScanWorkspace key={result.analysisId} initialResult={result} initialScanId={scanId}
      onStartNew={() => { setResult(null); setScanId(null); setRepoInput(""); }} />;
  }

  return (
    <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-6 sm:p-8">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex size-11 items-center justify-center rounded-2xl bg-[#1FD073]/15 text-[#1FD073]">
          <Compass size={22} />
        </div>
        <div>
          <h1
            className="text-2xl font-bold text-[#F4F7F5]"
            style={{ fontFamily: "var(--font-display), sans-serif" }}
          >
            Scan a GitHub Repository
          </h1>
          <p className="text-xs text-[#9CB0C4]">
            Analyze code health, tech stack, improvements, and generate a shareable Neptune score card.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <label htmlFor="dashboard-repo-input" className="block text-xs font-bold text-[#9CB0C4]">
          Public GitHub repository (`owner/repo` or URL)
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="dashboard-repo-input"
            type="text"
            required
            value={repoInput}
            onChange={(e) => setRepoInput(e.target.value)}
            placeholder="vercel/next.js"
            className="flex-1 rounded-xl border border-[#1E2936] bg-[#0A0E12] px-4 py-3 text-sm text-[#F4F7F5] placeholder-[#7B8FA3] focus:border-[#1FD073] focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1FD073] px-5 py-3 text-sm font-bold text-[#052E16] shadow-[0_4px_0_0_#118B4B] transition-transform hover:-translate-y-0.5"
          >
            <Sparkles size={16} />
            Analyze repo
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#FF5C7A]/40 bg-[#FF5C7A]/10 p-3.5 text-xs text-[#FF5C7A]"
        >
          {error}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2 text-xs text-[#9CB0C4]">
        <span>Quick try:</span>
        {["octocat/Hello-World", "vercel/swr"].map((sample) => (
          <button
            key={sample}
            type="button"
            onClick={() => {
              setRepoInput(sample);
              void runAnalysis(sample);
            }}
            className="rounded-lg border border-[#243242] bg-[#0A0E12] px-2.5 py-1 font-mono text-[11px] text-[#1FD073] hover:border-[#1FD073]"
          >
            {sample}
          </button>
        ))}
      </div>
    </section>
  );
}

