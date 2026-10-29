export function LogoMark({ className = "", size = 36 }: { className?: string; size?: number }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-lg bg-surface-container border border-outline-variant/60 shadow-sm transition-transform hover:scale-105 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="text-on-surface"
      >
        {/* Orbital arc ring */}
        <ellipse
          cx="16"
          cy="16"
          rx="12.5"
          ry="5.5"
          transform="rotate(-28 16 16)"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="2.5 2"
          className="opacity-40"
        />
        {/* Secondary trajectory glow arc */}
        <path
          d="M 5 21 C 9 27, 23 27, 27 18"
          stroke="var(--brand-accent, #59DDD0)"
          strokeWidth="1.75"
          strokeLinecap="round"
          className="opacity-80"
        />
        {/* Central repository core node */}
        <circle
          cx="16"
          cy="16"
          r="4.25"
          fill="var(--brand-primary, #8277FF)"
        />
        <circle
          cx="16"
          cy="16"
          r="2"
          fill="var(--brand-text, #ffffff)"
        />
        {/* Orbiting satellite node 1 */}
        <circle
          cx="6"
          cy="19"
          r="2.25"
          fill="var(--brand-accent, #59DDD0)"
        />
        {/* Orbiting satellite node 2 */}
        <circle
          cx="26"
          cy="12"
          r="1.75"
          fill="currentColor"
          className="opacity-90"
        />
      </svg>
    </div>
  );
}

