import { NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import { Types } from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Scan } from "@/models/Scan";
import { User } from "@/models/User";

export const runtime = "nodejs";

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function scoreAccent(score: number): string {
  if (score >= 80) return "#1FD073";
  if (score >= 50) return "#FFB020";
  return "#FF5C7A";
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!Types.ObjectId.isValid(id)) {
    return new Response("Invalid card id", { status: 400 });
  }

  await connectDB();
  const scan = await Scan.findById(new Types.ObjectId(id)).lean();
  if (!scan) {
    return new Response("Card not found", { status: 404 });
  }

  const author = await User.findById(scan.userId).select("username").lean();
  const username = author?.username ?? "developer";

  const format =
    request.nextUrl.searchParams.get("format") === "square" ? "square" : "wide";
  const download = request.nextUrl.searchParams.get("download") === "1";

  const width = format === "square" ? 1080 : 1200;
  const height = format === "square" ? 1080 : 630;
  const metrics = (scan.metrics ?? {}) as { languages?: string[] };
  const languages = Array.isArray(metrics.languages)
    ? metrics.languages.slice(0, 4)
    : [];
  const accent = scoreAccent(scan.score);
  const summaryText = truncateText(
    scan.summary,
    format === "square" ? 210 : 155
  );

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#0A0E12",
          color: "#F4F7F5",
          padding: format === "square" ? "64px" : "48px 56px",
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        }}
      >
        {/* Top brand bar */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "52px",
                height: "52px",
                borderRadius: "14px",
                backgroundColor: "#0C8F4C",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="9" fill="#FFFFFF" />
                <ellipse
                  cx="16"
                  cy="16"
                  rx="14"
                  ry="4.5"
                  transform="rotate(-24 16 16)"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                />
              </svg>
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span
                style={{
                  fontSize: "26px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#F4F7F5",
                }}
              >
                Neptune
              </span>
              <span style={{ fontSize: "14px", color: "#9CB0C4" }}>
                Repository Health Card
              </span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 20px",
              borderRadius: "999px",
              backgroundColor: "#121820",
              border: "2px solid #1E2936",
              fontSize: "18px",
              fontWeight: 700,
              color: "#1FD073",
            }}
          >
            @{username}
          </div>
        </div>

        {/* Main Card Body */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "#121820",
            border: "2px solid #1E2936",
            borderRadius: "28px",
            padding: format === "square" ? "48px" : "36px 40px",
            gap: format === "square" ? "28px" : "18px",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "24px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxWidth: "72%" }}>
              <span
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  color: "#1FD073",
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                }}
              >
                GitHub Repository
              </span>
              <span
                style={{
                  fontSize: format === "square" ? "44px" : "38px",
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  color: "#F4F7F5",
                }}
              >
                {scan.repoOwner}/{scan.repoName}
              </span>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "16px 28px",
                borderRadius: "22px",
                backgroundColor: "#0A0E12",
                border: `3px solid ${accent}`,
              }}
            >
              <span
                style={{
                  fontSize: format === "square" ? "54px" : "46px",
                  fontWeight: 900,
                  lineHeight: 1,
                  color: accent,
                }}
              >
                {scan.score}
              </span>
              <span style={{ fontSize: "15px", fontWeight: 700, color: "#9CB0C4" }}>
                / 100
              </span>
            </div>
          </div>

          <p
            style={{
              margin: 0,
              fontSize: format === "square" ? "26px" : "21px",
              lineHeight: 1.45,
              color: "#C7D3DF",
            }}
          >
            {summaryText}
          </p>

          {languages.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              {languages.map((lang) => (
                <span
                  key={lang}
                  style={{
                    padding: "8px 18px",
                    borderRadius: "12px",
                    backgroundColor: "#0A0E12",
                    border: "1px solid #243242",
                    fontSize: "17px",
                    fontWeight: 700,
                    color: "#F4F7F5",
                  }}
                >
                  {lang}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "16px",
            color: "#7B8FA3",
          }}
        >
          <span>Analyzed with Neptune</span>
          <span>neptune.dev</span>
        </div>
      </div>
    ),
    { width, height }
  );

  if (download) {
    const safeOwner = scan.repoOwner.replace(/[^a-zA-Z0-9._-]/g, "");
    const safeRepo = scan.repoName.replace(/[^a-zA-Z0-9._-]/g, "");
    image.headers.set(
      "Content-Disposition",
      `attachment; filename="neptune-${safeOwner}-${safeRepo}-${format}.png"`
    );
  }
  image.headers.set("Cache-Control", "public, max-age=3600, s-maxage=3600");

  return image;
}

