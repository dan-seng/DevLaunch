import { NextRequest, NextResponse } from "next/server";
import { analyzeRepository } from "@/services/analysis.service";
import { auth } from "@/auth";
import { saveUserScan } from "@/lib/scan-persistence";

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    const body = await request.json();
    const { url } = body;

    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "Missing or invalid 'url' field" }, { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        function send(data: unknown) {
          controller.enqueue(encoder.encode(JSON.stringify(data) + "\n"));
        }

        try {
          const result = await analyzeRepository(url, (step) => {
            send({ type: "progress", step });
          });
          let scanId: string | null = null;
          if (session?.user?.id) {
            try {
              scanId = await saveUserScan(
                session.user.id,
                result,
                url,
                session.user.githubId
              );
            } catch (saveError) {
              console.error("Failed to save scan history:", saveError);
            }
          }
          send({ type: "result", data: result, scanId });
        } catch (error) {
          const message = error instanceof Error ? error.message : "Analysis failed";
          send({ type: "error", message });
        } finally {
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      status: 200,
      headers: { "Content-Type": "application/x-ndjson" },
    });
  } catch {
    return NextResponse.json({ error: "Analysis failed" }, { status: 500 });
  }
}
