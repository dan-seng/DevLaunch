"use client";

import { Menu, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/user-menu";

export function TopBar({
  onNewScan,
  onMenuClick,
}: {
  onNewScan: () => void;
  onMenuClick: () => void;
}) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-outline-variant/50 bg-background/80 px-4 md:px-6 backdrop-blur-md">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="p-1 text-on-surface-variant hover:text-on-surface lg:hidden"
        >
          <Menu size={18} />
        </button>
      </div>
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onNewScan} className="text-xs">
          <RefreshCw size={13} />
          New Scan
        </Button>
        <div className="mx-1 h-5 w-px bg-outline-variant" />
        <UserMenu variant="workspace" />
      </div>
    </header>
  );
}
