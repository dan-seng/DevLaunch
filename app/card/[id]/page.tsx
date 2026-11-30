import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Types } from "mongoose";
import { ArrowRight, Download, ExternalLink } from "lucide-react";
import { connectDB } from "@/lib/mongodb";
import { Scan } from "@/models/Scan";
import { User } from "@/models/User";
import { LogoMark } from "@/components/logo-mark";
import { CopyCardLinkButton } from "@/components/copy-card-link-button";

async function loadCardScan(id: string) {
  if (!Types.ObjectId.isValid(id)) return null;
  await connectDB();
  const scan = await Scan.findById(new Types.ObjectId(id)).lean();
  if (!scan) return null;
  const author = await User.findById(scan.userId).select("username avatarUrl").lean();
  return { scan, author };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await loadCardScan(id);
  if (!data) {
    return { title: "Card Not Found | Neptune" };
  }

  const { scan, author } = data;
  const repoFullName = `${scan.repoOwner}/${scan.repoName}`;
  const title = `${repoFullName} scored ${scan.score}/100 on Neptune`;
  const description =
    scan.summary.slice(0, 155) ||
    `Analyzed by @${author?.username ?? "developer"} on Neptune.`;
  const imageUrl = `/api/v1/cards/${id}/image?format=wide`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
      images: [
        {
          url: imageUrl,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default async function PublicCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await loadCardScan(id);
  if (!data) {
    notFound();
  }

  const { scan, author } = data;
  const repoFullName = `${scan.repoOwner}/${scan.repoName}`;
  const username = author?.username ?? "developer";
  const metrics = (scan.metrics ?? {}) as { languages?: string[] };
  const languages = Array.isArray(metrics.languages) ? metrics.languages.slice(0, 5) : [];

  return (
    <div
      className="min-h-screen bg-[#0A0E12] text-[#F4F7F5]"
      style={{ fontFamily: "var(--font-body), sans-serif" }}
    >
      <header className="border-b border-[#1E2936] bg-[#0A0E12]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={30} />
            <span
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: "var(--font-display), sans-serif" }}
            >
              Neptune
            </span>
          </Link>
          <Link
            href="/scan"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2 text-xs font-bold text-[#052E16]"
          >
            Scan a repo
            <ArrowRight size={13} />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-5 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#1FD073]">
              Shareable Scan Card · @{username}
            </p>
            <h1
              className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ fontFamily: "var(--font-display), sans-serif" }}
            >
              {repoFullName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CopyCardLinkButton cardId={id} />
            <a
              href={`/api/v1/cards/${id}/image?format=square&download=1`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#243242] bg-[#121820] px-4 py-2.5 text-xs font-bold text-[#F4F7F5] transition-colors hover:border-[#1FD073]"
            >
              <Download size={14} />
              Square PNG
            </a>
            <a
              href={`/api/v1/cards/${id}/image?format=wide&download=1`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1FD073] px-4 py-2.5 text-xs font-bold text-[#052E16]"
            >
              <Download size={14} />
              Wide PNG
            </a>
          </div>
        </div>

        {/* Rendered Server-Side Card Preview */}
        <div className="overflow-hidden rounded-2xl border border-[#1E2936] bg-[#121820]">
          <img
            src={`/api/v1/cards/${id}/image?format=wide`}
            alt={`${repoFullName} Neptune Score Card (${scan.score}/100)`}
            width={1200}
            height={630}
            className="h-auto w-full object-cover"
          />
        </div>

        {/* Details below preview */}
        <section className="mt-6 rounded-2xl border border-[#1E2936] bg-[#121820] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-lg font-bold"
              style={{ fontFamily: "var(--font-display), sans-serif" }}
            >
              Repository Summary
            </h2>
            <a
              href={`https://github.com/${repoFullName}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1FD073] hover:underline"
            >
              View on GitHub
              <ExternalLink size={13} />
            </a>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-[#C7D3DF]">{scan.summary}</p>
          {languages.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {languages.map((lang) => (
                <span
                  key={lang}
                  className="rounded-lg border border-[#1E2936] bg-[#0A0E12] px-3 py-1 text-xs font-semibold text-[#9CB0C4]"
                >
                  {lang}
                </span>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

