import React, { useEffect } from "react";
import { AlertCircle, Bot, Moon, Sun } from "lucide-react";
import type { TabSlot } from "./protocol";
import { CommandCenter } from "./components/CommandCenter";
import { ConfirmationModal } from "./components/ConfirmationModal";
import { PermissionsConsole } from "./components/PermissionsConsole";
import { SettingsView } from "./components/SettingsView";
import { TabStrip } from "./components/TabStrip";
import { WorkerManager } from "./components/WorkerManager";
import { WorkspaceGrid } from "./components/WorkspaceGrid";
import { useWorkspaceStore, type AppSection } from "./store/useWorkspaceStore";

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: "workspace", label: "Workspace" },
  { id: "worker", label: "Worker Manager" },
  { id: "permissions", label: "Permissions" },
  { id: "settings", label: "Settings" },
];

export default function App() {
  const {
    isElectron,
    theme,
    activeSection,
    commandCenterOpen,
    commandCenterDock,
    pendingConfirmation,
    workerState,
    init,
    setTheme,
    setActiveSection,
    toggleCommandCenter,
    focusTabSlot,
    triggerFocusAddress,
    triggerFocusCommand,
    resolveConfirmation,
  } = useWorkspaceStore();

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    window.octobrowse?.setOverlayOpen(Boolean(pendingConfirmation));
  }, [pendingConfirmation]);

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
      if (e.key === "Escape" && pendingConfirmation) {
        resolveConfirmation(false);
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

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Brand — Single-Line Nav Links — Primary Action */}
      <header className="flex items-center justify-between gap-8 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 shrink-0">
        <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
          OctoBrowse
        </span>

        <nav
          className="flex items-center gap-6 text-xs font-medium"
          aria-label="Primary workspace sections"
        >
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeSection === item.id
                  ? "border-sky-500 text-slate-900 dark:text-slate-100"
                  : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Toggle dark or light theme"
          >
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5" />
            ) : (
              <Moon className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveSection("workspace");
              toggleCommandCenter();
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              commandCenterOpen && activeSection === "workspace"
                ? "bg-sky-600 text-white"
                : "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
            }`}
          >
            <Bot className="w-3.5 h-3.5" />
            <span>AI Control Center</span>
          </button>
        </div>
      </header>

      {/* Honest Simulation Mode Banner when running outside Electron */}
      {!isElectron && (
        <div
          className="flex items-center justify-between gap-4 px-4 py-1.5 bg-amber-500/12 border-b border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs shrink-0"
          role="status"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-semibold whitespace-nowrap">
              {workerState.status === "connected"
                ? "Live Cloudflare Worker connected · Tabs run in browser Simulation mode"
                : "Simulation mode: real tabs are unavailable in browser preview"}
            </span>
            <span className="hidden md:inline text-amber-800/80 dark:text-amber-200/80 truncate">
              · No iframes used. Export <code className="font-mono">octobrowse/</code> for real Chromium tabs via Electron.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveSection("worker")}
            className="text-xs font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
          >
            {workerState.status === "connected" ? "Worker Settings" : "Connect Worker"}
          </button>
        </div>
      )}

      {/* Main Content */}
      {activeSection === "workspace" && (
        <div className="flex-1 flex flex-col min-h-0">
          <TabStrip />
          <div
            className={`flex-1 flex min-h-0 ${
              commandCenterDock === "bottom" ? "flex-col" : "flex-row"
            }`}
          >
            <WorkspaceGrid />
            <CommandCenter />
          </div>
        </div>
      )}

      {activeSection === "worker" && <WorkerManager />}
      {activeSection === "permissions" && <PermissionsConsole />}
      {activeSection === "settings" && <SettingsView />}

      <ConfirmationModal />
    </div>
  );
}
