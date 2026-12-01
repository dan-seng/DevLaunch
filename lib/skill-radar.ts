export interface SkillRadarAxis {
  key: string;
  label: string;
  score: number; // 0..100
  detail: string;
}

export interface ProfileRadarInput {
  totalCommits: number;
  totalPRs: number;
  totalDeployments: number;
  totalRepos: number;
  totalStars: number;
  totalForks: number;
  languageCount: number;
  streakCount: number;
  bestStreak: number;
}

const AXIS_WEIGHTS: Record<string, number> = {
  shipping: 0.25,
  consistency: 0.22,
  range: 0.2,
  depth: 0.15,
  collab: 0.1,
  impact: 0.08,
};

function logScale(value: number, maxTarget: number): number {
  if (value <= 0) return 0;
  return Math.min(100, Math.round((Math.log10(value + 1) / Math.log10(maxTarget + 1)) * 100));
}

export function buildProfileSkillRadar(input: ProfileRadarInput): SkillRadarAxis[] {
  const {
    totalCommits,
    totalPRs,
    totalDeployments,
    totalRepos,
    totalStars,
    totalForks,
    languageCount,
    streakCount,
    bestStreak,
  } = input;

  const shippingScore = Math.min(
    100,
    Math.round(logScale(totalDeployments, 15) * 0.55 + logScale(totalRepos, 45) * 0.45)
  );
  const consistencyScore = Math.min(
    100,
    Math.round(logScale(bestStreak, 140) * 0.62 + logScale(streakCount, 14) * 0.38)
  );
  const rangeScore = logScale(languageCount, 11);
  const depthScore =
    totalCommits <= 0
      ? 0
      : Math.min(100, Math.round(Math.pow(totalCommits / 10000, 0.33) * 100));
  const impactScore = logScale(totalStars + totalForks, 32);
  const collabScore = Math.min(
    100,
    Math.round(logScale(totalPRs, 120) * 0.75 + logScale(totalForks, 40) * 0.25)
  );

  return [
    {
      key: "shipping",
      label: "SHP · SHIPPING",
      score: shippingScore,
      detail: `${totalDeployments} deployed projects across ${totalRepos} repositories.`,
    },
    {
      key: "consistency",
      label: "CON · CONSISTENCY",
      score: consistencyScore,
      detail: `${streakCount}d current streak · ${bestStreak}d best streak.`,
    },
    {
      key: "range",
      label: "RNG · RANGE",
      score: rangeScore,
      detail: `${languageCount} distinct languages across your GitHub repositories.`,
    },
    {
      key: "depth",
      label: "DEP · DEPTH",
      score: depthScore,
      detail: `${totalCommits.toLocaleString()} GitHub commits & contributions.`,
    },
    {
      key: "impact",
      label: "IMP · IMPACT",
      score: impactScore,
      detail: `${totalStars.toLocaleString()} stars and ${totalForks.toLocaleString()} forks on GitHub.`,
    },
    {
      key: "collab",
      label: "COL · COLLAB",
      score: collabScore,
      detail: `${totalPRs.toLocaleString()} pull requests and ${totalForks.toLocaleString()} forks.`,
    },
  ];
}

export function computeOvr(axes: SkillRadarAxis[]): number {
  if (axes.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const axis of axes) {
    const w = AXIS_WEIGHTS[axis.key] ?? 1 / axes.length;
    weightedSum += axis.score * w;
    totalWeight += w;
  }
  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
}
