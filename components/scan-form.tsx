"use client";

import type { FormEvent } from "react";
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
  return (
    <main className="mx-auto max-w-xl px-5 py-12">
      <header className="flex items-center justify-between gap-4">
        <LogoMark />
        <UserMenu variant="workspace" />
      </header>
      <h1 className="mt-10 mb-6 text-3xl font-bold">Explore a repository</h1>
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
