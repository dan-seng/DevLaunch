"use client";

import { requestErrorMessage } from "@/lib/request-error";

import { useState } from "react";
import { Activity, Check, Copy, Download, FileCode2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { GlassPanel } from "./glass-panel";
import { MarkdownRenderer } from "./markdown-renderer";
import type { AnalysisResult } from "@/lib/analysis-types";
import { REPOSITORY_SUMMARY_VERSION } from "@/lib/analysis-types";
import { useLocalStorage } from "@/hooks/use-local-storage";
import jsPDF from "jspdf";

type Evidence = { id: string; path: string; start?: number; end?: number };

function parseReport(text: string) {
  const evidence: Evidence[] = [];
  const body = text.replace(/^### Source files consulted\s*\n([\s\S]*)$/m, (_, section: string) => {
    for (const line of section.split("\n")) {
      const match = line.match(/^\s*-\s+\[(S\d+)\]\s+`([^`]+)`\s*$/);
      if (!match) continue;
      const source = match[2].match(/^(.*):(\d+)-(\d+)$/);
      evidence.push({
        id: match[1],
        path: source?.[1] ?? match[2],
        start: source ? Number(source[2]) : undefined,
        end: source ? Number(source[3]) : undefined,
      });
    }
    return "";
  }).trim();
  return { body, evidence };
}

export function SummaryView({ analysisResult, openSource }: {
  analysisResult: AnalysisResult;
  openSource: (path: string, line?: number) => void;
}) {
  const { projectName, languages, insights, statistics, repository } = analysisResult;
  const summaryCacheKey = `devlaunch:ai-summary:${analysisResult.analysisId}:${analysisResult.snapshot?.revision ?? "no-revision"}:v${REPOSITORY_SUMMARY_VERSION}`;
  const [summaryText, setSummaryText] = useLocalStorage(summaryCacheKey, analysisResult.summaryVersion === REPOSITORY_SUMMARY_VERSION ? analysisResult.summary : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const { body, evidence } = parseReport(summaryText);
  const frameworks = Object.values(analysisResult.frameworks).filter((value): value is string => Boolean(value));
  const snapshotFiles = analysisResult.snapshot?.files.length ?? statistics.files;

  async function fetchSummary() {
    setLoading(true);
    setError("");
    try {
      const apiKey = localStorage.getItem("devlaunch-gemini-key");
      const res = await fetch(`/api/v1/analysis/${analysisResult.analysisId}/summary`, {
        method: "POST",
        headers: { ...(apiKey ? { "x-api-key": apiKey } : {}) },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "The analysis report could not be generated.");
      setSummaryText(data.summary || "");
    } catch (cause) {
      setError(requestErrorMessage(cause, "The analysis report could not be generated."));
    } finally {
      setLoading(false);
    }
  }

  function exportPDF() {
    const pdf = new jsPDF("p", "mm", "a4");
    const margin = 15;
    const maxWidth = pdf.internal.pageSize.getWidth() - margin * 2;
    let y = margin;
    const addText = (text: string, size: number, bold: boolean) => {
      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(size);
      const lines = pdf.splitTextToSize(text, maxWidth);
      if (y + lines.length * size * 0.4 > 280) { pdf.addPage(); y = margin; }
      pdf.text(lines, margin, y);
      y += lines.length * size * 0.4 + 2;
    };
    addText(`${repository?.fullName || projectName} — Repository Analysis`, 18, true);
    addText(`Generated ${new Date().toLocaleDateString()} · ${snapshotFiles} files · ${statistics.linesOfCode.toLocaleString()} lines`, 9, false);
    y += 4;
    for (const line of body.split("\n").filter(Boolean)) {
      if (/^#{1,3}\s/.test(line)) addText(line.replace(/^#+\s*/, ""), 13, true);
      else if (/^[-*]\s/.test(line)) addText(`• ${line.replace(/^[-*]\s*/, "")}`, 10, false);
      else addText(line.replace(/[*`]/g, ""), 10, false);
    }
    if (evidence.length) {
      addText("Evidence consulted", 13, true);
      evidence.forEach((item) => addText(`${item.id}  ${item.path}${item.start ? `:${item.start}-${item.end}` : ""}`, 9, false));
    }
    pdf.save(`${projectName.replace(/[^a-zA-Z0-9]/g, "_")}_analysis_report.pdf`);
  }

  async function copyReport() {
    await navigator.clipboard.writeText(summaryText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const scoreRows = [
    ["Repository health", insights.health],
    ["Maintainability signals", insights.maintainability],
    ["Documentation signals", insights.documentation],
    ["Architecture signals", insights.architecture],
  ] as const;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-5 border-b border-outline-variant pb-6 sm:flex-row sm:items-end">
        <div className="max-w-3xl">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <Badge variant="default" className="border-outline bg-surface-container-highest text-overview-ai">Code analysis</Badge>
            <span className="text-xs text-on-surface-variant">{analysisResult.snapshot ? "Based on scanned source snapshot" : "Based on repository metadata and structure"}</span>
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-on-surface sm:text-4xl">{repository?.fullName || projectName}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-on-surface-variant">
            {repository?.description || "GitHub has no repository description. This report interprets the code and project structure to explain what it does."}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {summaryText && <Button variant="outline" onClick={exportPDF}><Download size={16} />Export PDF</Button>}
          <Button disabled={loading} onClick={fetchSummary}>
            {summaryText ? <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> : <Sparkles size={16} className={loading ? "animate-pulse" : ""} />}
            {loading ? "Analyzing…" : summaryText ? "Regenerate" : "Analyze repository"}
          </Button>
        </div>
      </header>

      <section aria-label="Repository context" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Files in scan", snapshotFiles.toLocaleString()],
          ["Lines analyzed", statistics.linesOfCode.toLocaleString()],
          ["Entry points", analysisResult.entryPoints.length.toString()],
          ["Detected languages", languages.length.toString()],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-outline-variant bg-surface-container-low p-4">
            <div className="text-2xl font-semibold tabular-nums text-on-surface">{value}</div>
            <div className="mt-1 text-xs text-on-surface-variant">{label}</div>
          </div>
        ))}
      </section>

      {error && <div role="alert" className="rounded-lg border border-overview-attention/40 bg-overview-attention/10 px-4 py-3 text-sm text-on-surface">{error}</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.8fr)]">
        <GlassPanel className="overflow-hidden border border-outline-variant">
          <div className="flex items-center justify-between gap-3 border-b border-outline-variant bg-surface-container-low px-5 py-3">
            <div>
              <div className="text-sm font-medium text-on-surface">Repository analysis</div>
              <div className="mt-0.5 text-xs text-on-surface-variant">{loading ? "Reading source and preparing findings…" : summaryText ? "Interpretation generated from the available repository context" : "Generate a report grounded in the scanned repository"}</div>
            </div>
            {summaryText && <button type="button" onClick={copyReport} aria-label="Copy report" className="rounded-md p-2 text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface">{copied ? <Check size={16} /> : <Copy size={16} />}</button>}
          </div>
          <div className="p-5 sm:p-7">
            {summaryText ? <MarkdownRenderer text={body} /> : (
              <div className="flex min-h-56 flex-col items-center justify-center text-center">
                {loading ? <Sparkles size={24} className="mb-3 animate-pulse text-overview-ai" /> : <FileCode2 size={26} className="mb-3 text-overview-source" />}
                <p className="max-w-md text-sm leading-relaxed text-on-surface-variant">{loading ? "Tracing project purpose, important modules, and how the pieces connect." : "Ask Reporbit to explain the project’s purpose, key modules, important flows, and notable implementation details."}</p>
              </div>
            )}
          </div>
        </GlassPanel>

        <aside className="space-y-5">
          <GlassPanel className="border border-outline-variant p-5">
            <div className="mb-4 flex items-center gap-2"><Activity size={17} className="text-overview-ai" /><h2 className="text-sm font-semibold text-on-surface">Repository signals</h2></div>
            <p className="mb-4 text-xs leading-relaxed text-on-surface-variant">Static indicators from repository structure and metadata. These are not AI judgments or a substitute for code review.</p>
            <div className="space-y-4">
              {scoreRows.map(([label, score]) => <div key={label}>
                <div className="mb-1.5 flex justify-between gap-3 text-xs"><span className="text-on-surface-variant">{label}</span><span className="font-medium tabular-nums text-on-surface">{score}/100</span></div>
                <div className="h-1.5 rounded-full bg-surface-container-highest"><div className="h-full rounded-full bg-overview-ai" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} /></div>
              </div>)}
            </div>
          </GlassPanel>

          <GlassPanel className="border border-outline-variant p-5">
            <h2 className="mb-3 text-sm font-semibold text-on-surface">Detected stack</h2>
            <div className="space-y-3">
              {[...frameworks, ...languages].length ? [...frameworks, ...languages].map((item) => <span key={item} className="mr-1.5 mb-1.5 inline-flex rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-1 text-xs text-on-surface-variant">{item}</span>) : <p className="text-xs text-on-surface-variant">No frameworks or languages were detected.</p>}
            </div>
            {analysisResult.entryPoints.length > 0 && <div className="mt-4 border-t border-outline-variant pt-3"><div className="mb-2 text-xs font-medium text-on-surface-variant">Likely entry points</div><div className="space-y-1.5">{analysisResult.entryPoints.slice(0, 5).map((path) => <button key={path} onClick={() => openSource(path)} className="block max-w-full truncate text-left font-mono text-xs text-overview-source hover:underline">{path}</button>)}</div></div>}
          </GlassPanel>

          {evidence.length > 0 && <GlassPanel className="border border-outline-variant p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-on-surface">Evidence consulted</h2><span className="text-xs text-on-surface-variant">{evidence.length} files</span></div>
            <p className="mb-3 text-xs leading-relaxed text-on-surface-variant">Open a cited source in Project Structure to inspect the implementation behind the report.</p>
            <div className="space-y-1.5">{evidence.map((item) => <button key={`${item.id}-${item.path}`} onClick={() => openSource(item.path, item.start)} className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left hover:bg-surface-container-low"><span className="mt-0.5 shrink-0 rounded bg-overview-source/10 px-1.5 py-0.5 text-[10px] font-medium text-overview-source">{item.id}</span><span className="min-w-0"><span className="block truncate font-mono text-xs text-on-surface">{item.path}</span>{item.start && <span className="text-[10px] text-on-surface-variant">Lines {item.start}–{item.end}</span>}</span></button>)}</div>
          </GlassPanel>}
        </aside>
      </div>
    </div>
  );
}
