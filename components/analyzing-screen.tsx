"use client";

import { NeptuneLoading } from "@/components/neptune-loading";

export function AnalyzingScreen({
  progress,
  step,
  error,
  onCancel,
  onRetry,
}: {
  progress: number;
  step: number;
  error?: string;
  onCancel?: () => void;
  onRetry?: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#0A0E12] px-4 py-10 text-[#F4F7F5]">
      <div className="w-full max-w-2xl">
        <NeptuneLoading
          progress={progress}
          step={step}
          error={error}
          onCancel={onCancel}
          onRetry={onRetry}
        />
      </div>
    </main>
  );
}
