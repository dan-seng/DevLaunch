import { NextRequest, NextResponse } from "next/server";
import { analyzeArchitecturePullRequest, PullRequestAnalysisError } from "@/services/analysis.service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  const revision = request.nextUrl.searchParams.get("revision");
  if (!revision || typeof body !== "object" || body === null || !("url" in body) || typeof body.url !== "string" || body.url.length > 2048) {
    return NextResponse.json({ error: "A snapshot revision and valid pull request URL are required." }, { status: 400 });
  }
  try {
    const result = await analyzeArchitecturePullRequest((await params).id, revision, body.url);
    return NextResponse.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof PullRequestAnalysisError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Could not compare this pull request.";
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
