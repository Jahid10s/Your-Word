import React from "react";
import { Keyboard, Moon, Sun } from "lucide-react";
import type { SearchEngineId } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export const SettingsView: React.FC = () => {
  const {
    theme,
    searchEngine,
    autoSuspendMinutes,
    screenshotEnabled,
    setTheme,
    setSearchEngine,
    setAutoSuspendMinutes,
    setScreenshotEnabled,
  } = useWorkspaceStore();

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Workspace Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Appearance, browser defaults, memory suspension, and keyboard shortcuts.
          </p>
        </div>

        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Color Theme
              </div>
              <div className="text-slate-500">
                Dark mode is default; switch cleanly to light mode at any time.
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded ${
                  theme === "dark"
                    ? "bg-slate-800 text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded ${
                  theme === "light"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Address Bar Search Engine
              </div>
              <div className="text-slate-500">
                Used when entering search phrases instead of URLs.
              </div>
            </div>
            <select
              value={searchEngine}
              onChange={(e) => setSearchEngine(e.target.value as SearchEngineId)}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            >
              <option value="duckduckgo">DuckDuckGo</option>
              <option value="google">Google</option>
              <option value="brave">Brave Search</option>
              <option value="kagi">Kagi</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Auto-Suspend Background Tabs
              </div>
              <div className="text-slate-500">
                Unload hidden WebContentsViews after inactivity to conserve RAM.
              </div>
            </div>
            <select
              value={autoSuspendMinutes}
              onChange={(e) => setAutoSuspendMinutes(Number(e.target.value))}
              className="px-3 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            >
              <option value={0}>Disabled</option>
              <option value={5}>5 minutes</option>
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
            </select>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Allow Optional Screenshot Tool
              </div>
              <div className="text-slate-500">
                Off by default. Even when enabled, screenshots always require user confirmation.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setScreenshotEnabled(!screenshotEnabled)}
              className={`px-3 py-1 rounded border font-medium ${
                screenshotEnabled
                  ? "bg-sky-600 border-sky-600 text-white"
                  : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
              }`}
            >
              {screenshotEnabled ? "Enabled" : "Disabled"}
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
            <Keyboard className="w-4 h-4 text-slate-500" />
            <span>Keyboard Shortcuts</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              ["Ctrl + 1..8", "Focus Tab Slot 1 through 8"],
              ["Ctrl + L", "Focus active panel address bar"],
              ["Ctrl + K", "Open AI Control Center input"],
              ["Esc", "Close active modal or palette"],
            ].map(([keys, desc]) => (
              <div
                key={keys}
                className="flex items-center justify-between p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <span className="text-slate-600 dark:text-slate-300">{desc}</span>
                <kbd className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                  {keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
