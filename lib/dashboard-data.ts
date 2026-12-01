import "server-only";
import { Types } from "mongoose";
import { getLeaderboards } from "./leaderboards";
import { ACTIVITY_POINTS } from "./rankings";
import { connectDB } from "@/lib/mongodb";
import { fetchGitHubCommitStreak, fetchGitHubProfileStats } from "@/lib/github-streak";
import { serializeScanSummary, type SavedScanSummary } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import { Post } from "@/models/Post";
import { User, type UserAttrs } from "@/models/User";

export interface DashboardFeedItem {
  kind: "post" | "scan";
  id: string;
  postId?: string;
  scanId?: string;
  postType?: string;
  caption?: string;
  authorId: string;
  username: string;
  avatarUrl?: string;
  streakCount: number;
  repoOwner?: string;
  repoName?: string;
  score?: number;
  summary?: string;
  languages: string[];
  createdAt: string;
  isOwnedByViewer: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl?: string;
  score: number;
  scanCount: number;
}

export interface DashboardData {
  viewer: {
    id: string;
    username: string;
    avatarUrl?: string;
    streakCount: number;
    bestStreak: number;
    points: number;
    committedToday: boolean;
    weekActivity: boolean[]; // Mon..Sun
  };
  feed: DashboardFeedItem[];
  viewerScans: SavedScanSummary[];
  leaderboard: LeaderboardEntry[];
  repositories: { name: string; score: number; revision: string; rank: number }[];
  activeUsers: { id: string; username: string; avatarUrl?: string }[];
  weeklyResetIso: string;
}

const STREAK_CACHE_TTL_MS = 15 * 60 * 1000;

function nextMondayUtcIso(): string {
  const now = new Date();
  const utcDay = now.getUTCDay();
  const daysUntilMonday = utcDay === 0 ? 1 : 8 - utcDay;
  const reset = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilMonday, 0, 0, 0)
  );
  return reset.toISOString();
}

async function resolveGitHubStreak(
  viewerObjectId: Types.ObjectId,
  viewerDoc: (UserAttrs & { _id: Types.ObjectId }) | null,
  username: string
): Promise<{
  streakCount: number;
  bestStreak: number;
  committedToday: boolean;
  weekActivity: boolean[];
}> {
  const now = new Date();
  const utcDay = now.getUTCDay();
  const todayIdx = utcDay === 0 ? 6 : utcDay - 1;

  const syncedAt = viewerDoc?.githubStreakSyncedAt;
  const cachedWeek = viewerDoc?.githubWeekActivity;
  const isFresh =
    syncedAt instanceof Date &&
    Date.now() - syncedAt.getTime() < STREAK_CACHE_TTL_MS &&
    Array.isArray(cachedWeek) &&
    cachedWeek.length === 7 &&
    viewerDoc?.githubJoinedAt instanceof Date &&
    typeof viewerDoc?.languageCount === "number" &&
    Array.isArray(viewerDoc?.topLanguages);

  if (isFresh && viewerDoc) {
    return {
      streakCount: viewerDoc.streakCount ?? 0,
      bestStreak: viewerDoc.bestStreak ?? 0,
      committedToday: Boolean(cachedWeek[todayIdx]),
      weekActivity: cachedWeek,
    };
  }

  const [fetchedStreak, fetchedProfile] = await Promise.all([
    fetchGitHubCommitStreak(username),
    fetchGitHubProfileStats(username),
  ]);

  if (fetchedStreak || fetchedProfile) {
    const nextBest = Math.max(
      viewerDoc?.bestStreak ?? 0,
      fetchedStreak?.bestStreak ?? 0
    );
    const updateFields: Record<string, unknown> = {
      githubStreakSyncedAt: new Date(),
    };
    if (fetchedStreak) {
      updateFields.streakCount = fetchedStreak.streakCount;
      updateFields.bestStreak = nextBest;
      updateFields.githubWeekActivity = fetchedStreak.weekActivity;
      updateFields.totalCommits = fetchedStreak.totalCommits;
    }
    if (fetchedProfile) {
      if (fetchedProfile.profileUrl) updateFields.profileUrl = fetchedProfile.profileUrl;
      if (fetchedProfile.bio && !viewerDoc?.bioCustomized) {
        updateFields.bio = fetchedProfile.bio;
      }
      if (typeof fetchedProfile.totalCommits === "number") {
        updateFields.totalCommits = Math.max(
          fetchedStreak?.totalCommits ?? 0,
          fetchedProfile.totalCommits
        );
      }
      if (typeof fetchedProfile.totalRepos === "number") {
        updateFields.totalRepos = fetchedProfile.totalRepos;
      }
      if (typeof fetchedProfile.totalPRs === "number") {
        updateFields.totalPRs = fetchedProfile.totalPRs;
      }
      if (typeof fetchedProfile.totalDeployments === "number") {
        updateFields.totalDeployments = fetchedProfile.totalDeployments;
      }
      if (typeof fetchedProfile.totalStars === "number") {
        updateFields.totalStars = fetchedProfile.totalStars;
      }
      if (typeof fetchedProfile.totalForks === "number") {
        updateFields.totalForks = fetchedProfile.totalForks;
      }
      if (typeof fetchedProfile.languageCount === "number") {
        updateFields.languageCount = fetchedProfile.languageCount;
      }
      if (Array.isArray(fetchedProfile.topLanguages)) {
        updateFields.topLanguages = fetchedProfile.topLanguages;
      }
      if (fetchedProfile.githubJoinedAt) {
        updateFields.githubJoinedAt = fetchedProfile.githubJoinedAt;
      }
    }

    await User.findByIdAndUpdate(
      viewerObjectId,
      { $set: updateFields },
      { strict: false }
    ).catch(() => undefined);

    if (fetchedStreak) {
      return {
        streakCount: fetchedStreak.streakCount,
        bestStreak: nextBest,
        committedToday: fetchedStreak.committedToday,
        weekActivity: fetchedStreak.weekActivity,
      };
    }
  }

  const fallbackWeek =
    Array.isArray(cachedWeek) && cachedWeek.length === 7
      ? cachedWeek
      : [false, false, false, false, false, false, false];
  return {
    streakCount: viewerDoc?.streakCount ?? 0,
    bestStreak: viewerDoc?.bestStreak ?? 0,
    committedToday: Boolean(fallbackWeek[todayIdx]),
    weekActivity: fallbackWeek,
  };
}

export async function getDashboardData(
  userId: string,
  sessionUser: { name?: string | null; image?: string | null }
): Promise<DashboardData> {
  const fallbackName = sessionUser.name?.trim() || "developer";
  const fallbackAvatar = sessionUser.image ?? undefined;

  if (!Types.ObjectId.isValid(userId)) {
    return {
      viewer: {
        id: userId,
        username: fallbackName,
        avatarUrl: fallbackAvatar,
        streakCount: 0,
        bestStreak: 0,
        points: 0,
        committedToday: false,
        weekActivity: [false, false, false, false, false, false, false],
      },
      feed: [],
      viewerScans: [],
      leaderboard: [],
      repositories: [],
      activeUsers: [],
      weeklyResetIso: nextMondayUtcIso(),
    };
  }

  await connectDB();
  const viewerObjectId = new Types.ObjectId(userId);

  const [viewerDoc, viewerScansDocs, recentScans, allUsers, posts] = await Promise.all([
    User.findById(viewerObjectId).lean(),
    Scan.find({ userId: viewerObjectId }).sort({ createdAt: -1 }).lean(),
    Scan.find().sort({ createdAt: -1 }).limit(20).lean(),
    User.find().sort({ updatedAt: -1 }).limit(20).lean(),
    Post.find({
      $or: [{ visibility: "public" }, { visibility: { $exists: false } }, { userId: viewerObjectId }],
    })
      .sort({ createdAt: -1, _id: -1 })
      .limit(20)
      .lean(),
  ]);

  const username = viewerDoc?.username ?? fallbackName;
  const { streakCount, bestStreak, committedToday, weekActivity } =
    await resolveGitHubStreak(viewerObjectId, viewerDoc, username);

  const uniqueCommits = new Set<string>();
  for (const scan of viewerScansDocs) {
    const scoring = (scan.metrics as { scoring?: { complete?: boolean; revision?: string } } | undefined)?.scoring;
    if (scoring?.complete === true && scoring.revision) uniqueCommits.add(`${scan.repoOwner}/${scan.repoName}`.toLowerCase() + ":" + scoring.revision);
  }
  const viewerScans = viewerScansDocs.slice(0, 5).map((doc) => serializeScanSummary(doc));
  const effectivePoints = uniqueCommits.size * ACTIVITY_POINTS;

  const userMap = new Map(
    allUsers.map((u) => [
      u._id.toString(),
      {
        username: u.username,
        avatarUrl: u.avatarUrl,
        streakCount: u.streakCount ?? 0,
      },
    ])
  );

  const missingAuthorIds = Array.from(
    new Set(
      [...recentScans, ...posts]
        .map((s) => s.userId.toString())
        .filter((id) => !userMap.has(id) && Types.ObjectId.isValid(id))
    )
  ).map((id) => new Types.ObjectId(id));

  if (missingAuthorIds.length > 0) {
    const extraUsers = await User.find({ _id: { $in: missingAuthorIds } }).lean();
    for (const u of extraUsers) {
      userMap.set(u._id.toString(), {
        username: u.username,
        avatarUrl: u.avatarUrl,
        streakCount: u.streakCount ?? 0,
      });
    }
  }

  const scanMap = new Map(recentScans.map((s) => [s._id.toString(), s]));
  const missingScanIds = Array.from(
    new Set(
      posts
        .map((p) => p.scanId?.toString())
        .filter((id): id is string => Boolean(id) && !scanMap.has(id!) && Types.ObjectId.isValid(id!))
    )
  ).map((id) => new Types.ObjectId(id));

  if (missingScanIds.length > 0) {
    const extraScans = await Scan.find({ _id: { $in: missingScanIds } }).lean();
    for (const s of extraScans) {
      scanMap.set(s._id.toString(), s);
    }
  }

  const postItems: DashboardFeedItem[] = posts.map((post) => {
    const authorId = post.userId.toString();
    const author = userMap.get(authorId);
    const linkedScan = post.scanId ? scanMap.get(post.scanId.toString()) : undefined;
    const metrics = (linkedScan?.metrics ?? {}) as { languages?: string[] };
    return {
      id: `post-${post._id.toString()}`,
      kind: "post",
      postId: post._id.toString(),
      scanId: linkedScan?._id.toString(),
      caption: post.text || undefined,
      authorId,
      username: author?.username ?? fallbackName,
      avatarUrl: author?.avatarUrl,
      streakCount: authorId === userId ? streakCount : (author?.streakCount ?? 0),
      repoOwner: linkedScan?.repoOwner,
      repoName: linkedScan?.repoName,
      score: linkedScan?.score,
      summary: linkedScan?.summary,
      languages: Array.isArray(metrics.languages) ? metrics.languages.slice(0, 4) : [],
      createdAt: (post.createdAt ?? new Date()).toISOString(),
      isOwnedByViewer: authorId === userId,
    };
  });

  const scanItems: DashboardFeedItem[] = recentScans.map((scan) => {
    const authorId = scan.userId.toString();
    const author = userMap.get(authorId);
    const metrics = (scan.metrics ?? {}) as { languages?: string[] };
    return {
      id: scan._id.toString(),
      kind: "scan",
      scanId: scan._id.toString(),
      authorId,
      username: author?.username ?? fallbackName,
      avatarUrl: author?.avatarUrl,
      streakCount: authorId === userId ? streakCount : (author?.streakCount ?? 0),
      repoOwner: scan.repoOwner,
      repoName: scan.repoName,
      score: scan.score,
      summary: scan.summary,
      languages: Array.isArray(metrics.languages) ? metrics.languages.slice(0, 4) : [],
      createdAt: (scan.createdAt ?? new Date()).toISOString(),
      isOwnedByViewer: authorId === userId,
    };
  });

  const feed: DashboardFeedItem[] = [...postItems, ...scanItems].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const weeklyResetIso = nextMondayUtcIso();
  const { leaderboard, repositories } = await getLeaderboards(weeklyResetIso);

  const activeUsers = allUsers.slice(0, 8).map((u) => ({
    id: u._id.toString(),
    username: u.username,
    avatarUrl: u.avatarUrl,
  }));

  return {
    viewer: {
      id: userId,
      username,
      avatarUrl: viewerDoc?.avatarUrl ?? fallbackAvatar,
      streakCount,
      bestStreak,
      points: effectivePoints,
      committedToday,
      weekActivity,
    },
    feed: feed.slice(0, 20),
    viewerScans,
    leaderboard,
    repositories,
    activeUsers,
    weeklyResetIso,
  };
}
