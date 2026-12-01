"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ExternalLink, Share2 } from "lucide-react";
import { LogoMark } from "@/components/logo-mark";
import type { SkillRadarAxis } from "@/lib/skill-radar";

interface FifaProfileCardProps {
  name: string;
  username: string;
  avatarUrl?: string;
  ovr: number;
  bestStreak: number;
  topLanguage?: string;
  axes: SkillRadarAxis[];
  showShareBar?: boolean;
  size?: "sm" | "lg";
}

function getSpecialtyLabel(language?: string): { tag: string; dotColor: string } {
  const lang = (language ?? "").toLowerCase();
  if (lang.includes("javascript") || lang.includes("typescript")) {
    return { tag: "ELECTRIC", dotColor: "#2DD4BF" };
  }
  if (lang.includes("python") || lang.includes("dart") || lang.includes("go")) {
    return { tag: "VELOCITY", dotColor: "#38BDF8" };
  }
  if (lang.includes("rust") || lang.includes("c++") || lang.includes("java")) {
    return { tag: "FORGED", dotColor: "#1FD073" };
  }
  return { tag: "BUILDER", dotColor: "#2DD4BF" };
}

function getCrestTitle(ovr: number, bestStreak: number): string {
  if (bestStreak >= 100) return "UNBREAKABLE";
  if (ovr >= 85) return "ICONIC";
  if (ovr >= 70) return "PRIME";
  return "RISING";
}

export function FifaProfileCard({
  name,
  username,
  avatarUrl,
  ovr,
  bestStreak,
  topLanguage,
  axes,
  showShareBar = true,
  size = "sm",
}: FifaProfileCardProps) {
  const [copied, setCopied] = useState(false);

  const orderedCodes = ["SHP", "CON", "RNG", "DEP", "IMP", "COL"] as const;
  const scoreByCode = new Map<string, number>();
  for (const axis of axes) {
    const code = axis.label.split(" · ")[0]?.trim();
    if (code) scoreByCode.set(code, axis.score);
  }

  const topAxis =
    axes.length > 0
      ? axes.reduce((best, cur) => (cur.score > best.score ? cur : best), axes[0])
      : undefined;
  const topCode = topAxis?.label.split(" · ")[0]?.trim() || "SHP";
  const specialty = getSpecialtyLabel(topLanguage);
  const crestTitle = getCrestTitle(ovr, bestStreak);
  const initial = (name || username || "D").charAt(0).toUpperCase();

  const leftStats = orderedCodes.slice(0, 3);
  const rightStats = orderedCodes.slice(3, 6);
  const sharePath = `/u/${encodeURIComponent(username)}`;

  async function handleCopyShareLink() {
    const url =
      typeof window !== "undefined" ? `${window.location.origin}${sharePath}` : sharePath;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: ignore if clipboard is unavailable
    }
  }

  const isLarge = size === "lg";

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div
        className={`group relative select-none transition-transform duration-300 hover:scale-[1.03] ${
          isLarge ? "w-[276px]" : "w-[224px]"
        }`}
        style={{
          animation: "neptuneCardFloat 4.2s ease-in-out infinite",
          filter:
            "drop-shadow(0 18px 30px rgba(0, 0, 0, 0.65)) drop-shadow(0 0 18px rgba(45, 212, 191, 0.16))",
        }}
        aria-label={`${name} OVR ${ovr} Neptune profile card`}
      >
        <style>{`
          @keyframes neptuneCardFloat {
            0%, 100% {
              transform: translateY(0px) rotate(1.1deg);
            }
            50% {
              transform: translateY(-7px) rotate(0.3deg);
            }
          }
        `}</style>

        <div className={`relative ${isLarge ? "h-[368px] w-[276px]" : "h-[300px] w-[224px]"}`}>
          {/* Neptune Abyssal Shield SVG Background */}
          <svg
            viewBox="0 0 260 348"
            className="absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="neptuneShieldBase" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#122B3A" />
                <stop offset="42%" stopColor="#0C1E2B" />
                <stop offset="78%" stopColor="#091620" />
                <stop offset="100%" stopColor="#061018" />
              </linearGradient>
              <linearGradient id="neptuneShieldBorder" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2DD4BF" />
                <stop offset="50%" stopColor="#1FD073" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
              <linearGradient id="neptuneInnerRim" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#7CF7E4" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#1FD073" stopOpacity="0.22" />
              </linearGradient>
              <radialGradient id="neptuneTopGlow" cx="65%" cy="25%" r="55%">
                <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
              </radialGradient>
              <clipPath id="neptuneShieldClip">
                <path d="M 130 8 C 154 24, 198 30, 240 34 C 246 35, 250 39, 250 45 L 250 284 C 250 298, 242 306, 224 313 C 186 327, 152 332, 130 342 C 108 332, 74 327, 36 313 C 18 306, 10 298, 10 284 L 10 45 C 10 39, 14 35, 20 34 C 62 30, 106 24, 130 8 Z" />
              </clipPath>
            </defs>

            {/* Outer Shield */}
            <path
              d="M 130 8 C 154 24, 198 30, 240 34 C 246 35, 250 39, 250 45 L 250 284 C 250 298, 242 306, 224 313 C 186 327, 152 332, 130 342 C 108 332, 74 327, 36 313 C 18 306, 10 298, 10 284 L 10 45 C 10 39, 14 35, 20 34 C 62 30, 106 24, 130 8 Z"
              fill="url(#neptuneShieldBase)"
              stroke="url(#neptuneShieldBorder)"
              strokeWidth="4"
            />

            {/* Bioluminescent Sunburst Rays clipped inside shield */}
            <g clipPath="url(#neptuneShieldClip)">
              <rect x="0" y="0" width="260" height="348" fill="url(#neptuneTopGlow)" />
              <g transform="translate(168, 92)" opacity="0.11">
                {Array.from({ length: 14 }).map((_, i) => {
                  const a1 = (i * 25.7 * Math.PI) / 180;
                  const a2 = ((i * 25.7 + 11) * Math.PI) / 180;
                  const r = 340;
                  return (
                    <polygon
                      key={i}
                      points={`0,0 ${(Math.cos(a1) * r).toFixed(1)},${(Math.sin(a1) * r).toFixed(1)} ${(Math.cos(a2) * r).toFixed(1)},${(Math.sin(a2) * r).toFixed(1)}`}
                      fill="#2DD4BF"
                    />
                  );
                })}
              </g>

              {/* Subtle ocean-cyan shards */}
              <polygon points="86,44 96,42 92,62 82,64" fill="#2DD4BF" opacity="0.22" />
              <polygon points="214,145 224,140 222,162 212,167" fill="#1FD073" opacity="0.22" />
              <polygon points="36,158 43,154 44,170 37,174" fill="#38BDF8" opacity="0.22" />
            </g>

            {/* Inner Rim */}
            <path
              d="M 130 16 C 152 31, 194 36, 234 40 C 239 41, 242 44, 242 49 L 242 281 C 242 293, 235 300, 219 306 C 183 319, 151 324, 130 333 C 109 324, 77 319, 41 306 C 25 300, 18 293, 18 281 L 18 49 C 18 44, 21 41, 26 40 C 66 36, 108 31, 130 16 Z"
              fill="none"
              stroke="url(#neptuneInnerRim)"
              strokeWidth="1.5"
            />
          </svg>

          {/* Card Content */}
          <div
            className={`relative z-10 flex h-full flex-col justify-between text-[#F4F7F5] ${
              isLarge ? "px-6 pb-8 pt-10" : "px-5 pb-6 pt-8"
            }`}
          >
            {/* Top Row: OVR + Avatar */}
            <div className="flex items-start justify-between gap-2">
              <div className="pl-1 pt-0.5">
                <p
                  className={`font-mono font-black leading-[0.9] tracking-tight tabular-nums text-[#F4F7F5] ${
                    isLarge ? "text-[44px]" : "text-[36px]"
                  }`}
                >
                  {ovr}
                </p>
                <p
                  className={`mt-1 font-extrabold tracking-wider text-[#2DD4BF] ${
                    isLarge ? "text-[15px]" : "text-[13px]"
                  }`}
                >
                  {topCode}
                </p>
                <div className="mt-1.5 flex items-center gap-1 text-[9.5px] font-extrabold tracking-wide text-[#C7D3DF]">
                  <span
                    className="inline-block size-2 rounded-full"
                    style={{ backgroundColor: specialty.dotColor }}
                  />
                  <span>{specialty.tag}</span>
                </div>
                {topLanguage && (
                  <p className="mt-0.5 max-w-[82px] truncate text-[9.5px] font-semibold text-[#9CB0C4]">
                    {topLanguage}
                  </p>
                )}
              </div>

              <div className="relative mt-0.5 shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={name}
                    width={isLarge ? 102 : 84}
                    height={isLarge ? 102 : 84}
                    referrerPolicy="no-referrer"
                    className={`rounded-full border-2 border-[#2DD4BF] object-cover shadow-[0_0_18px_rgba(45,212,191,0.35)] ${
                      isLarge ? "size-[102px]" : "size-[84px]"
                    }`}
                  />
                ) : (
                  <div
                    className={`flex items-center justify-center rounded-full border-2 border-[#2DD4BF] bg-[#0B1822] font-black text-[#2DD4BF] shadow-[0_0_18px_rgba(45,212,191,0.35)] ${
                      isLarge ? "size-[102px] text-3xl" : "size-[84px] text-2xl"
                    }`}
                  >
                    {initial}
                  </div>
                )}
                <span
                  className="pointer-events-none absolute -left-0.5 top-2 text-[11px] leading-none text-[#7CF7E4] drop-shadow"
                  aria-hidden="true"
                >
                  ✦
                </span>
              </div>
            </div>

            {/* Name + Divider */}
            <div className="mt-1.5">
              <p
                className={`truncate text-center font-black uppercase tracking-[0.07em] text-[#F4F7F5] ${
                  isLarge ? "text-[16px]" : "text-[14px]"
                }`}
              >
                {name}
              </p>
              <div className="mx-2 mt-1.5 h-px bg-[#2DD4BF]/30" />
            </div>

            {/* 6-Stat 2-Column Grid */}
            <div
              className={`mx-2 grid grid-cols-[1fr_auto_1fr] items-center gap-x-2.5 py-0.5 font-mono font-extrabold tracking-tight ${
                isLarge ? "text-[15px]" : "text-[13px]"
              }`}
            >
              <div className="space-y-1 text-right">
                {leftStats.map((code) => (
                  <div key={code} className="flex items-center justify-end gap-1.5 tabular-nums">
                    <span className="text-[#F4F7F5]">{scoreByCode.get(code) ?? 0}</span>
                    <span className="text-[11px] font-bold text-[#9CB0C4]">{code}</span>
                  </div>
                ))}
              </div>

              <div className="h-14 w-px bg-[#2DD4BF]/25" />

              <div className="space-y-1 text-left">
                {rightStats.map((code) => (
                  <div key={code} className="flex items-center justify-start gap-1.5 tabular-nums">
                    <span className="text-[#F4F7F5]">{scoreByCode.get(code) ?? 0}</span>
                    <span className="text-[11px] font-bold text-[#9CB0C4]">{code}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Footer Crest */}
            <div className="flex flex-col items-center text-center">
              <div className="inline-flex items-center gap-1.5">
                <LogoMark size={isLarge ? 14 : 12} />
                <p className="text-[9.5px] font-black tracking-[0.16em] text-[#1FD073]">
                  ✦ {crestTitle}
                </p>
              </div>
              <p className="mt-0.5 max-w-[150px] truncate text-[10px] font-semibold text-[#9CB0C4]">
                @{username}
              </p>
            </div>
          </div>
        </div>
      </div>

      {showShareBar && (
        <div className="flex items-center gap-1.5 rounded-full border border-[#1E2936] bg-[#0A0E12]/90 px-2 py-1 shadow-lg backdrop-blur-sm">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold text-[#C7D3DF] transition-colors hover:bg-[#1B2430] hover:text-[#1FD073]"
          >
            {copied ? (
              <>
                <Check size={12} className="text-[#1FD073]" />
                <span className="text-[#1FD073]">Copied!</span>
              </>
            ) : (
              <>
                <Share2 size={12} className="text-[#2DD4BF]" />
                <span>Share Card</span>
              </>
            )}
          </button>
          <span className="h-3 w-px bg-[#1E2936]" />
          <Link
            href={sharePath}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5]"
            title="Open public shareable card"
          >
            <span>View</span>
            <ExternalLink size={11} />
          </Link>
        </div>
      )}
    </div>
  );
}
