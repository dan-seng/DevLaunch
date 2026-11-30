"use client";

import Link from "next/link";
import { useState } from "react";
import { SettingsModal } from "./settings-modal";

import {
  GitCompareArrows,
  Plus,
  RefreshCw,
  RotateCw,
  Send,
  Share2,
  Settings,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";


export function TopBar({
  onNewScan,
  scanId,
  repoFullName,
  onRescan,
}: {
  onNewScan: () => void;
  scanId?: string | null;
  repoFullName?: string;
  onRescan?: () => void;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <header className="flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-outline-variant/50 bg-background/85 px-4 py-2 backdrop-blur-md md:px-6">
      <h1 className="min-w-0 break-all text-lg font-bold">{repoFullName ?? "Repository scan"}</h1>
      <div className="flex flex-wrap items-center gap-2">
        {scanId && (
          <>
            <Link
              href={`/dashboard?attach=${scanId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1FD073] px-2.5 py-1.5 text-xs font-bold text-[#052E16] transition-opacity hover:opacity-90"
            >
              <Send size={12} />
              Post to feed
            </Link>
            <Link
              href={`/card/${scanId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container/60 px-2.5 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/60"
            >
              <Share2 size={12} />
              Share card
            </Link>
            <a href={`/api/v1/cards/${scanId}/image?format=square&download=1`} aria-label="Download score card PNG" title="Download score card PNG" className="p-2">
              <Download size={16} />
            </a>
          </>
        )}

        {repoFullName && (
          <Link
            href={`/compare?repo=${encodeURIComponent(repoFullName)}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container/60 px-2.5 py-1.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/60"
          >
            <GitCompareArrows size={12} />
            Compare
          </Link>
        )}

        {onRescan && (
          <Button variant="ghost" size="sm" onClick={onRescan} className="gap-1 text-xs">
            <RotateCw size={12} />
            Rescan
          </Button>
        )}

        <Button variant="ghost" size="sm" onClick={onNewScan} className="gap-1 text-xs">
          {onRescan ? <Plus size={13} /> : <RefreshCw size={13} />}
          New Scan
        </Button>
        <Button variant="ghost" size="sm" title="Analyzer settings" aria-label="Analyzer settings" onClick={() => setSettingsOpen(true)}>
          <Settings size={16} />
        </Button>
        {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} showHistory={false} />}
      </div>
    </header>
  );
}
