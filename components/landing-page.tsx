"use client";

import { useEffect, useRef } from "react";
import { signIn } from "next-auth/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Award,
  Compass,
  Film,
  GitCompareArrows,
  History,
  LayoutDashboard,
  Lock,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { LogoMark } from "./logo-mark";
import { UserMenu } from "./user-menu";
import { PrismaHero } from "./ui/prisma-hero";
import DoodleCrewFooter from "./ui/doodle-crew-footer";
import { NeptuneMascot } from "./ui/neptune-crew";
import { brand } from "@/lib/brand";

function GitHubIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

const ROADMAP_ITEMS = [
  {
    title: "Architecture evolution",
    desc: "Track how a repository’s structure, dependencies, and score evolve across scans over time.",
    Icon: TrendingUp,
    accent: "#8FDCFF",
  },
  {
    title: "Private repo scanning",
    desc: "Optional opt-in GitHub scope to analyze and benchmark your private repositories.",
    Icon: Lock,
    accent: "#FF5C7A",
  },
  {
    title: "Technology radar",
    desc: "Spot trending frameworks, runtimes, and tooling across developer-scanned repositories.",
    Icon: Compass,
    accent: "#1FD073",
  },
  {
    title: "Cinematic repo intro",
    desc: "An interactive guided walkthrough of any project’s architecture and key modules.",
    Icon: Film,
    accent: "#FFB020",
  },
];

export function LandingPage() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const root = rootRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.from("[data-gsap='bento-card']", {
        y: 32,
        scale: 0.97,
        opacity: 0,
        duration: 0.6,
        stagger: 0.09,
        ease: "back.out(1.25)",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: "[data-gsap='bento-grid']",
          start: "top 82%",
          once: true,
        },
      });

      gsap.from("[data-gsap='step-card']", {
        y: 28,
        scale: 0.96,
        opacity: 0,
        duration: 0.55,
        stagger: 0.14,
        ease: "back.out(1.35)",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: "[data-gsap='steps-grid']",
          start: "top 82%",
          once: true,
        },
      });

      gsap.from("[data-gsap='roadmap-card']", {
        y: 24,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: "[data-gsap='roadmap-grid']",
          start: "top 84%",
          once: true,
        },
      });

      gsap.from("[data-gsap='cta-banner']", {
        y: 26,
        scale: 0.98,
        opacity: 0,
        duration: 0.65,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: "[data-gsap='cta-banner']",
          start: "top 85%",
          once: true,
        },
      });
    });

    return () => mm.revert();
  }, []);

  function handleGitHubSignIn() {
    void signIn("github", { callbackUrl: "/dashboard" });
  }

  return (
    <main ref={rootRef} className="min-h-[100dvh] bg-background text-on-surface">
      {/*
        THESIS: Neptune is a developer platform where engineers create an account with GitHub to scan repositories, compare projects, climb leaderboards, and share a GitHub profile ranking card.
        OWN-WORLD: #0A0E12 sketchbook canvas, dashed dividers, chunky 2px borders with Duolingo-style 3D bottom lips, Space Grotesk hero + Fredoka/Nunito UI typography, zero gradients.
        STORY: Create an account with GitHub, scan repositories for full analysis and scores, compare projects side by side, and rank on the leaderboard.
        FIRST VIEWPORT: Top centered dark navbar pill + full-bleed hero with 3D emerald "Neptune" headline, platform subline, and "Continue with GitHub" CTA.
        FORM: Persuade-mode developer platform landing page with GSAP ScrollTrigger animations and interactive Duolingo-style 3D crew characters.
      */}
      <PrismaHero
        title={brand.productName}
        showAsterisk={false}
        description="The developer platform for GitHub codebases. Create your account with GitHub to scan repositories, compare projects, climb the leaderboard, and earn your profile ranking card."
        ctaLabel="Continue with GitHub"
        onCtaClick={handleGitHubSignIn}
        accentColor="#1FD073"
        titleColor="#1FD073"
        title3d
        brandBadge={<LogoMark size={34} />}
        rightSlot={<UserMenu variant="hero" />}
        navItems={[
          { label: "Platform", href: "#features" },
          { label: "How it works", href: "#how-it-works" },
          { label: "Roadmap", href: "#roadmap" },
          { label: "GitHub", href: brand.social.github },
        ]}
      />

      <div style={{ fontFamily: "var(--font-body), sans-serif" }}>
        {/* Platform Features Section */}
        <section id="features" className="border-t-2 border-dashed border-[#F4F7F5]/15 bg-[#0A0E12] py-20 text-[#F4F7F5] md:py-28">
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <div className="mb-14 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <span className="mb-4 inline-flex items-center gap-2 rounded-full border-2 border-[#1FD073] bg-[#1FD073]/15 px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#1FD073]">
                  DEVELOPER PLATFORM FOR GITHUB
                </span>
                <h2
                  className="text-3xl font-bold tracking-[-0.015em] text-[#F4F7F5] sm:text-5xl"
                  style={{ fontFamily: "var(--font-display), sans-serif" }}
                >
                  Your GitHub workspace, ranked &amp; mapped
                </h2>
                <p className="mt-3 text-base text-[#F4F7F5]/75">
                  Sign in with your GitHub account to scan repositories, track every project’s full analysis and score, compare repos side by side, and share your ranking card.
                </p>
              </div>
            </div>

            <div data-gsap="bento-grid" className="grid gap-7 md:grid-cols-12">
              {/* Tile 1: Full Repo Scanning & Analysis */}
              <div
                data-gsap="bento-card"
                className="group flex flex-col justify-between rounded-3xl border-2 border-[#F4F7F5]/25 bg-[#121820] p-7 shadow-[0_6px_0_0_#1FD073] transition-transform duration-200 hover:-translate-y-1 md:col-span-7"
              >
                <div className="flex flex-col-reverse justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="max-w-lg">
                    <div className="mb-4 flex gap-3">
                      <div className="inline-flex size-12 items-center justify-center rounded-2xl border-2 border-[#0A0E12] bg-[#1FD073] text-[#052E16] shadow-[0_3px_0_0_#0A0E12]">
                        <LayoutDashboard size={23} strokeWidth={2.4} />
                      </div>
                      <div className="inline-flex size-12 items-center justify-center rounded-2xl border-2 border-[#0A0E12] bg-[#F4F7F5] text-[#0A0E12] shadow-[0_3px_0_0_#0A0E12]">
                        <History size={23} strokeWidth={2.4} />
                      </div>
                    </div>
                    <h3
                      className="text-2xl font-bold text-[#F4F7F5]"
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      Deep Repository Scanning &amp; History
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#F4F7F5]/75">
                      Scan any repository to inspect its architecture map, tech stack, 100-point health score, improvement insights, and AI codebase Q&amp;A — all saved to your account.
                    </p>
                  </div>
                  <NeptuneMascot kind="bruno" says="97 / 100! Saved to profile!" size={92} className="shrink-0 self-end sm:self-start" />
                </div>
                <div className="mt-6 flex flex-wrap gap-2">
                  {["Architecture Map", "100-Point Score", "AI Insights & Chat", "Saved Scan History"].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-xl border-2 border-[#F4F7F5]/20 bg-[#0A0E12] px-3 py-1.5 text-xs font-bold text-[#F4F7F5]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Tile 2: GitHub Project & Repo Comparison */}
              <div
                data-gsap="bento-card"
                className="group flex flex-col justify-between rounded-3xl border-2 border-[#F4F7F5]/25 bg-[#121820] p-7 shadow-[0_6px_0_0_#FFB020] transition-transform duration-200 hover:-translate-y-1 md:col-span-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border-2 border-[#0A0E12] bg-[#FFB020] text-[#2B1900] shadow-[0_3px_0_0_#0A0E12]">
                      <GitCompareArrows size={24} strokeWidth={2.4} />
                    </div>
                    <h3
                      className="text-2xl font-bold text-[#F4F7F5]"
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      Repo &amp; Project Comparison
                    </h3>
                  </div>
                  <NeptuneMascot kind="pip" says="Repo A vs Repo B!" size={88} className="shrink-0" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#F4F7F5]/75">
                  Put any two GitHub projects side by side to compare architecture health, tech stacks, test coverage signals, and overall scores.
                </p>
                <div className="mt-6 flex items-center justify-between rounded-2xl border-2 border-[#F4F7F5]/20 bg-[#0A0E12] px-4 py-3 text-xs font-bold">
                  <span className="text-[#F4F7F5]">next.js vs remix</span>
                  <span className="rounded-lg bg-[#FFB020] px-2.5 py-1 text-[#2B1900]">Side-by-side</span>
                </div>
              </div>

              {/* Tile 3: Developer Leaderboard */}
              <div
                data-gsap="bento-card"
                className="group flex flex-col justify-between rounded-3xl border-2 border-[#F4F7F5]/25 bg-[#121820] p-7 shadow-[0_6px_0_0_#8FDCFF] transition-transform duration-200 hover:-translate-y-1 md:col-span-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border-2 border-[#0A0E12] bg-[#8FDCFF] text-[#0A0E12] shadow-[0_3px_0_0_#0A0E12]">
                      <Trophy size={23} strokeWidth={2.4} />
                    </div>
                    <h3
                      className="text-2xl font-bold text-[#F4F7F5]"
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      Developer Leaderboard
                    </h3>
                  </div>
                  <NeptuneMascot kind="boo" says="#3 on the board!" size={88} className="shrink-0" />
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#F4F7F5]/75">
                  See how your repositories stack up against the community. Climb the leaderboard by shipping cleaner architecture, tests, and CI.
                </p>
                <div className="mt-6 flex items-center justify-between rounded-2xl border-2 border-[#F4F7F5]/20 bg-[#0A0E12] px-4 py-3 text-xs font-bold">
                  <span className="text-[#F4F7F5]">Top Scanned Repos</span>
                  <span className="rounded-lg bg-[#8FDCFF] px-2.5 py-1 text-[#0A0E12]">Live Ranks</span>
                </div>
              </div>

              {/* Tile 4: GitHub Profile Ranking Card */}
              <div
                data-gsap="bento-card"
                className="group flex flex-col justify-between rounded-3xl border-2 border-[#F4F7F5]/25 bg-[#121820] p-7 shadow-[0_6px_0_0_#FF5C7A] transition-transform duration-200 hover:-translate-y-1 md:col-span-7"
              >
                <div className="flex flex-col-reverse justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="max-w-lg">
                    <div className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border-2 border-[#0A0E12] bg-[#FF5C7A] text-white shadow-[0_3px_0_0_#0A0E12]">
                      <Award size={23} strokeWidth={2.4} />
                    </div>
                    <h3
                      className="text-2xl font-bold text-[#F4F7F5]"
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      GitHub Profile Ranking Card
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#F4F7F5]/75">
                      Your GitHub account unlocks a shareable developer ranking card — showcasing your overall engineering grade, top-scoring repositories, and primary stack.
                    </p>
                  </div>
                  <NeptuneMascot kind="morel" says="Grade S+ developer card!" size={92} className="shrink-0 self-end sm:self-start" />
                </div>
                <div className="mt-6 flex flex-wrap gap-2">
                  {["Shareable Card", "GitHub Profile Rank", "Top Repositories", "Grade Badge"].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-xl border-2 border-[#F4F7F5]/20 bg-[#0A0E12] px-3 py-1.5 text-xs font-bold text-[#F4F7F5]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="border-t-2 border-dashed border-[#F4F7F5]/15 bg-[#0A0E12] py-20 text-[#F4F7F5] md:py-24">
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <div className="mb-12 text-center">
              <h2
                className="text-3xl font-bold tracking-[-0.015em] text-[#F4F7F5] sm:text-4xl"
                style={{ fontFamily: "var(--font-display), sans-serif" }}
              >
                How Neptune works
              </h2>
              <p className="mt-2 text-sm text-[#F4F7F5]/70 sm:text-base">
                Create your account with GitHub and start ranking your projects.
              </p>
            </div>

            <div data-gsap="steps-grid" className="grid gap-6 md:grid-cols-3">
              {[
                {
                  num: "1",
                  title: "Create account with GitHub",
                  desc: "Sign in in seconds with read-only GitHub profile access to set up your developer profile.",
                  badge: "border-[#0A0E12] bg-[#1FD073] text-[#052E16] shadow-[0_4px_0_0_#0A0E12]",
                  shadow: "shadow-[0_6px_0_0_#1FD073]",
                },
                {
                  num: "2",
                  title: "Scan & compare repos",
                  desc: "Analyze any repository for full architecture, scores, and AI insights — or compare two projects side by side.",
                  badge: "border-[#0A0E12] bg-[#FFB020] text-[#2B1900] shadow-[0_4px_0_0_#0A0E12]",
                  shadow: "shadow-[0_6px_0_0_#FFB020]",
                },
                {
                  num: "3",
                  title: "Rank & share your card",
                  desc: "Climb the developer leaderboard and share your GitHub profile ranking card.",
                  badge: "border-[#0A0E12] bg-[#8FDCFF] text-[#0A0E12] shadow-[0_4px_0_0_#0A0E12]",
                  shadow: "shadow-[0_6px_0_0_#8FDCFF]",
                },
              ].map((item) => (
                <div
                  key={item.num}
                  data-gsap="step-card"
                  className={`rounded-3xl border-2 border-[#F4F7F5]/25 bg-[#121820] p-7 transition-transform duration-200 hover:-translate-y-1 ${item.shadow}`}
                >
                  <div
                    className={`mb-5 flex size-12 items-center justify-center rounded-2xl border-2 text-xl font-bold ${item.badge}`}
                    style={{ fontFamily: "var(--font-display), sans-serif" }}
                  >
                    {item.num}
                  </div>
                  <h3
                    className="text-xl font-bold text-[#F4F7F5]"
                    style={{ fontFamily: "var(--font-display), sans-serif" }}
                  >
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#F4F7F5]/75">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Coming Soon Roadmap Section */}
        <section id="roadmap" className="border-t-2 border-dashed border-[#F4F7F5]/15 bg-[#0A0E12] py-20 text-[#F4F7F5] md:py-24">
          <div className="mx-auto max-w-[1280px] px-5 md:px-8">
            <div className="mb-12 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <span className="mb-4 inline-flex items-center gap-2 rounded-full border-2 border-[#FFB020] bg-[#FFB020]/15 px-3.5 py-1 text-xs font-extrabold tracking-wide text-[#FFB020]">
                  ON THE ROADMAP
                </span>
                <h2
                  className="text-3xl font-bold tracking-[-0.015em] text-[#F4F7F5] sm:text-4xl"
                  style={{ fontFamily: "var(--font-display), sans-serif" }}
                >
                  Expanding the platform next
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-[#F4F7F5]/70 sm:text-base">
                  Upcoming capabilities building on your GitHub profile and saved scan history.
                </p>
              </div>
            </div>

            <div data-gsap="roadmap-grid" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {ROADMAP_ITEMS.map(({ title, desc, Icon, accent }) => (
                <div
                  key={title}
                  data-gsap="roadmap-card"
                  className="flex flex-col justify-between rounded-3xl border-2 border-[#F4F7F5]/20 bg-[#121820] p-6 transition-transform duration-200 hover:-translate-y-1"
                >
                  <div>
                    <div className="mb-4 flex items-center justify-between gap-3">
                      <div
                        className="inline-flex size-11 items-center justify-center rounded-2xl border-2 border-[#0A0E12] text-[#0A0E12]"
                        style={{ backgroundColor: accent }}
                      >
                        <Icon size={21} strokeWidth={2.4} />
                      </div>
                      <span className="rounded-lg border border-[#F4F7F5]/20 bg-[#0A0E12] px-2.5 py-1 text-[11px] font-bold text-[#F4F7F5]/70">
                        Coming soon
                      </span>
                    </div>
                    <h3
                      className="text-lg font-bold text-[#F4F7F5]"
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      {title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#F4F7F5]/70">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Final Call to Action */}
            <div
              data-gsap="cta-banner"
              className="mt-16 flex flex-col items-center justify-between gap-6 rounded-3xl border-2 border-[#0A0E12] bg-[#1FD073] p-8 text-[#052E16] shadow-[0_8px_0_0_#12A857] md:flex-row md:p-12"
            >
              <div>
                <h2
                  className="text-2xl font-bold tracking-[-0.015em] sm:text-3xl"
                  style={{ fontFamily: "var(--font-display), sans-serif" }}
                >
                  Create your Neptune account with GitHub
                </h2>
                <p className="mt-2 max-w-xl text-sm font-semibold text-[#052E16]/85 sm:text-base">
                  Scan your repositories, compare GitHub projects, climb the leaderboard, and unlock your profile ranking card.
                </p>
              </div>
              <button
                type="button"
                onClick={handleGitHubSignIn}
                className="inline-flex h-14 shrink-0 cursor-pointer items-center gap-3 rounded-2xl border-2 border-[#052E16] bg-[#0A0E12] px-7 text-base font-bold text-white shadow-[0_4px_0_0_#052E16] transition-all hover:bg-[#141C24] active:translate-y-[4px] active:shadow-none"
              >
                <GitHubIcon size={20} />
                Get Started with GitHub
              </button>
            </div>
          </div>
        </section>
      </div>

      <DoodleCrewFooter
        wordmark="NEPTUNE"
        brand={brand.productName}
        blurb="Developer platform for GitHub repository analysis, project comparison, leaderboards, and profile ranking cards."
        tagline={brand.tagline}
        serifFamily="var(--font-body), sans-serif"
        palette={{ background: "#0A0E12", ink: "#F4F7F5", accent: "#1FD073" }}
        wordmarkColor="#1FD073"
        crew={[
          { kind: "yeti", letter: 0, seat: "front", offset: -0.28, name: "Bruno", says: "Clean architecture!" },
          { kind: "bird", letter: 1, seat: "top", offset: 0.02, name: "Pip", says: "Repo A vs Repo B!" },
          { kind: "mushroom", letter: 2, seat: "front", offset: 0.1, scale: 0.95, name: "Morel", says: "Check my ranking card!" },
          { kind: "kid", letter: 4, seat: "top", offset: -0.05, name: "Juno", says: "Sign in with GitHub!" },
          { kind: "ghost", letter: 5, seat: "behind", offset: 0, name: "Boo", says: "Climbing the leaderboard!" },
          { kind: "cat", letter: 6, seat: "front", offset: 0.36, flip: true, name: "Patch", says: "Meow. Nice codebase." },
        ]}
        columns={[
          {
            title: "Platform",
            links: [
              { label: "Features", href: "#features" },
              { label: "How it works", href: "#how-it-works" },
              { label: "Roadmap", href: "#roadmap" },
            ],
          },
          {
            title: "Core Tools",
            links: [
              { label: "Repo Analysis", href: "#features" },
              { label: "Project Comparison", href: "#features" },
              { label: "Leaderboard", href: "#features" },
              { label: "Profile Ranking Card", href: "#features" },
            ],
          },
          {
            title: "Resources",
            links: [
              { label: "GitHub", href: brand.social.github },
              { label: "Changelog", href: `${brand.social.github}/releases` },
            ],
          },
          {
            title: "Legal",
            links: [
              { label: "Privacy", href: "/privacy" },
              { label: "Terms", href: "/terms" },
            ],
          },
        ]}
        actions={[
          { label: "Star on GitHub", href: brand.social.github, icon: "star", variant: "outline" },
          { label: "Continue with GitHub", icon: "bolt", variant: "solid", onClick: handleGitHubSignIn },
        ]}
        copyright={`© ${new Date().getFullYear()} ${brand.productName}.`}
        legal={[
          { label: "Privacy", href: "/privacy" },
          { label: "Terms", href: "/terms" },
        ]}
        socials={[{ label: "GitHub", href: brand.social.github }]}
      />
    </main>
  );
}
