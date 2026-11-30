"use client";

import { useState } from "react";
import { Settings, HelpCircle, Sun, Moon, X, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { LogoMark } from "./logo-mark";
import { brand } from "@/lib/brand";
import { views } from "@/data/views";
import type { DashboardView } from "@/data/types";
import { useTheme } from "./theme-provider";
import { SettingsModal } from "./settings-modal";

export function Sidebar({
  activeView,
  setActiveView,
  mobileOpen,
  onMobileClose,
  collapsed = false,
  onToggleCollapse,
}: {
  activeView: DashboardView;
  setActiveView: (view: DashboardView) => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { theme, toggle } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);

  function renderInner(isCollapsed: boolean, showCollapseControl: boolean) {
    return (
      <>
        <div className={`mb-8 flex items-center ${isCollapsed ? "flex-col gap-3" : "justify-between gap-3 px-2"}`}>
          <div className={`flex min-w-0 items-center ${isCollapsed ? "justify-center" : "gap-3"}`}>
            <LogoMark />
            {!isCollapsed && <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-on-surface">{brand.productName}</h1>
              <p className="truncate text-[10px] font-mono tracking-wider text-on-surface-variant">{brand.secondaryTagline}</p>
            </div>}
          </div>
          {showCollapseControl && <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!isCollapsed}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-overlay hover:text-on-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>}
        </div>

        <nav aria-label="Dashboard" className="w-full flex-1 space-y-0.5">
          {views.map(({ id, icon }) => (
            <button
              key={id}
              onClick={() => {
                setActiveView(id);
                onMobileClose?.();
              }}
              aria-label={isCollapsed ? id : undefined}
              aria-current={activeView === id ? "page" : undefined}
              title={isCollapsed ? id : undefined}
              className={`flex w-full items-center rounded-lg py-2.5 text-sm transition-all ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"} ${
                activeView === id
                  ? "bg-overlay font-semibold text-on-surface"
                  : "text-on-surface-variant hover:bg-overlay hover:text-on-surface"
              }`}
            >
              <span className={activeView === id ? "text-on-surface" : "text-on-surface-variant"}>
                {icon}
              </span>
              {!isCollapsed && <span>{id}</span>}
            </button>
          ))}
        </nav>

        <div className={`mt-auto space-y-0.5 pt-4 ${isCollapsed ? "w-full" : ""}`}>
          <button
            onClick={toggle}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={isCollapsed ? (theme === "dark" ? "Light Mode" : "Dark Mode") : undefined}
            className={`flex w-full items-center rounded-lg py-2.5 text-sm text-on-surface-variant transition-all hover:bg-overlay hover:text-on-surface ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"}`}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            {!isCollapsed && <span>{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>}
          </button>
          <button
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            title={isCollapsed ? "Settings" : undefined}
            className={`flex w-full items-center rounded-lg py-2.5 text-sm text-on-surface-variant transition-all hover:bg-overlay hover:text-on-surface ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"}`}
          >
            <Settings size={18} />
            {!isCollapsed && <span>Settings</span>}
          </button>
          <a
            href="https://github.com/dan-seng/DevLaunch/issues"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Support"
            title={isCollapsed ? "Support" : undefined}
            className={`flex w-full items-center rounded-lg py-2.5 text-sm text-on-surface-variant transition-all hover:bg-overlay hover:text-on-surface ${isCollapsed ? "justify-center px-0" : "gap-3 px-3"}`}
          >
            <HelpCircle size={18} />
            {!isCollapsed && <span>Support</span>}
          </a>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside className={`fixed left-0 top-0 z-50 hidden h-full flex-col border-r border-outline-variant/50 bg-background transition-[width] duration-200 ease-out motion-reduce:transition-none lg:flex ${collapsed ? "w-[80px] items-center p-3" : "w-[280px] p-5"}`}>
        {renderInner(collapsed, true)}
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onMobileClose}
          />
          <aside className="relative flex h-full w-[280px] flex-col border-r border-outline-variant/50 bg-background p-5 shadow-2xl animate-in slide-in-from-left">
            <button
              onClick={onMobileClose}
              className="absolute right-4 top-5 text-on-surface-variant hover:text-on-surface"
            >
              <X size={18} />
            </button>
            {renderInner(false, false)}
          </aside>
        </div>
      )}

      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </>
  );
}
