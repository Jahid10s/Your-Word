import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  PauseCircle,
  RotateCw,
  ShieldAlert,
  Square,
  X,
} from "lucide-react";
import {
  TAB_SLOTS,
  computeLayoutRects,
  type LayoutId,
  type TabSlot,
} from "../protocol";
import { MOCK_PAGES, useWorkspaceStore } from "../store/useWorkspaceStore";

const LAYOUT_OPTIONS: Array<{ id: LayoutId; label: string }> = [
  { id: "1", label: "1" },
  { id: "2", label: "2" },
  { id: "3", label: "3" },
  { id: "4", label: "4" },
  { id: "6", label: "6" },
  { id: "8", label: "8" },
];

export const WorkspaceGrid: React.FC = () => {
  const {
    isElectron,
    tabs,
    layoutId,
    layoutRatios,
    panelAssignments,
    activePanelIndex,
    maximizedPanelIndex,
    minimizedPanels,
    focusAddressTrigger,
    mockInputs,
    setLayoutId,
    updateLayoutRatio,
    assignTabToPanel,
    setActivePanel,
    toggleMaximizePanel,
    minimizePanel,
    restoreMinimizedPanel,
    navigateTab,
    goBackTab,
    goForwardTab,
    reloadOrStopTab,
    homeTab,
    suspendTab,
    closeTab,
    setTabAiAccess,
    setMockInputValue,
    cancelTask,
    workerState,
    setActiveSection,
  } = useWorkspaceStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const addressRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [addressDrafts, setAddressDrafts] = useState<Record<number, string>>({});

  useEffect(() => {
    if (focusAddressTrigger > 0) {
      const input = addressRefs.current[activePanelIndex];
      input?.focus();
      input?.select();
    }
  }, [focusAddressTrigger, activePanelIndex]);

  // Sync panel bounds to Electron main process WebContentsView instances
  useEffect(() => {
    if (!isElectron || !window.octobrowse) return;
    const syncBounds = () => {
      const bounds: Array<{
        tabSlot: TabSlot;
        x: number;
        y: number;
        width: number;
        height: number;
      }> = [];
      const visiblePanelCount = Number(layoutId);
      for (let idx = 0; idx < visiblePanelCount; idx++) {
        if (minimizedPanels.includes(idx)) continue;
        if (maximizedPanelIndex !== null && maximizedPanelIndex !== idx) continue;
        const el = viewportRefs.current[idx];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        bounds.push({
          tabSlot: panelAssignments[idx],
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        });
      }
      void window.octobrowse?.setLayoutBounds(bounds);
    };

    syncBounds();
    const ro = new ResizeObserver(syncBounds);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener("resize", syncBounds);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncBounds);
    };
  }, [
    isElectron,
    layoutId,
    layoutRatios,
    panelAssignments,
    maximizedPanelIndex,
    minimizedPanels,
  ]);

  const ratios = layoutRatios[layoutId];
  const rects = computeLayoutRects(layoutId, ratios);

  const startDragColDivider = (colBoundaryIdx: number, e: React.PointerEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const totalWidth = container.clientWidth;
    const startX = e.clientX;
    const initialCols = [...ratios.cols];

    const onMove = (ev: PointerEvent) => {
      const dx = (ev.clientX - startX) / Math.max(200, totalWidth);
      const nextCols = [...initialCols];
      const combined = initialCols[colBoundaryIdx] + initialCols[colBoundaryIdx + 1];
      const nextLeft = Math.max(0.18, Math.min(combined - 0.18, initialCols[colBoundaryIdx] + dx));
      nextCols[colBoundaryIdx] = nextLeft;
      nextCols[colBoundaryIdx + 1] = combined - nextLeft;
      updateLayoutRatio(layoutId, { cols: nextCols, rows: ratios.rows });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startDragRowDivider = (rowBoundaryIdx: number, e: React.PointerEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const totalHeight = container.clientHeight;
    const startY = e.clientY;
    const initialRows = [...ratios.rows];

    const onMove = (ev: PointerEvent) => {
      const dy = (ev.clientY - startY) / Math.max(200, totalHeight);
      const nextRows = [...initialRows];
      const combined = initialRows[rowBoundaryIdx] + initialRows[rowBoundaryIdx + 1];
      const nextTop = Math.max(0.2, Math.min(combined - 0.2, initialRows[rowBoundaryIdx] + dy));
      nextRows[rowBoundaryIdx] = nextTop;
      nextRows[rowBoundaryIdx + 1] = combined - nextTop;
      updateLayoutRatio(layoutId, { cols: ratios.cols, rows: nextRows });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  return (
    <div className="flex flex-col flex-1 min-w-0 min-h-0">
      {/* Workspace layout toolbar */}
      <div className="flex items-center justify-between gap-4 px-3 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Layout
          </span>
          <div
            className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            role="group"
            aria-label="Multi-screen layout selector"
          >
            {LAYOUT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLayoutId(opt.id)}
                className={`px-2.5 py-1 text-xs font-mono rounded transition-colors whitespace-nowrap shrink-0 ${
                  layoutId === opt.id
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400">
            · Drag dividers to resize · Drag tabs onto headers
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
          <span>
            {tabs.filter((t) => t.state === "loaded").length}/8 active ·{" "}
            {tabs.filter((t) => t.state === "suspended").length} suspended
          </span>
          <button
            type="button"
            onClick={() => setActiveSection("worker")}
            className={`px-2.5 py-1 rounded border font-sans font-medium transition-colors whitespace-nowrap ${
              workerState.status === "connected"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-sky-500"
            }`}
          >
            {workerState.status === "connected"
              ? `Worker Connected${typeof workerState.latencyMs === "number" ? ` · ${workerState.latencyMs}ms` : ""}`
              : "Connect Cloudflare Worker"}
          </button>
        </div>
      </div>

      {/* Panel grid container */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 bg-slate-200/70 dark:bg-slate-900/60 overflow-hidden"
      >
        {rects.map((rect) => {
          const panelIndex = rect.panelIndex;
          if (minimizedPanels.includes(panelIndex)) return null;
          if (maximizedPanelIndex !== null && maximizedPanelIndex !== panelIndex) {
            return null;
          }

          const slot = panelAssignments[panelIndex];
          const tab = tabs.find((t) => t.slot === slot)!;
          const isActivePanel = activePanelIndex === panelIndex;
          const mockPage = tab.url ? MOCK_PAGES[tab.url] : undefined;
          const draftUrl = addressDrafts[panelIndex] ?? tab.url;

          const style: React.CSSProperties =
            maximizedPanelIndex === panelIndex
              ? { left: "4px", top: "4px", width: "calc(100% - 8px)", height: "calc(100% - 8px)" }
              : {
                  left: `calc(${rect.x * 100}% + 3px)`,
                  top: `calc(${rect.y * 100}% + 3px)`,
                  width: `calc(${rect.w * 100}% - 6px)`,
                  height: `calc(${rect.h * 100}% - 6px)`,
                };

          return (
            <section
              key={panelIndex}
              style={style}
              onClick={() => setActivePanel(panelIndex)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = Number(
                  e.dataTransfer.getData("application/x-octobrowse-slot")
                );
                if (dropped >= 1 && dropped <= 8) {
                  assignTabToPanel(panelIndex, dropped as TabSlot);
                }
              }}
              className={`absolute flex flex-col rounded-lg border bg-white dark:bg-slate-950 overflow-hidden transition-shadow ${
                isActivePanel
                  ? "border-sky-500/80 ring-1 ring-sky-500/30"
                  : "border-slate-300 dark:border-slate-800"
              }`}
              aria-label={`Workspace panel ${panelIndex + 1}`}
            >
              {/* Panel Header */}
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    P{panelIndex + 1}
                  </span>
                  <select
                    value={slot}
                    onChange={(e) =>
                      assignTabToPanel(panelIndex, Number(e.target.value) as TabSlot)
                    }
                    className="text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-0.5 text-slate-800 dark:text-slate-100 max-w-[170px] truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    aria-label={`Assign tab to panel ${panelIndex + 1}`}
                  >
                    {TAB_SLOTS.map((s) => {
                      const t = tabs.find((x) => x.slot === s);
                      return (
                        <option key={s} value={s}>
                          Tab {s}: {t?.state === "empty" ? "Empty" : t?.domain || t?.title}
                        </option>
                      );
                    })}
                  </select>

                  <span className="hidden xl:inline text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                    {tab.partition}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void setTabAiAccess(slot, !tab.aiAccessEnabled);
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      tab.aiAccessEnabled
                        ? "bg-sky-500/10 border-sky-500/40 text-sky-700 dark:text-sky-300"
                        : "bg-transparent border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                    title="Toggle Allow AI access for this tab (off by default)"
                  >
                    <Bot className="w-3 h-3" />
                    <span>{tab.aiAccessEnabled ? "AI On" : "AI Off"}</span>
                  </button>

                  {tab.aiActing && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        cancelTask();
                      }}
                      className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[11px] font-medium whitespace-nowrap"
                    >
                      <Square className="w-2.5 h-2.5 fill-current" />
                      <span>Take over</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleMaximizePanel(panelIndex);
                    }}
                    className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                    aria-label={
                      maximizedPanelIndex === panelIndex
                        ? "Restore panel"
                        : "Maximize panel"
                    }
                  >
                    {maximizedPanelIndex === panelIndex ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      minimizePanel(panelIndex);
                    }}
                    className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
                    aria-label={`Minimize panel ${panelIndex + 1}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Navigation & Address Bar */}
              <div className="flex items-center gap-1 px-2 py-1 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => void goBackTab(slot)}
                  disabled={!tab.canGoBack}
                  className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                  aria-label="Back"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void goForwardTab(slot)}
                  disabled={!tab.canGoForward}
                  className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                  aria-label="Forward"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void reloadOrStopTab(slot)}
                  className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Reload or Stop"
                >
                  <RotateCw
                    className={`w-3.5 h-3.5 ${tab.state === "loading" ? "animate-spin text-sky-500" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => void homeTab(slot)}
                  className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Home"
                >
                  <Home className="w-3.5 h-3.5" />
                </button>

                <form
                  className="flex-1 min-w-0"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void navigateTab(slot, draftUrl);
                    setAddressDrafts((prev) => {
                      const copy = { ...prev };
                      delete copy[panelIndex];
                      return copy;
                    });
                  }}
                >
                  <input
                    ref={(el) => {
                      addressRefs.current[panelIndex] = el;
                    }}
                    type="text"
                    value={draftUrl}
                    onChange={(e) =>
                      setAddressDrafts((prev) => ({
                        ...prev,
                        [panelIndex]: e.target.value,
                      }))
                    }
                    placeholder="Enter URL or search query (Ctrl+L)..."
                    className="w-full px-2.5 py-1 text-xs font-mono rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                    aria-label={`Address bar for panel ${panelIndex + 1}`}
                  />
                </form>

                {tab.state === "loaded" && (
                  <button
                    type="button"
                    onClick={() => void suspendTab(slot)}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Suspend tab to save RAM"
                    aria-label="Suspend tab"
                  >
                    <PauseCircle className="w-3.5 h-3.5" />
                  </button>
                )}

                {tab.state !== "empty" && (
                  <button
                    type="button"
                    onClick={() => void closeTab(slot)}
                    className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Close tab"
                    aria-label="Close tab"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Viewport Body */}
              <div
                ref={(el) => {
                  viewportRefs.current[panelIndex] = el;
                }}
                className="flex-1 min-h-0 overflow-auto bg-white dark:bg-slate-950"
              >
                {isElectron ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-400">
                    {tab.state === "empty"
                      ? `Tab ${slot} (${tab.partition}) is empty. Enter a URL above.`
                      : tab.state === "suspended"
                        ? `Tab ${slot} is suspended. Click Reload to restore.`
                        : null}
                  </div>
                ) : (
                  <SimulatedChromiumViewport
                    tab={tab}
                    mockPage={mockPage}
                    mockInputs={mockInputs}
                    onMockInput={(ref, val) => setMockInputValue(tab.slot, ref, val)}
                    onLoadPreset={(presetUrl) => void navigateTab(tab.slot, presetUrl)}
                    onResume={() => void reloadOrStopTab(tab.slot)}
                  />
                )}
              </div>
            </section>
          );
        })}

        {/* Draggable column dividers (visible when not maximized) */}
        {maximizedPanelIndex === null &&
          ratios.cols.slice(0, -1).map((_, idx) => {
            const leftPct =
              ratios.cols.slice(0, idx + 1).reduce((a, b) => a + b, 0) * 100;
            return (
              <div
                key={`col-div-${idx}`}
                onPointerDown={(e) => startDragColDivider(idx, e)}
                style={{ left: `calc(${leftPct}% - 3px)` }}
                className="absolute top-0 bottom-0 w-1.5 cursor-col-resize z-10 hover:bg-sky-500/40 transition-colors"
                title="Drag to resize columns"
                role="separator"
                aria-orientation="vertical"
              />
            );
          })}

        {/* Draggable row divider */}
        {maximizedPanelIndex === null &&
          ratios.rows.length > 1 &&
          ratios.rows.slice(0, -1).map((_, idx) => {
            const topPct =
              ratios.rows.slice(0, idx + 1).reduce((a, b) => a + b, 0) * 100;
            const leftPct = layoutId === "3" ? ratios.cols[0] * 100 : 0;
            return (
              <div
                key={`row-div-${idx}`}
                onPointerDown={(e) => startDragRowDivider(idx, e)}
                style={{
                  top: `calc(${topPct}% - 3px)`,
                  left: `${leftPct}%`,
                  right: 0,
                }}
                className="absolute h-1.5 cursor-row-resize z-10 hover:bg-sky-500/40 transition-colors"
                title="Drag to resize rows"
                role="separator"
                aria-orientation="horizontal"
              />
            );
          })}
      </div>

      {/* Minimized panel dock strip */}
      {minimizedPanels.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-1.5 border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Minimized Panels:
          </span>
          {minimizedPanels.map((pIdx) => {
            const slot = panelAssignments[pIdx];
            const tab = tabs.find((t) => t.slot === slot);
            return (
              <button
                key={pIdx}
                type="button"
                onClick={() => restoreMinimizedPanel(pIdx)}
                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200 hover:border-sky-500"
              >
                Restore P{pIdx + 1} (Tab {slot}: {tab?.domain || "Empty"})
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface SimulatedViewportProps {
  tab: ReturnType<typeof useWorkspaceStore.getState>["tabs"][number];
  mockPage?: (typeof MOCK_PAGES)[string];
  mockInputs: Record<string, string>;
  onMockInput: (ref: string, val: string) => void;
  onLoadPreset: (url: string) => void;
  onResume: () => void;
}

const SimulatedChromiumViewport: React.FC<SimulatedViewportProps> = ({
  tab,
  mockPage,
  mockInputs,
  onMockInput,
  onLoadPreset,
  onResume,
}) => {
  if (tab.state === "empty") {
    return (
      <div className="p-4 h-full flex flex-col justify-center items-start max-w-md mx-auto space-y-3">
        <p className="text-xs font-mono text-slate-400">
          [Mock Viewport · {tab.partition} · No iframe]
        </p>
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          Empty Tab Slot {tab.slot}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Enter any URL or search term above, or load a simulation fixture:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(MOCK_PAGES).map((url) => (
            <button
              key={url}
              type="button"
              onClick={() => onLoadPreset(url)}
              className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-sky-500"
            >
              {new URL(url).hostname}
              {new URL(url).pathname}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (tab.state === "suspended") {
    return (
      <div className="p-5 h-full flex flex-col items-center justify-center text-center space-y-2">
        <PauseCircle className="w-6 h-6 text-amber-500" />
        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
          Tab {tab.slot} Suspended
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
          Memory released for {tab.url}. Partition cookies ({tab.partition}) remain persisted.
        </p>
        <button
          type="button"
          onClick={onResume}
          className="px-3 py-1.5 text-xs font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
        >
          Resume Tab
        </button>
      </div>
    );
  }

  if (tab.state === "errored" || mockPage?.blockedReason) {
    return (
      <div className="p-5 h-full flex flex-col justify-center max-w-md mx-auto space-y-2.5">
        <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h4 className="text-sm font-semibold">
            {mockPage?.heading || "Page Refused to Load"}
          </h4>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {tab.errorMessage || mockPage?.blockedReason}
        </p>
        <p className="text-[11px] font-mono text-slate-400">
          URL: {tab.url} · No header stripping or UA spoofing applied
        </p>
      </div>
    );
  }

  if (!mockPage) {
    return (
      <div className="p-4 space-y-2.5">
        <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-b border-slate-100 dark:border-slate-900 pb-1.5">
          <span>[Mock Viewport · No iframe]</span>
          <span>{tab.domain}</span>
        </div>
        <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
          {tab.title}
        </h4>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          In the Electron desktop app, <span className="font-mono">{tab.url}</span>{" "}
          renders inside a real Chromium <span className="font-mono">WebContentsView</span>{" "}
          bound to session partition <span className="font-mono">{tab.partition}</span>.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-b border-slate-100 dark:border-slate-900 pb-1.5">
        <span>[Mock Page · {tab.domain}]</span>
        <span>Snapshot Ready</span>
      </div>

      {mockPage.notice && (
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{mockPage.notice}</span>
        </div>
      )}

      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
        {mockPage.heading}
      </h4>

      {mockPage.bodyParagraphs.map((p, i) => (
        <p key={i} className="text-slate-600 dark:text-slate-300 leading-relaxed">
          {p}
        </p>
      ))}

      {mockPage.tableHeaders && mockPage.tableRows && (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300">
              <tr>
                {mockPage.tableHeaders.map((h) => (
                  <th key={h} className="px-2.5 py-1.5 font-medium border-b border-slate-200 dark:border-slate-800">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {mockPage.tableRows.map((row, rIdx) => (
                <tr key={rIdx} className="border-b last:border-b-0 border-slate-100 dark:border-slate-900">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 dark:text-slate-300">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mockPage.elements.some((e) => e.tag === "input" || e.tag === "textarea" || e.tag === "button") && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-900 space-y-2">
          <p className="text-[11px] font-mono text-slate-400">
            Interactive Snapshot Elements
          </p>
          {mockPage.elements
            .filter((e) => e.interactive && e.tag !== "a")
            .map((el) => {
              if (el.tag === "input" || el.tag === "textarea") {
                const val = mockInputs[`${tab.slot}:${el.ref}`] ?? el.value ?? "";
                return (
                  <div key={el.ref} className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400 w-7 shrink-0">
                      {el.ref}
                    </span>
                    {el.sensitiveRedacted ? (
                      <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 flex-1">
                        <Lock className="w-3 h-3" />
                        <span>{el.name} — Never read or filled by AI</span>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => onMockInput(el.ref, e.target.value)}
                        placeholder={el.placeholder || el.name}
                        className="flex-1 px-2 py-1 rounded bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    )}
                  </div>
                );
              }
              if (el.tag === "button") {
                return (
                  <div key={el.ref} className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-slate-400 w-7 shrink-0">
                      {el.ref}
                    </span>
                    <button
                      type="button"
                      className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-medium"
                    >
                      {el.name}
                    </button>
                  </div>
                );
              }
              return null;
            })}
        </div>
      )}
    </div>
  );
};
