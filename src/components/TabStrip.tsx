import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  Loader2,
  PauseCircle,
  Square,
  X,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { type LayoutId, type TabSlot } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import { DomainIcon } from "./BrandVisuals";

export const TabStrip: React.FC = () => {
  const {
    tabs,
    slotOrder,
    panelAssignments,
    activePanelIndex,
    minimizedPanels,
    layoutId,
    setLayoutId,
    focusTabSlot,
    reorderTabSlots,
    closeTab,
    cancelTask,
    setNativeOverlayOpen,
  } = useWorkspaceStore(
    useShallow((s) => ({
      tabs: s.tabs,
      slotOrder: s.slotOrder,
      panelAssignments: s.panelAssignments,
      activePanelIndex: s.activePanelIndex,
      minimizedPanels: s.minimizedPanels,
      layoutId: s.layoutId,
      setLayoutId: s.setLayoutId,
      focusTabSlot: s.focusTabSlot,
      reorderTabSlots: s.reorderTabSlots,
      closeTab: s.closeTab,
      cancelTask: s.cancelTask,
      setNativeOverlayOpen: s.setNativeOverlayOpen,
    }))
  );

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const activeSlot = panelAssignments[activePanelIndex];

  useEffect(() => {
    setNativeOverlayOpen(layoutMenuOpen, "tabstrip");
    return () => {
      if (layoutMenuOpen) setNativeOverlayOpen(false, "tabstrip");
    };
  }, [layoutMenuOpen, setNativeOverlayOpen]);

  return (
    <div className="relative z-[35] flex items-center gap-2 px-3 py-2 border-b border-slate-200/80 dark:border-violet-500/20 bg-slate-100/80 dark:bg-[#080617]/85 backdrop-blur-md shrink-0">
      <div
        className="flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
        role="tablist"
        aria-label="Browser tab slots 1 through 8"
      >
        {slotOrder.map((slot, index) => {
          const tab = tabs.find((t) => t.slot === slot);
          if (!tab) return null;
          const isFocused = activeSlot === slot;
          const assignedPanel = panelAssignments.indexOf(slot);
          const isMinimized =
            assignedPanel !== -1 && minimizedPanels.includes(assignedPanel);

          return (
            <div
              key={slot}
              draggable
              onDragStart={(e) => {
                setDragIndex(index);
                e.dataTransfer.setData("application/x-octobrowse-slot", String(slot));
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== index) {
                  reorderTabSlots(dragIndex, index);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              onClick={() => focusTabSlot(slot, { openViewport: true })}
              role="tab"
              aria-selected={isFocused}
              aria-label={`Tab ${slot}: ${tab.title}${isMinimized ? " (Minimized)" : ""}`}
              className={`group flex items-center gap-2 min-w-[132px] max-w-[188px] px-3 py-1.5 rounded-full text-xs transition-all cursor-pointer select-none shrink-0 border ${
                isFocused
                  ? "yw-active-pill border-violet-300/60 text-white"
                  : "bg-white/90 dark:bg-[#0f0c24]/90 border-slate-200 dark:border-violet-500/25 text-slate-700 dark:text-slate-200 hover:border-violet-400/60"
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                  isFocused
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 dark:bg-violet-950/80 text-slate-600 dark:text-violet-200"
                }`}
              >
                {slot}
              </span>

              {tab.state === "loading" ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-sky-400" />
              ) : tab.state === "suspended" ? (
                <PauseCircle className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              ) : tab.state === "errored" ? (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
              ) : (
                <DomainIcon
                  url={tab.url}
                  domain={tab.domain}
                  state={tab.state}
                  className="w-3.5 h-3.5"
                />
              )}

              <span className="truncate font-medium flex-1">
                {tab.state === "empty" ? "New Tab" : tab.title}
              </span>

              {tab.aiActing ? (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    cancelTask();
                  }}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 text-[10px] font-medium shrink-0"
                  title="AI is acting — click to stop"
                >
                  <Bot className="w-3 h-3" />
                  <Square className="w-2.5 h-2.5 fill-current" />
                </button>
              ) : null}

              {tab.state !== "empty" && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void closeTab(slot as TabSlot);
                  }}
                  className={`p-0.5 rounded-full transition-colors shrink-0 ${
                    isFocused
                      ? "text-white/80 hover:bg-white/20 hover:text-white"
                      : "text-slate-400 hover:bg-slate-200 dark:hover:bg-violet-900/60 hover:text-slate-700 dark:hover:text-white"
                  }`}
                  aria-label={`Close tab ${slot}`}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Screen layout dropdown button (v) */}
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setLayoutMenuOpen((v) => !v)}
          className="w-8 h-8 rounded-full flex items-center justify-center border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#120e2a] text-slate-700 dark:text-violet-200 hover:border-violet-400 transition-colors"
          aria-label="Choose multi-screen layout"
          title={`Screen layout (${layoutId} screens)`}
        >
          <ChevronDown className="w-4 h-4" />
        </button>

        {layoutMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-transparent"
              onClick={() => setLayoutMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              className="absolute right-0 top-10 z-50 w-44 rounded-xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b22] p-2 shadow-2xl space-y-1.5"
              role="menu"
            >
              <div className="px-2 py-1 text-[11px] font-medium text-slate-500 dark:text-violet-300/80">
                Workspace Screens
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(["1", "2", "3", "4", "6", "8"] as LayoutId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setLayoutId(id);
                      setLayoutMenuOpen(false);
                    }}
                    className={`py-1.5 rounded-lg text-xs font-mono font-medium transition-colors ${
                      layoutId === id
                        ? "bg-violet-600 text-white"
                        : "bg-slate-100 dark:bg-violet-950/50 text-slate-700 dark:text-slate-200 hover:bg-violet-500/20"
                    }`}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
