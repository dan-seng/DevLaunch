import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ExternalLink } from "lucide-react";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models/User";
import { LogoMark } from "@/components/logo-mark";
import { CopyCardLinkButton } from "@/components/copy-card-link-button";
import { FifaProfileCard } from "@/components/fifa-profile-card";
import { buildProfileSkillRadar, computeOvr } from "@/lib/skill-radar";

async function loadPublicUser(usernameParam: string) {
  const clean = decodeURIComponent(usernameParam).trim();
  if (!clean) return null;
  await connectDB();
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const user = await User.findOne({
    username: { $regex: new RegExp(`^${escaped}$`, "i") },
  }).lean();
  return user;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const user = await loadPublicUser(username);
  if (!user) {
    return { title: "Developer Card Not Found | Neptune" };
  }

  const axes = buildProfileSkillRadar({
    totalCommits: user.totalCommits ?? 0,
    totalPRs: user.totalPRs ?? 0,
    totalDeployments: user.totalDeployments ?? 0,
    totalRepos: user.totalRepos ?? 0,
    totalStars: user.totalStars ?? 0,
    totalForks: user.totalForks ?? 0,
    languageCount: user.languageCount ?? 0,
    streakCount: user.streakCount ?? 0,
    bestStreak: user.bestStreak ?? 0,
  });
  const ovr = computeOvr(axes);
  const displayName = user.name?.trim() || user.username;
  const title = `${displayName} (@${user.username}) · OVR ${ovr} on Neptune`;
  const description =
    user.bio?.trim() ||
    `${axes.map((a) => `${a.label.split(" · ")[0]} ${a.score}`).join(" · ")}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "profile",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export default async function PublicProfileCardPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const user = await loadPublicUser(username);
  if (!user) {
    notFound();
  }

  const displayName = user.name?.trim() || user.username;
  const axes = buildProfileSkillRadar({
    totalCommits: user.totalCommits ?? 0,
    totalPRs: user.totalPRs ?? 0,
    totalDeployments: user.totalDeployments ?? 0,
    totalRepos: user.totalRepos ?? 0,
    totalStars: user.totalStars ?? 0,
    totalForks: user.totalForks ?? 0,
    languageCount: user.languageCount ?? 0,
    streakCount: user.streakCount ?? 0,
    bestStreak: user.bestStreak ?? 0,
  });
  const ovr = computeOvr(axes);
  const topLanguage = Array.isArray(user.topLanguages) ? user.topLanguages[0] : undefined;
  const profileUrl =
    user.profileUrl || `https://github.com/${encodeURIComponent(user.username)}`;

  return (
    <div
      className="min-h-screen bg-[#0A0E12] px-4 py-10 text-[#F4F7F5]"
      style={{ fontFamily: "var(--font-body), sans-serif" }}
    >
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center">
        <div className="mb-8 flex w-full items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={30} />
            <span
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: "var(--font-display), sans-serif" }}
            >
              Neptune
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <CopyCardLinkButton path={`/u/${encodeURIComponent(user.username)}`} />
            <a
              href={profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#121820] px-3.5 py-2 text-xs font-bold text-[#9CB0C4] transition-colors hover:border-[#2DD4BF] hover:text-[#2DD4BF]"
            >
              GitHub
              <ExternalLink size={13} />
            </a>
          </div>
        </div>

        <div className="flex flex-col items-center rounded-3xl border border-[#1E2936] bg-gradient-to-b from-[#121C26] to-[#0D131A] px-8 py-10 shadow-2xl">
          <FifaProfileCard
            name={displayName}
            username={user.username}
            avatarUrl={user.avatarUrl}
            ovr={ovr}
            bestStreak={user.bestStreak ?? 0}
            topLanguage={topLanguage}
            axes={axes}
            showShareBar={false}
            size="lg"
          />

          {user.bio && (
            <p className="mt-6 max-w-md text-center text-sm text-[#C7D3DF]">{user.bio}</p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {(user.topLanguages ?? []).slice(0, 6).map((lang) => (
              <span
                key={lang}
                className="rounded-lg border border-[#1E2936] bg-[#0A0E12] px-2.5 py-1 text-xs font-semibold text-[#9CB0C4]"
              >
                {lang}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 rounded-xl bg-[#1FD073] px-5 py-2.5 text-sm font-bold text-[#052E16] shadow-[0_4px_0_0_#118B4B] transition-transform hover:-translate-y-0.5"
          >
            Claim your Neptune card
            <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  );
}

