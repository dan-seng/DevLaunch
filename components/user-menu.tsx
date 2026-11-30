"use client";

import Link from "next/link";
import { History, LogOut } from "lucide-react";
import { signIn, signOut, useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";

function GitHubGlyph({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function UserMenu({ variant = "workspace" }: { variant?: "hero" | "workspace" }) {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return (
      <div
        aria-hidden="true"
        className="h-8 w-24 animate-pulse rounded-full bg-white/10"
      />
    );
  }

  if (!session?.user) {
    if (variant === "hero") {
      return (
        <button
          type="button"
          onClick={() => void signIn("github", { callbackUrl: "/dashboard" })}
          className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-[#1FD073]/50 bg-[#1FD073]/15 px-3.5 py-1.5 text-xs font-semibold text-[#1FD073] transition-colors hover:bg-[#1FD073] hover:text-[#072617] sm:text-sm"
        >
          <GitHubGlyph size={14} />
          Sign in
        </button>
      );
    }

    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void signIn("github", { callbackUrl: "/dashboard" })}
        className="gap-1.5 text-xs"
      >
        <GitHubGlyph size={14} />
        Sign in with GitHub
      </Button>
    );
  }

  const username = session.user.name?.trim() || "GitHub user";
  const initial = username.charAt(0).toUpperCase();

  if (variant === "hero") {
    return (
      <div className="flex items-center gap-2.5">
        <Link
          href="/history"
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#243242] bg-[#141C24] px-3 py-1.5 text-xs font-medium text-[#9CB0C4] transition-colors hover:border-[#1FD073] hover:text-[#1FD073] sm:text-sm"
        >
          <History size={13} />
          <span className="hidden sm:inline">History</span>
        </Link>
        <Link
          href="/dashboard"
          className="flex items-center gap-2 rounded-full border border-[#243242] bg-[#141C24] py-1 pl-1 pr-3 text-xs font-semibold text-[#E8EEF5] transition-colors hover:border-[#1FD073] sm:text-sm"
        >
          {session.user.image ? (
            <img
              src={session.user.image}
              alt={username}
              width={24}
              height={24}
              referrerPolicy="no-referrer"
              className="h-6 w-6 rounded-full object-cover"
            />
          ) : (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#1FD073] text-xs font-bold text-[#072617]">
              {initial}
            </span>
          )}
          <span className="max-w-[120px] truncate">{username}</span>
        </Link>
        <button
          type="button"
          onClick={() => void signOut({ callbackUrl: "/" })}
          title="Sign out"
          aria-label="Sign out"
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-[#243242] bg-[#141C24] px-3 py-1.5 text-xs font-medium text-[#9CB0C4] transition-colors hover:border-[#FF5C7A]/60 hover:text-[#FF5C7A]"
        >
          <LogOut size={13} />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <Link
        href="/history"
        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-overlay hover:text-on-surface"
      >
        <History size={13} />
        History
      </Link>
      <Link
        href="/profile"
        title="View profile"
        className="flex items-center gap-2 rounded-full border border-outline-variant/60 bg-surface-container/60 py-1 pl-1 pr-3 text-xs font-medium text-on-surface transition-colors hover:border-primary/60"
      >
        {session.user.image ? (
          <img
            src={session.user.image}
            alt={username}
            width={24}
            height={24}
            referrerPolicy="no-referrer"
            className="h-6 w-6 rounded-full object-cover"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-on-primary">
            {initial}
          </span>
        )}
        <span className="max-w-[140px] truncate">{username}</span>
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void signOut({ callbackUrl: "/" })}
        className="gap-1.5 text-xs text-on-surface-variant hover:text-on-surface"
      >
        <LogOut size={13} />
        Sign out
      </Button>
    </div>
  );
}

