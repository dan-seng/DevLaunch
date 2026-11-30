"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyCardLinkButton({ cardId }: { cardId: string }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    const url = `${window.location.origin}/card/${cardId}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#243242] bg-[#121820] px-4 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073]"
    >
      {copied ? <Check size={14} className="text-[#1FD073]" /> : <Copy size={14} />}
      {copied ? "Link copied!" : "Copy share link"}
    </button>
  );
}

