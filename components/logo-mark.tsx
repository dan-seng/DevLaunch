import Image from "next/image";

export function LogoMark({ className = "", size = 36 }: { className?: string; size?: number }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-lg border border-outline-variant/60 bg-surface-container shadow-sm transition-transform hover:scale-105 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Image
        src="/assets/logo/Reporbit-black.png"
        alt=""
        width={2000}
        height={1756}
        className="logo-mark-light absolute h-[88%] w-[88%] object-contain"
      />
      <Image
        src="/assets/logo/Reporbit-white.png"
        alt=""
        width={2000}
        height={1756}
        className="logo-mark-dark absolute h-[88%] w-[88%] object-contain"
      />
    </div>
  );
}
