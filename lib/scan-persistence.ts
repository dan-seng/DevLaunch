import "server-only";
import { Types } from "mongoose";
import type {
  AnalysisResult,
  FileNode,
  Insights,
  RepoMetadata,
  RepositoryHealthCheck,
} from "./analysis-types";
import { connectDB } from "./mongodb";
import { Scan, type ScanAttrs } from "../models/Scan";
import { User } from "../models/User";

export interface SavedScanSummary {
  id: string;
  repoOwner: string;
  repoName: string;
  score: number;
  summary: string;
  createdAt: string;
}

interface StoredScanMetrics {
  analysisId?: string;
  projectName?: string;
  repository?: RepoMetadata;
  repositoryReadmeExcerpt?: string;
  summaryVersion?: number;
  frameworks?: AnalysisResult["frameworks"];
  languages?: string[];
  languageDistribution?: AnalysisResult["languageDistribution"];
  statistics?: AnalysisResult["statistics"];
  structure?: FileNode[];
  insights?: Insights;
  dependencies?: string[];
  entryPoints?: string[];
  readme?: string;
  repoPath?: string;
}

function parseRepoOwnerAndName(result: AnalysisResult, fallbackUrl: string): {
  repoOwner: string;
  repoName: string;
} {
  if (result.repository?.owner && result.repository?.name) {
    return {
      repoOwner: result.repository.owner,
      repoName: result.repository.name,
    };
  }
  const fullName = result.repository?.fullName ?? result.projectName ?? "";
  const slashMatch = fullName.match(/^([^/\s]+)\/([^/\s]+)$/);
  if (slashMatch) {
    return { repoOwner: slashMatch[1], repoName: slashMatch[2] };
  }
  try {
    const parsed = new URL(fallbackUrl);
    const parts = parsed.pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      return { repoOwner: parts[0], repoName: parts[1].replace(/\.git$/i, "") };
    }
  } catch {
    // Fallback below
  }
  return {
    repoOwner: "unknown",
    repoName: result.projectName || "repository",
  };
}

async function resolveUserObjectId(userId: string, githubId?: string): Promise<Types.ObjectId | null> {
  if (Types.ObjectId.isValid(userId)) {
    return new Types.ObjectId(userId);
  }
  if (githubId) {
    const user = await User.findOne({ githubId }).select("_id").lean();
    if (user?._id) {
      return user._id;
    }
  }
  return null;
}

export async function saveUserScan(
  userId: string,
  result: AnalysisResult,
  fallbackUrl: string,
  githubId?: string
): Promise<string | null> {
  await connectDB();
  const ownerObjectId = await resolveUserObjectId(userId, githubId);
  if (!ownerObjectId) return null;

  const { repoOwner, repoName } = parseRepoOwnerAndName(result, fallbackUrl);
  const metricsPayload: StoredScanMetrics = {
    analysisId: result.analysisId,
    projectName: result.projectName,
    repository: result.repository,
    repositoryReadmeExcerpt: result.repositoryReadmeExcerpt,
    summaryVersion: result.summaryVersion,
    frameworks: result.frameworks,
    languages: result.languages,
    languageDistribution: result.languageDistribution,
    statistics: result.statistics,
    structure: result.structure,
    insights: result.insights,
    dependencies: result.dependencies,
    entryPoints: result.entryPoints,
    readme: result.readme,
    repoPath: result.repoPath,
  };

  const doc = await Scan.create({
    userId: ownerObjectId,
    repoOwner,
    repoName,
    score: Math.round(result.insights.health),
    summary: result.summary,
    improvements: result.healthChecks ?? [],
    metrics: metricsPayload,
  });

  // Award Neptune points on scan save; streakCount/bestStreak track GitHub commits.
  const earnedPoints = 25 + Math.max(0, Math.round(result.insights.health));
  await User.findByIdAndUpdate(ownerObjectId, {
    $inc: { points: earnedPoints },
    $set: { lastActiveDate: new Date() },
  }).catch(() => console.error("Scan saved, but awarding scan points failed."));

  return doc._id.toString();
}

export function serializeScanSummary(
  doc: ScanAttrs & { _id: Types.ObjectId }
): SavedScanSummary {
  return {
    id: doc._id.toString(),
    repoOwner: doc.repoOwner,
    repoName: doc.repoName,
    score: doc.score,
    summary: doc.summary,
    createdAt: (doc.createdAt ?? new Date()).toISOString(),
  };
}

export function scanToAnalysisResult(
  doc: ScanAttrs & { _id: Types.ObjectId }
): AnalysisResult {
  const m = (doc.metrics ?? {}) as StoredScanMetrics;
  const fullName = `${doc.repoOwner}/${doc.repoName}`;

  return {
    analysisId: m.analysisId ?? doc._id.toString(),
    projectName: m.projectName ?? doc.repoName,
    repository: m.repository ?? {
      name: doc.repoName,
      fullName,
      description: "",
      stars: 0,
      language: m.languages?.[0] ?? "",
      owner: doc.repoOwner,
      defaultBranch: "main",
    },
    repositoryReadmeExcerpt: m.repositoryReadmeExcerpt,
    summary: doc.summary,
    summaryVersion: m.summaryVersion,
    frameworks: m.frameworks ?? {
      frontend: null,
      backend: null,
      database: null,
      authentication: null,
      deployment: null,
    },
    languages: m.languages ?? [],
    languageDistribution: m.languageDistribution ?? [],
    statistics: m.statistics ?? {
      files: 0,
      folders: 0,
      linesOfCode: 0,
      totalSize: 0,
    },
    structure: m.structure ?? [],
    insights: m.insights ?? {
      health: doc.score,
      maintainability: doc.score,
      documentation: doc.score,
      architecture: doc.score,
    },
    healthChecks: Array.isArray(doc.improvements)
      ? (doc.improvements as RepositoryHealthCheck[])
      : [],
    dependencies: m.dependencies ?? [],
    entryPoints: m.entryPoints ?? [],
    readme: m.readme ?? "",
    repoPath: m.repoPath ?? `https://github.com/${fullName}`,
  };
}

