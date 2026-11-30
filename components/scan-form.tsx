"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { signIn, useSession } from "next-auth/react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoMark } from "./logo-mark";
import { UserMenu } from "./user-menu";

export function ScanForm({
  repoUrl,
  setRepoUrl,
  analyze,
  pickSample,
  error,
}: {
  repoUrl: string;
  setRepoUrl: (value: string) => void;
  analyze: (event: FormEvent<HTMLFormElement>) => void;
  pickSample: (repo: string) => void;
  error: string | null;
}) {
  const { data: session } = useSession();

  return (
    <main className="mx-auto max-w-xl px-5 py-12">
      <header className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <LogoMark />
          {session?.user && (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container/60 px-2.5 py-1 text-xs font-semibold text-on-surface transition-colors hover:border-primary/60 hover:text-primary"
            >
              <ArrowLeft size={13} />
              Dashboard
            </Link>
          )}
        </div>
        <UserMenu variant="workspace" />
      </header>

      {!session?.user && (
        <div className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-on-surface">
          <span>Sign in with GitHub to save your scan history and share score cards.</span>
          <button
            type="button"
            onClick={() => void signIn("github", { callbackUrl: "/scan" })}
            className="shrink-0 font-bold text-primary hover:underline"
          >
            Sign in
          </button>
        </div>
      )}

      <h1 className="mt-8 mb-6 text-3xl font-bold">Explore a repository</h1>
      <form onSubmit={analyze} className="grid gap-3">
        <label htmlFor="repository">Public GitHub repository</label>
        <input
          id="repository"
          className="rounded border p-3"
          value={repoUrl}
          required
          placeholder="owner/repository"
          onChange={(e) => setRepoUrl(e.target.value)}
        />
        <Button type="submit">Analyze repository</Button>
      </form>
      {error && <p role="alert">{error}</p>}
      <button className="mt-5 underline" onClick={() => pickSample("octocat/Hello-World")}>
        Try octocat/Hello-World
      </button>
    </main>
  );
}
