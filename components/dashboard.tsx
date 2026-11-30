"use client";

import dynamic from "next/dynamic";
import { FormEvent, useState } from "react";
import type { AnalysisResult } from "@/lib/analysis-types";
import { views } from "@/data/views";
import { TopBar } from "./top-bar";
import { OverviewView } from "./overview-view";
import { SummaryView } from "./summary-view";
import { TechStackView } from "./tech-stack-view";
import { StructureView } from "./structure-view";
import { ChatView } from "./chat-view";
import { ReadmeView } from "./readme-view";
import { InsightsView } from "./insights-view";
import type { DashboardView } from "@/data/types";


const ArchitectureView = dynamic(() => import("./architecture-view").then((module) => module.ArchitectureView));

export function Dashboard({
  analysisResult,
  activeView,
  setActiveView,
  onNewScan,
  messages,
  chatInput,
  setChatInput,
  askQuestion,
  chatLoading,
  chatSessions,
  onNewSession,
  onSelectSession,
  onStop,
  scanId,
  onRescan,
}: {
  analysisResult: AnalysisResult;
  activeView: DashboardView;
  setActiveView: (view: DashboardView) => void;
  onNewScan: () => void;
  messages: { from: string; text: string }[];
  chatInput: string;
  setChatInput: (value: string) => void;
  askQuestion: (event: FormEvent<HTMLFormElement>) => void;
  chatLoading: boolean;
  chatSessions: { id: string; label: string; messages: { from: string; text: string }[] }[];
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onStop: () => void;
  scanId?: string | null;
  onRescan?: () => void;
}) {
  const [sourceSelection, setSourceSelection] = useState<{ analysisId: string; revision?: string; path: string; line?: number }>();
  const currentSource = sourceSelection?.analysisId === analysisResult.analysisId && sourceSelection.revision === analysisResult.snapshot?.revision ? sourceSelection : undefined;
  const openSource = (path: string, line?: number) => {
    if (!analysisResult.snapshot?.files.some((file) => file.path === path)) return;
    setSourceSelection({ analysisId: analysisResult.analysisId, revision: analysisResult.snapshot.revision, path, line });
    setActiveView("Project Structure");
  };
  const isChat = activeView === "AI Chat";

  return (
    <section className="min-w-0 rounded-lg border border-[#243242] bg-[#121820] text-[#F4F7F5]">
        <TopBar
          onNewScan={onNewScan}
          scanId={scanId}
          repoFullName={analysisResult.repository?.fullName ?? analysisResult.projectName}
          onRescan={onRescan}
        />
        <nav aria-label="Repository views" className="flex flex-wrap gap-1 border-b border-[#243242] px-3 py-2">
          {views.map(({id,icon}) => <button key={id} type="button" aria-pressed={activeView === id}
            onClick={() => setActiveView(id)} className={`flex shrink-0 items-center gap-2 rounded px-3 py-2 text-sm ${activeView === id ? "bg-[#1FD073]/15 text-[#1FD073]" : "text-[#9CB0C4] hover:text-white"}`}>
            {icon}{id}
          </button>)}
        </nav>
        {isChat ? (
          <div className="flex h-[65svh] min-h-96 flex-col overflow-hidden">
            <ChatView
              key={chatSessions[0]?.id ?? ""}
              analysisResult={analysisResult}
              openSource={openSource}
              messages={messages}
              chatInput={chatInput}
              setChatInput={setChatInput}
              askQuestion={askQuestion}
              chatLoading={chatLoading}
              sessions={chatSessions}
              activeSessionId={chatSessions[0]?.id ?? ""}
              onNewSession={onNewSession}
              onSelectSession={onSelectSession}
              onStop={onStop}
            />
          </div>
        ) : (
          <div className="w-full min-w-0 flex-1 overflow-y-auto px-4 py-6 md:px-6 md:py-8">
            {activeView === "Overview" ? <OverviewView analysisResult={analysisResult} setActiveView={setActiveView} /> : null}
            {activeView === "AI Summary" ? <SummaryView analysisResult={analysisResult} openSource={openSource} /> : null}
            {activeView === "Tech Stack" ? <TechStackView analysisResult={analysisResult} openSource={openSource} /> : null}
            {activeView === "Project Structure" ? <StructureView key={`${analysisResult.analysisId}:${currentSource?.path}:${currentSource?.line}`} analysisResult={analysisResult} initialPath={currentSource?.path} initialLine={currentSource?.line} /> : null}
            {activeView === "Architecture Map" ? <ArchitectureView key={`${analysisResult.analysisId}:${analysisResult.snapshot?.revision}`} analysis={analysisResult} open={openSource} /> : null}
            {activeView === "README Generator" ? <ReadmeView analysisResult={analysisResult} /> : null}
            {activeView === "Insights" ? <InsightsView analysisResult={analysisResult} openSource={openSource} setActiveView={setActiveView} /> : null}
          </div>
        )}
    </section>
  );
}
