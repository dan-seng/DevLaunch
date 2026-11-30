import "server-only";
import https from "node:https";

export interface GitHubStreakResult {
  streakCount: number;
  bestStreak: number;
  committedToday: boolean;
  weekActivity: boolean[]; // Mon..Sun (current UTC week)
}

const GITHUB_USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
const DAY_MS = 86_400_000;

function fetchContributionsHtml(username: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      `https://github.com/users/${encodeURIComponent(username)}/contributions`,
      {
        method: "GET",
        family: 4,
        timeout: 4_000,
        headers: {
          "User-Agent": "Neptune-DevLaunch/1.0",
          Accept: "text/html",
        },
      },
      (res) => {
        if ((res.statusCode ?? 500) >= 400) {
          res.resume();
          reject(new Error(`GitHub contributions returned ${res.statusCode}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
      }
    );

    req.on("timeout", () => req.destroy(new Error("GitHub contributions request timed out")));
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

  // GitHub renders contribution cells with data-date="YYYY-MM-DD" and data-level="0..4"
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
  };
}

export async function fetchGitHubCommitStreak(
  username: string
): Promise<GitHubStreakResult | null> {
  const clean = username.trim();
  if (!GITHUB_USERNAME_RE.test(clean)) return null;

  try {
    const html = await fetchContributionsHtml(clean);
    return parseContributionsCalendar(html);
  } catch {
    return null;
  }
}

