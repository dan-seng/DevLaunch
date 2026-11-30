"use client";

import type { ReactNode } from "react";
import { motion, useInView } from "motion/react";
import { ArrowRight } from "lucide-react";
import { useRef } from "react";

/* ---------------- WordsPullUp ---------------- */
interface WordsPullUpProps {
  text: string;
  className?: string;
  showAsterisk?: boolean;
  style?: React.CSSProperties;
}

export const WordsPullUp = ({ text, className = "", showAsterisk = false, style }: WordsPullUpProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });
  const words = text.split(" ");

  return (
    <div ref={ref} className={`inline-flex flex-wrap ${className}`} style={style}>
      {words.map((word, i) => {
        const isLast = i === words.length - 1;
        return (
          <motion.span
            key={i}
            initial={{ y: 20, opacity: 0 }}
            animate={isInView ? { y: 0, opacity: 1 } : {}}
            transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative inline-block"
            style={{ marginRight: isLast ? 0 : "0.25em" }}
          >
            {word}
            {showAsterisk && isLast && (
              <span className="absolute -right-[0.3em] top-[0.65em] text-[0.31em]">*</span>
            )}
          </motion.span>
        );
      })}
    </div>
  );
};

/* ---------------- WordsPullUpMultiStyle ---------------- */
interface Segment {
  text: string;
  className?: string;
}

interface WordsPullUpMultiStyleProps {
  segments: Segment[];
  className?: string;
  style?: React.CSSProperties;
}

export const WordsPullUpMultiStyle = ({ segments, className = "", style }: WordsPullUpMultiStyleProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true });

  const words: { word: string; className?: string }[] = [];
  segments.forEach((seg) => {
    seg.text.split(" ").forEach((w) => {
      if (w) words.push({ word: w, className: seg.className });
    });
  });

  return (
    <div ref={ref} className={`inline-flex flex-wrap justify-center ${className}`} style={style}>
      {words.map((w, i) => (
        <motion.span
          key={i}
          initial={{ y: 20, opacity: 0 }}
          animate={isInView ? { y: 0, opacity: 1 } : {}}
          transition={{ duration: 0.6, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
          className={`inline-block ${w.className ?? ""}`}
          style={{ marginRight: "0.25em" }}
        >
          {w.word}
        </motion.span>
      ))}
    </div>
  );
};

/* ---------------- Hero ---------------- */
export interface PrismaHeroNavItem {
  label: string;
  href: string;
}

export interface PrismaHeroProps {
  title?: string;
  showAsterisk?: boolean;
  description?: string;
  ctaLabel?: string;
  onCtaClick?: () => void;
  navItems?: PrismaHeroNavItem[];
  videoSrc?: string;
  accentColor?: string;
  titleColor?: string;
  title3d?: boolean;
  brandBadge?: ReactNode;
  rightSlot?: ReactNode;
}

const defaultNavItems: PrismaHeroNavItem[] = [
  { label: "Our story", href: "#" },
  { label: "Collective", href: "#" },
  { label: "Workshops", href: "#" },
  { label: "Programs", href: "#" },
  { label: "Inquiries", href: "#" },
];

const PrismaHero = ({
  title = "Prisma",
  showAsterisk = true,
  description = "Prisma is a worldwide network of visual artists, filmmakers and storytellers bound not by place, status or labels but by passion and hunger to unlock potential through our unique perspectives.",
  ctaLabel = "Join the lab",
  onCtaClick,
  navItems = defaultNavItems,
  videoSrc = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260405_170732_8a9ccda6-5cff-4628-b164-059c500a2b41.mp4",
  accentColor,
  titleColor = "#E1E0CC",
  title3d = false,
  brandBadge,
  rightSlot,
}: PrismaHeroProps) => {
  return (
    <section className="h-screen w-full p-2 sm:p-3 md:p-4" style={{ fontFamily: "var(--font-body), sans-serif" }}>
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#0A0E12] md:rounded-[2rem]">
        {/* Background video */}
        <video
          autoPlay
          loop
          muted
          playsInline
          className="absolute inset-0 h-full w-full object-cover"
          src={videoSrc}
        />

        {/* Scrim overlay for contrast */}
        <div className="pointer-events-none absolute inset-0 bg-black/45" />

        {/* Navbar */}
        <nav className="absolute left-1/2 top-0 z-20 -translate-x-1/2">
          <div className="flex items-center gap-4 rounded-b-2xl bg-[#0A0E12] px-6 py-3.5 sm:gap-7 md:gap-12 md:rounded-b-3xl md:px-10 md:py-4 lg:gap-14">
            {brandBadge}
            {navItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="whitespace-nowrap text-xs font-medium transition-colors sm:text-sm md:text-[15px]"
                style={{ color: "rgba(225, 224, 204, 0.82)" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = accentColor ?? "#E1E0CC")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "rgba(225, 224, 204, 0.82)")}
              >
                {item.label}
              </a>
            ))}
            {rightSlot}
          </div>
        </nav>

        {/* Hero content */}
        <div className="absolute bottom-0 left-0 right-0 z-10 px-5 pb-4 sm:px-8 md:px-12">
          <div className="grid grid-cols-12 items-end gap-4">
            <div className="col-span-12 lg:col-span-8">
              <h1
                className={`text-[20vw] leading-[0.88] tracking-[-0.02em] sm:text-[18vw] md:text-[16vw] lg:text-[14vw] ${title3d ? "font-bold" : "font-medium"}`}
                style={{
                  color: titleColor,
                  fontFamily: "var(--font-display), sans-serif",
                  ...(title3d
                    ? {
                        WebkitTextStroke: "2px #0A0E12",
                        textShadow:
                          "0 2px 0 #14B561, 0 4px 0 #109E53, 0 6px 0 #0D8646, 0 8px 0 #0A6E39, 0 10px 0 #07572D, 0 13px 0 #0A0E12, 0 22px 34px rgba(0, 0, 0, 0.55)",
                      }
                    : {}),
                }}
              >
                <WordsPullUp text={title} showAsterisk={showAsterisk} />
              </h1>
            </div>

            <div className="col-span-12 flex flex-col gap-5 pb-6 lg:col-span-4 lg:pb-10">
              <motion.p
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="text-xs text-[#E1E0CC]/85 sm:text-sm md:text-base"
                style={{ lineHeight: 1.35 }}
              >
                {description}
              </motion.p>

              <motion.button
                type="button"
                onClick={onCtaClick}
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.8, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
                className="group inline-flex cursor-pointer items-center gap-3 self-start rounded-full py-1.5 pl-6 pr-1.5 text-sm font-bold text-[#052E16] transition-all hover:gap-4 sm:text-base"
                style={{ backgroundColor: accentColor ?? "#E1E0CC" }}
              >
                {ctaLabel}
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A0E12] transition-transform group-hover:scale-110 sm:h-10 sm:w-10">
                  <ArrowRight className="h-4 w-4" style={{ color: accentColor ?? "#E1E0CC" }} />
                </span>
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export { PrismaHero };

