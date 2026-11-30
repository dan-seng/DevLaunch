"use client";

import { useEffect, useState } from "react";
import { REPOSITORY_SUMMARY_VERSION, type AnalysisResult } from "@/lib/analysis-types";
import {
  Activity,
  ArrowRight,
  Clock,
  FileCode2,
  FileText,
  FolderArchive,
  GitBranch,
  Layers,
  LoaderCircle,
  MessageSquare,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { GlassPanel } from "./glass-panel";
import { Badge } from "@/components/ui/badge";
import { MarkdownRenderer } from "./markdown-renderer";
import type { DashboardView } from "@/data/types";
import { countLanguageFiles } from "@/services/language.service";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { TechnologyLogo } from "./technology-logo";
import { RepositoryScoreDetails } from "./repository-score-details";
import { requestErrorMessage } from "@/lib/request-error";

const overviewLinks: { view: DashboardView; description: string; icon: React.ReactNode; tone: "ai" | "source" }[] = [
  { view: "AI Summary", description: "Read the full repository briefing and quality signals.", icon: <Sparkles size={20} />, tone: "ai" },
  { view: "Project Structure", description: "Browse folders, entry points, and source files.", icon: <GitBranch size={20} />, tone: "source" },
  { view: "AI Chat", description: "Ask questions about the code and its patterns.", icon: <MessageSquare size={20} />, tone: "ai" },
];

const packageTechnologyNames: Record<string, string> = {
  next: "Next.js",
  react: "React",
  "react-dom": "React",
  tailwindcss: "Tailwind CSS",
  "@google/genai": "Google Gemini",
  motion: "Motion",
  "@xyflow/react": "React Flow",
};

function flattenFilePaths(nodes: AnalysisResult["structure"]): string[] {
  return nodes.flatMap((node) => node.type === "file" ? [node.path] : flattenFilePaths(node.children ?? []));
}

function findReadmePath(analysisResult: AnalysisResult): string | undefined {
  const fromSnapshot = analysisResult.snapshot?.files.find(({ path }) => /(^|\/)readme(?:\.[^/]*)?$/i.test(path))?.path;
  if (fromSnapshot) return fromSnapshot;
  return flattenFilePaths(analysisResult.structure).find((path) => /(^|\/)readme(?:\.[^/]*)?$/i.test(path));
}

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/[*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function readmeIntroduction(markdown: string): string {
  let passedTitle = false;
  const paragraphs: string[] = [];

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\[!|^<a\s|^<p\s|^---+$/.test(line)) continue;
    if (/^#{1,6}\s/.test(line)) {
      if (passedTitle) break;
      passedTitle = true;
      continue;
    }
    if (!passedTitle && (line.startsWith("![") || line.startsWith("[!"))) continue;
    const cleaned = cleanMarkdownLine(line.replace(/^>\s*/, ""));
    if (cleaned) paragraphs.push(cleaned);
    if (paragraphs.join(" ").length >= 600) break;
  }

  return paragraphs.join(" ").slice(0, 680);
}

function readmeFeatureHighlights(markdown: string): string[] {
  const lines = markdown.split(/\r?\n/);
  const sectionIndex = lines.findIndex((line) => /^#{1,6}\s+(features|capabilities|highlights|what it does)\b/i.test(line.trim()));
  if (sectionIndex < 0) return [];

  const highlights: string[] = [];
  for (const line of lines.slice(sectionIndex + 1)) {
    if (/^#{1,6}\s/.test(line.trim())) break;
    const item = line.trim().match(/^[-*+]\s+(.+)/)?.[1];
    if (!item) continue;
    const cleaned = cleanMarkdownLine(item);
    if (cleaned) highlights.push(cleaned);
    if (highlights.length === 4) break;
  }
  return highlights;
}

function scoreTone(score: number) {
  if (score < 60) return { text: "text-overview-attention", fill: "bg-overview-attention" };
  if (score >= 80) return { text: "text-overview-source", fill: "bg-overview-source" };
  return { text: "text-overview-ai", fill: "bg-overview-ai" };
}

export function OverviewView({
  analysisResult,
  setActiveView,
}: {
  analysisResult: AnalysisResult;
  setActiveView: (view: DashboardView) => void;
}) {
  return <OverviewContent key={analysisResult.analysisId} analysisResult={analysisResult} setActiveView={setActiveView} />;
}

function OverviewContent({
  analysisResult,
  setActiveView,
}: {
  analysisResult: AnalysisResult;
  setActiveView: (view: DashboardView) => void;
}) {
  const { analysisId, projectName, repository, frameworks, statistics, entryPoints, dependencies, insights } = analysisResult;
  const summaryCacheKey = `devlaunch:ai-summary:${analysisId}:${analysisResult.snapshot?.revision ?? "no-revision"}:v${REPOSITORY_SUMMARY_VERSION}`;
  const [summary, setSummary] = useLocalStorage(summaryCacheKey, analysisResult.summaryVersion === REPOSITORY_SUMMARY_VERSION ? analysisResult.summary : "");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [readmeText, setReadmeText] = useState(analysisResult.repositoryReadmeExcerpt ?? "");

  const readmePath = findReadmePath(analysisResult);
  const snapshotRevision = analysisResult.snapshot?.revision;
  useEffect(() => {
    if (readmeText || !readmePath) return;

    const controller = new AbortController();
    const query = new URLSearchParams({ path: readmePath });
    if (snapshotRevision) query.set("revision", snapshotRevision);

    fetch(`/api/v1/analysis/${encodeURIComponent(analysisId)}/file?${query}`, { signal: controller.signal })
      .then(async (response) => response.ok ? response.json() as Promise<{ content?: string }> : null)
      .then((result) => {
        if (result?.content) setReadmeText(result.content.slice(0, 6000));
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [analysisId, readmePath, readmeText, snapshotRevision]);

  const filePaths = flattenFilePaths(analysisResult.structure);
  const languageFiles = countLanguageFiles(filePaths);
  const totalLanguageFiles = languageFiles.reduce((sum, language) => sum + language.count, 0);
  const languagesWithShare = languageFiles.map((language) => ({
    ...language,
    percent: totalLanguageFiles ? Math.round((language.count / totalLanguageFiles) * 100) : 0,
  }));
  const techProfile = [
    ["Frontend", frameworks.frontend],
    ["Backend", frameworks.backend],
    ["Database", frameworks.database],
    ["Authentication", frameworks.authentication],
    ["Deployment", frameworks.deployment],
  ].filter((item): item is [string, string] => Boolean(item[1]));
  const profileTechnologyNames = new Set(techProfile.map(([, value]) => value));
  const packageTechnologies = [...new Set(dependencies.map((dependency) => packageTechnologyNames[dependency]).filter((name): name is string => Boolean(name)))].filter((name) => !profileTechnologyNames.has(name));
  const scoreSignals = [
    { label: "Maintainability", score: insights.maintainability },
    { label: "Documentation", score: insights.documentation },
    { label: "Architecture", score: insights.architecture },
  ];

  async function generateBriefing() {
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const apiKey = localStorage.getItem("devlaunch-gemini-key");
      const response = await fetch(`/api/v1/analysis/${encodeURIComponent(analysisId)}/summary`, {
        method: "POST",
        headers: { ...(apiKey ? { "x-api-key": apiKey } : {}) },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not generate the repository briefing.");
      setSummary(typeof result.summary === "string" ? result.summary : "");
      if (!result.summary) setSummaryError("The report came back empty. Try again or open AI Summary for more options.");
    } catch (error) {
      setSummaryError(requestErrorMessage(error, "Could not generate the repository briefing."));
    } finally {
      setSummaryLoading(false);
    }
  }

  const repositoryDescription = repository?.description.trim();
  const introFromReadme = readmeIntroduction(readmeText);
  const readmeHighlights = readmeFeatureHighlights(readmeText);
  const profileIntro = repositoryDescription || introFromReadme || (readmePath && !readmeText ? "Reading the repository README…" : "No description was found in the GitHub metadata or README introduction. Use the detected stack, entry points, and project map below to inspect what is present in the repository.");
  const profileSource = repositoryDescription ? "GitHub description" : introFromReadme ? "README introduction" : null;
  const topLevelFolders = analysisResult.structure.filter((node) => node.type === "folder").slice(0, 8);

  return (
    <div className="space-y-6">
      <GlassPanel className="p-6">
        <div className="grid gap-6 md:grid-cols-[minmax(12rem,0.7fr)_minmax(0,2fr)] md:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Repository health score</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className={`font-mono text-5xl font-bold tabular-nums ${scoreTone(insights.health).text}`}>{insights.health}</span>
              <span className="text-sm text-on-surface-variant">/100</span>
            </div>
            <p className="mt-2 max-w-xs text-xs leading-5 text-on-surface-variant">Static signals from documentation, tests, CI, licensing, lockfiles, entry points, and folder layout.</p>
          </div>
          <dl className="grid gap-5 sm:grid-cols-3">
            {scoreSignals.map(({ label, score }) => {
              const tone = scoreTone(score);
              return <div key={label}>
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <dt className="text-xs text-on-surface-variant">{label}</dt>
                  <dd className={`font-mono text-sm font-semibold tabular-nums ${tone.text}`}>{score}<span className="ml-1 text-[10px] font-normal text-on-surface-variant">/100</span></dd>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-variant" role="progressbar" aria-label={`${label} score`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}>
                  <div className={`h-full rounded-full ${tone.fill}`} style={{ width: `${score}%` }} />
                </div>
              </div>;
            })}
          </dl>
        </div>
      </GlassPanel>

      <RepositoryScoreDetails analysis={analysisResult} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,0.8fr)]">
        <GlassPanel className="p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Repository briefing</p>
              <h2 className="text-3xl font-bold tracking-tight text-on-surface">{repository?.fullName || projectName}</h2>
              {repository && <a href={`https://github.com/${repository.fullName}`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline">Open repository on GitHub <ExternalLink size={12} aria-hidden="true" /></a>}
              {repository && <p className="mt-2 text-xs text-on-surface-variant">{repository.owner} · default branch <span className="font-mono">{repository.defaultBranch}</span> · {repository.stars.toLocaleString()} stars</p>}
            </div>
            <Badge variant="default" className="border-outline-variant bg-surface-variant">{statistics.files.toLocaleString()} files scanned</Badge>
          </div>

          <div className="mt-7 max-w-4xl">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-on-surface-variant">What this project does</p>
              {profileSource && <span className="rounded-full border border-overview-source/25 bg-overview-source/10 px-2 py-0.5 text-[10px] text-overview-source">From {profileSource}</span>}
              {!repositoryDescription && <span className="text-[10px] text-on-surface-variant">GitHub description not provided</span>}
            </div>
            <p className="text-base leading-7 text-on-surface">{profileIntro}</p>
            {readmeHighlights.length > 0 && <div className="mt-5">
              <p className="mb-2 text-xs font-semibold text-on-surface-variant">README highlights</p>
              <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                {readmeHighlights.map((highlight) => <li key={highlight} className="flex gap-2 text-xs leading-5 text-on-surface-variant">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-overview-source" />{highlight}
                </li>)}
              </ul>
            </div>}
          </div>

          <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 border-t border-outline-variant/60 pt-5 text-xs text-on-surface-variant">
            <span className="w-full text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/80">Repository scale</span>
            <span className="flex items-center gap-2"><FileCode2 size={14} />{statistics.linesOfCode.toLocaleString()} lines</span>
            <span className="flex items-center gap-2"><FolderArchive size={14} />{statistics.folders.toLocaleString()} folders</span>
            <span className="flex items-center gap-2"><Layers size={14} />{dependencies.length} detected dependencies</span>
            {statistics.totalSize > 0 && <span className="flex items-center gap-2"><Clock size={14} />{(statistics.totalSize / 1024 / 1024).toFixed(1)} MB downloaded</span>}
          </div>
        </GlassPanel>

        <GlassPanel className="p-6">
          <div className="mb-5 flex items-center gap-2">
            <Activity size={16} className="text-overview-source" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-on-surface">Detected stack</h3>
          </div>
          {techProfile.length ? (
            <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
              {techProfile.map(([role, value]) => <div key={role} className="flex items-center gap-3 rounded-xl border border-outline-variant/50 bg-surface-container-high/50 p-2.5">
                <TechnologyLogo name={value} />
                <div className="min-w-0"><dt className="text-[10px] text-on-surface-variant">{role}</dt><dd className="truncate text-sm font-medium text-on-surface">{value}</dd></div>
              </div>)}
            </dl>
          ) : <p className="text-sm leading-6 text-on-surface-variant">No framework or platform was identified from the repository configuration.</p>}
          {packageTechnologies.length > 0 && <div className="mt-4 border-t border-outline-variant/50 pt-4">
            <p className="mb-2 text-[10px] font-semibold text-on-surface-variant">Core packages from package.json</p>
            <div className="flex flex-wrap gap-2">
              {packageTechnologies.map((technology) => <span key={technology} className="inline-flex items-center gap-1.5 rounded-full border border-outline-variant/60 py-1 pl-1 pr-2.5 text-xs text-on-surface">
                <TechnologyLogo name={technology} size={14} />{technology}
              </span>)}
            </div>
          </div>}
          <div className="mt-5">
            <p className="mb-3 text-xs font-semibold text-on-surface-variant">Languages by file count</p>
            {languagesWithShare.length ? <ul className="max-h-52 space-y-2.5 overflow-y-auto pr-1">
              {languagesWithShare.map((language) => <li key={language.name}>
                <div className="mb-1 flex items-center gap-2 text-xs">
                  <TechnologyLogo name={language.name} size={14} />
                  <span className="min-w-0 flex-1 truncate text-on-surface">{language.name}</span>
                  <span className="font-mono tabular-nums text-on-surface-variant">{language.count} {language.count === 1 ? "file" : "files"}</span>
                  <span className="w-9 text-right font-mono tabular-nums text-on-surface-variant">{language.percent}%</span>
                </div>
                <div className="h-1 overflow-hidden rounded-full bg-surface-variant"><div className="h-full rounded-full bg-overview-source" style={{ width: `${language.percent}%` }} /></div>
              </li>)}
            </ul> : <p className="text-xs text-on-surface-variant">No source languages were detected.</p>}
          </div>
        </GlassPanel>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(18rem,0.8fr)]">
        <GlassPanel className="p-6 md:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-overview-ai/10 text-overview-ai"><Sparkles size={17} aria-hidden="true" /></span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-overview-ai">Code-backed briefing</p>
                <h3 className="mt-1 text-xl font-bold text-on-surface">What the repository tells us</h3>
              </div>
            </div>
            {!summary && <button className="architecture-button" onClick={() => void generateBriefing()} disabled={summaryLoading}>
              {summaryLoading ? <LoaderCircle size={14} className="animate-spin text-overview-ai motion-reduce:animate-none" aria-hidden="true" /> : <Sparkles size={14} className="text-overview-ai" aria-hidden="true" />}
              {summaryLoading ? "Reading the repository…" : "Generate full briefing"}
            </button>}
          </div>
          {summary ? <MarkdownRenderer text={summary} /> : <p className="max-w-2xl text-sm leading-6 text-on-surface-variant">Generate a code-aware briefing. It reads relevant implementation files alongside the README, traces the project’s main flows where the source supports it, and cites the files behind its claims.</p>}
          {summaryError && <p className="mt-4 text-sm text-error" role="alert">{summaryError}</p>}
        </GlassPanel>

        <GlassPanel className="p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-overview-source">Start here</p>
              <h3 className="mt-1 text-lg font-bold text-on-surface">Entry points</h3>
            </div>
            <button className="architecture-link inline-flex items-center gap-1 text-xs" onClick={() => setActiveView("Project Structure")}>Browse files <ArrowRight size={13} /></button>
          </div>
          {entryPoints.length ? <ul className="space-y-2">
              {entryPoints.slice(0, 6).map((path) => <li key={path} className="flex items-start gap-2 rounded-md bg-surface-container-high/60 px-3 py-2 text-xs">
              <FileText size={13} className="mt-0.5 shrink-0 text-overview-source" aria-hidden="true" /><code className="break-all text-on-surface">{path}</code>
            </li>)}
            {entryPoints.length > 6 && <li className="text-xs text-on-surface-variant">And {entryPoints.length - 6} more detected entry points.</li>}
          </ul> : <p className="text-sm leading-6 text-on-surface-variant">No conventional entry-point files were identified. Open the project structure to browse the repository.</p>}
          {!!dependencies.length && <div className="mt-5 border-t border-outline-variant/60 pt-4">
            <h4 className="mb-2 text-xs font-semibold text-on-surface-variant">Detected dependencies · {dependencies.length}</h4>
            <div className="flex flex-wrap gap-1.5">
              {dependencies.slice(0, 8).map((dependency) => <span key={dependency} className="rounded-md border border-outline-variant/60 px-2 py-1 font-mono text-[10px] text-on-surface">{dependency}</span>)}
              {dependencies.length > 8 && <span className="px-1 py-1 text-[10px] text-on-surface-variant">+{dependencies.length - 8} more</span>}
            </div>
          </div>}
          {!!topLevelFolders.length && <div className="mt-5 border-t border-outline-variant/60 pt-4">
            <h4 className="mb-3 text-xs font-semibold text-on-surface-variant">Top-level folders</h4>
            <ul className="space-y-2">
              {topLevelFolders.map((folder) => {
                const preview = (folder.children ?? []).slice(0, 3).map((child) => child.type === "folder" ? `${child.name}/` : child.name);
                return <li key={folder.path} className="rounded-lg bg-overview-source/[0.06] px-3 py-2">
                  <code className="text-xs font-semibold text-on-surface">{folder.name}/</code>
                  {preview.length > 0 && <p className="mt-1 truncate text-[10px] leading-4 text-on-surface-variant">{preview.join(" · ")}{(folder.children?.length ?? 0) > 3 ? " · …" : ""}</p>}
                </li>;
              })}
            </ul>
          </div>}
        </GlassPanel>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {overviewLinks.map(({ view, description, icon, tone }) => (
          <button key={view} onClick={() => setActiveView(view)} className="group rounded-xl border border-outline-variant/40 bg-surface-container-high/70 p-5 text-left transition-colors hover:border-outline-variant hover:bg-surface-container-highest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <div className={`mb-5 flex size-10 items-center justify-center rounded-xl ${tone === "ai" ? "bg-overview-ai/10 text-overview-ai" : "bg-overview-source/10 text-overview-source"}`}>{icon}</div>
            <h3 className="font-semibold text-on-surface">{view}</h3>
            <p className="mt-2 text-sm leading-6 text-on-surface-variant">{description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
