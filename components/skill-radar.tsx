"use client";

import { useCallback, useRef, useState, type MouseEvent } from "react";
import { Radar } from "lucide-react";
import { computeOvr, type SkillRadarAxis } from "@/lib/skill-radar";

export type { SkillRadarAxis };

const VIEW_W = 380;
const VIEW_H = 310;
const CENTER_X = 190;
const CENTER_Y = 158;
const RADIUS = 104;
const RINGS = [20, 40, 60, 80, 100] as const;

function polarPoint(index: number, total: number, ratio: number): { x: number; y: number } {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  return {
    x: CENTER_X + Math.cos(angle) * RADIUS * ratio,
    y: CENTER_Y + Math.sin(angle) * RADIUS * ratio,
  };
}

function labelAnchor(x: number): "start" | "middle" | "end" {
  if (x > CENTER_X + 14) return "start";
  if (x < CENTER_X - 14) return "end";
  return "middle";
}

function barAccent(score: number): { text: string; bar: string } {
  if (score >= 75) return { text: "text-[#4ADE80]", bar: "bg-[#4ADE80]" };
  if (score >= 50) return { text: "text-[#D9E021]", bar: "bg-[#D9E021]" };
  return { text: "text-[#FF5C7A]", bar: "bg-[#FF5C7A]" };
}

export function SkillRadar({
  axes,
}: {
  axes: SkillRadarAxis[];
  scanCount?: number;
}) {
  const [activeKey, setActiveKey] = useState<string>(axes[0]?.key ?? "shipping");
  const [cursorSvg, setCursorSvg] = useState<{ x: number; y: number } | null>(null);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; tx: number; ty: number }>({
    rx: 0,
    ry: 0,
    tx: 0,
    ty: 0,
  });
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activeAxis = axes.find((a) => a.key === activeKey) ?? axes[0];
  const total = axes.length;
  const ovr = computeOvr(axes);
  const ovrAccent = barAccent(ovr);

  const handleMouseMove = useCallback(
    (e: MouseEvent<SVGSVGElement>) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const normX = (e.clientX - rect.left) / rect.width;
      const normY = (e.clientY - rect.top) / rect.height;
      const svgX = normX * VIEW_W;
      const svgY = normY * VIEW_H;

      setCursorSvg({ x: svgX, y: svgY });

      // Subtle 3D tilt + magnetic parallax on the whole radar
      const dx = normX - 0.5;
      const dy = normY - 0.5;
      setTilt({
        rx: -dy * 10,
        ry: dx * 10,
        tx: dx * 7,
        ty: dy * 7,
      });

      // Auto-select nearest vertex when cursor is inside the radar
      let nearestKey = activeKey;
      let minDist = Infinity;
      for (let i = 0; i < total; i++) {
        const axis = axes[i];
        const pt = polarPoint(i, total, Math.max(0.06, Math.min(1, axis.score / 100)));
        const d = Math.hypot(svgX - pt.x, svgY - pt.y);
        if (d < minDist) {
          minDist = d;
          nearestKey = axis.key;
        }
      }
      if (nearestKey !== activeKey) {
        setActiveKey(nearestKey);
      }
    },
    [activeKey, axes, total]
  );

  const handleMouseLeave = useCallback(() => {
    setCursorSvg(null);
    setTilt({ rx: 0, ry: 0, tx: 0, ty: 0 });
  }, []);

  // Compute magnetically-pulled vertex coordinates
  const vertices = axes.map((axis, idx) => {
    const base = polarPoint(idx, total, Math.max(0.06, Math.min(1, axis.score / 100)));
    if (!cursorSvg) return base;

    const dx = cursorSvg.x - base.x;
    const dy = cursorSvg.y - base.y;
    const dist = Math.hypot(dx, dy);
    const maxRange = 115;

    if (dist > maxRange || dist < 0.001) return base;

    // Smooth quadratic falloff magnetic pull toward cursor (up to ~11 SVG units)
    const strength = Math.pow(1 - dist / maxRange, 1.6) * 11;
    return {
      x: base.x + (dx / dist) * strength,
      y: base.y + (dy / dist) * strength,
    };
  });

  const polygonPoints = vertices
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const ariaSummary = axes.map((a) => `${a.label} ${a.score}`).join(", ");

  return (
    <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Radar size={18} className="text-[#2DD4BF]" />
          <h2
            className="text-lg font-bold text-[#F4F7F5]"
            style={{ fontFamily: "var(--font-display), sans-serif" }}
          >
            GitHub Profile Rating
          </h2>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#233040] bg-[#0B1016] px-2.5 py-1 font-mono text-xs font-bold">
            <span className="text-[#9CB0C4]">OVR</span>
            <span className={`tabular-nums ${ovrAccent.text}`}>{ovr}</span>
          </span>
        </div>
        {activeAxis && (
          <span className="text-xs text-[#9CB0C4] transition-opacity duration-150">
            {activeAxis.detail}
          </span>
        )}
      </div>

      <div className="space-y-6">
        {/* Centered Magnetic Hexagon Radar */}
        <div
          className="flex justify-center"
          style={{ perspective: "700px" }}
        >
          <svg
            ref={svgRef}
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            className="h-auto w-full max-w-[360px] cursor-crosshair select-none"
            style={{
              transform: `translate3d(${tilt.tx.toFixed(2)}px, ${tilt.ty.toFixed(2)}px, 0) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
              transition: cursorSvg
                ? "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)"
                : "transform 420ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            role="img"
            aria-label={`Developer skill radar: ${ariaSummary}`}
          >
            <defs>
              <radialGradient id="radarPolygonGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#1FD073" stopOpacity="0.14" />
              </radialGradient>
              {cursorSvg && (
                <radialGradient
                  id="radarCursorGlow"
                  cx={cursorSvg.x / VIEW_W}
                  cy={cursorSvg.y / VIEW_H}
                  r="0.28"
                >
                  <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0" />
                </radialGradient>
              )}
            </defs>

            {/* Concentric hexagon rings */}
            {RINGS.map((ring) => {
              const ringPoints = axes
                .map((_, idx) => {
                  const pt = polarPoint(idx, total, ring / 100);
                  return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                })
                .join(" ");
              return (
                <polygon
                  key={ring}
                  points={ringPoints}
                  fill="none"
                  stroke="#2B3440"
                  strokeWidth={1}
                />
              );
            })}

            {/* Spokes + Labels */}
            {axes.map((axis, idx) => {
              const outer = polarPoint(idx, total, 1);
              const labelPos = polarPoint(idx, total, 1.24);
              const isActive = axis.key === activeAxis?.key;
              return (
                <g key={axis.key}>
                  <line
                    x1={CENTER_X}
                    y1={CENTER_Y}
                    x2={outer.x}
                    y2={outer.y}
                    stroke={isActive ? "#2DD4BF" : "#2B3440"}
                    strokeOpacity={isActive ? 0.65 : 1}
                    strokeWidth={isActive ? 1.4 : 1}
                    className="transition-colors duration-150"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 4}
                    textAnchor={labelAnchor(labelPos.x)}
                    className="cursor-pointer select-none font-mono text-[11px] font-bold transition-colors duration-150"
                    fill={isActive ? "#2DD4BF" : "#9CB0C4"}
                    onMouseEnter={() => setActiveKey(axis.key)}
                    onClick={() => setActiveKey(axis.key)}
                  >
                    {axis.label.split(" · ")[0]}
                  </text>
                </g>
              );
            })}

            {/* Magnetic cursor spotlight inside radar */}
            {cursorSvg && (
              <circle
                cx={cursorSvg.x}
                cy={cursorSvg.y}
                r={78}
                fill="url(#radarCursorGlow)"
                className="pointer-events-none"
              />
            )}

            {/* Radar Polygon */}
            <polygon
              points={polygonPoints}
              fill="url(#radarPolygonGlow)"
              stroke="#38E2C7"
              strokeWidth={2.5}
              strokeLinejoin="round"
              style={{
                transition: cursorSvg
                  ? "all 90ms ease-out"
                  : "all 380ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            />

            {/* Vertex Dots + Active Magnetic Ring */}
            {axes.map((axis, idx) => {
              const pt = vertices[idx];
              const isActive = axis.key === activeAxis?.key;
              return (
                <g key={axis.key}>
                  {isActive && (
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={11}
                      fill="none"
                      stroke="#2DD4BF"
                      strokeWidth={1.5}
                      strokeOpacity={0.55}
                      className="pointer-events-none"
                    />
                  )}
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isActive ? 6 : 4.5}
                    fill={axis.score >= 70 ? "#A3E635" : "#D9E021"}
                    stroke="#121820"
                    strokeWidth={1.5}
                    className="cursor-pointer"
                    style={{
                      transition: cursorSvg
                        ? "cx 90ms ease-out, cy 90ms ease-out, r 150ms ease"
                        : "all 380ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                    onMouseEnter={() => setActiveKey(axis.key)}
                    onClick={() => setActiveKey(axis.key)}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {/* 2-Column Stat Bar Grid Below Radar */}
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {axes.map((axis) => {
            const tone = barAccent(axis.score);
            const isActive = axis.key === activeAxis?.key;
            return (
              <button
                key={axis.key}
                type="button"
                onMouseEnter={() => setActiveKey(axis.key)}
                onFocus={() => setActiveKey(axis.key)}
                onClick={() => setActiveKey(axis.key)}
                className={`rounded-lg px-2 py-1 text-left transition-colors focus:outline-none ${
                  isActive ? "bg-[#1A2430]/70" : "hover:bg-[#1A2430]/40"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-xs font-semibold tracking-wide text-[#E2E8F0]">
                    {axis.label}
                  </span>
                  <span className={`font-mono text-sm font-bold tabular-nums ${tone.text}`}>
                    {Math.round(axis.score)}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#242D38]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${tone.bar}`}
                    style={{ width: `${axis.score}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
