import Link from "next/link";
import { redirect } from "next/navigation";
import { Types } from "mongoose";
import { ArrowRight, Calendar, History, Plus } from "lucide-react";
import { auth } from "@/auth";
import { connectDB } from "@/lib/mongodb";
import { serializeScanSummary } from "@/lib/scan-persistence";
import { Scan } from "@/models/Scan";
import { LogoMark } from "@/components/logo-mark";
import { UserMenu } from "@/components/user-menu";

function scoreBadgeClasses(score: number): string {
  if (score >= 80) return "border-emerald-500/40 bg-emerald-500/15 text-emerald-400";
  if (score >= 50) return "border-amber-500/40 bg-amber-500/15 text-amber-300";
  return "border-rose-500/40 bg-rose-500/15 text-rose-400";
}

export default async function HistoryPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/");
  }

  let scans: ReturnType<typeof serializeScanSummary>[] = [];
  let loadError = false;

  if (Types.ObjectId.isValid(session.user.id)) {
    try {
      await connectDB();
      const docs = await Scan.find({ userId: new Types.ObjectId(session.user.id) })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      scans = docs.map((doc) => serializeScanSummary(doc));
    } catch {
      loadError = true;
    }
  }

  return (
    <div className="min-h-screen bg-background text-on-surface">
      <header className="border-b border-outline-variant/50 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2.5">
              <LogoMark />
              <span className="text-base font-bold tracking-tight">Neptune</span>
            </Link>
            <nav aria-label="Workspace navigation" className="hidden items-center gap-4 text-sm sm:flex">
              <Link href="/dashboard" className="text-on-surface-variant transition-colors hover:text-on-surface">
                Dashboard
              </Link>
              <Link href="/scan" className="text-on-surface-variant transition-colors hover:text-on-surface">
                Workspace
              </Link>
              <Link href="/history" className="font-semibold text-primary">
                Scan History
              </Link>
            </nav>
          </div>
          <UserMenu variant="workspace" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
              <History size={14} />
              Scan History
            </div>
            <h1 className="text-3xl font-bold tracking-tight">Your past repository scans</h1>
            <p className="mt-1 text-sm text-on-surface-variant">
              Reopen any saved scan immediately without re-running analysis or calling Gemini.
            </p>
          </div>
          <Link
            href="/scan"
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
          >
            <Plus size={16} />
            New Scan
          </Link>
        </div>

        {loadError ? (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-300"
          >
            Could not load your scan history right now. Please refresh and try again.
          </div>
        ) : scans.length === 0 ? (
          <div className="rounded-2xl border border-outline-variant/60 bg-surface-container/40 p-10 text-center">
            <p className="text-lg font-semibold">No saved scans yet</p>
            <p className="mt-2 text-sm text-on-surface-variant">
              Run your first repository scan in the workspace and it will appear here automatically.
            </p>
            <Link
              href="/scan"
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Scan a repository
              <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {scans.map((scan) => {
              const formattedDate = new Intl.DateTimeFormat("en-US", {
                dateStyle: "medium",
                timeStyle: "short",
              }).format(new Date(scan.createdAt));

              return (
                <Link
                  key={scan.id}
                  href={`/workspace/${scan.id}`}
                  className="group flex flex-col justify-between rounded-2xl border border-outline-variant/60 bg-surface-container/40 p-5 transition-colors hover:border-primary/60 hover:bg-surface-container/70"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="truncate text-base font-bold text-on-surface group-hover:text-primary">
                        {scan.repoOwner}/{scan.repoName}
                      </h2>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold ${scoreBadgeClasses(scan.score)}`}
                      >
                        {scan.score}/100
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-on-surface-variant">
                      {scan.summary}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-outline-variant/40 pt-3 text-xs text-on-surface-variant">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar size={13} />
                      {formattedDate}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-primary">
                      Open result
                      <ArrowRight size={13} />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

