import "server-only";
import type { Types } from "mongoose";
import { Scan } from "@/models/Scan";
import { User } from "@/models/User";
import { HEALTH_RULE_VERSION } from "./repository-health";
import { ACTIVITY_POINTS, ranked } from "./rankings";

const repoKey = { $toLower: { $concat: ["$repoOwner", "/", "$repoName"] } };
const eligible = { "metrics.scoring.complete": true, "metrics.scoring.revision": { $type: "string", $ne: "" } };

export async function getLeaderboards(reset: string) {
  const weekStart = new Date(Date.parse(reset) - 7 * 86400000);
  const repos = await Scan.aggregate<{ _id: string; score: number; revision: string }>([
    { $match: { ...eligible, "metrics.scoring.version": HEALTH_RULE_VERSION } },
    { $sort: { createdAt: -1, _id: -1 } },
    { $group: { _id: repoKey, score: { $first: "$score" }, revision: { $first: "$metrics.scoring.revision" } } },
    { $sort: { score: -1, _id: 1 } }, { $limit: 10 },
  ]);
  const users = await Scan.aggregate<{ _id: Types.ObjectId; scanCount: number; username: string; avatarUrl?: string }>([
    { $match: eligible },
    { $group: { _id: { user: "$userId", repo: repoKey, revision: "$metrics.scoring.revision" }, first: { $min: "$createdAt" } } },
    { $match: { first: { $gte: weekStart, $lt: new Date(reset) } } },
    { $group: { _id: "$_id.user", scanCount: { $sum: 1 } } },
    { $lookup: { from: User.collection.name, localField: "_id", foreignField: "_id", as: "profile" } },
    { $unwind: "$profile" },
    { $sort: { scanCount: -1, _id: 1 } }, { $limit: 10 },
    { $project: { scanCount: 1, username: "$profile.username", avatarUrl: "$profile.avatarUrl" } },
  ]);
  return {
    repositories: ranked(repos.map(({ _id, ...rest }) => ({ name: _id, ...rest }))),
    leaderboard: ranked(users.map(user => ({ userId: user._id.toString(), username: user.username,
      avatarUrl: user.avatarUrl, scanCount: user.scanCount, score: user.scanCount * ACTIVITY_POINTS }))),
  };
}
