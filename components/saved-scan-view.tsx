"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Clock, Share2 } from "lucide-react";
import type { AnalysisResult } from "@/lib/analysis-types";
import type { DashboardView } from "@/data/types";
import { Dashboard } from "@/components/dashboard";

export function SavedScanView({
  scanId,
  result,
  savedAt,
}: {
  scanId: string;
  result: AnalysisResult;
  savedAt: string;
}) {
  const router = useRouter();
  const [activeView, setActiveView] = useState<DashboardView>("Overview");
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [messages, setMessages] = useState<{ from: string; text: string }[]>([]);

  async function askQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const question = chatInput.trim();
    if (!question || chatLoading) return;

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
        { from: "Neptune", text: "Unable to reach chat right now." },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  const formattedDate = new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(savedAt));

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/60 bg-surface-container/80 px-4 py-2 text-xs text-on-surface-variant md:px-6">
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 font-medium text-on-surface transition-colors hover:text-primary"
        >
          <ArrowLeft size={14} />
          Back to Scan History
        </Link>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <Clock size={13} />
            Saved {formattedDate} · Loaded from history
          </span>
          <Link
            href={`/card/${scanId}`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary/15 px-2.5 py-1 font-semibold text-primary transition-colors hover:bg-primary/25"
          >
            <Share2 size={12} />
            Share Card
          </Link>
        </div>
      </div>
      <Dashboard
        analysisResult={result}
        activeView={activeView}
        setActiveView={setActiveView}
        onNewScan={() => router.push("/scan")}
        messages={messages}
        chatInput={chatInput}
        setChatInput={setChatInput}
        askQuestion={askQuestion}
        chatLoading={chatLoading}
        chatSessions={[{ id: result.analysisId, label: result.projectName, messages }]}
        onNewSession={() => setMessages([])}
        onSelectSession={() => undefined}
        onStop={() => setChatLoading(false)}
      />
    </div>
  );
}

