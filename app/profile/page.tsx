import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { getDashboardData } from "@/lib/dashboard-data";
import { connectDB } from "@/lib/mongodb";
import { serializeScanSummary, type SavedScanSummary } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import { User } from "@/models/User";
import { ProfileShell } from "@/components/profile-shell";
import {
  buildProfileSkillRadar,
  computeOvr,
  type SkillRadarAxis,
} from "@/lib/skill-radar";

export default async function ProfilePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  let username = session.user.name?.trim() || "GitHub user";
  let name = username;
  let avatarUrl = session.user.image ?? undefined;
  let profileUrl = `https://github.com/${encodeURIComponent(username)}`;
  let bio: string | undefined;
  let memberSince: string | undefined;
  let githubJoinedAt: string | undefined;
  let totalCommits = 0;
  let totalPRs = 0;
  let totalDeployments = 0;
  let totalRepos = 0;
  let totalStars = 0;
  let totalForks = 0;
  let languageCount = 0;
  let scanCount = 0;
  let averageScore = 0;
  let topLanguages: string[] = [];
  let recentScans: SavedScanSummary[] = [];
  let skillRadar: SkillRadarAxis[] = [];
  let loadError = false;

  const dashboardData = await getDashboardData(session.user.id, session.user);

  if (Types.ObjectId.isValid(session.user.id)) {
    try {
      await connectDB();
      const userId = new Types.ObjectId(session.user.id);
      const [userDoc, count, scanDocs] = await Promise.all([
        User.findById(userId).lean(),
        Scan.countDocuments({ userId }),
        Scan.find({ userId }).sort({ createdAt: -1 }).limit(10).lean(),
      ]);

      if (userDoc) {
        username = userDoc.username || username;
        name = userDoc.name?.trim() || username;
        avatarUrl = userDoc.avatarUrl || avatarUrl;
        profileUrl = userDoc.profileUrl || `https://github.com/${encodeURIComponent(username)}`;
        bio = userDoc.bio;
        memberSince = userDoc.createdAt?.toISOString();
        githubJoinedAt = userDoc.githubJoinedAt?.toISOString();
        totalCommits = userDoc.totalCommits ?? 0;
        totalPRs = userDoc.totalPRs ?? 0;
        totalDeployments = userDoc.totalDeployments ?? 0;
        totalRepos = userDoc.totalRepos ?? 0;
        totalStars = userDoc.totalStars ?? 0;
        totalForks = userDoc.totalForks ?? 0;
        languageCount = userDoc.languageCount ?? 0;
        if (Array.isArray(userDoc.topLanguages) && userDoc.topLanguages.length > 0) {
          topLanguages = userDoc.topLanguages;
        }
      }
      scanCount = count;
      recentScans = scanDocs.slice(0, 5).map((doc) => serializeScanSummary(doc));

      if (scanDocs.length > 0) {
        const total = scanDocs.reduce((sum, s) => sum + s.score, 0);
        averageScore = Math.round(total / scanDocs.length);
        if (topLanguages.length === 0) {
          const langCounts = new Map<string, number>();
          for (const s of scanDocs) {
            const m = (s.metrics ?? {}) as { languages?: string[] };
            for (const lang of m.languages ?? []) {
              langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
            }
          }
          topLanguages = Array.from(langCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([lang]) => lang);
        }
      }

      skillRadar = buildProfileSkillRadar({
        totalCommits,
        totalPRs,
        totalDeployments,
        totalRepos,
        totalStars,
        totalForks,
        languageCount,
        streakCount: dashboardData.viewer.streakCount,
        bestStreak: dashboardData.viewer.bestStreak,
      });
    } catch {
      loadError = true;
    }
  }

  return (
    <ProfileShell
      data={{
        name,
        username,
        avatarUrl,
        profileUrl,
        bio,
        memberSince,
        githubJoinedAt,
        totalCommits,
        totalPRs,
        totalDeployments,
        totalRepos,
        totalStars,
        totalForks,
        languageCount,
        ovr: computeOvr(skillRadar),
        scanCount,
        averageScore,
        topLanguages,
        streakCount: dashboardData.viewer.streakCount,
        bestStreak: dashboardData.viewer.bestStreak,
        points: dashboardData.viewer.points,
        committedToday: dashboardData.viewer.committedToday,
        weekActivity: dashboardData.viewer.weekActivity,
        recentScans,
        skillRadar,
        loadError,
      }}
    />
  );
}
