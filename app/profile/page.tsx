import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { getDashboardData } from "@/lib/dashboard-data";
import { connectDB } from "@/lib/mongodb";
import { serializeScanSummary, type SavedScanSummary } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import { User } from "@/models/User";
import { ProfileShell } from "@/components/profile-shell";

export default async function ProfilePage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  let username = session.user.name?.trim() || "GitHub user";
  let avatarUrl = session.user.image ?? undefined;
  let memberSince: string | undefined;
  let scanCount = 0;
  let averageScore = 0;
  let topLanguages: string[] = [];
  let recentScans: SavedScanSummary[] = [];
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
        avatarUrl = userDoc.avatarUrl || avatarUrl;
        memberSince = userDoc.createdAt?.toISOString();
      }
      scanCount = count;
      recentScans = scanDocs.slice(0, 5).map((doc) => serializeScanSummary(doc));

      if (scanDocs.length > 0) {
        const total = scanDocs.reduce((sum, s) => sum + s.score, 0);
        averageScore = Math.round(total / scanDocs.length);
        const langCounts = new Map<string, number>();
        for (const s of scanDocs) {
          const m = (s.metrics ?? {}) as { languages?: string[] };
          for (const lang of m.languages ?? []) {
            langCounts.set(lang, (langCounts.get(lang) ?? 0) + 1);
          }
        }
        topLanguages = Array.from(langCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map(([lang]) => lang);
      }
    } catch {
      loadError = true;
    }
  }

  return (
    <ProfileShell
      data={{
        username,
        avatarUrl,
        memberSince,
        scanCount,
        averageScore,
        topLanguages,
        streakCount: dashboardData.viewer.streakCount,
        bestStreak: dashboardData.viewer.bestStreak,
        points: dashboardData.viewer.points,
        committedToday: dashboardData.viewer.committedToday,
        weekActivity: dashboardData.viewer.weekActivity,
        recentScans,
        loadError,
      }}
    />
  );
}
