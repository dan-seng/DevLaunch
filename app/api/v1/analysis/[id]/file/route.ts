import { NextRequest, NextResponse } from "next/server";
import { getAnalysis, readAnalysisFile } from "@/services/analysis.service";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const analysis = getAnalysis(id);
    if (!analysis) {
      return NextResponse.json({ error: "Analysis not found" }, { status: 404 });
    }

    const revision = request.nextUrl.searchParams.get("revision");
    if (revision && revision !== analysis.snapshot?.revision) return NextResponse.json({ error: "This file belongs to a different repository revision. Reopen the latest analysis." }, { status: 409 });

    const filePath = request.nextUrl.searchParams.get("path");
    if (!filePath) {
      return NextResponse.json({ error: "Missing path parameter" }, { status: 400 });
    }

    const content = readAnalysisFile(analysis, filePath);

    if (content === null) {
      return NextResponse.json({ error: "File not found or unreadable" }, { status: 404 });
    }

    return NextResponse.json({ content, path: filePath }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to read file";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
