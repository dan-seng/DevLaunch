"use client";

import { useRef, useState } from "react";
import { requestErrorMessage } from "@/lib/request-error";
import { ArrowLeftRight, ExternalLink, LoaderCircle, GitCompareArrows } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import { ScoreDifferences } from "./score-differences";

type SavedScan = {
  id: string;
  repoOwner: string;
  repoName: string;
  score: number;
  createdAt: string;
};

type Side = "a" | "b";

function normalizeRepository(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Enter a GitHub repository for both sides.");
  const url = trimmed.includes("github.com")
    ? new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`)
    : new URL(`https://github.com/${trimmed}`);
  if (url.hostname.toLowerCase() !== "github.com") {
    throw new Error("Use a github.com repository URL or owner/repository.");
  }
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("Enter a repository as owner/name.");
  return `https://github.com/${parts[0]}/${parts[1].replace(/\.git$/i, "")}`;
}

async function readAnalysisResponse(response: Response): Promise<AnalysisResult> {
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? "Could not analyze this repository.");
  }
  const body = await response.text();
  let result: AnalysisResult | undefined;
  for (const line of body.split("\n")) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error(event.message ?? "Analysis failed.");
    if (event.type === "result") result = event.data as AnalysisResult;
  }
  if (!result) throw new Error("The analyzer returned no repository result.");
  return result;
}

function metric(value: number | null | undefined, suffix = ""): string {
  return value == null || !Number.isFinite(value) ? "Not available" : `${Math.round(value * 10) / 10}${suffix}`;
}

function compact(value: number | undefined): string {
  if (value == null || !Number.isFinite(value)) return "Not available";
  return new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function stack(value: string | null | undefined): string {
  return value?.trim() || "Not detected";
}

export function ComparisonView({
  savedScans,
  initialRepo = "",
}: {
  savedScans: SavedScan[];
  initialRepo?: string;
}) {
  const [inputs, setInputs] = useState<[string, string]>([initialRepo, ""]);
  const [scanIds, setScanIds] = useState<[string, string]>(["", ""]);
  const [results, setResults] = useState<[AnalysisResult, AnalysisResult] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const completed = useRef<(AnalysisResult | undefined)[]>([]);
  const [activeSide, setActiveSide] = useState(0);

  function update(side: Side, value: string, savedId = "") {
    const index = side === "a" ? 0 : 1;
    completed.current[index] = undefined;
    setInputs((current) => current.map((item, i) => i === index ? value : item) as [string, string]);
    setScanIds((current) => current.map((item, i) => i === index ? savedId : item) as [string, string]);
    setResults(null);
  }

  async function loadSide(index: number): Promise<AnalysisResult> {
    const savedId = scanIds[index];
    if (savedId) {
      const response = await fetch(`/api/v1/scans/${savedId}`);
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "Could not load the saved scan.");
      }
      const payload = await response.json();
      return payload.result as AnalysisResult;
    }
    const url = normalizeRepository(inputs[index]);
    return readAnalysisResponse(await fetch("/api/v1/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }));
  }

  async function compare() {
    setLoading(true);
    setError("");
    setResults(null);
    try {
      if ((!scanIds[0] && !inputs[0].trim()) || (!scanIds[1] && !inputs[1].trim())) {
        throw new Error("Choose a saved scan or enter a repository on both sides.");
      }
      for (const index of [0, 1]) {
        if (completed.current[index]) continue;
        setActiveSide(index);
        try {
          completed.current[index] = await loadSide(index);
        } catch (cause) {
          throw new Error(`${inputs[index]}: ${requestErrorMessage(cause)}`);
        }
      }
      setResults([completed.current[0]!, completed.current[1]!]);
      completed.current = [];
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Comparison failed. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const rows = results ? [
    { group: "Health scores", criteria: [
      ["Scoring snapshot", "Commit, scoring rules, and evidence completeness", ...results.map(({ scoring }) => scoring ? `${scoring.revision.slice(0, 8)} · v${scoring.version} · ${scoring.complete ? "Complete" : "Incomplete (unranked)"}` : "Legacy (unverified)")],
      ["Overall health", "Neptune's composite repository health estimate", metric(results[0].insights.health, "/100"), metric(results[1].insights.health, "/100")],
      ["Maintainability", "Signals related to code organization and upkeep", metric(results[0].insights.maintainability, "/100"), metric(results[1].insights.maintainability, "/100")],
      ["Documentation", "Documentation coverage and repository guidance", metric(results[0].insights.documentation, "/100"), metric(results[1].insights.documentation, "/100")],
      ["Architecture", "Structural and architectural quality signals", metric(results[0].insights.architecture, "/100"), metric(results[1].insights.architecture, "/100")],
    ] },
    { group: "Repository profile", criteria: [
      ["GitHub stars", "Popularity snapshot from the repository metadata", compact(results[0].repository?.stars), compact(results[1].repository?.stars)],
      ["Primary language", "GitHub's primary language metadata", stack(results[0].repository?.language), stack(results[1].repository?.language)],
      ["Languages detected", "Languages found by the repository analyzer", results[0].languages.join(", ") || "Not detected", results[1].languages.join(", ") || "Not detected"],
      ["Files", "Analyzed file count", compact(results[0].statistics.files), compact(results[1].statistics.files)],
      ["Lines of code", "Estimated lines across analyzed files", compact(results[0].statistics.linesOfCode), compact(results[1].statistics.linesOfCode)],
      ["Repository size", "Total analyzed file size", `${(results[0].statistics.totalSize / 1_048_576).toFixed(1)} MB`, `${(results[1].statistics.totalSize / 1_048_576).toFixed(1)} MB`],
    ] },
    { group: "Detected technology", criteria: [
      ["Frontend", "Detected frontend framework", stack(results[0].frameworks.frontend), stack(results[1].frameworks.frontend)],
      ["Backend", "Detected backend framework", stack(results[0].frameworks.backend), stack(results[1].frameworks.backend)],
      ["Database", "Detected database technology", stack(results[0].frameworks.database), stack(results[1].frameworks.database)],
      ["Authentication", "Detected authentication technology", stack(results[0].frameworks.authentication), stack(results[1].frameworks.authentication)],
      ["Deployment", "Detected deployment platform", stack(results[0].frameworks.deployment), stack(results[1].frameworks.deployment)],
    ] },
  ] : [];

  return (
    <div className="space-y-6">
      <header className="border-b border-[#1E2936] pb-5">
        <div className="flex items-center gap-2 text-[#1FD073]"><GitCompareArrows size={18} /><span className="text-xs font-bold uppercase tracking-wider">Repository analysis</span></div>
        <h1 className="mt-2 text-2xl font-bold text-[#F4F7F5]" style={{ fontFamily: "var(--font-display), sans-serif" }}>Compare repositories</h1>
        <p className="mt-1 max-w-3xl text-sm text-[#9CB0C4]">Compare health signals, codebase scale, and detected technologies side by side. Pick saved scans or analyze public GitHub repositories.</p>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1fr_auto_1fr] lg:items-end">
        {(["a", "b"] as const).map((side, index) => (
          <div key={side} className="space-y-3 rounded-xl border border-[#1E2936] bg-[#121820] p-4">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">Repository {side.toUpperCase()}</label>
            <input
              disabled={loading}
              value={inputs[index]}
              onChange={(event) => update(side, event.target.value)}
              placeholder="owner/repository or GitHub URL"
              aria-label={`Repository ${side.toUpperCase()}`}
              className="h-11 w-full rounded-lg border border-[#293747] bg-[#0A0E12] px-3 text-sm text-[#F4F7F5] outline-none placeholder:text-[#637487] focus:border-[#1FD073]"
            />
            <select
              disabled={loading}
              value={scanIds[index]}
              onChange={(event) => {
                const selected = savedScans.find((scan) => scan.id === event.target.value);
                update(side, selected ? `${selected.repoOwner}/${selected.repoName}` : "", selected?.id ?? "");
              }}
              aria-label={`Saved scan for repository ${side.toUpperCase()}`}
              className="h-10 w-full rounded-lg border border-[#293747] bg-[#0A0E12] px-3 text-sm text-[#B8C6D3] outline-none focus:border-[#1FD073]"
            >
              <option value="">Or choose a saved scan</option>
              {savedScans.map((scan) => <option key={scan.id} value={scan.id}>{scan.repoOwner}/{scan.repoName} · {scan.score}/100</option>)}
            </select>
          </div>
        ))}
        <button
          type="button"
          onClick={compare}
          disabled={loading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1FD073] px-5 text-sm font-bold text-[#052E16] transition hover:bg-[#3DE58B] disabled:cursor-wait disabled:opacity-60 lg:col-start-2 lg:row-start-1"
        >
          {loading ? <LoaderCircle size={17} className="animate-spin" /> : <ArrowLeftRight size={17} />}
          {loading ? `Loading repo ${activeSide === 0 ? "A" : "B"}` : "Compare"}
        </button>
      </section>

      {error && <p role="alert" className="rounded-lg border border-[#FF5C7A]/30 bg-[#FF5C7A]/10 px-4 py-3 text-sm text-[#FF8DA1]">{error}</p>}

      {results ? (
        <section className="overflow-hidden rounded-xl border border-[#1E2936] bg-[#121820]">
          <ScoreDifferences results={results} />
          <div className="grid grid-cols-[minmax(110px,1.1fr)_1fr_1fr] border-b border-[#1E2936] bg-[#0F151B] px-4 py-4 sm:grid-cols-[minmax(150px,1.1fr)_1fr_1fr] sm:px-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#718397]">Criteria</div>
            {results.map((result, index) => <a key={index} href={result.repository ? `https://github.com/${result.repository.fullName}` : undefined} target="_blank" rel="noreferrer" className="min-w-0 px-2 text-sm font-bold text-[#F4F7F5] hover:text-[#1FD073]">{result.repository?.fullName || result.projectName}<ExternalLink size={13} className="ml-1 inline" /></a>)}
          </div>
          {rows.map((group) => (
            <div key={group.group}>
              <h2 className="border-b border-[#1E2936] bg-[#0D1319] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1FD073] sm:px-5">{group.group}</h2>
              {group.criteria.map(([name, description, left, right]) => (
                <div key={name} className="grid grid-cols-[minmax(110px,1.1fr)_1fr_1fr] border-b border-[#1E2936]/70 px-4 py-3 last:border-0 sm:grid-cols-[minmax(150px,1.1fr)_1fr_1fr] sm:px-5">
                  <div className="pr-2"><div className="text-sm font-semibold text-[#DCE5EC]">{name}</div><div className="mt-0.5 text-xs leading-relaxed text-[#718397]">{description}</div></div>
                  <div className="break-words px-2 text-sm text-[#DCE5EC]">{left}</div>
                  <div className="break-words px-2 text-sm text-[#DCE5EC]">{right}</div>
                </div>
              ))}
            </div>
          ))}
          <div className="border-t border-[#1E2936] px-4 py-3 text-xs leading-relaxed text-[#8293A3] sm:px-5">
            Neptune health scores are heuristic estimates, not a definitive measure of software quality. Compare scans made around the same commit when possible; star counts are repository metadata snapshots. “Not detected” means the analyzer found no signal, not that a technology is absent.
          </div>
        </section>
      ) : (
        <div className="rounded-xl border border-dashed border-[#293747] px-6 py-10 text-center">
          <GitCompareArrows size={22} className="mx-auto text-[#718397]" />
          <p className="mt-3 text-sm font-semibold text-[#DCE5EC]">Your comparison will appear here</p>
          <p className="mt-1 text-xs text-[#8293A3]">Choose two saved scans or enter two public GitHub repositories.</p>
        </div>
      )}
    </div>
  );
}
