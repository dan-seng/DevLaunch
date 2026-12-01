import "server-only";
import https from "node:https";

export interface GitHubStreakResult {
  streakCount: number;
  bestStreak: number;
  committedToday: boolean;
  weekActivity: boolean[]; // Mon..Sun (current UTC week)
  totalCommits: number;
}

export interface GitHubProfileStats {
  profileUrl?: string;
  bio?: string;
  totalCommits?: number;
  totalRepos?: number;
  totalPRs?: number;
  totalDeployments?: number;
  totalStars?: number;
  totalForks?: number;
  languageCount?: number;
  topLanguages?: string[];
  githubJoinedAt?: Date;
}

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const DAY_MS = 86_400_000;

function httpsGetText(url: string, accept: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: "GET",
        family: 4,
        timeout: 4_000,
        headers: {
          "User-Agent": "Neptune-DevLaunch/1.0",
          Accept: accept,
        },
      },
      (res) => {
        if ((res.statusCode ?? 500) >= 400) {
          res.resume();
          reject(new Error(`GitHub returned ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      }
    );

    req.on("timeout", () => req.destroy(new Error("GitHub request timed out")));
    req.on("error", reject);
    req.end();
  });
}

function parseIsoDayUtc(dateStr: string): number | null {
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function parseContributionsCalendar(html: string): GitHubStreakResult | null {
  const activeDaySet = new Set<number>();
  const allDays: number[] = [];

  const tagRe = /<(?:td|rect)[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(html)) !== null) {
    const tag = match[0];
    const dayMs = parseIsoDayUtc(match[1]);
    if (dayMs === null) continue;
    allDays.push(dayMs);

    const levelMatch = tag.match(/data-level="(\d+)"/);
    const countMatch = tag.match(/data-count="(\d+)"/);
    const level = levelMatch ? Number(levelMatch[1]) : 0;
    const count = countMatch ? Number(countMatch[1]) : 0;
    if (level > 0 || count > 0) {
      activeDaySet.add(dayMs);
    }
  }

  if (allDays.length === 0) return null;

  const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  const headingMatch = plainText.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const totalCommits = headingMatch
    ? Number(headingMatch[1].replace(/,/g, "")) || activeDaySet.size
    : activeDaySet.size;

  const now = new Date();
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const yesterdayMs = todayMs - DAY_MS;

  const committedToday = activeDaySet.has(todayMs);

  let streakCount = 0;
  let cursor = committedToday ? todayMs : activeDaySet.has(yesterdayMs) ? yesterdayMs : null;
  while (cursor !== null && activeDaySet.has(cursor)) {
    streakCount++;
    cursor -= DAY_MS;
  }

  let bestStreak = 0;
  let run = 0;
  let prev: number | null = null;
  const sortedActive = Array.from(activeDaySet).sort((a, b) => a - b);
  for (const day of sortedActive) {
    if (prev !== null && day - prev === DAY_MS) {
      run++;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prev = day;
  }

  const utcDay = now.getUTCDay();
  const mondayOffset = utcDay === 0 ? 6 : utcDay - 1;
  const mondayMs = todayMs - mondayOffset * DAY_MS;
  const weekActivity = Array.from({ length: 7 }, (_, idx) =>
    activeDaySet.has(mondayMs + idx * DAY_MS)
  );

  return {
    streakCount,
    bestStreak,
    committedToday,
    weekActivity,
    totalCommits,
  };
}

export async function fetchGitHubCommitStreak(
  username: string
): Promise<GitHubStreakResult | null> {
  const clean = username.trim();
  if (!GITHUB_USERNAME_RE.test(clean)) return null;

  try {
    const html = await httpsGetText(
      `https://github.com/users/${encodeURIComponent(clean)}/contributions`,
      "text/html"
    );
    return parseContributionsCalendar(html);
  } catch {
    return null;
  }
}

export async function fetchGitHubProfileStats(
  username: string
): Promise<GitHubProfileStats | null> {
  const clean = username.trim();
  if (!GITHUB_USERNAME_RE.test(clean)) return null;

  const encoded = encodeURIComponent(clean);
  const [userRes, prRes, commitsRes, reposRes] = await Promise.allSettled([
    httpsGetText(`https://api.github.com/users/${encoded}`, "application/vnd.github+json"),
    httpsGetText(
      `https://api.github.com/search/issues?q=${encodeURIComponent(`author:${clean} type:pr`)}&per_page=1`,
      "application/vnd.github+json"
    ),
    httpsGetText(
      `https://api.github.com/search/commits?q=${encodeURIComponent(`author:${clean}`)}&per_page=1`,
      "application/vnd.github+json"
    ),
    httpsGetText(
      `https://api.github.com/users/${encoded}/repos?per_page=100&type=owner`,
      "application/vnd.github+json"
    ),
  ]);

  const stats: GitHubProfileStats = {};

  if (userRes.status === "fulfilled") {
    try {
      const userData = JSON.parse(userRes.value) as {
        html_url?: string;
        bio?: string | null;
        public_repos?: number;
        created_at?: string;
      };
      if (typeof userData.html_url === "string") stats.profileUrl = userData.html_url;
      if (typeof userData.bio === "string" && userData.bio.trim()) stats.bio = userData.bio.trim();
      if (typeof userData.public_repos === "number") stats.totalRepos = userData.public_repos;
      if (typeof userData.created_at === "string") {
        const parsed = new Date(userData.created_at);
        if (!Number.isNaN(parsed.getTime())) stats.githubJoinedAt = parsed;
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  if (prRes.status === "fulfilled") {
    try {
      const prData = JSON.parse(prRes.value) as { total_count?: number };
      if (typeof prData.total_count === "number") stats.totalPRs = prData.total_count;
    } catch {
      // Ignore malformed JSON
    }
  }

  if (commitsRes.status === "fulfilled") {
    try {
      const commitData = JSON.parse(commitsRes.value) as { total_count?: number };
      if (typeof commitData.total_count === "number") stats.totalCommits = commitData.total_count;
    } catch {
      // Ignore malformed JSON
    }
  }

  // Also sum per-year GitHub profile contributions (includes private contributions if enabled).
  const currentYear = new Date().getUTCFullYear();
  const joinYear = stats.githubJoinedAt ? stats.githubJoinedAt.getUTCFullYear() : currentYear;
  const startYear = Math.max(joinYear, currentYear - 5);
  const years = Array.from(
    { length: Math.max(1, currentYear - startYear + 1) },
    (_, i) => startYear + i
  );
  const yearResults = await Promise.allSettled(
    years.map((year) =>
      httpsGetText(
        `https://github.com/users/${encoded}/contributions?from=${year}-01-01&to=${year}-12-31`,
        "text/html"
      )
    )
  );
  let yearlySum = 0;
  let parsedAnyYear = false;
  for (const res of yearResults) {
    if (res.status !== "fulfilled") continue;
    const text = res.value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const m = text.match(/([\d,]+)\s+contributions?\s+in\s+\d{4}/i);
    if (m) {
      yearlySum += Number(m[1].replace(/,/g, "")) || 0;
      parsedAnyYear = true;
    }
  }
  if (parsedAnyYear) {
    stats.totalCommits = Math.max(stats.totalCommits ?? 0, yearlySum);
  }

  if (reposRes.status === "fulfilled") {
    try {
      const reposData = JSON.parse(reposRes.value) as Array<{
        homepage?: string | null;
        has_pages?: boolean;
        stargazers_count?: number;
        forks_count?: number;
        language?: string | null;
      }>;
      if (Array.isArray(reposData)) {
        stats.totalDeployments = reposData.filter(
          (r) =>
            (typeof r.homepage === "string" && r.homepage.trim().length > 0) ||
            r.has_pages === true
        ).length;
        stats.totalStars = reposData.reduce(
          (sum, r) => sum + (typeof r.stargazers_count === "number" ? r.stargazers_count : 0),
          0
        );
        stats.totalForks = reposData.reduce(
          (sum, r) => sum + (typeof r.forks_count === "number" ? r.forks_count : 0),
          0
        );
        const langFreq = new Map<string, number>();
        for (const r of reposData) {
          const lang = r.language?.trim();
          if (lang) langFreq.set(lang, (langFreq.get(lang) ?? 0) + 1);
        }
        stats.languageCount = langFreq.size;
        stats.topLanguages = Array.from(langFreq.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([lang]) => lang);
      }
    } catch {
      // Ignore malformed JSON
    }
  }

  return Object.keys(stats).length > 0 ? stats : null;
}
