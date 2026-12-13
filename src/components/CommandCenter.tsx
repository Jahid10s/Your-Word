import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Loader2,
  Paperclip,
  Pause,
  Play,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { TAB_SLOTS } from "../protocol";
import type { AgentTaskStatus } from "../agent/types";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import { AiCompanionAvatar } from "./BrandVisuals";

const STATUS_META: Record<AgentTaskStatus, { label: string; className: string }> = {
  idle: { label: "Ready", className: "text-slate-400 border-slate-400/30" },
  planning: { label: "Planning", className: "text-violet-300 border-violet-400/40 bg-violet-500/10" },
  awaiting_confirmation: {
    label: "Waiting for approval",
    className: "text-amber-300 border-amber-400/50 bg-amber-500/15",
  },
  running: { label: "Running", className: "text-sky-300 border-sky-400/40 bg-sky-500/10" },
  verifying: { label: "Verifying", className: "text-indigo-300 border-indigo-400/40 bg-indigo-500/10" },
  paused: { label: "Paused", className: "text-amber-300 border-amber-400/40 bg-amber-500/10" },
  completed: { label: "Completed", className: "text-emerald-400 border-emerald-400/40 bg-emerald-500/10" },
  needs_attention: {
    label: "Needs attention",
    className: "text-amber-300 border-amber-400/50 bg-amber-500/15",
  },
  failed: { label: "Failed", className: "text-rose-400 border-rose-400/40 bg-rose-500/10" },
  cancelled: { label: "Cancelled", className: "text-slate-300 border-slate-400/40 bg-slate-500/10" },
};

export const CommandCenter: React.FC = () => {
  const {
    tabs,
    domainGrants,
    targetTabs,
    panelAssignments,
    activePanelIndex,
    task,
    queuedGoals,
    pendingTaskConflict,
    workerState,
    commandCenterOpen,
    focusCommandTrigger,
    setActiveSection,
    toggleTargetTab,
    enableAiAndReadForSelectedTabs,
    toggleCommandCenter,
    navigateTab,
    focusTabSlot,
    runCommand,
    pauseTask,
    resumeTask,
    cancelTask,
    resolveTaskConflict,
    setNativeOverlayOpen,
  } = useWorkspaceStore();

  const [input, setInput] = useState("");
  const [tabsPopoverOpen, setTabsPopoverOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setNativeOverlayOpen(tabsPopoverOpen, "commandcenter");
    return () => {
      if (tabsPopoverOpen) setNativeOverlayOpen(false, "commandcenter");
    };
  }, [tabsPopoverOpen, setNativeOverlayOpen]);

  useEffect(() => {
    if (focusCommandTrigger > 0) {
      inputRef.current?.focus();
    }
  }, [focusCommandTrigger]);

  const activeSlot = panelAssignments[activePanelIndex];
  const isWorkerConnected = workerState.status === "connected";
  const isBusy =
    task.status === "planning" ||
    task.status === "running" ||
    task.status === "verifying" ||
    task.status === "awaiting_confirmation";
  const isPaused = task.status === "paused";
  const statusMeta = STATUS_META[task.status];
  const progressPct =
    task.progressTotal > 0
      ? Math.min(100, Math.round((task.progressCurrent / task.progressTotal) * 100))
      : task.status === "completed"
        ? 100
        : 0;

  const selectedNeedPermission = targetTabs.some((slot) => {
    const tab = tabs.find((t) => t.slot === slot);
    if (!tab || tab.state === "empty") return false;
    if (!tab.aiAccessEnabled) return true;
    const grant = domainGrants.find((g) => g.domain === tab.domain);
    return !grant || grant.level === "none";
  });

  const handlePromptSubmit = (promptText: string) => {
    const clean = promptText.trim();
    if (!clean) return;
    toggleCommandCenter(true);
    setInput("");
    void runCommand(clean);
  };

  const handleSuggestion = (kind: "youtube" | "ai-tools" | "translate") => {
    if (kind === "youtube") {
      const ytTab = tabs.find((t) => t.domain.includes("youtube.com"));
      if (ytTab) {
        focusTabSlot(ytTab.slot, { openViewport: true });
        void navigateTab(ytTab.slot, "https://www.youtube.com");
      } else {
        focusTabSlot(activeSlot, { openViewport: true });
        void navigateTab(activeSlot, "https://www.youtube.com");
      }
      return;
    }
    if (kind === "ai-tools") {
      focusTabSlot(activeSlot, { openViewport: true });
      void navigateTab(activeSlot, "AI tools directory");
      return;
    }
    const activeTab = tabs.find((t) => t.slot === activeSlot);
    const goal = `Inspect Tab ${activeSlot} (${activeTab?.title || "current page"})`;
    handlePromptSubmit(goal);
  };

  const exportResult = (format: "md" | "json") => {
    const content =
      format === "json"
        ? JSON.stringify(
            {
              taskId: task.id,
              goal: task.goal,
              status: task.status,
              engineLabel: task.engineLabel,
              plan: task.plan,
              finalSummary: task.finalSummary,
              errorDetails: task.errorDetails,
              structuredResult: task.structuredResult,
              steps: task.steps,
            },
            null,
            2
          )
        : [
            `# Your Word Task Export (${task.id})`,
            `- Goal: ${task.goal}`,
            `- Status: ${statusMeta.label}`,
            `- Engine: ${task.engineLabel}`,
            "",
            "## Plan",
            ...task.plan.map((p) => `- [${p.status}] ${p.index + 1}. ${p.title}${p.detail ? ` (${p.detail})` : ""}`),
            "",
            "## Summary",
            task.finalSummary ?? "N/A",
            "",
            "## Activity Log",
            ...task.steps.map(
              (s) =>
                `- [${s.stepIndex + 1}] \`${s.tool}\` (Tab ${s.tab ?? "-"} · ${s.domain}) -> ${s.status}: ${s.summary}`
            ),
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/markdown",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yourword-${task.id}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative z-30 px-3 pb-2 shrink-0 space-y-2">
      {/* Task Conflict Guard when user sends a new instruction mid-task */}
      {pendingTaskConflict && (
        <div className="rounded-2xl border border-amber-400/50 bg-[#140e2b]/95 p-3 shadow-2xl space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="font-semibold text-amber-300">
                A task is already in progress ({statusMeta.label})
              </p>
              <p className="text-slate-300 truncate">
                New instruction: "{pendingTaskConflict.newGoal}"
              </p>
            </div>
            <button
              type="button"
              onClick={() => void resolveTaskConflict("dismiss")}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Dismiss conflict prompt"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => void resolveTaskConflict("queue")}
              className="px-3 py-1.5 rounded-full bg-violet-600 text-white font-medium hover:bg-violet-500"
            >
              Queue Next
            </button>
            <button
              type="button"
              onClick={() => void resolveTaskConflict("pause_and_run")}
              className="px-3 py-1.5 rounded-full border border-amber-400/40 text-amber-200 hover:bg-amber-500/15"
            >
              Pause Current &amp; Run
            </button>
            <button
              type="button"
              onClick={() => void resolveTaskConflict("cancel_and_run")}
              className="px-3 py-1.5 rounded-full border border-rose-400/40 text-rose-300 hover:bg-rose-500/15"
            >
              Cancel Current &amp; Run
            </button>
          </div>
        </div>
      )}

      {/* Expandable Agent Task Dashboard & Timeline */}
      {commandCenterOpen && (
        <div className="rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white/95 dark:bg-[#0d0a21]/95 p-3.5 shadow-2xl max-h-[45vh] flex flex-col gap-2.5">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 text-xs border-b border-slate-100 dark:border-violet-500/20 pb-2">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                Browser Agent
              </span>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-medium whitespace-nowrap ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
              <span className="font-mono text-[10px] text-slate-500 dark:text-violet-300 truncate">
                · {isWorkerConnected ? "Live Worker" : task.engineLabel}
              </span>
              {task.repetitionTotal && task.repetitionTotal > 1 && (
                <span className="font-mono text-[10px] text-slate-400">
                  · Rep {task.repetitionCurrent ?? 0}/{task.repetitionTotal}
                </span>
              )}
              {queuedGoals.length > 0 && (
                <span className="font-mono text-[10px] text-violet-300">
                  · {queuedGoals.length} queued
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isBusy && !isPaused && (
                <button
                  type="button"
                  onClick={pauseTask}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-amber-400/40 text-amber-600 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-500/10"
                  aria-label="Pause agent task"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pause</span>
                </button>
              )}
              {isPaused && (
                <button
                  type="button"
                  onClick={resumeTask}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-medium hover:bg-emerald-500"
                  aria-label="Resume agent task"
                >
                  <Play className="w-3 h-3" />
                  <span>Resume</span>
                </button>
              )}
              {(isBusy || isPaused) && (
                <button
                  type="button"
                  onClick={cancelTask}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-rose-500/40 text-rose-500 dark:text-rose-300 text-[11px] font-medium hover:bg-rose-500/10"
                  aria-label="Cancel agent task"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Cancel</span>
                </button>
              )}
              {!isWorkerConnected && !isBusy && (
                <button
                  type="button"
                  onClick={() => setActiveSection("worker")}
                  className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full border border-violet-500/40 text-violet-600 dark:text-violet-300 text-[11px] font-medium hover:bg-violet-500/10"
                >
                  <Server className="w-3 h-3" />
                  <span>Worker</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => toggleCommandCenter(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white"
                aria-label="Collapse AI task runner"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Task Name + Current Action + Progress Bar */}
          {task.status !== "idle" && (
            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {task.goal}
                </p>
                {task.progressTotal > 0 && (
                  <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {task.progressCurrent}/{task.progressTotal} ({progressPct}%)
                  </span>
                )}
              </div>
              {task.currentAction && (
                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-violet-200/80">
                  {isBusy && <Loader2 className="w-3 h-3 animate-spin shrink-0 text-violet-400" />}
                  <span className="truncate">{task.currentAction}</span>
                </div>
              )}
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-[#191337] overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    task.status === "failed"
                      ? "bg-rose-500"
                      : task.status === "needs_attention" || isPaused
                        ? "bg-amber-500"
                        : task.status === "completed"
                          ? "bg-emerald-500"
                          : "bg-violet-500"
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Body: Ordered Plan + Execution Log + Final Report */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 text-xs">
            {task.status === "idle" ? (
              <p className="text-slate-500 dark:text-slate-400">
                Gemini Browser Agent ready — controls all 8 tabs automatically (login &amp; password actions always ask you first). Type any command below.
              </p>
            ) : (
              <>
                {task.plan.length > 0 && (
                  <div className="p-2 rounded-xl border border-slate-200 dark:border-violet-500/20 bg-slate-50/80 dark:bg-[#110c27] space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Execution Plan
                    </div>
                    {task.plan.map((p) => (
                      <div key={p.id} className="flex items-start justify-between gap-2 text-[11px]">
                        <span
                          className={
                            p.status === "done"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : p.status === "failed" || p.status === "blocked"
                                ? "text-amber-600 dark:text-amber-300"
                                : p.status === "running"
                                  ? "text-violet-600 dark:text-violet-200 font-medium"
                                  : "text-slate-500 dark:text-slate-400"
                          }
                        >
                          {p.index + 1}. {p.title}
                          {p.requiresApproval ? " [Approval Required]" : ""}
                        </span>
                        <span className="font-mono text-[10px] shrink-0 text-slate-400">
                          {p.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {task.errorDetails && (
                  <div className="flex items-start gap-2 p-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <div className="font-semibold">Error / Blocker Details</div>
                      <div>{task.errorDetails}</div>
                    </div>
                  </div>
                )}

                {task.steps.map((step) => (
                  <div
                    key={step.id}
                    className="p-2 rounded-xl border border-slate-200 dark:border-violet-500/20 bg-slate-50 dark:bg-[#130e2c] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
                      <span className="text-slate-900 dark:text-white font-medium">
                        {step.stepIndex + 1}. {step.tool}
                        {step.tab ? ` (Tab ${step.tab})` : ""}
                      </span>
                      <span
                        className={
                          step.status === "ok" || step.status === "confirmed"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : step.status === "blocked" || step.status === "denied"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-rose-600 dark:text-rose-400"
                        }
                      >
                        {step.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{step.summary}</p>
                    {step.injectionWarning && (
                      <div className="flex items-start gap-1.5 text-amber-700 dark:text-amber-300">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{step.injectionWarning}</span>
                      </div>
                    )}
                  </div>
                ))}

                {task.finalSummary && (
                  <div className="p-2.5 rounded-xl border border-slate-200 dark:border-violet-500/30 bg-white dark:bg-[#151034] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        {task.status === "completed" ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                        <span>Completion Report</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => exportResult("md")}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 dark:border-violet-500/30 text-[11px]"
                        >
                          <Download className="w-3 h-3" />
                          <span>MD</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => exportResult("json")}
                          className="flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 dark:border-violet-500/30 text-[11px]"
                        >
                          <Download className="w-3 h-3" />
                          <span>JSON</span>
                        </button>
                      </div>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                      {task.finalSummary}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Target Tab Picker Popover */}
      {tabsPopoverOpen && (
        <>
          <div
            className="fixed inset-0 z-30 bg-transparent"
            onClick={() => setTabsPopoverOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-40 rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b23]/95 p-3 shadow-2xl space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900 dark:text-white">
              Target Tabs ({targetTabs.length} selected)
            </span>
            <button
              type="button"
              onClick={() => setTabsPopoverOpen(false)}
              className="p-1 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Close tab selector"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
            {TAB_SLOTS.map((slot) => {
              const tab = tabs.find((t) => t.slot === slot);
              const selected = targetTabs.includes(slot);
              const permitted = Boolean(tab?.aiAccessEnabled);
              return (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleTargetTab(slot)}
                  className={`py-1.5 px-2 rounded-xl font-mono text-xs border transition-colors ${
                    selected
                      ? permitted
                        ? "bg-violet-600 border-violet-400 text-white font-semibold"
                        : "bg-amber-500/20 border-amber-400/50 text-amber-700 dark:text-amber-300"
                      : "bg-slate-50 dark:bg-[#151031] border-slate-200 dark:border-violet-500/25 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  Tab {slot}
                </button>
              );
            })}
          </div>
          {selectedNeedPermission && (
            <button
              type="button"
              onClick={() => void enableAiAndReadForSelectedTabs()}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-600 text-white text-xs font-medium hover:bg-violet-500"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Enable AI &amp; Read Access for Selected Tabs</span>
            </button>
          )}
        </div>
        </>
      )}

      {/* Glowing Cosmic Bottom AI Bar matching mockup */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handlePromptSubmit(input);
        }}
        className="flex items-center gap-2.5 sm:gap-3 px-3 py-2 rounded-2xl border border-slate-200 dark:border-violet-500/40 bg-white dark:bg-transparent dark:yw-ai-bar shadow-lg"
      >
        <button
          type="button"
          onClick={() => toggleCommandCenter()}
          className="shrink-0 rounded-xl overflow-hidden hover:scale-105 transition-transform"
          title="Toggle Browser Agent dashboard"
          aria-label="Toggle Browser Agent dashboard"
        >
          <AiCompanionAvatar className="w-11 h-11 sm:w-14 sm:h-14" />
        </button>

        <div className="flex-1 min-w-0 space-y-1.5">
          <input
            ref={inputRef}
            type="text"
            dir="ltr"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI or type a command..."
            className="w-full bg-transparent text-xs sm:text-sm text-left text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300/80 focus:outline-none"
          />

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
            <button
              type="button"
              onClick={() => handleSuggestion("youtube")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-violet-500/30 bg-slate-50 dark:bg-[#171236] text-slate-700 dark:text-slate-200 hover:border-violet-400 transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3 h-3 text-violet-400" />
              <span>Open YouTube</span>
            </button>
            <button
              type="button"
              onClick={() => handleSuggestion("ai-tools")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-violet-500/30 bg-slate-50 dark:bg-[#171236] text-slate-700 dark:text-slate-200 hover:border-violet-400 transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3 h-3 text-violet-400" />
              <span>Search AI tools</span>
            </button>
            <button
              type="button"
              onClick={() => handleSuggestion("translate")}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-slate-200 dark:border-violet-500/30 bg-slate-50 dark:bg-[#171236] text-slate-700 dark:text-slate-200 hover:border-violet-400 transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3 h-3 text-violet-400" />
              <span>Inspect this tab</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTabsPopoverOpen((v) => !v)}
            className={`p-2 rounded-full transition-colors ${
              tabsPopoverOpen
                ? "bg-violet-500/20 text-violet-600 dark:text-violet-200"
                : "text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
            title={`Select Target Tabs (${targetTabs.length} active)`}
            aria-label="Select target tabs for AI"
          >
            <Paperclip className="w-5 h-5" />
          </button>

          {isBusy || isPaused ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={isPaused ? resumeTask : pauseTask}
                className="w-9 h-9 rounded-full flex items-center justify-center border border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 transition-colors"
                aria-label={isPaused ? "Resume task" : "Pause task"}
                title={isPaused ? "Resume task" : "Pause task"}
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="submit"
                disabled={!input.trim()}
                className="w-10 h-10 rounded-full flex items-center justify-center yw-active-pill text-white hover:brightness-110 disabled:opacity-40 transition-all"
                aria-label="Send command or queue"
                title="Send command"
              >
                <Send className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={cancelTask}
                className="w-10 h-10 rounded-full flex items-center justify-center bg-rose-600 text-white shadow-lg hover:bg-rose-500 transition-colors"
                aria-label="Cancel running task"
                title="Cancel task"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            </div>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="w-11 h-11 rounded-full flex items-center justify-center yw-active-pill text-white hover:brightness-110 disabled:opacity-40 transition-all"
              aria-label="Send command to agent"
              title="Run command"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
