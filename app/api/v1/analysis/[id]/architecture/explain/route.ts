import { NextRequest, NextResponse } from "next/server";
import { ArchitectureExplanationError, explainArchitectureFile } from "@/services/analysis.service";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (process.env.VERCEL) return NextResponse.json({ error: "Architecture explanations are unavailable on this hosted deployment because the snapshot worker store is not shared." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  const revision = request.nextUrl.searchParams.get("revision");
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 }); }
  if (!revision || typeof body !== "object" || body === null || !("path" in body) || typeof body.path !== "string" || body.path.length > 512) {
    return NextResponse.json({ error: "A snapshot revision and valid file path are required." }, { status: 400 });
  }
  try {
    const { id } = await params;
    const result = await explainArchitectureFile(id, revision, body.path, request.headers.get("x-api-key") || undefined);
    return NextResponse.json(result, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof ArchitectureExplanationError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Could not explain this architecture node.";
    return NextResponse.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
