"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Plus, Zap, Code, ArrowUp, Square, Copy, Check } from "lucide-react";
import { TypingMarkdown } from "./typing-markdown";
import type { AnalysisResult } from "@/lib/analysis-types";

function parseChatAnswer(text: string) {
  const section = text.match(/(?:^|\n)\*\*Sources consulted\*\*\s*\n([\s\S]*)$/);
  if (!section) return { answer: text, sources: [] as { id: string; path: string; start: number; end: number }[] };
  const sources = section[1].split("\n").flatMap((line) => {
    const item = line.match(/^\s*-\s+\[(S\d+)\]\s+`([^`]+)`\s*$/);
    if (!item) return [];
    const location = item[2].match(/^(.*):(\d+)-(\d+)$/);
    return location ? [{ id: item[1], path: location[1], start: Number(location[2]), end: Number(location[3]) }] : [];
  });
  return { answer: text.slice(0, section.index).trim(), sources };
}

function ThinkingDots() {
  return (
    <div className="flex items-center gap-1.5 py-3">
      <div className="flex items-center gap-1">
        <span className="size-1.5 rounded-full bg-on-surface/40 animate-bounce" style={{ animationDelay: "0ms" }} />
        <span className="size-1.5 rounded-full bg-on-surface/40 animate-bounce" style={{ animationDelay: "150ms" }} />
        <span className="size-1.5 rounded-full bg-on-surface/40 animate-bounce" style={{ animationDelay: "300ms" }} />
      </div>
    </div>
  );
}

export function ChatView({
  analysisResult,
  openSource,
  messages,
  chatInput,
  setChatInput,
  askQuestion,
  chatLoading,
  sessions,
  activeSessionId,
  onNewSession,
  onSelectSession,
  onStop,
}: {
  analysisResult: AnalysisResult;
  openSource: (path: string, line?: number) => void;
  messages: { from: string; text: string }[];
  chatInput: string;
  setChatInput: (value: string) => void;
  askQuestion: (event: FormEvent<HTMLFormElement>) => void;
  chatLoading: boolean;
  sessions: { id: string; label: string; messages: { from: string; text: string }[] }[];
  activeSessionId: string;
  onNewSession: () => void;
  onSelectSession: (id: string) => void;
  onStop?: () => void;
}) {
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [messageCopied, setMessageCopied] = useState<Record<number, boolean>>({});
  const [codeCopied, setCodeCopied] = useState<Record<number, boolean>>({});
  const [initialMessageCount] = useState(messages.length);

  useEffect(() => {
    const pane = messagesRef.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [messages, chatLoading]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const form = e.currentTarget.closest("form");
        if (form) form.requestSubmit();
      }
    },
    [],
  );

  const extractAllCode = (text: string) => {
    const blocks: string[] = [];
    const regex = /```\w*\n([\s\S]*?)```/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      blocks.push(match[1].trim());
    }
    return blocks.join("\n\n");
  };

  const handleCopyMessage = (index: number, text: string) => {
    navigator.clipboard.writeText(text);
    setMessageCopied((prev) => ({ ...prev, [index]: true }));
    setTimeout(() => setMessageCopied((prev) => ({ ...prev, [index]: false })), 2000);
  };

  const handleCopyCode = (index: number, text: string) => {
    const code = extractAllCode(text);
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCodeCopied((prev) => ({ ...prev, [index]: true }));
    setTimeout(() => setCodeCopied((prev) => ({ ...prev, [index]: false })), 2000);
  };

  const repositoryName = analysisResult.repository?.fullName || analysisResult.projectName;
  const starterQuestions = [
    "What does this project do? Trace a real code path.",
    "Where does the application start, and what does it call next?",
    "How are the main modules connected?",
    "Where is a key feature implemented? Show the files involved.",
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-1 overflow-hidden">
        <div className="hidden w-72 shrink-0 flex-col border-r border-outline-variant/50 bg-background md:flex">
          <div className="border-b border-outline-variant/30 p-4">
            <button
              onClick={onNewSession}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant/50 bg-overlay py-2.5 text-sm text-on-surface/80 transition-all hover:bg-surface-container active:scale-[0.98]"
            >
              <Plus size={16} />
              <span>New Conversation</span>
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sessions.map((session) => (
              <button
                key={session.id}
                onClick={() => onSelectSession(session.id)}
                className={`w-full rounded-lg px-3 py-2.5 text-left text-xs transition-all ${
                  session.id === activeSessionId
                    ? "bg-overlay font-semibold text-on-surface"
                    : "text-on-surface-variant hover:bg-overlay hover:text-on-surface"
                }`}
              >
                <span className="line-clamp-1 leading-relaxed">
                  {session.label || "New conversation"}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col bg-background min-w-0">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/50 px-4 py-3 md:px-8">
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-on-surface">Chat about {repositoryName}</h1>
              <p className="mt-0.5 text-xs text-on-surface-variant">Answers are grounded in retrieved code and cite the files used.</p>
            </div>
            <button onClick={onNewSession} className="inline-flex items-center gap-2 rounded-lg border border-outline-variant px-3 py-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container md:hidden"><Plus size={14} />New chat</button>
          </header>
          <div ref={messagesRef} className="flex-1 space-y-6 overflow-y-auto px-4 py-6 md:px-8 md:py-8">
            {messages.length === 0 ? (
              <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center py-8">
                <div className="mb-6 flex size-11 items-center justify-center rounded-xl border border-overview-ai/30 bg-overview-ai/10 text-overview-ai"><Zap size={20} /></div>
                <p className="text-xs font-medium uppercase tracking-wider text-overview-ai">Repository code assistant</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight text-on-surface">What do you want to understand?</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-on-surface-variant">Ask about a feature, route, symbol, or code path. Reporbit searches the scanned source and includes links to the files it used.</p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">{starterQuestions.map((prompt) => <button key={prompt} type="button" onClick={() => { setChatInput(prompt); textareaRef.current?.focus(); }} className="rounded-xl border border-outline-variant bg-surface-container-low p-3 text-left text-xs leading-relaxed text-on-surface-variant transition-colors hover:border-overview-ai/50 hover:bg-surface-container-high hover:text-on-surface">{prompt}</button>)}</div>
              </div>
            ) : null}
            {messages.map((msg, i) => (
              <div key={i} className={`flex ${msg.from === "You" ? "justify-end" : "justify-start"} group`}>
                <div className={msg.from === "You" ? "max-w-[80%]" : "max-w-[90%] w-full"}>
                  <div
                    className={`flex items-center gap-2 mb-3 ${msg.from === "You" ? "justify-end" : ""}`}
                  >
                    {msg.from === "AI" && (
                      <div className="flex size-6 items-center justify-center rounded bg-surface-container">
                        <Zap size={13} className="text-on-surface" />
                      </div>
                    )}
                    <span className={`text-xs ${msg.from === "AI" ? "font-semibold uppercase tracking-wider text-on-surface/70" : "font-semibold text-on-surface/70"}`}>
                      {msg.from === "AI" ? "Reporbit AI" : "You"}
                    </span>
                    {msg.from === "AI" && (
                      <div className="ml-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          onClick={() => handleCopyMessage(i, msg.text)}
                          className="rounded p-1 text-on-surface-variant/50 transition-colors hover:bg-overlay hover:text-on-surface/80"
                          title="Copy message"
                        >
                          {messageCopied[i] ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                        {extractAllCode(msg.text) && (
                          <button
                            onClick={() => handleCopyCode(i, msg.text)}
                            className="rounded p-1 text-on-surface-variant/50 transition-colors hover:bg-overlay hover:text-on-surface/80"
                            title="Copy code only"
                          >
                            {codeCopied[i] ? <Check size={12} /> : <Code size={12} />}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {msg.from === "You" ? (
                    <div className="rounded-2xl rounded-tr-sm border border-outline-variant/50 bg-surface-container px-5 py-3.5 text-sm text-on-surface shadow-lg">
                      <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                    </div>
                  ) : (
                    <div className="rounded-2xl rounded-tl-sm border border-outline-variant/30 bg-surface-container-low/60 px-6 py-5 text-sm text-on-surface/90 shadow-xl">
                      <TypingMarkdown text={parseChatAnswer(msg.text).answer} animate={i >= initialMessageCount && !msg.text.startsWith("Error:")}>
                      {parseChatAnswer(msg.text).sources.length > 0 && <div className="mt-4 border-t border-outline-variant pt-3"><h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Source files</h3><div className="flex flex-wrap gap-2">{parseChatAnswer(msg.text).sources.map((source) => <button key={`${source.id}:${source.path}`} type="button" onClick={() => openSource(source.path, source.start)} className="max-w-full truncate rounded-md border border-overview-source/30 bg-overview-source/5 px-2.5 py-1.5 text-left font-mono text-[11px] text-overview-source hover:bg-overview-source/10" title={`${source.path}:${source.start}-${source.end}`}>[{source.id}] {source.path}:{source.start}-{source.end}</button>)}</div></div>}
                      </TypingMarkdown>
                      {msg.text.startsWith("Error:") && <button type="button" className="mt-3 rounded-lg border border-outline-variant px-3 py-2 text-xs" disabled={chatLoading} onClick={() => { const previousQuestion = messages.slice(0, i).findLast((message) => message.from === "You"); if (previousQuestion) { setChatInput(previousQuestion.text); textareaRef.current?.focus(); } }}>Edit and retry</button>}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {chatLoading && (
              <div className="flex justify-start">
                <div className="max-w-[90%] w-full">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="flex size-6 items-center justify-center rounded bg-surface-container">
                      <Zap size={13} className="text-on-surface" />
                    </div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-on-surface/70">
                      Reporbit AI
                    </span>
                  </div>
                  <div className="rounded-2xl rounded-tl-sm border border-outline-variant/30 bg-surface-container-low/60 px-6 py-5 shadow-xl">
                    <ThinkingDots />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-outline-variant/50 bg-gradient-to-t from-background via-background to-background px-4 pt-4 pb-6 md:px-6">
            <form onSubmit={askQuestion} className="mx-auto max-w-4xl">
              <div className="rounded-2xl border border-outline-variant/60 bg-surface-container p-2 shadow-2xl transition-all focus-within:border-outline">
                <textarea
                  ref={textareaRef}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask about a feature, file, route, or code path…"
                  rows={1}
                  className="w-full resize-none bg-transparent px-4 py-3 text-sm text-on-surface outline-none placeholder:text-on-surface-variant/50"
                  style={{ minHeight: "52px", maxHeight: "200px" }}
                  onInput={(e) => {
                    const el = e.currentTarget;
                    el.style.height = "auto";
                    el.style.height = el.scrollHeight + "px";
                  }}
                />
                <div className="flex items-center justify-between px-2 pb-1">
                  <span className="px-2 text-[10px] text-on-surface-variant">Scanned repository context · Markdown supported</span>
                  <div className="flex items-center gap-3">
                    <button
                      type={chatLoading ? "button" : "submit"}
                      onClick={chatLoading ? onStop : undefined}
                      disabled={!chatLoading && !chatInput.trim()}
                      className="flex size-9 items-center justify-center rounded-xl bg-on-surface text-surface shadow-lg transition-all hover:brightness-90 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      {chatLoading ? <Square size={14} /> : <ArrowUp size={16} />}
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-center text-[10px] text-on-surface-variant/60">
                Answers can be incomplete; use the source links to verify details in the repository.
              </p>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
