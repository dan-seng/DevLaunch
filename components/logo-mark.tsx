import Image from "next/image";

export function LogoMark({ className = "", size = 36 }: { className?: string; size?: number }) {
  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-lg shadow-sm transition-transform hover:scale-105 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <Image
        src="/assets/logo/Neptune-icon.svg"
        alt=""
        width={size}
        height={size}
        className="h-full w-full object-contain"
      />
    </div>
  );
}
