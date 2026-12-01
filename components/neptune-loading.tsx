"use client";

import { useMemo } from "react";
import { Sparkles } from "lucide-react";
import { loadingSteps } from "@/data/loading-steps";
import styles from "./repo-loader.module.css";

function RepoGooeyLoader() {
  return (
    <div className={styles.wrapper} aria-hidden="true">
      <svg className={styles.gegga}>
        <defs>
          <filter id="gegga">
            <feGaussianBlur in="SourceGraphic" stdDeviation={7} result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -10"
              result="inreGegga"
            />
            <feComposite in="SourceGraphic" in2="inreGegga" operator="atop" />
          </filter>
        </defs>
      </svg>
      <svg className={styles.snurra} width={200} height={200} viewBox="0 0 200 200">
        <defs>
          <linearGradient id="linjärGradient">
            <stop className={styles.stopp1} offset={0} />
            <stop className={styles.stopp2} offset={1} />
          </linearGradient>
          <linearGradient
            y2={160}
            x2={160}
            y1={40}
            x1={40}
            gradientUnits="userSpaceOnUse"
            id="gradient"
            href="#linjärGradient"
          />
        </defs>
        <path
          className={styles.halvan}
          d="m 164,100 c 0,-35.346224 -28.65378,-64 -64,-64 -35.346224,0 -64,28.653776 -64,64 0,35.34622 28.653776,64 64,64 35.34622,0 64,-26.21502 64,-64 0,-37.784981 -26.92058,-64 -64,-64 -37.079421,0 -65.267479,26.922736 -64,64 1.267479,37.07726 26.703171,65.05317 64,64 37.29683,-1.05317 64,-64 64,-64"
        />
        <circle className={styles.strecken} cx={100} cy={100} r={64} />
      </svg>
      <svg className={styles.skugga} width={200} height={200} viewBox="0 0 200 200">
        <path
          className={styles.halvan}
          d="m 164,100 c 0,-35.346224 -28.65378,-64 -64,-64 -35.346224,0 -64,28.653776 -64,64 0,35.34622 28.653776,64 64,64 35.34622,0 64,-26.21502 64,-64 0,-37.784981 -26.92058,-64 -64,-64 -37.079421,0 -65.267479,26.922736 -64,64 1.267479,37.07726 26.703171,65.05317 64,64 37.29683,-1.05317 64,-64 64,-64"
        />
        <circle className={styles.strecken} cx={100} cy={100} r={64} />
      </svg>
    </div>
  );
}

export function NeptuneLoading({
  step,
  progress,
  repoName,
  error,
  onCancel,
  onRetry,
}: {
  step: number;
  progress?: number;
  repoName?: string;
  error?: string;
  onCancel?: () => void;
  onRetry?: () => void;
}) {
  const totalSteps = loadingSteps.length;
  const clampedStep = Math.max(0, Math.min(step, totalSteps - 1));
  const computedProgress = useMemo(() => {
    if (typeof progress === "number") return Math.max(5, Math.min(100, Math.round(progress)));
    return Math.min(95, Math.max(12, Math.round(((clampedStep + 1) / totalSteps) * 100)));
  }, [progress, clampedStep, totalSteps]);

  const currentStepLabel = loadingSteps[clampedStep] ?? "Analyzing repository…";

  return (
    <section
      aria-live="polite"
      className="mx-auto flex min-h-[60vh] w-full flex-col items-center justify-center py-10 text-center text-[#F4F7F5]"
      style={{ fontFamily: "var(--font-body), sans-serif" }}
    >
      <h2
        className="mt-2 text-2xl font-bold tracking-tight text-[#F4F7F5] sm:text-3xl"
        style={{ fontFamily: "var(--font-display), sans-serif" }}
      >
        {error
          ? "Oops! Scan hit a snag"
          : repoName
            ? repoName
            : "Analyzing codebase…"}
      </h2>

      <div className="my-8 flex justify-center">
        <RepoGooeyLoader />
      </div>

      {/* Stylized current step & progress */}
      <div className="w-full max-w-md space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="inline-flex items-center gap-2 text-[#E8EEF5]">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${error ? "bg-[#FF5C7A]" : "animate-pulse bg-[#ff8000]"
                }`}
            />
            {error ? error : currentStepLabel}
          </span>
          <span className="font-mono text-[#1FD073]">
            {clampedStep + 1}/{totalSteps} · {computedProgress}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${computedProgress}%`,
              backgroundColor: error ? "#FF5C7A" : "#1FD073",
            }}
          />
        </div>
      </div>

      {(onCancel || (error && onRetry)) && (
        <div className="mt-7 flex items-center justify-center gap-3">
          {error && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full bg-[#1FD073] px-5 py-2 text-xs font-bold text-[#052E16]"
            >
              Try again
            </button>
          )}
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-[#9CB0C4] transition-colors hover:border-[#FF5C7A]/60 hover:text-[#FF5C7A]"
            >
              {error ? "Back" : "Cancel scan"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
