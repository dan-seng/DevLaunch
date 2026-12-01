"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Calendar,
  Check,
  Code2,
  Compass,
  ExternalLink,
  Flame,
  FolderGit2,
  GitCommitHorizontal,
  GitCompareArrows,
  GitFork,
  GitPullRequest,
  History,
  Home,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Sparkles,
  Star,
  Trophy,
  User as UserIcon,
  X,
} from "lucide-react";
import type { SavedScanSummary } from "@/lib/scan-persistence";
import { LogoMark } from "@/components/logo-mark";
// import { FifaProfileCard } from "@/components/fifa-profile-card";
import { SkillRadar } from "@/components/skill-radar";
import type { SkillRadarAxis } from "@/lib/skill-radar";

export interface ProfileShellData {
  name: string;
  username: string;
  avatarUrl?: string;
  profileUrl: string;
  bio?: string;
  memberSince?: string;
  githubJoinedAt?: string;
  totalCommits: number;
  totalPRs: number;
  totalDeployments: number;
  totalRepos: number;
  totalStars: number;
  totalForks: number;
  languageCount: number;
  ovr: number;
  scanCount: number;
  averageScore: number;
  topLanguages: string[];
  streakCount: number;
  bestStreak: number;
  points: number;
  committedToday: boolean;
  weekActivity: boolean[];
  recentScans: SavedScanSummary[];
  skillRadar: SkillRadarAxis[];
  loadError: boolean;
}

function ovrTier(ovr: number): { label: string; badgeClass: string; textClass: string } {
  if (ovr >= 85) {
    return {
      label: "Elite",
      badgeClass: "border-[#1FD073]/40 bg-[#1FD073]/15 text-[#1FD073]",
      textClass: "text-[#1FD073]",
    };
  }
  if (ovr >= 70) {
    return {
      label: "Pro",
      badgeClass: "border-[#2DD4BF]/40 bg-[#2DD4BF]/15 text-[#2DD4BF]",
      textClass: "text-[#2DD4BF]",
    };
  }
  if (ovr >= 50) {
    return {
      label: "Rising",
      badgeClass: "border-[#D9E021]/40 bg-[#D9E021]/15 text-[#D9E021]",
      textClass: "text-[#D9E021]",
    };
  }
  return {
    label: "Builder",
    badgeClass: "border-[#9CB0C4]/30 bg-[#1B2430] text-[#9CB0C4]",
    textClass: "text-[#F4F7F5]",
  };
}

const WEEK_DAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function Avatar({
  username,
  avatarUrl,
  size = 36,
}: {
  username: string;
  avatarUrl?: string;
  size?: number;
}) {
  const initial = (username || "D").charAt(0).toUpperCase();
  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={username}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full border border-[#243242] object-cover"
      />
    );
  }
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-[#1FD073] text-sm font-bold text-[#052E16]"
    >
      {initial}
    </span>
  );
}

function scoreColor(score: number): string {
  if (score >= 80) return "text-[#1FD073] border-[#1FD073]/40 bg-[#1FD073]/15";
  if (score >= 50) return "text-[#FFB020] border-[#FFB020]/40 bg-[#FFB020]/15";
  return "text-[#FF5C7A] border-[#FF5C7A]/40 bg-[#FF5C7A]/15";
}

export function ProfileShell({ data }: { data: ProfileShellData }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [displayName, setDisplayName] = useState(data.name);

  async function handleSyncGitHub() {
    setSyncing(true);
    try {
      await fetch("/api/v1/profile/sync", { method: "POST" });
      router.refresh();
    } finally {
      setSyncing(false);
    }
  }
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(data.name);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [bio, setBio] = useState(data.bio ?? "");
  const [editingBio, setEditingBio] = useState(false);
  const [draftBio, setDraftBio] = useState(data.bio ?? "");
  const [savingBio, setSavingBio] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);

  async function handleSaveBio(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draftBio.trim();
    setSavingBio(true);
    setBioError(null);
    try {
      const response = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bio: trimmed }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        bio?: string;
        error?: string;
      };
      if (!response.ok) {
        setBioError(payload.error ?? "Failed to update bio.");
        return;
      }
      setBio(payload.bio ?? trimmed);
      setEditingBio(false);
    } catch {
      setBioError("Failed to update bio.");
    } finally {
      setSavingBio(false);
    }
  }

  async function handleSaveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = draftName.trim();
    if (!trimmed) {
      setNameError("Name cannot be empty.");
      return;
    }
    setSavingName(true);
    setNameError(null);
    try {
      const response = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        name?: string;
        error?: string;
      };
      if (!response.ok) {
        setNameError(payload.error ?? "Failed to update name.");
        return;
      }
      setDisplayName(payload.name ?? trimmed);
      setEditingName(false);
    } catch {
      setNameError("Failed to update name.");
    } finally {
      setSavingName(false);
    }
  }

  const todayIndex = useMemo(() => {
    const day = new Date().getUTCDay();
    return day === 0 ? 6 : day - 1;
  }, []);

  const tier = ovrTier(data.ovr);

  return (
    <div
      className="min-h-screen bg-[#0A0E12] text-[#F4F7F5]"
      style={{ fontFamily: "var(--font-body), sans-serif" }}
    >
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#1E2936] bg-[#0A0E12]/90 px-4 backdrop-blur-md lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <LogoMark size={28} />
          <span
            className="text-lg font-bold tracking-tight"
            style={{ fontFamily: "var(--font-display), sans-serif" }}
          >
            Neptune
          </span>
        </Link>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-1 text-xs font-bold text-[#FFB020]">
            <Flame size={12} />
            {data.streakCount}d
          </span>
          <Avatar username={data.username} avatarUrl={data.avatarUrl} size={30} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] min-w-0 gap-6 px-4 pb-24 pt-4 lg:px-6 lg:py-6">
        {/* Left Sidebar (Desktop) */}
        <aside
          className={`hidden shrink-0 flex-col justify-between self-start lg:sticky lg:top-6 lg:flex ${
            collapsed ? "w-[78px]" : "w-[248px]"
          } h-[calc(100vh-3rem)] rounded-2xl border border-[#1E2936] bg-[#121820] p-3.5 transition-[width] duration-200`}
        >
          <div>
            <div
              className={`mb-6 flex items-center ${
                collapsed ? "flex-col gap-3" : "justify-between px-1.5"
              }`}
            >
              <Link href="/dashboard" className="flex items-center gap-2.5">
                <LogoMark size={30} />
                {!collapsed && (
                  <span
                    className="text-lg font-bold tracking-tight text-[#F4F7F5]"
                    style={{ fontFamily: "var(--font-display), sans-serif" }}
                  >
                    Neptune
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="flex size-8 items-center justify-center rounded-lg text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5]"
              >
                {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
              </button>
            </div>

            <nav aria-label="Main navigation" className="space-y-1">
              <Link
                href="/dashboard"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <Home size={18} />
                {!collapsed && <span>Home</span>}
              </Link>

              <Link
                href="/scan"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <Compass size={18} />
                {!collapsed && <span>Scan</span>}
              </Link>

              <Link
                href="/compare"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <GitCompareArrows size={18} />
                {!collapsed && <span>Compare</span>}
              </Link>

              <Link
                href="/leaderboard"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <Trophy size={18} />
                {!collapsed && <span>Leaderboard</span>}
              </Link>

              <Link
                href="/notifications"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <Bell size={18} />
                {!collapsed && <span>Notifications</span>}
              </Link>

              <Link
                href="/profile"
                className={`flex w-full items-center rounded-xl bg-[#1FD073]/15 py-2.5 text-sm font-semibold text-[#1FD073] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <UserIcon size={18} />
                {!collapsed && <span>Profile</span>}
              </Link>
            </nav>

            <Link
              href="/scan"
              className={`mt-5 flex items-center justify-center gap-2 rounded-xl bg-[#1FD073] py-3 text-sm font-bold text-[#052E16] shadow-[0_4px_0_0_#118B4B] transition-transform hover:-translate-y-0.5 active:translate-y-0 ${
                collapsed ? "px-0" : "px-4"
              }`}
            >
              <Plus size={17} strokeWidth={2.6} />
              {!collapsed && <span>Scan a repo</span>}
            </Link>
          </div>

          <div className="border-t border-[#1E2936] pt-3">
            <div
              className={`flex items-center ${
                collapsed ? "flex-col gap-2" : "justify-between gap-2"
              }`}
            >
              <Link href="/profile" className="flex min-w-0 items-center gap-2.5">
                <Avatar username={data.username} avatarUrl={data.avatarUrl} size={34} />
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#F4F7F5]">@{data.username}</p>
                    <p className="flex items-center gap-1 text-xs text-[#FFB020]">
                      <Flame size={11} />
                      {data.streakCount}d streak · {data.points} pts
                    </p>
                  </div>
                )}
              </Link>
              <button
                type="button"
                onClick={() => void signOut({ callbackUrl: "/" })}
                title="Sign out"
                aria-label="Sign out"
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#FF5C7A]"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        </aside>

        {/* Center Column */}
        <main className="min-w-0 flex-1 space-y-5">
          {data.loadError && (
            <div
              role="alert"
              className="rounded-2xl border border-[#FF5C7A]/40 bg-[#FF5C7A]/10 p-4 text-sm text-[#FF5C7A]"
            >
              Could not load full profile stats right now. Showing session details.
            </div>
          )}

          {/* Profile Header Card */}
          <section className="relative rounded-2xl border border-[#1E2936] bg-gradient-to-br from-[#141D28] via-[#121820] to-[#0E141B] p-6">
            {/* Floating Neptune Shield Card (kept commented for future use)
            <div className="mb-6 flex justify-center md:pointer-events-auto md:absolute md:-top-6 md:right-5 md:z-20 md:mb-0">
              <FifaProfileCard
                name={displayName}
                username={data.username}
                avatarUrl={data.avatarUrl}
                ovr={data.ovr}
                bestStreak={data.bestStreak}
                topLanguage={data.topLanguages[0]}
                axes={data.skillRadar}
              />
            </div>
            */}

            <div className="flex flex-wrap items-start justify-between gap-5">
              <div className="flex items-start gap-4">
                <Avatar username={data.username} avatarUrl={data.avatarUrl} size={74} />
                <div>
                  {editingName ? (
                    <form onSubmit={handleSaveName} className="mb-1 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        maxLength={80}
                        aria-label="Display name"
                        className="rounded-lg border border-[#243242] bg-[#0A0E12] px-3 py-1 text-base font-bold text-[#F4F7F5] focus:border-[#1FD073] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={savingName}
                        aria-label="Save name"
                        className="inline-flex size-8 items-center justify-center rounded-lg bg-[#1FD073] text-[#052E16] disabled:opacity-60"
                      >
                        <Check size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingName(false);
                          setDraftName(displayName);
                          setNameError(null);
                        }}
                        aria-label="Cancel name edit"
                        className="inline-flex size-8 items-center justify-center rounded-lg border border-[#243242] bg-[#0A0E12] text-[#9CB0C4]"
                      >
                        <X size={15} />
                      </button>
                    </form>
                  ) : (
                    <div className="mb-0.5 flex items-center gap-2">
                      <h1
                        className="text-2xl font-bold tracking-tight text-[#F4F7F5]"
                        style={{ fontFamily: "var(--font-display), sans-serif" }}
                      >
                        {displayName}
                      </h1>
                      <BadgeCheck size={18} className="text-[#1FD073]" />
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName(displayName);
                          setEditingName(true);
                          setNameError(null);
                        }}
                        aria-label="Edit display name"
                        title="Edit display name"
                        className="inline-flex size-7 items-center justify-center rounded-lg border border-[#243242] bg-[#0A0E12] text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#1FD073]"
                      >
                        <Pencil size={12} />
                      </button>
                    </div>
                  )}

                  {nameError && (
                    <p role="alert" className="mb-1 text-xs text-[#FF5C7A]">
                      {nameError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9CB0C4]">
                    <a
                      href={data.profileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#1FD073] hover:underline"
                    >
                      @{data.username}
                      <ExternalLink size={11} />
                    </a>
                    {data.githubJoinedAt && (
                      <span>
                        GitHub since{" "}
                        {new Intl.DateTimeFormat("en-US", {
                          dateStyle: "medium",
                        }).format(new Date(data.githubJoinedAt))}
                      </span>
                    )}
                    {data.memberSince && (
                      <span>
                        Neptune since{" "}
                        {new Intl.DateTimeFormat("en-US", {
                          dateStyle: "medium",
                        }).format(new Date(data.memberSince))}
                      </span>
                    )}
                  </div>
                  {editingBio ? (
                    <form onSubmit={handleSaveBio} className="mt-2.5 max-w-lg space-y-2">
                      <textarea
                        value={draftBio}
                        onChange={(e) => setDraftBio(e.target.value)}
                        maxLength={280}
                        rows={2}
                        placeholder="Write a short developer bio..."
                        aria-label="Developer bio"
                        className="w-full rounded-xl border border-[#243242] bg-[#0A0E12] px-3 py-2 text-xs text-[#F4F7F5] placeholder-[#7B8FA3] focus:border-[#1FD073] focus:outline-none"
                      />
                      {bioError && (
                        <p role="alert" className="text-xs text-[#FF5C7A]">
                          {bioError}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#7B8FA3]">{draftBio.length}/280</span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingBio(false);
                              setDraftBio(bio);
                              setBioError(null);
                            }}
                            className="rounded-lg border border-[#243242] bg-[#0A0E12] px-3 py-1 text-xs font-semibold text-[#9CB0C4]"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingBio}
                            className="rounded-lg bg-[#1FD073] px-3 py-1 text-xs font-bold text-[#052E16] disabled:opacity-60"
                          >
                            {savingBio ? "Saving…" : "Save bio"}
                          </button>
                        </div>
                      </div>
                    </form>
                  ) : (
                    <div className="mt-2 flex items-start gap-2">
                      <p className="max-w-lg text-xs text-[#C7D3DF]">
                        {bio || <span className="text-[#7B8FA3]">No bio yet.</span>}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setDraftBio(bio);
                          setEditingBio(true);
                          setBioError(null);
                        }}
                        aria-label={bio ? "Edit bio" : "Add bio"}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#243242] bg-[#0A0E12] px-2 py-0.5 text-[11px] font-semibold text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#1FD073]"
                      >
                        <Pencil size={10} />
                        {bio ? "Edit bio" : "Add bio"}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSyncGitHub}
                  disabled={syncing}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#243242] bg-[#0A0E12] px-3.5 py-2 text-xs font-bold text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#1FD073] disabled:opacity-60"
                >
                  <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
                  {syncing ? "Syncing…" : "Sync GitHub"}
                </button>
                <Link
                  href="/scan"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2 text-xs font-bold text-[#052E16] shadow-[0_3px_0_0_#118B4B] transition-transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  <Plus size={14} strokeWidth={2.6} />
                  Scan a repo
                </Link>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                  <Sparkles size={12} className="text-[#2DD4BF]" />
                  OVR Rating
                </p>
                <p className={`mt-1 text-xl font-extrabold tabular-nums ${tier.textClass}`}>
                  {data.ovr}
                  <span className="text-xs font-semibold text-[#7B8FA3]">/100</span>
                </p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                  <GitCommitHorizontal size={12} className="text-[#1FD073]" />
                  Total Commits
                </p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F7F5]">
                  {data.totalCommits.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                  <GitPullRequest size={12} className="text-[#8FDCFF]" />
                  Pull Requests
                </p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F7F5]">
                  {data.totalPRs.toLocaleString()}
                </p>
              </div>
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12]/90 p-3.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                  <FolderGit2 size={12} className="text-[#FFB020]" />
                  Repositories
                </p>
                <p className="mt-1 text-xl font-extrabold tabular-nums text-[#F4F7F5]">
                  {data.totalRepos.toLocaleString()}
                </p>
              </div>
            </div>
          </section>

          {/* 2-Column Feature Row: Radar + Developer Snapshot */}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <SkillRadar axes={data.skillRadar} scanCount={data.scanCount} />

            <section className="flex flex-col justify-between rounded-2xl border border-[#1E2936] bg-[#121820] p-5 sm:p-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2
                    className="text-lg font-bold text-[#F4F7F5]"
                    style={{ fontFamily: "var(--font-display), sans-serif" }}
                  >
                    Developer Snapshot
                  </h2>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${tier.badgeClass}`}
                  >
                    {tier.label} Tier
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                      Neptune Points
                    </p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#1FD073]">
                      {data.points} pts
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                      Avg Scan Score
                    </p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#F4F7F5]">
                      {data.scanCount > 0 ? `${data.averageScore}/100` : "—"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3">
                    <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                      <Rocket size={11} className="text-[#FF5C7A]" />
                      Deployments
                    </p>
                    <p className="mt-1 text-lg font-extrabold tabular-nums text-[#F4F7F5]">
                      {data.totalDeployments.toLocaleString()}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-3">
                    <p className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                      <Star size={11} className="text-[#FFB020]" />
                      Stars &amp; Forks
                    </p>
                    <p className="mt-1 flex items-center gap-2 text-lg font-extrabold tabular-nums text-[#F4F7F5]">
                      <span>{data.totalStars.toLocaleString()}</span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#9CB0C4]">
                        <GitFork size={11} />
                        {data.totalForks.toLocaleString()}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                      <Code2 size={13} className="text-[#2DD4BF]" />
                      Top Languages
                    </span>
                    <span className="text-[11px] font-semibold text-[#7B8FA3]">
                      {data.languageCount} total
                    </span>
                  </div>
                  {data.topLanguages.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {data.topLanguages.map((lang) => (
                        <span
                          key={lang}
                          className="rounded-lg border border-[#1E2936] bg-[#0A0E12] px-2.5 py-1 text-xs font-semibold text-[#C7D3DF]"
                        >
                          {lang}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#7B8FA3]">
                      Sync GitHub to load your repository languages.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 border-t border-[#1E2936] pt-4">
                {data.recentScans[0] ? (
                  <Link
                    href={`/card/${data.recentScans[0].id}`}
                    className="flex items-center justify-between rounded-xl border border-[#243242] bg-[#0A0E12] px-3.5 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073] hover:text-[#1FD073]"
                  >
                    <span>Open latest share card ({data.recentScans[0].repoName})</span>
                    <ArrowRight size={13} className="text-[#1FD073]" />
                  </Link>
                ) : (
                  <Link
                    href="/scan"
                    className="flex items-center justify-between rounded-xl border border-[#243242] bg-[#0A0E12] px-3.5 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073] hover:text-[#1FD073]"
                  >
                    <span>Scan a repository to unlock share cards</span>
                    <ArrowRight size={13} className="text-[#1FD073]" />
                  </Link>
                )}
              </div>
            </section>
          </div>

          {/* Recent Scans */}
          <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2
                className="flex items-center gap-2 text-lg font-bold text-[#F4F7F5]"
                style={{ fontFamily: "var(--font-display), sans-serif" }}
              >
                <History size={18} className="text-[#1FD073]" />
                Recent Scans
              </h2>
              {data.scanCount > 0 && (
                <Link
                  href="/history"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1FD073] hover:underline"
                >
                  View all history
                  <ArrowRight size={13} />
                </Link>
              )}
            </div>

            {data.recentScans.length === 0 ? (
              <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-8 text-center">
                <p className="text-sm font-bold text-[#F4F7F5]">No recent scans yet</p>
                <p className="mt-1 text-xs text-[#9CB0C4]">
                  Scan a GitHub repository in your workspace to see your recent activity here.
                </p>
                <Link
                  href="/scan"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2 text-xs font-bold text-[#052E16]"
                >
                  Scan a repo
                  <ArrowRight size={13} />
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.recentScans.map((scan) => {
                  const formattedDate = new Intl.DateTimeFormat("en-US", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(scan.createdAt));

                  return (
                    <Link
                      key={scan.id}
                      href={`/workspace/${scan.id}`}
                      className="group flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E2936] bg-[#0A0E12] px-4 py-3.5 transition-colors hover:border-[#1FD073]/60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-[#F4F7F5] group-hover:text-[#1FD073]">
                          {scan.repoOwner}/{scan.repoName}
                        </p>
                        <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-[#9CB0C4]">
                          <Calendar size={12} />
                          {formattedDate}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-lg border px-2.5 py-0.5 text-xs font-extrabold ${scoreColor(scan.score)}`}
                        >
                          {scan.score}/100
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1FD073]">
                          Open
                          <ArrowRight size={13} />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </main>

        {/* Right Rail (Desktop) */}
        <aside className="hidden w-[310px] shrink-0 space-y-4 self-start xl:sticky xl:top-6 xl:block">
          <div className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                  GitHub Commit Streak
                </p>
                <p
                  className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-[#F4F7F5]"
                  style={{ fontFamily: "var(--font-display), sans-serif" }}
                >
                  <Flame size={20} className="text-[#FFB020]" />
                  {data.streakCount} {data.streakCount === 1 ? "day" : "days"}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                  data.committedToday
                    ? "border-[#1FD073]/40 bg-[#1FD073]/15 text-[#1FD073]"
                    : "border-[#243242] bg-[#0A0E12] text-[#9CB0C4]"
                }`}
              >
                {data.committedToday ? "Committed today" : "No commits today"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {WEEK_DAYS.map((label, idx) => {
                const active = data.weekActivity[idx];
                const isToday = idx === todayIndex;
                return (
                  <div key={`${label}-${idx}`} className="flex flex-col items-center gap-1">
                    <span
                      className={`text-[10px] font-bold ${
                        isToday ? "text-[#1FD073]" : "text-[#7B8FA3]"
                      }`}
                    >
                      {label}
                    </span>
                    <span
                      className={`flex size-7 items-center justify-center rounded-lg border text-xs font-bold ${
                        active
                          ? "border-[#1FD073] bg-[#1FD073]/20 text-[#1FD073]"
                          : isToday
                            ? "border-[#1FD073]/60 bg-[#0A0E12] text-[#F4F7F5]"
                            : "border-[#1E2936] bg-[#0A0E12] text-[#7B8FA3]"
                      }`}
                    >
                      {active ? "✓" : "·"}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#1E2936] pt-3 text-xs text-[#9CB0C4]">
              <span>
                Total: <strong className="text-[#F4F7F5]">{data.points} pts</strong>
              </span>
              <span>
                Best: <strong className="text-[#F4F7F5]">{data.bestStreak}d</strong>
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
              Explore More
            </p>
            <div className="mt-3 space-y-2">
              <Link
                href="/compare"
                className="flex items-center justify-between rounded-xl border border-[#1E2936] bg-[#0A0E12] px-3.5 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073]"
              >
                Compare repositories
                <ArrowRight size={13} className="text-[#1FD073]" />
              </Link>
              <Link
                href="/leaderboard"
                className="flex items-center justify-between rounded-xl border border-[#1E2936] bg-[#0A0E12] px-3.5 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073]"
              >
                View leaderboard
                <ArrowRight size={13} className="text-[#1FD073]" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[#1E2936] bg-[#0A0E12]/95 py-2 backdrop-blur-md lg:hidden"
      >
        <Link
          href="/dashboard"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#9CB0C4]"
        >
          <Home size={18} />
          Home
        </Link>
        <Link
          href="/scan"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#1FD073]"
        >
          <Plus size={18} />
          Scan
        </Link>
        <Link
          href="/leaderboard"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#9CB0C4]"
        >
          <Trophy size={18} />
          Ranks
        </Link>
        <Link
          href="/notifications"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#9CB0C4]"
        >
          <Bell size={18} />
          Alerts
        </Link>
        <Link
          href="/profile"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#1FD073]"
        >
          <UserIcon size={18} />
          Profile
        </Link>
      </nav>
    </div>
  );
}

