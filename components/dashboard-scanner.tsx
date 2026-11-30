"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Download,
  ExternalLink,
  FileCode2,
  FolderTree,
  Layers,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
} from "lucide-react";
import type { AnalysisResult, FileNode } from "@/lib/analysis-types";
import { loadingSteps } from "@/data/loading-steps";
import { requestErrorMessage } from "@/lib/request-error";

type ResultTab = "overview" | "stack" | "insights" | "structure" | "readme" | "chat";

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

function scoreTone(score: number): string {
  if (score >= 80) return "text-[#1FD073] border-[#1FD073]/40 bg-[#1FD073]/15";
  if (score >= 50) return "text-[#FFB020] border-[#FFB020]/40 bg-[#FFB020]/15";
  return "text-[#FF5C7A] border-[#FF5C7A]/40 bg-[#FF5C7A]/15";
}

function renderFileTree(nodes: FileNode[], depth = 0): React.ReactNode {
  return nodes.slice(0, 40).map((node) => (
    <div key={node.path} style={{ paddingLeft: `${depth * 14}px` }}>
      <div className="flex items-center gap-2 py-1 text-xs text-[#C7D3DF]">
        {node.type === "folder" ? (
          <FolderTree size={13} className="shrink-0 text-[#FFB020]" />
        ) : (
          <FileCode2 size={13} className="shrink-0 text-[#8FDCFF]" />
        )}
        <span className="truncate font-mono">{node.name}</span>
      </div>
      {node.children && node.children.length > 0 && depth < 2
        ? renderFileTree(node.children, depth + 1)
        : null}
    </div>
  ));
}

export function DashboardScanner({
  onScanComplete,
}: {
  onScanComplete?: () => void;
}) {
  const [repoInput, setRepoInput] = useState("");
  const [scanning, setScanning] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [scanId, setScanId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>("overview");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<{ from: string; text: string }[]>([]);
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
    setMessages([]);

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
            setActiveTab("overview");
            onScanComplete?.();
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

  async function handleChat(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = chatInput.trim();
    if (!question || !result || chatLoading) return;

    setMessages((prev) => [...prev, { from: "You", text: question }]);
    setChatInput("");
    setChatLoading(true);
    try {
      const response = await fetch("/api/v1/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, analysisResult: result }),
      });
      const data = await response.json();
      setMessages((prev) => [
        ...prev,
        {
          from: "Neptune",
          text:
            typeof data.answer === "string"
              ? data.answer
              : data.error || "Unable to answer right now.",
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { from: "Neptune", text: "Unable to reach AI chat right now." },
      ]);
    } finally {
      setChatLoading(false);
    }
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
    const repoFullName = result.repository?.fullName ?? result.projectName;
    const score = Math.round(result.insights.health);

    return (
      <div className="space-y-4">
        {/* Result Header */}
        <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#1FD073]">
                Scan Complete
              </p>
              <h2
                className="mt-0.5 text-2xl font-bold text-[#F4F7F5]"
                style={{ fontFamily: "var(--font-display), sans-serif" }}
              >
                {repoFullName}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`rounded-xl border px-3.5 py-1.5 text-sm font-extrabold ${scoreTone(score)}`}
              >
                {score}/100
              </span>
              {scanId && (
                <>
                  <Link
                    href={`/card/${scanId}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#0A0E12] px-3.5 py-2 text-xs font-bold text-[#F4F7F5] hover:border-[#1FD073]"
                  >
                    <ExternalLink size={13} />
                    Share Card
                  </Link>
                  <a
                    href={`/api/v1/cards/${scanId}/image?format=square&download=1`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#0A0E12] px-3.5 py-2 text-xs font-bold text-[#F4F7F5] hover:border-[#1FD073]"
                  >
                    <Download size={13} />
                    PNG
                  </a>
                </>
              )}
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-3.5 py-2 text-xs font-bold text-[#052E16]"
              >
                <RefreshCw size={13} />
                New Scan
              </button>
            </div>
          </div>

          {/* Sub-navigation Tabs */}
          <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#1E2936] pt-4">
            {(
              [
                ["overview", "Overview"],
                ["stack", "Tech Stack"],
                ["insights", "Insights"],
                ["structure", "Structure"],
                ["readme", "README"],
                ["chat", "AI Chat"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  activeTab === id
                    ? "bg-[#1FD073] text-[#052E16]"
                    : "bg-[#0A0E12] text-[#9CB0C4] hover:text-[#F4F7F5]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        {/* Active Result Tab */}
        {activeTab === "overview" && (
          <section className="space-y-4 rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
                AI Summary
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#E8EEF5]">{result.summary}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3.5">
                <p className="text-[11px] font-bold uppercase text-[#9CB0C4]">Files</p>
                <p className="mt-1 text-lg font-extrabold">{result.statistics.files}</p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3.5">
                <p className="text-[11px] font-bold uppercase text-[#9CB0C4]">Folders</p>
                <p className="mt-1 text-lg font-extrabold">{result.statistics.folders}</p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3.5">
                <p className="text-[11px] font-bold uppercase text-[#9CB0C4]">Maintainability</p>
                <p className="mt-1 text-lg font-extrabold text-[#1FD073]">
                  {Math.round(result.insights.maintainability)}%
                </p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3.5">
                <p className="text-[11px] font-bold uppercase text-[#9CB0C4]">Docs</p>
                <p className="mt-1 text-lg font-extrabold text-[#8FDCFF]">
                  {Math.round(result.insights.documentation)}%
                </p>
              </div>
            </div>
          </section>
        )}

        {activeTab === "stack" && (
          <section className="space-y-4 rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
                <Layers size={15} className="text-[#1FD073]" />
                Languages &amp; Frameworks
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.languages.map((lang) => (
                  <span
                    key={lang}
                    className="rounded-xl border border-[#1E2936] bg-[#0A0E12] px-3 py-1.5 text-xs font-bold text-[#F4F7F5]"
                  >
                    {lang}
                  </span>
                ))}
              </div>
            </div>
            {result.dependencies.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                  Key Dependencies ({result.dependencies.length})
                </h4>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {result.dependencies.slice(0, 24).map((dep) => (
                    <span
                      key={dep}
                      className="rounded-lg border border-[#1E2936] bg-[#0A0E12] px-2.5 py-1 font-mono text-[11px] text-[#C7D3DF]"
                    >
                      {dep}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === "insights" && (
          <section className="space-y-3 rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
              Health Checks &amp; Improvements
            </h3>
            {(result.healthChecks ?? []).length === 0 ? (
              <p className="text-sm text-[#9CB0C4]">No detailed health checks returned.</p>
            ) : (
              (result.healthChecks ?? []).map((check) => (
                <div
                  key={check.id}
                  className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-[#F4F7F5]">
                      {check.status === "pass" ? (
                        <CheckCircle2 size={15} className="text-[#1FD073]" />
                      ) : (
                        <AlertCircle size={15} className="text-[#FFB020]" />
                      )}
                      {check.title}
                    </span>
                    <span className="text-xs font-bold text-[#9CB0C4]">
                      {check.points}/{check.possiblePoints}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#C7D3DF]">{check.detail}</p>
                  {check.recommendation && check.status !== "pass" && (
                    <p className="mt-1.5 text-xs text-[#1FD073]">
                      Tip: {check.recommendation}
                    </p>
                  )}
                </div>
              ))
            )}
          </section>
        )}

        {activeTab === "structure" && (
          <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
              Project Structure
            </h3>
            <div className="max-h-96 overflow-y-auto rounded-xl border border-[#1E2936] bg-[#0A0E12] p-4">
              {renderFileTree(result.structure)}
            </div>
          </section>
        )}

        {activeTab === "readme" && (
          <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
              Generated README
            </h3>
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl border border-[#1E2936] bg-[#0A0E12] p-4 font-mono text-xs text-[#C7D3DF]">
              {result.readme || "No README generated for this repository."}
            </pre>
          </section>
        )}

        {activeTab === "chat" && (
          <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#9CB0C4]">
              <MessageSquare size={15} className="text-[#1FD073]" />
              Ask Neptune about {repoFullName}
            </h3>
            <div className="mb-4 max-h-72 space-y-2.5 overflow-y-auto rounded-xl border border-[#1E2936] bg-[#0A0E12] p-4">
              {messages.length === 0 ? (
                <p className="text-xs text-[#7B8FA3]">
                  Ask about architecture, entry points, dependencies, or what to improve.
                </p>
              ) : (
                messages.map((m, idx) => (
                  <div key={idx} className="text-xs">
                    <span
                      className={`font-bold ${
                        m.from === "You" ? "text-[#8FDCFF]" : "text-[#1FD073]"
                      }`}
                    >
                      {m.from}:{" "}
                    </span>
                    <span className="whitespace-pre-wrap text-[#E8EEF5]">{m.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleChat} className="flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a question about this repo…"
                className="flex-1 rounded-xl border border-[#1E2936] bg-[#0A0E12] px-3.5 py-2 text-xs text-[#F4F7F5] placeholder-[#7B8FA3] focus:border-[#1FD073] focus:outline-none"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2 text-xs font-bold text-[#052E16] disabled:opacity-60"
              >
                <Send size={13} />
                {chatLoading ? "…" : "Send"}
              </button>
            </form>
          </section>
        )}
      </div>
    );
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

