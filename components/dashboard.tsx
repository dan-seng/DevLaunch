"use client";

import dynamic from "next/dynamic";
import { FormEvent, useState } from "react";
import type { AnalysisResult } from "@/lib/analysis-types";
import { Sidebar } from "./sidebar";
import { TopBar } from "./top-bar";
import { OverviewView } from "./overview-view";
import { SummaryView } from "./summary-view";
import { TechStackView } from "./tech-stack-view";
import { StructureView } from "./structure-view";
import { ChatView } from "./chat-view";
import { ReadmeView } from "./readme-view";
import { InsightsView } from "./insights-view";
import type { DashboardView } from "@/data/types";
import { useLocalStorage } from "@/hooks/use-local-storage";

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
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useLocalStorage<boolean>("dashboard-sidebar-collapsed", false);
  const [sourceSelection, setSourceSelection] = useState<{ analysisId: string; revision?: string; path: string; line?: number }>();
  const currentSource = sourceSelection?.analysisId === analysisResult.analysisId && sourceSelection.revision === analysisResult.snapshot?.revision ? sourceSelection : undefined;
  const openSource = (path: string, line?: number) => {
    if (!analysisResult.snapshot?.files.some((file) => file.path === path)) return;
    setSourceSelection({ analysisId: analysisResult.analysisId, revision: analysisResult.snapshot.revision, path, line });
    setActiveView("Project Structure");
  };
  const isChat = activeView === "AI Chat";

  return (
    <main className="h-screen overflow-hidden bg-background text-on-surface">
      <Sidebar
        activeView={activeView}
        setActiveView={setActiveView}
        mobileOpen={mobileMenuOpen}
        onMobileClose={() => setMobileMenuOpen(false)}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((previous) => !previous)}
      />
      <section className={`flex h-screen flex-col overflow-hidden transition-[margin-left] duration-200 ease-out motion-reduce:transition-none ${sidebarCollapsed ? "lg:ml-[80px]" : "lg:ml-[280px]"}`}>
        <TopBar onNewScan={onNewScan} onMenuClick={() => setMobileMenuOpen(true)} />
        {isChat ? (
          <div className="flex flex-1 flex-col overflow-hidden">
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
          <div className="mx-auto w-full max-w-[1440px] flex-1 overflow-y-auto px-4 py-6 md:px-6 md:py-8">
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
    </main>
  );
}
