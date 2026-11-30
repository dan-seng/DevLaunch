"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  BadgeCheck,
  Bell,
  Check,
  Compass,
  Download,
  ExternalLink,
  Flame,
  GitCompareArrows,
  Heart,
  Home,
  LogOut,
  MessageCircle,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  User as UserIcon,
} from "lucide-react";
import type { DashboardData, DashboardFeedItem } from "@/lib/dashboard-data";
import { LogoMark } from "@/components/logo-mark";
import { DashboardScanner } from "@/components/dashboard-scanner";

type SidebarSection = "home" | "scan" | "compare" | "leaderboard" | "notifications";
type FeedTab = "global" | "following" | "showcases";

const WEEK_DAYS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60_000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const diff = Math.max(0, new Date(targetIso).getTime() - nowMs);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const minutes = Math.floor((diff % 3_600_000) / 60_000);
  return `${days}d ${hours}h ${minutes}m`;
}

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
      className="flex shrink-0 items-center justify-center rounded-full bg-[#1FD073] text-xs font-bold text-[#052E16]"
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

export function DashboardShell({
  data,
  initialSection = "home",
  initialAttachId,
  children,
}: {
  data: DashboardData;
  initialSection?: SidebarSection;
  initialAttachId?: string;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [section, setSection] = useState<SidebarSection>(initialSection);
  const [feedTab, setFeedTab] = useState<FeedTab>("global");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [composerText, setComposerText] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState("");
  const [attachOpen, setAttachOpen] = useState(false);
  const [attachedScanId, setAttachedScanId] = useState<string | null>(
    initialAttachId && data.viewerScans.some((s) => s.id === initialAttachId)
      ? initialAttachId
      : null
  );
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const attachedScan = useMemo(
    () => data.viewerScans.find((s) => s.id === attachedScanId) ?? null,
    [data.viewerScans, attachedScanId]
  );

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const todayIndex = useMemo(() => {
    const day = new Date(nowMs).getUTCDay();
    return day === 0 ? 6 : day - 1;
  }, [nowMs]);

  const filteredFeed = useMemo(() => {
    if (feedTab === "following") return [];
    let list = data.feed;
    if (feedTab === "showcases") {
      list = list.filter((item) => typeof item.score === "number" && item.score >= 70);
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (item) =>
          item.username.toLowerCase().includes(q) ||
          `${item.caption ?? ""} ${item.repoOwner ?? ""}/${item.repoName ?? ""} ${item.summary ?? ""}`
            .toLowerCase()
            .includes(q)
      );
    }
    return list;
  }, [data.feed, feedTab, searchQuery]);

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 600);
  }

  async function publish() {
    if (publishing || (!composerText.trim() && !attachedScan)) return;
    setPublishing(true);
    setPublishError("");
    try {
      const res = await fetch("/api/v1/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: composerText.trim(),
          ...(attachedScan ? { scanId: attachedScan.id } : {}),
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error || "Could not publish post.");
      setComposerText("");
      setAttachedScanId(null);
      router.refresh();
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleDeletePost(postId: string) {
    const res = await fetch(`/api/v1/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      router.refresh();
    }
  }

  function handleCopyLink(item: DashboardFeedItem) {
    const target = item.scanId ? `/card/${item.scanId}` : "/dashboard";
    const url = `${window.location.origin}${target}`;
    void navigator.clipboard?.writeText(url);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
  }

  const countdown = formatCountdown(data.weeklyResetIso, nowMs);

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
            {data.viewer.streakCount}d
          </span>
          <Link href="/profile" aria-label="Profile">
            <Avatar username={data.viewer.username} avatarUrl={data.viewer.avatarUrl} size={30} />
          </Link>
        </div>
      </header>

      <div className="flex w-full min-w-0 gap-6 pb-24 pt-4 lg:py-6">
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
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                } ${
                  section === "home"
                    ? "bg-[#1FD073]/15 text-[#1FD073]"
                    : "text-[#9CB0C4] hover:bg-[#1B2430] hover:text-[#F4F7F5]"
                }`}
              >
                <Home size={18} />
                {!collapsed && <span>Home</span>}
              </Link>

              <Link
                href="/scan"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                } ${
                  section === "scan"
                    ? "bg-[#1FD073]/15 text-[#1FD073]"
                    : "text-[#9CB0C4] hover:bg-[#1B2430] hover:text-[#F4F7F5]"
                }`}
              >
                <Compass size={18} />
                {!collapsed && <span>Scan</span>}
              </Link>

              <Link
                href="/compare"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                } ${
                  section === "compare"
                    ? "bg-[#1FD073]/15 text-[#1FD073]"
                    : "text-[#9CB0C4] hover:bg-[#1B2430] hover:text-[#F4F7F5]"
                }`}
              >
                <GitCompareArrows size={18} />
                {!collapsed && <span>Compare</span>}
              </Link>

              <Link
                href="/leaderboard"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                } ${
                  section === "leaderboard"
                    ? "bg-[#1FD073]/15 text-[#1FD073]"
                    : "text-[#9CB0C4] hover:bg-[#1B2430] hover:text-[#F4F7F5]"
                }`}
              >
                <Trophy size={18} />
                {!collapsed && <span>Leaderboard</span>}
              </Link>

              <Link
                href="/notifications"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                } ${
                  section === "notifications"
                    ? "bg-[#1FD073]/15 text-[#1FD073]"
                    : "text-[#9CB0C4] hover:bg-[#1B2430] hover:text-[#F4F7F5]"
                }`}
              >
                <Bell size={18} />
                {!collapsed && <span>Notifications</span>}
              </Link>

              <Link
                href="/profile"
                className={`flex w-full items-center rounded-xl py-2.5 text-sm font-semibold text-[#9CB0C4] transition-colors hover:bg-[#1B2430] hover:text-[#F4F7F5] ${
                  collapsed ? "justify-center px-0" : "gap-3 px-3"
                }`}
              >
                <UserIcon size={18} />
                {!collapsed && <span>Profile</span>}
              </Link>
            </nav>

            <Link
              href="/scan"
              className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1FD073] py-3 text-sm font-bold text-[#052E16] shadow-[0_4px_0_0_#118B4B] transition-transform hover:-translate-y-0.5 active:translate-y-0 ${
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
                <Avatar
                  username={data.viewer.username}
                  avatarUrl={data.viewer.avatarUrl}
                  size={34}
                />
                {!collapsed && (
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[#F4F7F5]">
                      @{data.viewer.username}
                    </p>
                    <p className="flex items-center gap-1 text-xs text-[#FFB020]">
                      <Flame size={11} />
                      {data.viewer.streakCount}d streak · {data.viewer.points} pts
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
          {/* Mobile horizontally scrolling widget strip */}
          {section !== "scan" && <div className="flex gap-3 overflow-x-auto pb-1 xl:hidden">
            <div className="min-w-[230px] shrink-0 rounded-2xl border border-[#1E2936] bg-[#121820] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                  GitHub Streak
                </span>
                <span className="inline-flex items-center gap-1 text-sm font-bold text-[#FFB020]">
                  <Flame size={14} />
                  {data.viewer.streakCount} days
                </span>
              </div>
              <p className="mt-1 text-xs text-[#9CB0C4]">
                {data.viewer.committedToday ? "Committed today" : "Commit today"} ·{" "}
                {data.viewer.points} pts
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSection("leaderboard")}
              className="min-w-[230px] shrink-0 rounded-2xl border border-[#1E2936] bg-[#121820] p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                  Weekly Reset
                </span>
                <span className="text-xs font-bold text-[#1FD073]">{countdown}</span>
              </div>
              <p className="mt-1 truncate text-xs text-[#F4F7F5]">
                {data.leaderboard[0]
                  ? `#1 @${data.leaderboard[0].username} (${data.leaderboard[0].score} pts)`
                  : "Be #1 on this week's board"}
              </p>
            </button>
          </div>}

          {section === "scan" ? (
            children ?? <DashboardScanner onScanComplete={(id) => id ? router.push(`/workspace/${id}`) : router.refresh()} />
          ) : section === "compare" ? (
            <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-8 text-center">
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-[#FFB020]/15 text-[#FFB020]">
                <GitCompareArrows size={24} />
              </div>
              <h1
                className="text-2xl font-bold"
                style={{ fontFamily: "var(--font-display), sans-serif" }}
              >
                Repo &amp; Project Comparison
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#9CB0C4]">
                Side-by-side repository comparison cards are coming in Phase 2. Scan two repos first so their saved scores are ready to compare.
              </p>
              <div className="mt-6 flex justify-center gap-3">
                <Link
                  href="/scan"
                  className="rounded-xl bg-[#1FD073] px-4 py-2.5 text-sm font-bold text-[#052E16]"
                >
                  Scan a repo
                </Link>
                <button
                  type="button"
                  onClick={() => setSection("home")}
                  className="rounded-xl border border-[#243242] px-4 py-2.5 text-sm font-semibold text-[#F4F7F5]"
                >
                  Back to feed
                </button>
              </div>
            </section>
          ) : section === "notifications" ? (
            <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-8 text-center">
              <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-2xl bg-[#8FDCFF]/15 text-[#8FDCFF]">
                <Bell size={24} />
              </div>
              <h1
                className="text-2xl font-bold"
                style={{ fontFamily: "var(--font-display), sans-serif" }}
              >
                Notifications
              </h1>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#9CB0C4]">
                You&apos;re all caught up. Likes, comments, follows, and new achievement alerts will appear here.
              </p>
              <button
                type="button"
                onClick={() => setSection("home")}
                className="mt-6 rounded-xl border border-[#243242] px-4 py-2.5 text-sm font-semibold text-[#F4F7F5]"
              >
                Back to feed
              </button>
            </section>
          ) : section === "leaderboard" ? (
            <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1
                    className="flex items-center gap-2 text-2xl font-bold"
                    style={{ fontFamily: "var(--font-display), sans-serif" }}
                  >
                    <Trophy size={22} className="text-[#FFB020]" />
                    Weekly Developer Leaderboard
                  </h1>
                  <p className="mt-1 text-xs text-[#9CB0C4]">
                    Resets in <span className="font-bold text-[#1FD073]">{countdown}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSection("home")}
                  className="rounded-xl border border-[#243242] px-3.5 py-2 text-xs font-semibold text-[#9CB0C4] hover:text-[#F4F7F5]"
                >
                  Back to feed
                </button>
              </div>

              {data.leaderboard.length === 0 ? (
                <div className="rounded-xl border border-[#1E2936] bg-[#0A0E12] p-8 text-center">
                  <p className="text-sm font-semibold">No scans recorded this week yet</p>
                  <p className="mt-1 text-xs text-[#9CB0C4]">
                    Scan a repository to claim the #1 spot on this week&apos;s leaderboard.
                  </p>
                  <Link
                    href="/scan"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2 text-xs font-bold text-[#052E16]"
                  >
                    Scan a repo
                  </Link>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {data.leaderboard.map((entry, idx) => (
                    <div
                      key={entry.userId}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#1E2936] bg-[#0A0E12] px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex size-7 items-center justify-center rounded-lg text-xs font-extrabold ${
                            idx === 0
                              ? "bg-[#FFB020] text-[#2B1900]"
                              : idx === 1
                                ? "bg-[#E2E8F0] text-[#0F172A]"
                                : idx === 2
                                  ? "bg-[#CD7F32] text-white"
                                  : "bg-[#1B2430] text-[#9CB0C4]"
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <Avatar username={entry.username} avatarUrl={entry.avatarUrl} size={32} />
                        <div>
                          <p className="text-sm font-bold text-[#F4F7F5]">@{entry.username}</p>
                          <p className="text-xs text-[#9CB0C4]">
                            {entry.scanCount} {entry.scanCount === 1 ? "scan" : "scans"} this week
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full border border-[#1FD073]/40 bg-[#1FD073]/15 px-3 py-1 text-xs font-bold text-[#1FD073]">
                        {entry.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Composer */}
              <section className="rounded-2xl border border-[#1E2936] bg-[#121820] p-4">
                <div className="flex items-start gap-3">
                  <Avatar
                    username={data.viewer.username}
                    avatarUrl={data.viewer.avatarUrl}
                    size={40}
                  />
                  <div className="min-w-0 flex-1">
                    <input
                      type="text"
                      value={composerText}
                      disabled={publishing}
                      maxLength={2000}
                      aria-label="Post text"
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder={`What did you ship today, ${data.viewer.username}?`}
                      className="w-full rounded-xl border border-[#1E2936] bg-[#0A0E12] px-4 py-2.5 text-sm text-[#F4F7F5] placeholder-[#7B8FA3] focus:border-[#1FD073] focus:outline-none"
                    />
                    {attachedScan && (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#1FD073]/40 bg-[#0A0E12] px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#F4F7F5]">
                            {attachedScan.repoOwner}/{attachedScan.repoName}
                          </p>
                          <p className="text-[11px] text-[#1FD073]">
                            Score: {attachedScan.score}/100 · Ready to share
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Link
                            href={`/workspace/${attachedScan.id}`}
                            className="font-semibold text-[#8FDCFF] hover:underline"
                          >
                            Workspace
                          </Link>
                          <button
                            type="button"
                            onClick={() => setAttachedScanId(null)}
                            className="font-semibold text-[#9CB0C4] hover:text-[#FF5C7A]"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    )}

                    {attachOpen && (
                      <div className="mt-3 rounded-xl border border-[#1E2936] bg-[#0A0E12] p-2.5">
                        <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-wider text-[#9CB0C4]">
                          Choose a saved scan
                        </p>
                        {data.viewerScans.length === 0 ? (
                          <div className="flex items-center justify-between px-1 py-1.5 text-xs text-[#9CB0C4]">
                            <span>No saved scans yet.</span>
                            <Link href="/scan" className="font-bold text-[#1FD073] hover:underline">
                              Scan a repo →
                            </Link>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            {data.viewerScans.map((scan) => (
                              <button
                                key={scan.id}
                                type="button"
                                onClick={() => {
                                  setAttachedScanId(scan.id);
                                  setAttachOpen(false);
                                }}
                                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[#121820]"
                              >
                                <span className="truncate font-semibold text-[#F4F7F5]">
                                  {scan.repoOwner}/{scan.repoName}
                                </span>
                                <span className="shrink-0 font-bold text-[#1FD073]">
                                  {scan.score}/100
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href="/scan"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#0A0E12] px-3 py-1.5 text-xs font-semibold text-[#1FD073] transition-colors hover:border-[#1FD073]"
                        >
                          <Sparkles size={13} />
                          Scan &amp; share card
                        </Link>
                        <button
                          type="button"
                          onClick={() => setAttachOpen((prev) => !prev)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#0A0E12] px-3 py-1.5 text-xs font-semibold text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#F4F7F5]"
                        >
                          Attach saved scan
                        </button>
                      </div>
                      <button type="button" onClick={publish} disabled={publishing || (!composerText.trim() && !attachedScan)}
                        className="rounded-xl bg-[#1FD073] px-4 py-1.5 text-xs font-bold text-[#052E16] disabled:opacity-50">
                        {publishing ? "Publishing…" : "Publish post"}
                      </button>
                    </div>
                    {publishError && <p role="alert" className="mt-2 text-sm text-[#FF9AAE]">{publishError}</p>}
                  </div>
                </div>
              </section>

              {/* Feed Tabs + Search + Refresh */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 rounded-xl border border-[#1E2936] bg-[#121820] p-1">
                  {(
                    [
                      ["global", "Global"],
                      ["following", "Following"],
                      ["showcases", "Showcases"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFeedTab(id)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                        feedTab === id
                          ? "bg-[#1FD073] text-[#052E16]"
                          : "text-[#9CB0C4] hover:text-[#F4F7F5]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {searchOpen && (
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter repos or devs..."
                      className="w-44 rounded-xl border border-[#1E2936] bg-[#121820] px-3 py-1.5 text-xs text-[#F4F7F5] placeholder-[#7B8FA3] focus:border-[#1FD073] focus:outline-none sm:w-56"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => setSearchOpen((prev) => !prev)}
                    aria-label="Search feed"
                    className="flex size-8 items-center justify-center rounded-xl border border-[#1E2936] bg-[#121820] text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#F4F7F5]"
                  >
                    <Search size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={handleRefresh}
                    aria-label="Refresh feed"
                    className="flex size-8 items-center justify-center rounded-xl border border-[#1E2936] bg-[#121820] text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#F4F7F5]"
                  >
                    <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
                  </button>
                </div>
              </div>

              {/* Feed Cards */}
              {filteredFeed.length === 0 ? (
                <div className="rounded-2xl border border-[#1E2936] bg-[#121820] p-10 text-center">
                  <p className="text-base font-bold text-[#F4F7F5]">
                    {feedTab === "following"
                      ? "Follow developers to see their feed"
                      : searchQuery.trim()
                        ? "No matching repository cards"
                        : "No scan cards in the feed yet"}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-[#9CB0C4]">
                    {feedTab === "following"
                      ? "The follow system is next—switch to Global to browse all community scans."
                      : "Scan any GitHub repository in your workspace to generate your first score card."}
                  </p>
                  <Link
                    href="/scan"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1FD073] px-5 py-2.5 text-sm font-bold text-[#052E16]"
                  >
                    <Plus size={15} />
                    Scan a repo
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredFeed.map((item) => {
                    const liked = Boolean(likedIds[item.id]);
                    const copied = copiedId === item.id;
                    const hasScanCard = Boolean(item.repoOwner && item.repoName && typeof item.score === "number");
                    return (
                      <article
                        key={item.id}
                        className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5"
                      >
                        <div className="mb-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <Avatar
                              username={item.username}
                              avatarUrl={item.avatarUrl}
                              size={38}
                            />
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-bold text-[#F4F7F5]">
                                  @{item.username}
                                </span>
                                <BadgeCheck size={14} className="text-[#1FD073]" />
                                <span className="text-xs text-[#7B8FA3]">
                                  · {formatRelativeTime(item.createdAt)}
                                </span>
                              </div>
                              <p className="text-xs text-[#9CB0C4]">
                                {hasScanCard ? (
                                  <>
                                    {item.kind === "post" ? "Shared " : "Scanned "}
                                    <span className="font-semibold text-[#F4F7F5]">
                                      {item.repoOwner}/{item.repoName}
                                    </span>
                                  </>
                                ) : (
                                  "Posted an update"
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {item.streakCount > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-0.5 text-xs font-bold text-[#FFB020]">
                                <Flame size={11} />
                                {item.streakCount}d
                              </span>
                            )}
                            {item.postId && item.isOwnedByViewer && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePost(item.postId!)}
                                aria-label="Delete post"
                                title="Delete post"
                                className="inline-flex size-7 items-center justify-center rounded-lg text-[#7B8FA3] transition-colors hover:bg-[#1B2430] hover:text-[#FF5C7A]"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>

                        {item.caption && (
                          <p className="mb-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#F4F7F5]">
                            {item.caption}
                          </p>
                        )}

                        {hasScanCard && (
                          <div className="rounded-2xl border border-[#243242] bg-[#0A0E12] p-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <div className="mb-1 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#1FD073]">
                                  <LogoMark size={16} />
                                  Neptune Scan Card
                                </div>
                                <h2
                                  className="text-lg font-bold text-[#F4F7F5]"
                                  style={{ fontFamily: "var(--font-display), sans-serif" }}
                                >
                                  {item.repoOwner}/{item.repoName}
                                </h2>
                              </div>
                              <span
                                className={`rounded-xl border px-3 py-1.5 text-sm font-extrabold ${scoreColor(item.score!)}`}
                              >
                                {item.score}/100
                              </span>
                            </div>

                            {item.summary && (
                              <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#C7D3DF]">
                                {item.summary}
                              </p>
                            )}

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap gap-1.5">
                                {item.languages.map((lang) => (
                                  <span
                                    key={lang}
                                    className="rounded-lg border border-[#1E2936] bg-[#121820] px-2.5 py-1 text-[11px] font-semibold text-[#9CB0C4]"
                                  >
                                    {lang}
                                  </span>
                                ))}
                              </div>
                              {item.isOwnedByViewer && item.scanId && (
                                <Link
                                  href={`/workspace/${item.scanId}`}
                                  className="text-xs font-bold text-[#1FD073] hover:underline"
                                >
                                  Open workspace →
                                </Link>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Card Footer Actions */}
                        <div className="mt-3 flex items-center justify-between pt-1 text-xs text-[#9CB0C4]">
                          <div className="flex items-center gap-4">
                            <button
                              type="button"
                              onClick={() =>
                                setLikedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                              }
                              className={`inline-flex items-center gap-1.5 font-semibold transition-colors ${
                                liked ? "text-[#FF5C7A]" : "hover:text-[#F4F7F5]"
                              }`}
                            >
                              <Heart size={15} className={liked ? "fill-current" : ""} />
                              {liked ? 1 : 0}
                            </button>
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <MessageCircle size={15} />0
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            {item.scanId && (
                              <>
                                <Link
                                  href={`/card/${item.scanId}`}
                                  className="inline-flex items-center gap-1 font-semibold transition-colors hover:text-[#1FD073]"
                                >
                                  <ExternalLink size={13} />
                                  Card
                                </Link>
                                <a
                                  href={`/api/v1/cards/${item.scanId}/image?format=square&download=1`}
                                  className="inline-flex items-center gap-1 font-semibold transition-colors hover:text-[#1FD073]"
                                >
                                  <Download size={13} />
                                  PNG
                                </a>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyLink(item)}
                              className="inline-flex items-center gap-1.5 font-semibold transition-colors hover:text-[#1FD073]"
                            >
                              {copied ? <Check size={14} className="text-[#1FD073]" /> : <Share2 size={14} />}
                              {copied ? "Copied!" : "Share"}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </main>

        {/* Right Rail (Desktop) */}
        {section !== "scan" && <aside className="hidden w-[310px] shrink-0 space-y-4 self-start xl:sticky xl:top-6 xl:block">
          {/* Streak Card */}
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
                  {data.viewer.streakCount} {data.viewer.streakCount === 1 ? "day" : "days"}
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                  data.viewer.committedToday
                    ? "border-[#1FD073]/40 bg-[#1FD073]/15 text-[#1FD073]"
                    : "border-[#243242] bg-[#0A0E12] text-[#9CB0C4]"
                }`}
              >
                {data.viewer.committedToday ? "Committed today" : "No commits today"}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {WEEK_DAYS.map((label, idx) => {
                const active = data.viewer.weekActivity[idx];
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
                Total: <strong className="text-[#F4F7F5]">{data.viewer.points} pts</strong>
              </span>
              <span>
                Best: <strong className="text-[#F4F7F5]">{data.viewer.bestStreak}d</strong>
              </span>
            </div>
          </div>

          {/* Weekly Leaderboard Card */}
          <button
            type="button"
            onClick={() => setSection("leaderboard")}
            className="w-full rounded-2xl border border-[#1E2936] bg-[#121820] p-5 text-left transition-colors hover:border-[#1FD073]/50"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                <Trophy size={13} className="text-[#FFB020]" />
                Weekly Leaderboard
              </span>
              <span className="text-[11px] font-bold text-[#1FD073]">{countdown}</span>
            </div>

            <div className="mt-4 space-y-2.5">
              {data.leaderboard.length === 0 ? (
                <p className="text-xs text-[#9CB0C4]">
                  No scores this week yet. Scan a repo to take #1.
                </p>
              ) : (
                data.leaderboard.slice(0, 3).map((entry, idx) => (
                  <div key={entry.userId} className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-4 text-xs font-extrabold text-[#FFB020]">
                        {idx + 1}.
                      </span>
                      <Avatar username={entry.username} avatarUrl={entry.avatarUrl} size={26} />
                      <span className="truncate text-xs font-bold text-[#F4F7F5]">
                        @{entry.username}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-[#1FD073]">{entry.score}</span>
                  </div>
                ))
              )}
            </div>
          </button>

          {/* Active Now Card */}
          <div className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                Active Developers
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1FD073]">
                <span className="size-2 rounded-full bg-[#1FD073]" />
                {data.activeUsers.length} online
              </span>
            </div>
            <div className="mt-3 flex items-center -space-x-2">
              {data.activeUsers.slice(0, 6).map((user) => (
                <Avatar
                  key={user.id}
                  username={user.username}
                  avatarUrl={user.avatarUrl}
                  size={30}
                />
              ))}
            </div>
            <p className="mt-2.5 text-xs text-[#9CB0C4]">
              {data.activeUsers.length > 1
                ? `@${data.activeUsers[0].username} and ${data.activeUsers.length - 1} others on Neptune`
                : `@${data.viewer.username} is scanning now`}
            </p>
          </div>

          {/* Recent Scans Card */}
          <div className="rounded-2xl border border-[#1E2936] bg-[#121820] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#9CB0C4]">
                Recent Scans
              </span>
              <Link
                href="/history"
                className="text-xs font-bold text-[#1FD073] hover:underline"
              >
                History →
              </Link>
            </div>
            <div className="mt-3 space-y-2">
              {data.viewerScans.length === 0 ? (
                <p className="text-xs text-[#9CB0C4]">
                  No scans yet.{" "}
                  <Link href="/scan" className="font-bold text-[#1FD073] hover:underline">
                    Scan a repo
                  </Link>
                </p>
              ) : (
                data.viewerScans.slice(0, 4).map((scan) => (
                  <Link
                    key={scan.id}
                    href={`/workspace/${scan.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#1E2936] bg-[#0A0E12] px-3 py-2 text-xs transition-colors hover:border-[#1FD073]"
                  >
                    <span className="truncate font-semibold text-[#F4F7F5]">
                      {scan.repoOwner}/{scan.repoName}
                    </span>
                    <span className="shrink-0 font-bold text-[#1FD073]">
                      {scan.score}/100
                    </span>
                  </Link>
                ))
              )}
            </div>
          </div>
        </aside>}
      </div>

      {/* Floating Ask Neptune button */}
      <Link
        href="/scan"
        className={section === "scan" ? "hidden" : "fixed bottom-20 right-5 z-30 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#1FD073] px-4 py-2.5 text-xs font-bold text-[#052E16] shadow-[0_4px_0_0_#118B4B] transition-transform hover:-translate-y-0.5 lg:bottom-6"}
      >
        <MessageSquare size={15} />
        Ask Neptune
      </Link>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[#1E2936] bg-[#0A0E12]/95 py-2 backdrop-blur-md lg:hidden"
      >
        <Link
          href="/dashboard"
          className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
            section === "home" ? "text-[#1FD073]" : "text-[#9CB0C4]"
          }`}
        >
          <Home size={18} />
          Home
        </Link>
        <Link
          href="/scan"
          className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
            section === "scan" ? "text-[#1FD073]" : "text-[#9CB0C4]"
          }`}
        >
          <Plus size={18} />
          Scan
        </Link>
        <Link
          href="/leaderboard"
          className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
            section === "leaderboard" ? "text-[#1FD073]" : "text-[#9CB0C4]"
          }`}
        >
          <Trophy size={18} />
          Ranks
        </Link>
        <Link
          href="/notifications"
          className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
            section === "notifications" ? "text-[#1FD073]" : "text-[#9CB0C4]"
          }`}
        >
          <Bell size={18} />
          Alerts
        </Link>
        <Link
          href="/profile"
          className="flex flex-col items-center gap-1 text-[10px] font-semibold text-[#9CB0C4]"
        >
          <UserIcon size={18} />
          Profile
        </Link>
      </nav>
    </div>
  );
}

