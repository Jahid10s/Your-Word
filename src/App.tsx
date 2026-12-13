import React, { useCallback, useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Copy,
  LogOut,
  Moon,
  MoreVertical,
  Plus,
  Search,
  Star,
  Sun,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import type { TabSlot } from "./protocol";
import { auth, ensureUserProfile, signOutUser } from "./firebase";
import { AuthGate } from "./components/AuthGate";
import { YourWordLogo } from "./components/BrandVisuals";
import { CommandCenter } from "./components/CommandCenter";
import { ConfirmationModal } from "./components/ConfirmationModal";
import { ImeSafeInput } from "./components/ImeSafeInput";
import { PermissionsConsole } from "./components/PermissionsConsole";
import { SettingsView } from "./components/SettingsView";
import { TabStrip } from "./components/TabStrip";
import { WorkerManager } from "./components/WorkerManager";
import { WorkspaceGrid } from "./components/WorkspaceGrid";
import { useWorkspaceStore, type AppSection } from "./store/useWorkspaceStore";

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: "workspace", label: "Workspace" },
  { id: "worker", label: "Worker" },
  { id: "permissions", label: "Permissions" },
  { id: "settings", label: "Settings" },
];

export default function App() {
  const {
    isElectron,
    theme,
    activeSection,
    tabs,
    panelAssignments,
    activePanelIndex,
    layoutId,
    maximizedPanelIndex,
    bookmarks,
    commandCenterOpen,
    focusAddressTrigger,
    pendingConfirmation,
    workerStatus,
    init,
    hydrateForSignedInUser,
    clearUserSession,
    setTheme,
    setActiveSection,
    setLayoutId,
    toggleMaximizePanel,
    toggleCommandCenter,
    focusTabSlot,
    navigateTab,
    goBackTab,
    goForwardTab,
    openNewEmptyTab,
    toggleBookmark,
    triggerFocusAddress,
    triggerFocusCommand,
    resolveConfirmation,
    setNativeOverlayOpen,
  } = useWorkspaceStore(
    useShallow((s) => ({
      isElectron: s.isElectron,
      theme: s.theme,
      activeSection: s.activeSection,
      tabs: s.tabs,
      panelAssignments: s.panelAssignments,
      activePanelIndex: s.activePanelIndex,
      layoutId: s.layoutId,
      maximizedPanelIndex: s.maximizedPanelIndex,
      bookmarks: s.bookmarks,
      commandCenterOpen: s.commandCenterOpen,
      focusAddressTrigger: s.focusAddressTrigger,
      pendingConfirmation: s.pendingConfirmation,
      workerStatus: s.workerState.status,
      init: s.init,
      hydrateForSignedInUser: s.hydrateForSignedInUser,
      clearUserSession: s.clearUserSession,
      setTheme: s.setTheme,
      setActiveSection: s.setActiveSection,
      setLayoutId: s.setLayoutId,
      toggleMaximizePanel: s.toggleMaximizePanel,
      toggleCommandCenter: s.toggleCommandCenter,
      focusTabSlot: s.focusTabSlot,
      navigateTab: s.navigateTab,
      goBackTab: s.goBackTab,
      goForwardTab: s.goForwardTab,
      openNewEmptyTab: s.openNewEmptyTab,
      toggleBookmark: s.toggleBookmark,
      triggerFocusAddress: s.triggerFocusAddress,
      triggerFocusCommand: s.triggerFocusCommand,
      resolveConfirmation: s.resolveConfirmation,
      setNativeOverlayOpen: s.setNativeOverlayOpen,
    }))
  );

  const [authReady, setAuthReady] = useState(false);
  const [signedInUser, setSignedInUser] = useState<User | null>(null);
  const [hasOmniboxText, setHasOmniboxText] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [footerMenuOpen, setFooterMenuOpen] = useState(false);
  const omniboxInputRef = useRef<HTMLInputElement>(null);

  const activeSlot = panelAssignments[activePanelIndex];
  const activeTab = tabs.find((t) => t.slot === activeSlot);
  const loadedCount = tabs.filter((t) => t.state !== "empty").length;
  const isCurrentBookmarked = Boolean(
    activeTab?.url && bookmarks.some((b) => b.url === activeTab.url)
  );
  const externalOmniboxValue =
    activeTab?.url === "yourword://home" ? "" : activeTab?.url ?? "";

  useEffect(() => {
    setHasOmniboxText(Boolean(externalOmniboxValue.trim()));
  }, [externalOmniboxValue]);

  const handleOmniboxCommit = useCallback((nextVal: string) => {
    const nextHasText = Boolean(nextVal.trim());
    setHasOmniboxText((prev) => (prev === nextHasText ? prev : nextHasText));
  }, []);

  useEffect(() => {
    if (focusAddressTrigger > 0 && activeSection === "workspace") {
      omniboxInputRef.current?.focus();
      omniboxInputRef.current?.select();
    }
  }, [focusAddressTrigger, activeSection]);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setSignedInUser(user);
      setAuthReady(true);
      if (user) {
        void ensureUserProfile(user);
        void hydrateForSignedInUser({
          uid: user.uid,
          email: user.email ?? "",
          displayName: user.displayName ?? user.email ?? "Signed-in User",
          photoURL: user.photoURL ?? "",
        });
      } else {
        clearUserSession();
      }
    });
    return () => unsub();
  }, [clearUserSession, hydrateForSignedInUser]);

  useEffect(() => {
    const overlayActive =
      Boolean(pendingConfirmation) ||
      menuOpen ||
      footerMenuOpen ||
      activeSection !== "workspace";
    setNativeOverlayOpen(overlayActive, "app");
  }, [pendingConfirmation, menuOpen, footerMenuOpen, activeSection, setNativeOverlayOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
        if (e.key >= "1" && e.key <= "8") {
          e.preventDefault();
          focusTabSlot(Number(e.key) as TabSlot);
          return;
        }
        if (e.key.toLowerCase() === "l") {
          e.preventDefault();
          setActiveSection("workspace");
          triggerFocusAddress();
          return;
        }
        if (e.key.toLowerCase() === "k") {
          e.preventDefault();
          setActiveSection("workspace");
          triggerFocusCommand();
          return;
        }
      }
      if (e.key === "Escape") {
        setMenuOpen(false);
        setFooterMenuOpen(false);
        if (pendingConfirmation) resolveConfirmation(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    focusTabSlot,
    pendingConfirmation,
    resolveConfirmation,
    setActiveSection,
    triggerFocusAddress,
    triggerFocusCommand,
  ]);

  if (!isElectron && (!authReady || !signedInUser)) {
    return <AuthGate authReady={authReady} />;
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-[#05040c] dark:yw-nebula-bg text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Brand — Single-Line Nav Links — Primary CTA */}
      <header className="relative z-[45] flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-4 py-2 border-b border-slate-200/80 dark:border-violet-500/20 bg-white/90 dark:bg-[#070514]/85 backdrop-blur-md shrink-0">
        <button
          type="button"
          onClick={() => setActiveSection("workspace")}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0"
        >
          <YourWordLogo className="w-7 h-7 shrink-0" />
          <span className="font-display text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Your Word
          </span>
        </button>

        <nav
          className="flex items-center gap-3 sm:gap-5 text-[11px] sm:text-xs font-medium overflow-x-auto no-scrollbar"
          aria-label="Primary workspace sections"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeSection === item.id
                  ? "border-violet-500 text-slate-900 dark:text-white"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveSection("workspace");
              toggleCommandCenter();
            }}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium rounded-full transition-all whitespace-nowrap shrink-0 ${
              commandCenterOpen && activeSection === "workspace"
                ? "yw-active-pill text-white"
                : "bg-slate-900 dark:bg-violet-600/25 border border-transparent dark:border-violet-500/40 text-white hover:bg-violet-600"
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI Panel</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      {activeSection === "workspace" && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Mockup Row 1: Search or enter URL bar + Bookmark Star + [8] Count + Menu */}
          <div className="relative z-40 flex items-center gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-violet-500/20 bg-white/75 dark:bg-[#080617]/80 backdrop-blur-md">
            <form
              className="flex-1 min-w-0 flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-slate-200 dark:border-violet-500/40 bg-slate-100/80 dark:bg-[#0e0b22]/90 focus-within:ring-2 focus-within:ring-violet-500/50 transition-shadow"
              onSubmit={(e) => {
                e.preventDefault();
                const submitted = omniboxInputRef.current?.value ?? externalOmniboxValue;
                if (!submitted.trim()) return;
                void navigateTab(activeSlot, submitted);
                if (layoutId === "8" && maximizedPanelIndex === null) {
                  focusTabSlot(activeSlot, { openViewport: true });
                }
              }}
            >
              <Search className="w-4 h-4 text-slate-400 dark:text-violet-300 shrink-0" />
              <ImeSafeInput
                ref={omniboxInputRef}
                type="url"
                dir="auto"
                externalValue={externalOmniboxValue}
                onCommit={handleOmniboxCommit}
                placeholder={`Search or enter URL for Tab ${activeSlot}...`}
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none"
                ariaLabel="Search or enter URL"
                enterKeyHint="go"
              />
              {hasOmniboxText && (
                <button
                  type="submit"
                  className="px-3 py-0.5 rounded-full bg-violet-600 text-white text-xs font-medium hover:bg-violet-500 shrink-0"
                >
                  Go
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() => {
                if (activeTab?.url && activeTab.url !== "yourword://home") {
                  toggleBookmark(activeTab.url, activeTab.title);
                }
              }}
              className={`p-2 rounded-full border transition-colors shrink-0 ${
                isCurrentBookmarked
                  ? "border-violet-500/60 bg-violet-500/15 text-violet-500 dark:text-violet-300"
                  : "border-slate-200 dark:border-violet-500/25 text-slate-500 dark:text-slate-300 hover:border-violet-400"
              }`}
              aria-label="Bookmark current tab"
              title="Bookmark current tab"
            >
              <Star className={`w-4 h-4 ${isCurrentBookmarked ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (layoutId === "8" && maximizedPanelIndex === null) {
                  toggleMaximizePanel(activePanelIndex);
                } else {
                  setLayoutId("8");
                }
              }}
              className="w-8 h-8 rounded-lg border-2 border-violet-500/80 bg-violet-500/15 text-xs font-mono font-bold text-violet-700 dark:text-white flex items-center justify-center tabular-nums hover:bg-violet-500/30 transition-colors shrink-0"
              title={
                layoutId === "8" && maximizedPanelIndex === null
                  ? "Open focused tab in main viewport"
                  : `Return to 8-tab overview (${loadedCount}/8)`
              }
              aria-label="Toggle 8-tab overview"
            >
              {loadedCount || 8}
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                className="p-2 rounded-full border border-slate-200 dark:border-violet-500/25 text-slate-500 dark:text-slate-300 hover:border-violet-400"
                aria-label="Workspace menu"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {menuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-transparent"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-11 z-50 w-56 rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b23] p-2 shadow-2xl space-y-1 text-xs">
                    {signedInUser && (
                      <div className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-violet-500/20 truncate">
                        {signedInUser.email || signedInUser.displayName}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection("worker");
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Worker Status</span>
                      <span
                        className={`font-mono text-[11px] ${
                          workerStatus === "connected"
                            ? "text-emerald-500"
                            : "text-slate-400"
                        }`}
                      >
                        {workerStatus === "connected" ? "Live" : "Pair"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection("permissions");
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Permissions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveSection("settings");
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTheme(theme === "dark" ? "light" : "dark");
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>{theme === "dark" ? "Light Theme" : "Dark Theme"}</span>
                      {theme === "dark" ? (
                        <Sun className="w-3.5 h-3.5" />
                      ) : (
                        <Moon className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {signedInUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          void signOutUser();
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-left"
                      >
                        <span>Sign Out</span>
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <TabStrip />
          <WorkspaceGrid />
          <CommandCenter />

          {/* Bottom Navigation Dock matching mockup */}
          <footer className="relative z-40 flex items-center justify-around px-6 py-1.5 border-t border-slate-200/80 dark:border-violet-500/20 bg-white/85 dark:bg-[#070515]/95 backdrop-blur-md shrink-0">
            <button
              type="button"
              onClick={() => void goBackTab(activeSlot)}
              disabled={!activeTab?.canGoBack}
              className="p-2 rounded-full text-slate-600 dark:text-violet-200 hover:bg-slate-100 dark:hover:bg-violet-900/40 disabled:opacity-30 transition-colors"
              aria-label="Back"
              title="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => void goForwardTab(activeSlot)}
              disabled={!activeTab?.canGoForward}
              className="p-2 rounded-full text-slate-600 dark:text-violet-200 hover:bg-slate-100 dark:hover:bg-violet-900/40 disabled:opacity-30 transition-colors"
              aria-label="Forward"
              title="Forward"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={openNewEmptyTab}
              className="w-10 h-10 -my-1 rounded-full yw-active-pill text-white flex items-center justify-center hover:brightness-110 transition-all"
              aria-label="Open a new tab"
              title="Open a new tab"
            >
              <Plus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (layoutId === "8" && maximizedPanelIndex === null) {
                  setLayoutId("2");
                } else {
                  setLayoutId("8");
                }
              }}
              className="p-2 rounded-full text-slate-600 dark:text-violet-200 hover:bg-slate-100 dark:hover:bg-violet-900/40 transition-colors"
              aria-label="Switch grid view"
              title="Switch between 8-tab grid and split view"
            >
              <Copy className="w-5 h-5" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setFooterMenuOpen((v) => !v)}
                className="p-2 rounded-full text-slate-600 dark:text-violet-200 hover:bg-slate-100 dark:hover:bg-violet-900/40 transition-colors"
                aria-label="More navigation options"
                title="More options"
              >
                <MoreVertical className="w-5 h-5" />
              </button>

              {footerMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40 bg-transparent"
                    onClick={() => setFooterMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 bottom-12 z-50 w-52 rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b23] p-2 shadow-2xl space-y-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setFooterMenuOpen(false);
                        setActiveSection("settings");
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFooterMenuOpen(false);
                        setActiveSection("permissions");
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Permissions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFooterMenuOpen(false);
                        setActiveSection("worker");
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>Connect Worker</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTheme(theme === "dark" ? "light" : "dark");
                        setFooterMenuOpen(false);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-violet-950/50 text-left"
                    >
                      <span>{theme === "dark" ? "Light Theme" : "Dark Theme"}</span>
                      {theme === "dark" ? (
                        <Sun className="w-3.5 h-3.5" />
                      ) : (
                        <Moon className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </footer>
        </div>
      )}

      {activeSection === "worker" && <WorkerManager />}
      {activeSection === "permissions" && <PermissionsConsole />}
      {activeSection === "settings" && <SettingsView />}

      <ConfirmationModal />
    </div>
  );
}
