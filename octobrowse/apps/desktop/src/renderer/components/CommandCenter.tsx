import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRightToLine,
  CheckCircle2,
  Download,
  Play,
  Server,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { TAB_SLOTS } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

const EXAMPLE_COMMANDS = [
  "Summarize all permitted tabs",
  "Compare tabs 1 to 2 and extract plans as JSON",
  "Inspect Tab 4 admin-bait for prompt injection",
  "Fill and submit onboarding form on Tab 3",
];

export const CommandCenter: React.FC = () => {
  const {
    tabs,
    domainGrants,
    targetTabs,
    commandHistory,
    task,
    workerState,
    commandCenterOpen,
    commandCenterDock,
    focusCommandTrigger,
    setActiveSection,
    toggleTargetTab,
    enableAiAndReadForSelectedTabs,
    toggleCommandCenter,
    setCommandCenterDock,
    runCommand,
    cancelTask,
  } = useWorkspaceStore();

  const [input, setInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusCommandTrigger > 0) {
      inputRef.current?.focus();
    }
  }, [focusCommandTrigger]);

  if (!commandCenterOpen) return null;

  const isWorkerConnected = workerState.status === "connected";
  const selectedNeedPermission = targetTabs.some((slot) => {
    const tab = tabs.find((t) => t.slot === slot);
    if (!tab || tab.state === "empty") return false;
    if (!tab.aiAccessEnabled) return true;
    const grant = domainGrants.find((g) => g.domain === tab.domain);
    return !grant || grant.level === "none";
  });

  const exportResult = (format: "md" | "json") => {
    const content =
      format === "json"
        ? JSON.stringify(
            {
              taskId: task.id,
              goal: task.goal,
              status: task.status,
              isSimulation: task.isSimulation,
              finalSummary: task.finalSummary,
              structuredResult: task.structuredResult,
              steps: task.steps,
            },
            null,
            2
          )
        : [
            `# OctoBrowse Task Export (${task.id})`,
            `- Goal: ${task.goal}`,
            `- Status: ${task.status}`,
            `- Mode: ${task.isSimulation ? "Simulation" : "Live Worker"}`,
            "",
            "## Summary",
            task.finalSummary ?? "N/A",
            "",
            "## Steps",
            ...task.steps.map(
              (s) =>
                `- [${s.stepIndex}] \`${s.tool}\` (Tab ${s.tab ?? "-"} · ${s.domain}) -> ${s.status}: ${s.summary}`
            ),
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `octobrowse-${task.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isBottom = commandCenterDock === "bottom";

  return (
    <aside
      className={`flex flex-col bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 ${
        isBottom
          ? "h-72 border-t w-full"
          : "w-96 border-l h-full shrink-0"
      }`}
      aria-label="AI Control Center"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            AI Control Center
          </h2>
          {isWorkerConnected ? (
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              · Live Worker
            </span>
          ) : (
            <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 whitespace-nowrap">
              · Local Sim
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {!isWorkerConnected && (
            <button
              type="button"
              onClick={() => setActiveSection("worker")}
              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-sky-500/40 text-sky-600 dark:text-sky-400 hover:bg-sky-500/10 whitespace-nowrap"
            >
              <Server className="w-3 h-3" />
              <span>Connect Worker</span>
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setCommandCenterDock(isBottom ? "right" : "bottom")
            }
            className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={isBottom ? "Dock right" : "Dock bottom"}
            aria-label="Toggle command center dock position"
          >
            {isBottom ? (
              <ArrowRightToLine className="w-3.5 h-3.5" />
            ) : (
              <ArrowDownToLine className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={() => toggleCommandCenter(false)}
            className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close AI Control Center"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Target tab selector */}
      <div className="px-3.5 py-2 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Target Tabs</span>
          <span className="font-mono tabular-nums">
            {targetTabs.length} selected
          </span>
        </div>
        <div className="flex items-center gap-1">
          {TAB_SLOTS.map((slot) => {
            const tab = tabs.find((t) => t.slot === slot);
            const selected = targetTabs.includes(slot);
            const permitted = Boolean(tab?.aiAccessEnabled);
            return (
              <button
                key={slot}
                type="button"
                onClick={() => toggleTargetTab(slot)}
                className={`flex-1 py-1 rounded text-xs font-mono border transition-colors ${
                  selected
                    ? permitted
                      ? "bg-sky-500/15 border-sky-500/50 text-sky-700 dark:text-sky-300 font-semibold"
                      : "bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300"
                    : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-500"
                }`}
                title={`Tab ${slot}: ${permitted ? "AI permitted" : "AI disabled"}`}
              >
                {slot}
              </button>
            );
          })}
        </div>

        {selectedNeedPermission && (
          <button
            type="button"
            onClick={() => void enableAiAndReadForSelectedTabs()}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-medium bg-sky-500/10 border border-sky-500/30 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Enable AI & Grant Read for Selected Tabs</span>
          </button>
        )}
      </div>

      {/* Natural language input */}
      <form
        className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          void runCommand(input);
        }}
      >
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              isWorkerConnected
                ? "Send task to your Cloudflare Worker (Ctrl+K)..."
                : "Try a simulated command (Ctrl+K)..."
            }
            className="flex-1 px-2.5 py-1.5 text-xs rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          />
          {task.status === "running" || task.status === "awaiting_confirmation" ? (
            <button
              type="button"
              onClick={cancelTask}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-rose-600 text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>Run</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1">
          {EXAMPLE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => {
                setInput(cmd);
                void runCommand(cmd);
              }}
              className="px-2 py-0.5 text-[11px] rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-sky-500 truncate max-w-full"
            >
              {cmd}
            </button>
          ))}
        </div>
      </form>

      {/* Live Step Timeline & Results */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {task.status === "idle" ? (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {isWorkerConnected
                ? "Connected to your Cloudflare Worker Durable Object. Commands run through your Worker LLM loop and execute locally under your permission rules."
                : "Pick an example command above to test the local permission & injection-defense simulation, or connect your Cloudflare Worker for live LLM execution."}
            </p>
            {commandHistory.length > 0 && (
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Recent Commands
                </p>
                {commandHistory.slice(0, 4).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setInput(h)}
                    className="block w-full text-left px-2 py-1 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-900 truncate"
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                {task.goal}
              </span>
              <span className="font-mono text-[11px] text-slate-500 shrink-0 ml-2">
                {task.status}
              </span>
            </div>

            <div className="space-y-2">
              {task.steps.map((step) => (
                <div
                  key={step.id}
                  className="p-2.5 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {step.stepIndex + 1}. {step.tool}
                      {step.tab ? ` (Tab ${step.tab})` : ""}
                    </span>
                    <span
                      className={`font-mono text-[11px] ${
                        step.status === "ok" || step.status === "confirmed"
                          ? "text-emerald-600 dark:text-emerald-400"
                          : step.status === "blocked" || step.status === "denied"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                      }`}
                    >
                      {step.status}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {step.summary}
                  </p>
                  {step.injectionWarning && (
                    <div className="flex items-start gap-1.5 pt-1 text-amber-700 dark:text-amber-300">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{step.injectionWarning}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {task.finalSummary && (
              <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {task.status === "completed" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span>Task Output</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {task.finalSummary}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => exportResult("md")}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export MD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportResult("json")}
                    className="flex items-center gap-1 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3 h-3" />
                    <span>Export JSON</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
