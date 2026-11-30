"use client"

import { Check, RefreshCw, ArrowLeft } from "lucide-react"
import { LogoMark } from "./logo-mark"
import { loadingSteps } from "@/data/loading-steps"

export function AnalyzingScreen({ progress, step, error, onCancel, onRetry }: { progress: number; step: number; error?: string; onCancel?: () => void; onRetry?: () => void }) {
  return (
    <section className="grid min-h-96 place-items-center overflow-hidden rounded-lg bg-background px-4 text-on-surface">
      <div className="absolute left-[-10%] top-[-10%] size-[40%] rounded-full bg-overlay blur-[120px]" />
      <div className="absolute bottom-[-10%] right-[-10%] size-[40%] rounded-full bg-overlay blur-[120px]" />
      <div className="relative z-10 w-full max-w-[480px] animate-[fade-up_0.45s_ease-out]">
        <div className="mb-6 flex items-center justify-between">
          <button
            onClick={onCancel}
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-on-surface-variant transition-all hover:bg-overlay hover:text-on-surface"
          >
            <ArrowLeft size={16} />
            Back
          </button>
          <div className="h-8 w-8">
            <LogoMark />
          </div>
        </div>
        <div className="overflow-hidden rounded-xl border border-outline-variant bg-surface-container-high/40 shadow-2xl backdrop-blur-xl">
          <div className="flex items-end justify-between border-b border-outline-variant bg-surface-container-high/60 p-5">
            <div>
              <span className="text-xs uppercase tracking-widest text-on-surface-variant font-mono">Operation Status</span>
              <h2 className="text-2xl font-bold text-on-surface">{error ? "Analysis stopped" : "Analyzing Project..."}</h2>
            </div>
            <span className="text-2xl font-black text-on-surface">{progress}%</span>
          </div>
          <div className="space-y-5 p-6">
            {loadingSteps.map((label, index) => {
              const complete = index < step;
              const active = index === step && !error;
              return (
                <div key={label} className="flex items-center gap-4">
                  <div className="flex size-6 items-center justify-center">
                    {complete ? (
                      <div className="flex size-6 items-center justify-center rounded-full border border-outline-variant bg-overlay">
                        <Check size={14} className="text-on-surface" />
                      </div>
                    ) : active ? (
                      <RefreshCw size={20} className="animate-spin text-on-surface" style={{ animationDuration: "2s" }} />
                    ) : (
                      <div className="flex size-6 items-center justify-center rounded-full border border-outline-variant">
                        <div className="size-1.5 rounded-full bg-outline-variant" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <p
                      className={
                        complete
                          ? "text-on-surface-variant line-through opacity-50"
                          : active
                            ? "font-semibold text-on-surface"
                            : "text-on-surface-variant opacity-40"
                      }
                    >
                      {label}
                    </p>
                    {active ? (
                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-overlay">
                        <div className="h-full w-2/3 rounded-full bg-on-surface progress-shimmer" />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        {error ? (
          <div role="alert" aria-label="Analysis error" className="mt-6 rounded-lg border border-error/30 bg-error/10 p-4 text-center text-sm text-error">
            <p>{error}</p>
            {onRetry && <button type="button" onClick={onRetry} className="mx-auto mt-3 flex items-center gap-2 rounded-lg border border-outline-variant px-3 py-2 text-on-surface"><RefreshCw size={14} />Retry analysis</button>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
