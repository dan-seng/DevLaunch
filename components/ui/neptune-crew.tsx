"use client";

import * as React from "react";

export type MascotKind = "pip" | "bruno" | "boo" | "morel";

interface NeptuneMascotProps {
  kind: MascotKind;
  says?: string;
  size?: number;
  className?: string;
}

/**
 * Duolingo-inspired 3D-shaded SVG character mascots that match the DoodleCrewFooter
 * cast, with blinking eyes, idle float/sway, and a squash-and-stretch hop + speech
 * bubble on click.
 */
export function NeptuneMascot({
  kind,
  says,
  size = 84,
  className = "",
}: NeptuneMascotProps) {
  const [hopping, setHopping] = React.useState(false);
  const [talking, setTalking] = React.useState(false);
  const timerRef = React.useRef<number>(0);

  React.useEffect(() => () => window.clearTimeout(timerRef.current), []);

  function handlePoke() {
    setHopping(false);
    setTalking(true);
    requestAnimationFrame(() => setHopping(true));
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setHopping(false);
      setTalking(false);
    }, 2200);
  }

  return (
    <div className={`relative inline-flex select-none items-center justify-center ${className}`}>
      {talking && says ? (
        <div
          role="status"
          className="pointer-events-none absolute -top-3 left-1/2 z-20 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-2xl border-2 border-[#0A0E12] bg-[#F4F7F5] px-3 py-1.5 text-xs font-extrabold text-[#0A0E12] shadow-[3px_3px_0_#1FD073] animate-[nc-pop_0.28s_cubic-bezier(0.3,1.6,0.5,1)_both]"
        >
          {says}
          <span
            aria-hidden="true"
            className="absolute -bottom-2 left-1/2 size-3 -translate-x-1/2 rotate-45 border-b-2 border-r-2 border-[#0A0E12] bg-[#F4F7F5]"
          />
        </div>
      ) : null}

      <button
        type="button"
        onClick={handlePoke}
        aria-label={says ? `${kind}: ${says}` : kind}
        className={`group relative cursor-pointer rounded-2xl p-1 transition-transform duration-200 hover:scale-110 focus-visible:outline-2 focus-visible:outline-dashed focus-visible:outline-[#1FD073] ${
          hopping ? "animate-[nc-hop_0.6s_cubic-bezier(0.3,0.7,0.4,1)]" : ""
        }`}
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 120 120" width={size} height={size} className="overflow-visible">
          <defs>
            <radialGradient id={`nc-green-${kind}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#7DFFB3" />
              <stop offset="55%" stopColor="#1FD073" />
              <stop offset="100%" stopColor="#0E8A4A" />
            </radialGradient>
            <radialGradient id={`nc-white-${kind}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="65%" stopColor="#E6F4EC" />
              <stop offset="100%" stopColor="#B8D4C4" />
            </radialGradient>
            <radialGradient id={`nc-amber-${kind}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FFE17D" />
              <stop offset="60%" stopColor="#FFB020" />
              <stop offset="100%" stopColor="#C27D00" />
            </radialGradient>
            <radialGradient id={`nc-coral-${kind}`} cx="35%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FF96AA" />
              <stop offset="60%" stopColor="#FF5C7A" />
              <stop offset="100%" stopColor="#C42B48" />
            </radialGradient>
          </defs>

          {/* Ground shadow */}
          <ellipse cx="60" cy="108" rx="30" ry="6" fill="#000000" opacity="0.35" />

          {kind === "pip" && (
            <g className="origin-bottom animate-[nc-bob_3s_ease-in-out_infinite]">
              {/* Feet */}
              <path d="M48 96 L48 106 M42 106 L52 106 M72 96 L72 106 M68 106 L78 106" stroke="#FFB020" strokeWidth="4" strokeLinecap="round" />
              {/* Crest */}
              <path d="M54 22 C52 8 64 8 64 20 C68 10 76 14 70 25 Z" fill="#1FD073" stroke="#0A0E12" strokeWidth="3.5" strokeLinejoin="round" />
              {/* Body */}
              <path d="M28 62 C26 32 42 20 60 20 C80 20 94 34 92 64 C90 88 76 98 60 98 C42 98 30 86 28 62 Z" fill={`url(#nc-green-${kind})`} stroke="#0A0E12" strokeWidth="4" />
              {/* Glossy highlight */}
              <ellipse cx="47" cy="36" rx="10" ry="5" transform="rotate(-24 47 36)" fill="#FFFFFF" opacity="0.45" />
              {/* Wing */}
              <path d="M28 58 C18 62 18 78 30 80 C36 74 36 64 28 58 Z" fill="#0E8A4A" stroke="#0A0E12" strokeWidth="3.5" />
              {/* Eyes */}
              <g className="origin-[60px_50px] animate-[nc-blink_4.5s_ease-in-out_infinite]">
                <circle cx="50" cy="50" r="10" fill="#FFFFFF" stroke="#0A0E12" strokeWidth="3.5" />
                <circle cx="72" cy="50" r="10" fill="#FFFFFF" stroke="#0A0E12" strokeWidth="3.5" />
                <circle cx="52" cy="50" r="4.5" fill="#0A0E12" />
                <circle cx="74" cy="50" r="4.5" fill="#0A0E12" />
                <circle cx="53.5" cy="48" r="1.8" fill="#FFFFFF" />
                <circle cx="75.5" cy="48" r="1.8" fill="#FFFFFF" />
              </g>
              {/* Beak */}
              <path d="M56 58 L70 62 L56 68 Z" fill={`url(#nc-amber-${kind})`} stroke="#0A0E12" strokeWidth="3" strokeLinejoin="round" />
            </g>
          )}

          {kind === "bruno" && (
            <g className="origin-bottom animate-[nc-sway_3.6s_ease-in-out_infinite]">
              {/* Horns */}
              <path d="M32 30 C22 22 22 10 30 8 C34 14 38 20 42 26 Z" fill={`url(#nc-amber-${kind})`} stroke="#0A0E12" strokeWidth="3.5" strokeLinejoin="round" />
              <path d="M88 30 C98 22 98 10 90 8 C86 14 82 20 78 26 Z" fill={`url(#nc-amber-${kind})`} stroke="#0A0E12" strokeWidth="3.5" strokeLinejoin="round" />
              {/* Body */}
              <path d="M24 96 C18 66 24 34 40 24 C50 18 70 18 80 24 C96 34 102 66 96 96 C80 102 40 102 24 96 Z" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="4" />
              {/* Green headband */}
              <path d="M27 40 C46 34 74 34 93 40 L94 48 C74 42 46 42 26 48 Z" fill="#1FD073" stroke="#0A0E12" strokeWidth="3" />
              {/* Eyes */}
              <g className="origin-[60px_58px] animate-[nc-blink_5.2s_ease-in-out_infinite]">
                <circle cx="47" cy="58" r="8" fill="#FFFFFF" stroke="#0A0E12" strokeWidth="3" />
                <circle cx="73" cy="58" r="8" fill="#FFFFFF" stroke="#0A0E12" strokeWidth="3" />
                <circle cx="48" cy="58" r="4" fill="#0A0E12" />
                <circle cx="74" cy="58" r="4" fill="#0A0E12" />
                <circle cx="49.5" cy="56.5" r="1.5" fill="#FFFFFF" />
                <circle cx="75.5" cy="56.5" r="1.5" fill="#FFFFFF" />
              </g>
              {/* Smile + tooth */}
              <path d="M50 72 Q60 80 70 72" fill="none" stroke="#0A0E12" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M62 74 L65 80 L68 73 Z" fill="#FFFFFF" stroke="#0A0E12" strokeWidth="2" />
              {/* Hands */}
              <circle cx="24" cy="72" r="9" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="3.5" />
              <circle cx="96" cy="72" r="9" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="3.5" />
            </g>
          )}

          {kind === "boo" && (
            <g className="origin-center animate-[nc-bob_2.8s_ease-in-out_infinite]">
              {/* Body */}
              <path d="M30 88 L30 50 C30 26 44 16 60 16 C76 16 90 26 90 50 L90 88 C82 96 74 86 67 92 C60 98 53 86 46 92 C39 98 34 92 30 88 Z" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="4" strokeLinejoin="round" />
              {/* Gloss */}
              <ellipse cx="46" cy="30" rx="8" ry="4.5" transform="rotate(-28 46 30)" fill="#FFFFFF" opacity="0.7" />
              {/* Eyes */}
              <g className="origin-[60px_50px] animate-[nc-blink_4s_ease-in-out_infinite]">
                <circle cx="48" cy="50" r="8" fill="#0A0E12" />
                <circle cx="72" cy="50" r="8" fill="#0A0E12" />
                <circle cx="50" cy="47.5" r="2.8" fill="#1FD073" />
                <circle cx="74" cy="47.5" r="2.8" fill="#1FD073" />
              </g>
              {/* Happy mouth */}
              <path d="M54 64 C56 72 64 72 66 64 Z" fill="#1FD073" stroke="#0A0E12" strokeWidth="3" strokeLinejoin="round" />
              {/* Cute arms */}
              <path d="M30 62 C18 58 18 70 28 72" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M90 62 C102 58 102 70 92 72" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="3.5" strokeLinecap="round" />
            </g>
          )}

          {kind === "morel" && (
            <g className="origin-bottom animate-[nc-sway_4s_ease-in-out_infinite]">
              {/* Stem */}
              <path d="M44 98 C42 82 44 64 46 58 L74 58 C76 64 78 82 76 98 C66 102 54 102 44 98 Z" fill={`url(#nc-white-${kind})`} stroke="#0A0E12" strokeWidth="4" />
              {/* Cap */}
              <path d="M20 60 C18 30 38 16 60 16 C82 16 102 30 100 60 C82 66 38 66 20 60 Z" fill={`url(#nc-coral-${kind})`} stroke="#0A0E12" strokeWidth="4" />
              {/* Cap spots */}
              <circle cx="40" cy="40" r="7" fill="#FFF1D6" stroke="#0A0E12" strokeWidth="2.5" />
              <circle cx="66" cy="30" r="6" fill="#FFF1D6" stroke="#0A0E12" strokeWidth="2.5" />
              <circle cx="82" cy="46" r="5" fill="#FFF1D6" stroke="#0A0E12" strokeWidth="2.5" />
              {/* Eyes */}
              <g className="origin-[60px_76px] animate-[nc-blink_4.8s_ease-in-out_infinite]">
                <circle cx="52" cy="76" r="4" fill="#0A0E12" />
                <circle cx="68" cy="76" r="4" fill="#0A0E12" />
                <circle cx="53" cy="74.5" r="1.4" fill="#FFFFFF" />
                <circle cx="69" cy="74.5" r="1.4" fill="#FFFFFF" />
              </g>
              {/* Smile */}
              <path d="M56 84 Q60 88 64 84" fill="none" stroke="#0A0E12" strokeWidth="3" strokeLinecap="round" />
            </g>
          )}
        </svg>
      </button>

      <style jsx>{`
        @keyframes nc-hop {
          0% { transform: none; }
          20% { transform: scale(1.14, 0.84); }
          48% { transform: translateY(-22px) scale(0.92, 1.1); }
          75% { transform: translateY(0) scale(1.08, 0.9); }
          100% { transform: none; }
        }
        @keyframes nc-bob {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        @keyframes nc-sway {
          0%, 100% { transform: rotate(-3deg); }
          50% { transform: rotate(3deg); }
        }
        @keyframes nc-blink {
          0%, 92%, 100% { transform: scaleY(1); }
          96% { transform: scaleY(0.1); }
        }
        @keyframes nc-pop {
          from { opacity: 0; transform: translate(-50%, -85%) scale(0.75); }
          to { opacity: 1; transform: translate(-50%, -100%) scale(1); }
        }
      `}</style>
    </div>
  );
}

