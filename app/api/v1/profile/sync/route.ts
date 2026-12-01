import { NextResponse } from "next/server";
import { Types } from "mongoose";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { fetchGitHubCommitStreak, fetchGitHubProfileStats } from "@/lib/github-streak";
import { User } from "@/models/User";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id || !Types.ObjectId.isValid(session.user.id)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();
  const userId = new Types.ObjectId(session.user.id);
  const userDoc = await User.findById(userId).lean();
  if (!userDoc) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const [fetchedStreak, fetchedProfile] = await Promise.all([
    fetchGitHubCommitStreak(userDoc.username),
    fetchGitHubProfileStats(userDoc.username),
  ]);

  const updateFields: Record<string, unknown> = {
    githubStreakSyncedAt: new Date(),
  };

  if (fetchedStreak) {
    updateFields.streakCount = fetchedStreak.streakCount;
    updateFields.bestStreak = Math.max(userDoc.bestStreak ?? 0, fetchedStreak.bestStreak);
    updateFields.githubWeekActivity = fetchedStreak.weekActivity;
    updateFields.totalCommits = fetchedStreak.totalCommits;
  }

  if (fetchedProfile) {
    if (fetchedProfile.profileUrl) updateFields.profileUrl = fetchedProfile.profileUrl;
    if (fetchedProfile.bio && !userDoc.bioCustomized) {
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

  const updated = await User.findByIdAndUpdate(
    userId,
    { $set: updateFields },
    { returnDocument: "after", strict: false }
  ).lean();

  return NextResponse.json({
    synced: Boolean(fetchedStreak || fetchedProfile),
    streakCount: updated?.streakCount ?? 0,
    totalCommits: updated?.totalCommits ?? 0,
    totalPRs: updated?.totalPRs ?? 0,
    totalDeployments: updated?.totalDeployments ?? 0,
    totalRepos: updated?.totalRepos ?? 0,
  });
}

