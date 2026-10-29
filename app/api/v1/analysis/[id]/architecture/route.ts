import { existsSync } from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import { getAnalysis } from "@/services/analysis.service";
import { architectureJobs, QueueFullError } from "@/services/architecture-jobs";

export const runtime = "nodejs";
export const maxDuration = 30;
const headers = { "Cache-Control": "no-store" };

async function handle(request: NextRequest, id: string, start: boolean) {
  if (process.env.VERCEL) return NextResponse.json({ error: "Architecture Map is unavailable on this hosted deployment because no shared snapshot and job store is configured. It works in the local Node server." }, { status: 503, headers });
  const analysis = getAnalysis(id);
  if (!analysis || !existsSync(analysis.repoPath)) {
    architectureJobs.cancel(id);
    return NextResponse.json({ error: "This repository snapshot has expired. Scan the repository again." }, { status: 410, headers });
  }
  const snapshot = analysis.snapshot;
  if (!snapshot) return NextResponse.json({ error: "This older analysis has no recorded revision. Scan the repository again to build its map." }, { status: 409, headers });
  if (request.nextUrl.searchParams.get("revision") !== snapshot.revision) return NextResponse.json({ error: "The repository revision changed. Reopen the latest analysis." }, { status: 409, headers });
  try {
    const result = start
      ? architectureJobs.start(id, analysis.repoPath, snapshot, request.nextUrl.searchParams.get("retry") === "1")
      : architectureJobs.get(id, snapshot);
    return NextResponse.json(result, { status: ["queued", "running"].includes(result.status) ? 202 : 200, headers });
  } catch (error) {
    return NextResponse.json({ error: error instanceof QueueFullError ? error.message : "Could not start architecture analysis." }, { status: error instanceof QueueFullError ? 429 : 500, headers });
  }
}
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, (await params).id, false);
}
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return handle(request, (await params).id, true);
}
