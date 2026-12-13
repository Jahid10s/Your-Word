import React, { useState } from "react";
import {
  AlertTriangle,
  Bot,
  Loader2,
  PauseCircle,
  Square,
  X,
} from "lucide-react";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import type { TabSlot } from "../protocol";

export const TabStrip: React.FC = () => {
  const {
    tabs,
    slotOrder,
    panelAssignments,
    activePanelIndex,
    focusTabSlot,
    reorderTabSlots,
    closeTab,
    cancelTask,
  } = useWorkspaceStore();

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const activeSlot = panelAssignments[activePanelIndex];

  return (
    <div
      className="flex items-center gap-1.5 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/80 overflow-x-auto"
      role="tablist"
      aria-label="Browser tab slots 1 through 8"
    >
      {slotOrder.map((slot, index) => {
        const tab = tabs.find((t) => t.slot === slot);
        if (!tab) return null;
        const isFocused = activeSlot === slot;

        return (
          <div
            key={slot}
            draggable
            onDragStart={(e) => {
              setDragIndex(index);
              e.dataTransfer.setData("application/x-octobrowse-slot", String(slot));
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== index) {
                reorderTabSlots(dragIndex, index);
              }
              setDragIndex(null);
            }}
            onDragEnd={() => setDragIndex(null)}
            className={`group flex items-center gap-2 min-w-[140px] max-w-[205px] px-2.5 py-1.5 rounded-md border text-xs transition-colors cursor-pointer select-none shrink-0 ${
              isFocused
                ? "bg-white dark:bg-slate-800 border-sky-500/70 text-slate-900 dark:text-slate-100 shadow-xs"
                : "bg-slate-50/70 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800/70"
            }`}
            onClick={() => focusTabSlot(slot)}
            role="tab"
            aria-selected={isFocused}
            aria-label={`Tab ${slot}: ${tab.title}`}
          >
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
              {slot}
            </span>

            {tab.state === "loading" && (
              <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin shrink-0" aria-label="Loading" />
            )}
            {tab.state === "suspended" && (
              <PauseCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-label="Suspended" />
            )}
            {tab.state === "errored" && (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-label="Error" />
            )}

            <span className="truncate font-medium flex-1">
              {tab.state === "empty" ? `Empty ${slot}` : tab.title}
            </span>

            {tab.aiActing ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cancelTask();
                }}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-500/25 shrink-0 whitespace-nowrap"
                title="AI is acting on this tab — click to stop"
              >
                <Bot className="w-3 h-3" />
                <Square className="w-2.5 h-2.5 fill-current" />
              </button>
            ) : tab.aiAccessEnabled ? (
              <span
                className="text-[10px] font-mono text-sky-600 dark:text-sky-400 shrink-0"
                title="AI access permitted for this tab"
              >
                AI
              </span>
            ) : null}

            {tab.state !== "empty" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void closeTab(slot as TabSlot);
                }}
                className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 transition-opacity shrink-0"
                aria-label={`Close tab ${slot}`}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
};
