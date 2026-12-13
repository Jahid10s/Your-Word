import React, { useState } from "react";
import { Keyboard, Moon, Smartphone, Sun } from "lucide-react";
import { getApiBaseUrl, setApiBaseUrl } from "../lib/apiBase";
import type { SearchEngineId } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export const SettingsView: React.FC = () => {
  const {
    isAndroidWebView,
    theme,
    searchEngine,
    autoSuspendMinutes,
    screenshotEnabled,
    setTheme,
    setSearchEngine,
    setAutoSuspendMinutes,
    setScreenshotEnabled,
  } = useWorkspaceStore();

  const [serverUrlInput, setServerUrlInput] = useState(() => getApiBaseUrl());
  const [serverSavedMsg, setServerSavedMsg] = useState<string | null>(null);

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-[#05040c] dark:yw-nebula-bg">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-violet-500/20 pb-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            Workspace Settings
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Appearance, browser defaults, memory suspension, and keyboard shortcuts.
          </p>
        </div>

        <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Color Theme
              </div>
              <div className="text-slate-500">
                Dark mode is default; switch cleanly to light mode at any time.
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-full border border-slate-200 dark:border-violet-500/25 bg-slate-50 dark:bg-[#130e2b]">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full ${
                  theme === "dark"
                    ? "bg-violet-600 text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full ${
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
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
              <option value="google">Google (Default Live Search)</option>
              <option value="bing">Bing</option>
              <option value="duckduckgo">DuckDuckGo</option>
              <option value="brave">Brave Search</option>
              <option value="kagi">Kagi</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                Auto-Suspend Background Tabs
              </div>
              <div className="text-slate-500">
                Suspend hidden browser tabs after inactivity to conserve device RAM.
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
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
              className={`px-3 py-1 rounded-full border font-medium ${
                screenshotEnabled
                  ? "bg-violet-600 border-violet-500 text-white"
                  : "border-slate-300 dark:border-violet-500/30 text-slate-600 dark:text-slate-300"
              }`}
            >
              {screenshotEnabled ? "Enabled" : "Disabled"}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
              <Smartphone className="w-4 h-4 text-violet-500" />
              <span>Android Native App & API Server</span>
            </div>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-violet-500/10 text-violet-600 dark:text-violet-300 border border-violet-500/25">
              {isAndroidWebView ? "Native Android Active" : "com.NenoVex.yourword · SDK 28–36"}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
            The Android app packages the Your Word workspace locally and runs all 8 tabs as native
            Android WebViews. Set the backend server URL below if using the Gemini Agent or remote
            Worker relay from the APK.
          </p>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const saved = setApiBaseUrl(serverUrlInput);
              setServerUrlInput(saved);
              setServerSavedMsg(
                saved ? `Saved server URL: ${saved}` : "Cleared override (using default origin)."
              );
            }}
          >
            <input
              type="url"
              value={serverUrlInput}
              onChange={(e) => setServerUrlInput(e.target.value)}
              placeholder="https://your-yourword-server.example.com"
              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-[11px]"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-500"
            >
              Save URL
            </button>
          </form>
          {serverSavedMsg && (
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
              {serverSavedMsg}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-3 text-xs">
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
