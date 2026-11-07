import { NextRequest, NextResponse } from "next/server";
import { askQuestion } from "@/services/analysis.service";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { question } = body;
    const apiKey = request.headers.get("x-api-key") || undefined;

    if (!question || typeof question !== "string") {
      return NextResponse.json({ error: "Missing or invalid 'question' field" }, { status: 400 });
    }

    const history = Array.isArray(body.history)
      ? body.history.slice(-8).flatMap((turn: unknown) => {
        if (!turn || typeof turn !== "object") return [];
        const item = turn as { from?: unknown; text?: unknown };
        if ((item.from !== "You" && item.from !== "AI") || typeof item.text !== "string") return [];
        return [{ from: item.from, text: item.text.slice(0, 2000) }] as { from: "You" | "AI"; text: string }[];
      })
      : [];

    const answer = await askQuestion(id, question.slice(0, 2000), apiKey, history);

    return NextResponse.json({ answer }, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Chat failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
