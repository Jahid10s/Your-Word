import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Copy,
  ExternalLink,
  Globe,
  Home,
  Loader2,
  Lock,
  Maximize2,
  Mic,
  Minimize2,
  Minus,
  PauseCircle,
  Plus,
  RotateCw,
  Search,
  Settings,
  ShieldAlert,
  Square,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import {
  TAB_SLOTS,
  computeLayoutRects,
  type LayoutId,
  type TabSlot,
  type TabSummary,
} from "../protocol";
import {
  MOCK_PAGES,
  useWorkspaceStore,
  type LiveFetchedPage,
} from "../store/useWorkspaceStore";
import { DomainIcon, YourWordLogo } from "./BrandVisuals";
import {
  ImeSafeInput,
  StoreBoundTabInput,
  StoreBoundTabTextarea,
  type TextDirection,
} from "./ImeSafeInput";

const LIVE_INTERNET_PRESETS: Array<{ label: string; url: string }> = [
  { label: "Google", url: "https://www.google.com" },
  { label: "YouTube", url: "https://www.youtube.com" },
  { label: "GitHub", url: "https://github.com" },
  { label: "Wikipedia", url: "https://en.wikipedia.org/wiki/Main_Page" },
  { label: "Hacker News", url: "https://news.ycombinator.com" },
  { label: "MDN Web Docs", url: "https://developer.mozilla.org/en-US/" },
];

const EMPTY_PROMPTS: Array<{ id: string; text: string; createdAt: string }> = [];

interface StoreBoundSelectProps {
  slot: TabSlot;
  elementRef: string;
  options: string[];
  fallbackValue: string;
  ariaLabel?: string;
  className?: string;
}

const StoreBoundTabSelect: React.FC<StoreBoundSelectProps> = React.memo(
  ({ slot, elementRef, options, fallbackValue, ariaLabel, className }) => {
    const val =
      useWorkspaceStore((s) => s.mockInputs[`${slot}:${elementRef}`]) ?? fallbackValue;
    return (
      <select
        value={val}
        onChange={(e) =>
          useWorkspaceStore.getState().selectPageOption(slot, elementRef, e.target.value)
        }
        aria-label={ariaLabel}
        className={className}
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  }
);

const HomePromptComposer: React.FC<{
  slot: TabSlot;
  clickNotice?: string;
}> = React.memo(({ slot, clickNotice }) => {
  const homeSubmittedPrompts = useWorkspaceStore((s) => s.homeSubmittedPrompts);
  return (
    <div className="rounded-2xl border border-violet-400/30 bg-[#0c091e]/85 p-3 space-y-2 text-xs">
      <div className="flex items-center justify-between text-[11px] text-violet-200/90">
        <span className="font-semibold">Workspace Prompt Composer</span>
        <span className="text-slate-400">Draft Input</span>
      </div>
      <StoreBoundTabTextarea
        slot={slot}
        elementRef="e1"
        rows={3}
        dir="auto"
        placeholder="Draft or paste prompt text here..."
        ariaLabel="Prompt Composer"
        className="w-full px-3 py-2 rounded-xl bg-[#130e2b] border border-violet-500/30 text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-violet-400"
      />
      <div className="flex items-center justify-between gap-2">
        {clickNotice ? (
          <span className="text-[11px] text-emerald-300 truncate">{clickNotice}</span>
        ) : (
          <span className="text-[11px] text-slate-400">
            Input preserved across tab switches
          </span>
        )}
        <button
          type="button"
          onClick={() => void useWorkspaceStore.getState().clickPageElement(slot, "e2")}
          className="px-3 py-1 rounded-full bg-violet-600 text-white font-medium hover:bg-violet-500 shrink-0"
        >
          Submit Prompt
        </button>
      </div>
      {homeSubmittedPrompts.length > 0 && (
        <div className="pt-2 border-t border-violet-500/20 space-y-1">
          <div className="text-[11px] text-slate-400">
            Submitted Prompts ({homeSubmittedPrompts.length})
          </div>
          {homeSubmittedPrompts.slice(0, 3).map((item) => (
            <div
              key={item.id}
              className="px-2.5 py-1 rounded-lg bg-[#161133] border border-violet-500/20 text-slate-200 truncate"
            >
              {item.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

export const WorkspaceGrid: React.FC = () => {
  const {
    isElectron,
    isAndroidWebView,
    tabs,
    layoutId,
    layoutRatios,
    panelAssignments,
    activePanelIndex,
    maximizedPanelIndex,
    minimizedPanels,
    bookmarks,
    focusAddressTrigger,
    scrollSyncVersion,
    setLayoutId,
    updateLayoutRatio,
    assignTabToPanel,
    setActivePanel,
    toggleMaximizePanel,
    minimizePanel,
    restoreMinimizedPanel,
    restoreAllMinimizedPanels,
    navigateTab,
    closeAllTabs,
    duplicateTab,
    toggleBookmark,
    setActiveSection,
    setNativeOverlayOpen,
  } = useWorkspaceStore(
    useShallow((s) => ({
      isElectron: s.isElectron,
      isAndroidWebView: s.isAndroidWebView,
      tabs: s.tabs,
      layoutId: s.layoutId,
      layoutRatios: s.layoutRatios,
      panelAssignments: s.panelAssignments,
      activePanelIndex: s.activePanelIndex,
      maximizedPanelIndex: s.maximizedPanelIndex,
      minimizedPanels: s.minimizedPanels,
      bookmarks: s.bookmarks,
      focusAddressTrigger: s.focusAddressTrigger,
      scrollSyncVersion: s.scrollSyncVersion,
      setLayoutId: s.setLayoutId,
      updateLayoutRatio: s.updateLayoutRatio,
      assignTabToPanel: s.assignTabToPanel,
      setActivePanel: s.setActivePanel,
      toggleMaximizePanel: s.toggleMaximizePanel,
      minimizePanel: s.minimizePanel,
      restoreMinimizedPanel: s.restoreMinimizedPanel,
      restoreAllMinimizedPanels: s.restoreAllMinimizedPanels,
      navigateTab: s.navigateTab,
      closeAllTabs: s.closeAllTabs,
      duplicateTab: s.duplicateTab,
      toggleBookmark: s.toggleBookmark,
      setActiveSection: s.setActiveSection,
      setNativeOverlayOpen: s.setNativeOverlayOpen,
    }))
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const viewportRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const addressRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [openDrawer, setOpenDrawer] = useState<"bookmarks" | "tabSettings" | null>(null);

  useEffect(() => {
    setNativeOverlayOpen(openDrawer !== null, "drawer");
    return () => {
      if (openDrawer !== null) setNativeOverlayOpen(false, "drawer");
    };
  }, [openDrawer, setNativeOverlayOpen]);

  const addressRefSetters = useMemo(
    () =>
      Array.from({ length: 8 }, (_, idx) => (el: HTMLInputElement | null) => {
        addressRefs.current[idx] = el;
      }),
    []
  );

  const viewportRefSetters = useMemo(
    () =>
      Array.from({ length: 8 }, (_, idx) => (el: HTMLDivElement | null) => {
        viewportRefs.current[idx] = el;
      }),
    []
  );

  useEffect(() => {
    if (focusAddressTrigger > 0) {
      const input = addressRefs.current[activePanelIndex];
      input?.focus();
      input?.select();
    }
  }, [focusAddressTrigger, activePanelIndex]);

  useEffect(() => {
    const savedOffsets = useWorkspaceStore.getState().tabScrollOffsets;
    for (let idx = 0; idx < 8; idx++) {
      const el = viewportRefs.current[idx];
      const slot = panelAssignments[idx];
      if (!el || !slot) continue;
      const savedOffset = savedOffsets[slot] ?? 0;
      if (Math.abs(el.scrollTop - savedOffset) > 4) {
        el.scrollTop = savedOffset;
      }
    }
  }, [
    layoutId,
    panelAssignments,
    maximizedPanelIndex,
    minimizedPanels,
    activePanelIndex,
    scrollSyncVersion,
  ]);

  // Safety guard: whenever any non-compact HTTP(S) tab is visible in the main viewport without live content, fetch it immediately (web browser mode only).
  useEffect(() => {
    if (isElectron || isAndroidWebView) return;
    const isGridOverview = layoutId === "8" && maximizedPanelIndex === null;
    if (isGridOverview) return;
    const { livePages } = useWorkspaceStore.getState();
    const visiblePanelIndices =
      maximizedPanelIndex !== null
        ? [maximizedPanelIndex]
        : Array.from({ length: Number(layoutId) }, (_, i) => i).filter(
            (i) => !minimizedPanels.includes(i)
          );
    for (const pIdx of visiblePanelIndices) {
      const slot = panelAssignments[pIdx];
      const tab = tabs.find((t) => t.slot === slot);
      if (
        tab &&
        tab.url.startsWith("http") &&
        !MOCK_PAGES[tab.url] &&
        !livePages[slot] &&
        tab.state !== "loading" &&
        tab.state !== "suspended" &&
        tab.state !== "errored"
      ) {
        void navigateTab(slot, tab.url, "history", false);
      }
    }
  }, [
    isElectron,
    isAndroidWebView,
    layoutId,
    maximizedPanelIndex,
    minimizedPanels,
    panelAssignments,
    tabs,
    navigateTab,
  ]);

  // Sync panel bounds to Electron WebContentsView or native Android WebView instances when embedded natively
  useEffect(() => {
    if (!isElectron && !isAndroidWebView) return;
    const syncBounds = () => {
      const visiblePanelCount = Number(layoutId);
      const desktopBounds: Array<{
        tabSlot: TabSlot;
        x: number;
        y: number;
        width: number;
        height: number;
      }> = [];
      const androidBounds: Array<{
        tabSlot: TabSlot;
        x: number;
        y: number;
        width: number;
        height: number;
        visible: boolean;
      }> = [];

      for (let idx = 0; idx < 8; idx++) {
        const slot = panelAssignments[idx];
        const tab = tabs.find((t) => t.slot === slot);
        const isNativeWebPage = Boolean(
          tab?.url &&
            (tab.url.startsWith("http://") || tab.url.startsWith("https://")) &&
            !MOCK_PAGES[tab.url] &&
            tab.state !== "empty" &&
            tab.state !== "suspended" &&
            tab.state !== "errored"
        );
        const isVisible =
          idx < visiblePanelCount &&
          !minimizedPanels.includes(idx) &&
          (maximizedPanelIndex === null || maximizedPanelIndex === idx) &&
          !(layoutId === "8" && maximizedPanelIndex === null);
        const el = viewportRefs.current[idx];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (isVisible) {
          desktopBounds.push({
            tabSlot: slot,
            x: rect.left,
            y: rect.top,
            width: rect.width,
            height: rect.height,
          });
        }
        androidBounds.push({
          tabSlot: slot,
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.max(0, Math.round(rect.width)),
          height: Math.max(0, Math.round(rect.height)),
          visible: isVisible && isNativeWebPage && openDrawer === null,
        });
      }

      if (isElectron && window.octobrowse) {
        void window.octobrowse.setLayoutBounds(desktopBounds);
      }
      if (isAndroidWebView && window.yourwordAndroid?.setTabBounds) {
        window.yourwordAndroid.setTabBounds(androidBounds);
      }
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
    isAndroidWebView,
    layoutId,
    layoutRatios,
    panelAssignments,
    maximizedPanelIndex,
    minimizedPanels,
    tabs,
    openDrawer,
  ]);

  const activeSlot = panelAssignments[activePanelIndex];
  const activeTab = tabs.find((t) => t.slot === activeSlot);
  const isTwoByFourGrid = layoutId === "8" && maximizedPanelIndex === null;

  const ratios = layoutRatios[layoutId];
  const rects = computeLayoutRects(layoutId, ratios);
  const rectByPanel = useMemo(() => {
    const map = new Map<number, (typeof rects)[number]>();
    for (const r of rects) map.set(r.panelIndex, r);
    return map;
  }, [rects]);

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
      const nextLeft = Math.max(
        0.18,
        Math.min(combined - 0.18, initialCols[colBoundaryIdx] + dx)
      );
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
      const nextTop = Math.max(
        0.2,
        Math.min(combined - 0.2, initialRows[rowBoundaryIdx] + dy)
      );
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

  const allRectPanelsMinimized =
    !isTwoByFourGrid &&
    maximizedPanelIndex === null &&
    rects.every((r) => minimizedPanels.includes(r.panelIndex));

  return (
    <div className="relative z-10 flex flex-col flex-1 min-w-0 min-h-0">
      {/* Unified Persistent 8-Panel Container: switching between 8-tab overview, split view, maximized tab, and minimized never unmounts active tab sessions or live iframes */}
      <div
        ref={containerRef}
        className={
          isTwoByFourGrid
            ? "flex-1 min-h-0 overflow-y-auto yw-scroll-surface px-3 py-2.5"
            : "relative flex-1 min-h-0 bg-slate-100/80 dark:bg-[#05040c] overflow-hidden"
        }
      >
        <div
          className={
            isTwoByFourGrid
              ? "grid grid-cols-1 md:grid-cols-2 gap-2.5 min-h-full auto-rows-[minmax(134px,1fr)]"
              : "contents"
          }
        >
          {Array.from({ length: 8 }, (_, panelIndex) => {
            const slot = panelAssignments[panelIndex];
            const rect = rectByPanel.get(panelIndex);
            const isMin = minimizedPanels.includes(panelIndex);
            const isHiddenByLayout = !isTwoByFourGrid && !rect;
            const isHiddenByMax =
              !isTwoByFourGrid &&
              maximizedPanelIndex !== null &&
              maximizedPanelIndex !== panelIndex;
            const isHiddenInDom = isHiddenByLayout || (!isTwoByFourGrid && (isMin || isHiddenByMax));

            const style: React.CSSProperties | undefined = isTwoByFourGrid
              ? undefined
              : maximizedPanelIndex === panelIndex
                ? {
                    left: "6px",
                    top: "6px",
                    width: "calc(100% - 12px)",
                    height: "calc(100% - 12px)",
                  }
                : rect
                  ? {
                      left: `calc(${rect.x * 100}% + 4px)`,
                      top: `calc(${rect.y * 100}% + 4px)`,
                      width: `calc(${rect.w * 100}% - 8px)`,
                      height: `calc(${rect.h * 100}% - 8px)`,
                    }
                  : undefined;

            return (
              <PanelCard
                key={`panel-${panelIndex}`}
                panelIndex={panelIndex}
                slot={slot}
                style={style}
                isCompactGrid={isTwoByFourGrid}
                isHiddenInDom={isHiddenInDom}
                isActivePanel={activePanelIndex === panelIndex}
                isMaximized={maximizedPanelIndex === panelIndex}
                isMinimized={isMin}
                isElectron={isElectron}
                isAndroidWebView={isAndroidWebView}
                allTabs={tabs}
                addressInputRefSetter={addressRefSetters[panelIndex]}
                viewportRefSetter={viewportRefSetters[panelIndex]}
                onAssignTab={assignTabToPanel}
                onSetActivePanel={setActivePanel}
                onToggleMaximize={toggleMaximizePanel}
                onMinimize={minimizePanel}
                onRestoreMinimized={restoreMinimizedPanel}
              />
            );
          })}
        </div>

        {!isTwoByFourGrid && allRectPanelsMinimized && (
          <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-slate-100/90 dark:bg-[#080617]/95">
            <div className="max-w-md w-full rounded-2xl border border-violet-500/35 bg-white dark:bg-[#0e0b23] p-5 text-center space-y-3 shadow-2xl">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                All active tabs are minimized
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-300">
                Your page sessions, inputs, and scroll positions are preserved. Restore any tab
                below to resume browsing.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {rects.map((r) => {
                  const s = panelAssignments[r.panelIndex];
                  const t = tabs.find((x) => x.slot === s);
                  return (
                    <button
                      key={r.panelIndex}
                      type="button"
                      onClick={() => restoreMinimizedPanel(r.panelIndex)}
                      className="px-3 py-1.5 rounded-full border border-violet-500/40 bg-violet-600/15 text-xs font-medium text-violet-700 dark:text-violet-200 hover:bg-violet-600 hover:text-white transition-colors"
                    >
                      Restore Tab {s} ({t?.title || "New Tab"})
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={restoreAllMinimizedPanels}
                className="px-4 py-1.5 rounded-full bg-violet-600 text-white text-xs font-semibold hover:bg-violet-500"
              >
                Restore All Tabs
              </button>
            </div>
          </div>
        )}

        {!isTwoByFourGrid &&
          maximizedPanelIndex === null &&
          !allRectPanelsMinimized &&
          ratios.cols.slice(0, -1).map((_, idx) => {
            const leftPct = ratios.cols.slice(0, idx + 1).reduce((a, b) => a + b, 0) * 100;
            return (
              <div
                key={`col-div-${idx}`}
                onPointerDown={(e) => startDragColDivider(idx, e)}
                style={{ left: `calc(${leftPct}% - 3px)` }}
                className="absolute top-0 bottom-0 w-1.5 cursor-col-resize z-10 hover:bg-violet-500/40 transition-colors"
                title="Drag to resize columns"
                role="separator"
                aria-orientation="vertical"
              />
            );
          })}

        {!isTwoByFourGrid &&
          maximizedPanelIndex === null &&
          !allRectPanelsMinimized &&
          ratios.rows.length > 1 &&
          ratios.rows.slice(0, -1).map((_, idx) => {
            const topPct = ratios.rows.slice(0, idx + 1).reduce((a, b) => a + b, 0) * 100;
            const leftPct = layoutId === "3" ? ratios.cols[0] * 100 : 0;
            return (
              <div
                key={`row-div-${idx}`}
                onPointerDown={(e) => startDragRowDivider(idx, e)}
                style={{ top: `calc(${topPct}% - 3px)`, left: `${leftPct}%`, right: 0 }}
                className="absolute h-1.5 cursor-row-resize z-10 hover:bg-violet-500/40 transition-colors"
                title="Drag to resize rows"
                role="separator"
                aria-orientation="horizontal"
              />
            );
          })}
      </div>

      {/* Minimized panel restore bar */}
      {minimizedPanels.length > 0 && (
        <div className="flex items-center gap-2 px-3 py-1.5 overflow-x-auto no-scrollbar border-t border-slate-200 dark:border-violet-500/20 bg-slate-100 dark:bg-[#0b081b]">
          <span className="text-[11px] font-medium text-slate-500 dark:text-violet-300 shrink-0">
            Minimized:
          </span>
          {minimizedPanels.map((pIdx) => {
            const slot = panelAssignments[pIdx];
            const tab = tabs.find((t) => t.slot === slot);
            return (
              <button
                key={pIdx}
                type="button"
                onClick={() => restoreMinimizedPanel(pIdx)}
                className="px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-violet-500/30 bg-white dark:bg-[#130e2c] text-xs text-slate-700 dark:text-slate-200 hover:border-violet-400 shrink-0"
              >
                Restore Tab {slot} ({tab?.title || "New Tab"})
              </button>
            );
          })}
        </div>
      )}

      {/* Quick Action Bar matching mockup: Close All | Duplicate Tab | Bookmarks | Tab Settings */}
      <div className="relative z-20 px-3 pb-2 shrink-0">
        {openDrawer === "bookmarks" && (
          <div className="mb-2 max-h-56 overflow-y-auto yw-scroll-surface rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b23]/95 p-3 shadow-2xl space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-900 dark:text-white">Saved Bookmarks</span>
              <div className="flex items-center gap-2">
                {activeTab?.url && activeTab.url !== "yourword://home" && (
                  <button
                    type="button"
                    onClick={() => toggleBookmark(activeTab.url, activeTab.title)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-violet-600 text-white text-[11px] font-medium hover:bg-violet-500"
                  >
                    <Star className="w-3 h-3" />
                    <span>
                      {bookmarks.some((b) => b.url === activeTab.url)
                        ? "Remove Current"
                        : `Bookmark Tab ${activeTab.slot}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpenDrawer(null)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white"
                  aria-label="Close bookmarks"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {bookmarks.map((bm) => (
                <button
                  key={bm.url}
                  type="button"
                  onClick={() => {
                    void navigateTab(activeSlot, bm.url);
                    setOpenDrawer(null);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-violet-500/25 bg-slate-50 dark:bg-[#151031] text-xs text-slate-800 dark:text-slate-200 hover:border-violet-400"
                >
                  <DomainIcon url={bm.url} className="w-3.5 h-3.5" />
                  <span>{bm.title}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {openDrawer === "tabSettings" && (
          <div className="mb-2 max-h-56 overflow-y-auto yw-scroll-surface rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0e0b23]/95 p-3.5 shadow-2xl space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-900 dark:text-white">
                Tab &amp; Screen Settings
              </span>
              <button
                type="button"
                onClick={() => setOpenDrawer(null)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-900 dark:hover:text-white"
                aria-label="Close tab settings"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">Visible Screens:</span>
                <div className="flex items-center gap-1">
                  {(["1", "2", "3", "4", "6", "8"] as LayoutId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setLayoutId(id)}
                      className={`px-2.5 py-1 rounded-full font-mono text-xs border transition-colors ${
                        layoutId === id
                          ? "bg-violet-600 border-violet-500 text-white"
                          : "border-slate-200 dark:border-violet-500/25 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {id}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpenDrawer(null);
                    setActiveSection("permissions");
                  }}
                  className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-violet-500/30 text-slate-700 dark:text-violet-200 hover:border-violet-400"
                >
                  Permissions
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenDrawer(null);
                    setActiveSection("worker");
                  }}
                  className="px-3 py-1.5 rounded-full bg-violet-600 text-white hover:bg-violet-500"
                >
                  Connect Worker
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 rounded-2xl sm:rounded-full border border-slate-200 dark:border-violet-500/30 bg-white/90 dark:bg-[#0d0a20]/90 overflow-hidden shadow-xs">
          <button
            type="button"
            onClick={() => void closeAllTabs()}
            className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 border-b border-r sm:border-b-0 border-slate-200 dark:border-violet-500/20 hover:bg-slate-100 dark:hover:bg-violet-950/50 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5 text-violet-400" />
            <span>Close All</span>
          </button>
          <button
            type="button"
            onClick={() => void duplicateTab()}
            className="flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-violet-500/20 hover:bg-slate-100 dark:hover:bg-violet-950/50 transition-colors whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5 text-violet-400" />
            <span>Duplicate Tab</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenDrawer((d) => (d === "bookmarks" ? null : "bookmarks"))}
            className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium border-r border-slate-200 dark:border-violet-500/20 transition-colors whitespace-nowrap ${
              openDrawer === "bookmarks"
                ? "bg-violet-600/20 text-violet-700 dark:text-violet-200"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-violet-950/50"
            }`}
          >
            <Star className="w-3.5 h-3.5 text-violet-400" />
            <span>Bookmarks</span>
          </button>
          <button
            type="button"
            onClick={() => setOpenDrawer((d) => (d === "tabSettings" ? null : "tabSettings"))}
            className={`flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              openDrawer === "tabSettings"
                ? "bg-violet-600/20 text-violet-700 dark:text-violet-200"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-violet-950/50"
            }`}
          >
            <Settings className="w-3.5 h-3.5 text-violet-400" />
            <span>Tab Settings</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface PanelCardProps {
  panelIndex: number;
  slot: TabSlot;
  style?: React.CSSProperties;
  isCompactGrid: boolean;
  isHiddenInDom: boolean;
  isActivePanel: boolean;
  isMaximized: boolean;
  isMinimized: boolean;
  isElectron: boolean;
  isAndroidWebView: boolean;
  allTabs: TabSummary[];
  addressInputRefSetter: (el: HTMLInputElement | null) => void;
  viewportRefSetter: (el: HTMLDivElement | null) => void;
  onAssignTab: (panelIndex: number, slot: TabSlot) => void;
  onSetActivePanel: (panelIndex: number) => void;
  onToggleMaximize: (panelIndex: number) => void;
  onMinimize: (panelIndex: number) => void;
  onRestoreMinimized: (panelIndex: number) => void;
}

const PanelCard: React.FC<PanelCardProps> = React.memo(
  ({
    panelIndex,
    slot,
    style,
    isCompactGrid,
    isHiddenInDom,
    isActivePanel,
    isMaximized,
    isMinimized,
    isElectron,
    isAndroidWebView,
    allTabs,
    addressInputRefSetter,
    viewportRefSetter,
    onAssignTab,
    onSetActivePanel,
    onToggleMaximize,
    onMinimize,
    onRestoreMinimized,
  }) => {
    const tab = allTabs.find((t) => t.slot === slot)!;
    const livePage = useWorkspaceStore((s) => s.livePages[slot]);
    const clickNotice = useWorkspaceStore((s) => s.clickedElementNotices[slot]);
    const mockPage = tab.url ? MOCK_PAGES[tab.url] : undefined;

    const panelAddressElRef = useRef<HTMLInputElement | null>(null);
    const setCombinedAddressRef = useCallback(
      (el: HTMLInputElement | null) => {
        panelAddressElRef.current = el;
        addressInputRefSetter(el);
      },
      [addressInputRefSetter]
    );
    const handleNoopCommit = useCallback(() => {}, []);

    const handleLoadPreset = useCallback(
      (presetUrl: string) => {
        if (isCompactGrid) onToggleMaximize(panelIndex);
        void useWorkspaceStore.getState().navigateTab(slot, presetUrl);
      },
      [isCompactGrid, onToggleMaximize, panelIndex, slot]
    );

    const handleResume = useCallback(() => {
      if (isCompactGrid) onToggleMaximize(panelIndex);
      const state = useWorkspaceStore.getState();
      if (tab.state === "suspended" && tab.url) {
        void state.navigateTab(slot, tab.url, "history", false);
      } else {
        void state.reloadOrStopTab(slot);
      }
    }, [isCompactGrid, onToggleMaximize, panelIndex, slot, tab.state, tab.url]);

    const handleExpand = useCallback(() => {
      onToggleMaximize(panelIndex);
    }, [onToggleMaximize, panelIndex]);

    return (
      <section
        style={style}
        aria-hidden={isHiddenInDom || undefined}
        onClick={() => {
          onSetActivePanel(panelIndex);
          if (isCompactGrid && !isMinimized && tab.state !== "empty") {
            onToggleMaximize(panelIndex);
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = Number(e.dataTransfer.getData("application/x-octobrowse-slot"));
          if (dropped >= 1 && dropped <= 8) {
            onAssignTab(panelIndex, dropped as TabSlot);
          }
        }}
        className={`${isHiddenInDom ? "hidden" : "flex"} ${
          isCompactGrid
            ? "relative min-h-[132px]"
            : `absolute ${isMaximized ? "z-20" : isActivePanel ? "z-[5]" : "z-0"}`
        } flex-col rounded-2xl border overflow-hidden transition-all ${
          isActivePanel
            ? "border-violet-500/80 ring-1 ring-violet-500/40 bg-white dark:bg-[#0c091e]/95 shadow-[0_0_24px_rgba(139,92,246,0.22)]"
            : "border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0a0818]/90 hover:border-violet-400/50"
        }`}
        aria-label={`Workspace panel ${panelIndex + 1}`}
      >
        {/* Card Header matching mockup: Number badge + Icon + Title + Actions */}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 shrink-0 border-b border-slate-100 dark:border-violet-500/15 bg-slate-50/80 dark:bg-[#110d28]/90">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="w-5 h-5 rounded-full flex items-center justify-center font-mono text-[11px] font-semibold bg-violet-500/15 text-violet-700 dark:text-violet-200 border border-violet-500/30 tabular-nums shrink-0">
              {slot}
            </span>
            <DomainIcon url={tab.url} domain={tab.domain} state={tab.state} className="w-4 h-4" />
            {isCompactGrid ? (
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {tab.state === "empty" ? "New Tab" : tab.title}
              </span>
            ) : (
              <select
                value={slot}
                onChange={(e) => onAssignTab(panelIndex, Number(e.target.value) as TabSlot)}
                onClick={(e) => e.stopPropagation()}
                className="text-xs font-semibold bg-transparent text-slate-900 dark:text-slate-100 w-full max-w-[200px] truncate focus-visible:outline-none"
                aria-label={`Assign tab to panel ${panelIndex + 1}`}
              >
                {TAB_SLOTS.map((s) => {
                  const t = allTabs.find((x) => x.slot === s);
                  return (
                    <option key={s} value={s} className="bg-white dark:bg-[#0c091e]">
                      Tab {s}: {t?.state === "empty" ? "New Tab" : t?.title}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void useWorkspaceStore.getState().setTabAiAccess(slot, !tab.aiAccessEnabled);
              }}
              className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors whitespace-nowrap ${
                tab.aiAccessEnabled
                  ? "bg-violet-600/20 border-violet-500/50 text-violet-700 dark:text-violet-200"
                  : "border-slate-200 dark:border-violet-500/20 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
              title="Toggle AI read/action access for this tab"
            >
              <Bot className="w-3 h-3" />
              <span>{tab.aiAccessEnabled ? "AI On" : "AI Off"}</span>
            </button>

            {tab.aiActing && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  useWorkspaceStore.getState().cancelTask();
                }}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[10px] font-medium"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            )}

            {tab.state !== "empty" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void useWorkspaceStore.getState().reloadOrStopTab(slot);
                }}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-violet-900/40"
                title={tab.state === "loading" ? "Stop loading" : "Reload live page"}
                aria-label={tab.state === "loading" ? "Stop loading" : "Reload tab"}
              >
                {tab.state === "loading" ? (
                  <Square className="w-3.5 h-3.5 text-rose-400 fill-current" />
                ) : (
                  <RotateCw className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMaximize(panelIndex);
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-violet-900/40"
              aria-label={isMaximized ? "Restore grid view" : "Maximize tab"}
              title={isMaximized ? "Restore grid view" : "Expand tab"}
            >
              {isMaximized ? (
                <Minimize2 className="w-3.5 h-3.5" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMinimize(panelIndex);
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-violet-900/40"
              aria-label={`Minimize panel ${panelIndex + 1}`}
              title="Minimize tab (session preserved)"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            {tab.state !== "empty" && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void useWorkspaceStore.getState().closeTab(slot);
                }}
                className="p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                aria-label={`Close tab ${slot}`}
                title="Close tab"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Inline URL bar shown in expanded/non-compact layouts */}
        {!isCompactGrid && (
          <div className="flex items-center gap-1 px-2.5 py-1.5 shrink-0 border-b border-slate-100 dark:border-violet-500/15 bg-white dark:bg-[#090717]">
            <button
              type="button"
              onClick={() => void useWorkspaceStore.getState().goBackTab(slot)}
              disabled={!tab.canGoBack}
              className="p-1.5 sm:p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
              aria-label="Back"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void useWorkspaceStore.getState().goForwardTab(slot)}
              disabled={!tab.canGoForward}
              className="p-1.5 sm:p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-30"
              aria-label="Forward"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void useWorkspaceStore.getState().homeTab(slot)}
              className="p-1.5 sm:p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white"
              aria-label="Home"
            >
              <Home className="w-3.5 h-3.5" />
            </button>

            <form
              className="flex-1 min-w-0 flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const val = panelAddressElRef.current?.value ?? tab.url;
                if (!val.trim()) return;
                void useWorkspaceStore.getState().navigateTab(slot, val);
              }}
            >
              <ImeSafeInput
                ref={setCombinedAddressRef}
                type="url"
                dir="auto"
                externalValue={tab.url}
                onCommit={handleNoopCommit}
                placeholder="Search or enter URL..."
                className="flex-1 min-w-0 px-3 py-1 text-xs rounded-full bg-slate-100 dark:bg-[#14102c] border border-slate-200 dark:border-violet-500/25 text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                ariaLabel={`Address bar for panel ${panelIndex + 1}`}
                enterKeyHint="go"
              />
              <button
                type="submit"
                className="px-3 py-1 text-xs font-medium rounded-full bg-violet-600 text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
              >
                Go
              </button>
            </form>

            {tab.state === "loaded" && (
              <button
                type="button"
                onClick={() => void useWorkspaceStore.getState().suspendTab(slot)}
                className="p-1.5 sm:p-1 rounded text-slate-400 hover:text-slate-900 dark:hover:text-white"
                title="Suspend tab to free memory"
                aria-label="Suspend tab"
              >
                <PauseCircle className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Compact Preview Card inside 8-tab overview OR Minimized banner */}
        {isCompactGrid && (
          <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#070514]">
            {isMinimized ? (
              <div
                onClick={(e) => {
                  e.stopPropagation();
                  onRestoreMinimized(panelIndex);
                }}
                className="h-full min-h-[82px] flex flex-col items-center justify-center gap-1.5 p-3 text-center cursor-pointer bg-slate-100/70 dark:bg-[#0b081b] hover:bg-violet-500/10 transition-colors"
              >
                <span className="text-xs font-medium text-slate-700 dark:text-violet-200">
                  Tab {slot} Minimized (Session Preserved)
                </span>
                <span className="px-2.5 py-0.5 rounded-full border border-violet-500/40 bg-violet-600/20 text-[11px] font-medium text-violet-700 dark:text-violet-200">
                  Restore Tab
                </span>
              </div>
            ) : (
              <CompactTabPreviewCard
                tab={tab}
                livePage={livePage}
                onExpand={handleExpand}
                onLoadPreset={handleLoadPreset}
              />
            )}
          </div>
        )}

        {/* Native Android WebView Live Frame top indicator strip (kept outside viewport bounds so native WebView never overlaps controls) */}
        {!isCompactGrid &&
          isAndroidWebView &&
          tab.url.startsWith("http") &&
          !mockPage &&
          tab.state !== "empty" &&
          tab.state !== "suspended" &&
          tab.state !== "errored" && (
            <div className="flex items-center justify-between gap-2 px-3 py-1 border-b border-slate-100 dark:border-violet-500/15 bg-slate-50/70 dark:bg-[#100c24] shrink-0 text-[11px]">
              <div className="flex items-center gap-1.5 min-w-0 font-mono text-emerald-600 dark:text-emerald-400">
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{tab.domain}</span>
                <span className="text-slate-400">·</span>
                <span className="whitespace-nowrap">
                  {tab.state === "loading" ? "Loading Live Frame..." : "Live Frame (Native WebView)"}
                </span>
              </div>
              {tab.state === "loading" && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-500 shrink-0" />
              )}
            </div>
          )}

        {/* Persistent Interactive Browser Viewport (kept mounted across compact/expanded/minimize transitions so live iframes/WebViews & DOM state survive switching) */}
        <div
          ref={viewportRefSetter}
          onScroll={(e) => {
            useWorkspaceStore
              .getState()
              .setTabScrollOffset(slot, (e.currentTarget as HTMLDivElement).scrollTop);
          }}
          className={
            isCompactGrid
              ? "hidden"
              : "flex-1 min-h-0 overflow-hidden bg-white dark:bg-[#070514] flex flex-col"
          }
        >
          {isElectron ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 p-4">
              {tab.state === "empty"
                ? `Tab ${slot} is ready. Enter a URL above.`
                : tab.state === "suspended"
                  ? `Tab ${slot} is suspended. Click Reload to restore.`
                  : null}
            </div>
          ) : isAndroidWebView &&
            tab.url.startsWith("http") &&
            !mockPage &&
            tab.state !== "empty" &&
            tab.state !== "suspended" &&
            tab.state !== "errored" ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-400 p-4">
              {tab.state === "loading" ? (
                <div className="flex items-center gap-2 text-violet-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading {tab.domain || tab.url} in Live Frame...</span>
                </div>
              ) : null}
            </div>
          ) : (
            <InteractiveBrowserViewport
              tab={tab}
              mockPage={mockPage}
              livePage={livePage}
              clickNotice={clickNotice}
              onLoadPreset={handleLoadPreset}
              onResume={handleResume}
              onExpand={handleExpand}
            />
          )}
        </div>
      </section>
    );
  }
);

function getSafeHttpHref(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function isSameAppOrigin(urlStr: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    return new URL(urlStr).origin === window.location.origin;
  } catch {
    return false;
  }
}

function getYouTubeVideoId(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host.includes("youtube.com")) {
      const v = parsed.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
      const shorts = parsed.pathname.match(/^\/shorts\/([A-Za-z0-9_-]{6,20})/);
      if (shorts) return shorts[1];
    } else if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "");
      if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) return id;
    }
  } catch {
    // ignore
  }
  return null;
}

const CompactTabPreviewCard: React.FC<{
  tab: TabSummary;
  livePage?: LiveFetchedPage;
  onExpand: () => void;
  onLoadPreset: (url: string) => void;
}> = React.memo(({ tab, livePage, onExpand, onLoadPreset }) => {
  const googleCardInputRef = useRef<HTMLInputElement | null>(null);
  const noop = useCallback(() => {}, []);

  if (tab.state === "empty") {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          onExpand();
        }}
        className="h-full min-h-[78px] flex flex-col items-center justify-center p-3 text-center cursor-pointer group hover:bg-violet-500/5 transition-colors"
      >
        <div className="w-8 h-8 rounded-full border border-violet-500/40 bg-violet-500/15 flex items-center justify-center text-violet-500 dark:text-violet-300 group-hover:scale-105 transition-transform">
          <Plus className="w-4 h-4" />
        </div>
        <span className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
          Open a new tab
        </span>
      </div>
    );
  }

  if (tab.state === "loading") {
    return (
      <div className="p-4 h-full min-h-[82px] flex flex-col items-center justify-center text-center space-y-1.5 bg-slate-50/70 dark:bg-[#090718]">
        <Loader2 className="w-5 h-5 animate-spin text-violet-500" />
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-100 truncate max-w-full">
          Loading {tab.domain || "website"}...
        </p>
      </div>
    );
  }

  if (tab.state === "suspended") {
    return (
      <div className="p-3 h-full min-h-[82px] flex flex-col items-center justify-center text-center space-y-1.5 bg-slate-50/70 dark:bg-[#090718]">
        <PauseCircle className="w-4 h-4 text-amber-500" />
        <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
          Tab {tab.slot} Suspended (State Saved)
        </p>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
            if (tab.url) void useWorkspaceStore.getState().navigateTab(tab.slot, tab.url, "history", false);
          }}
          className="px-2.5 py-0.5 text-[11px] font-medium rounded-full bg-violet-600 text-white hover:bg-violet-500"
        >
          Resume Tab
        </button>
      </div>
    );
  }

  if (tab.state === "errored") {
    const safeErrUrl = getSafeHttpHref(tab.url);
    return (
      <div className="p-3 h-full min-h-[82px] flex flex-col justify-between gap-1.5 text-xs bg-slate-50/90 dark:bg-[#0c081b]">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{tab.domain || "Site"} unavailable</span>
          </div>
          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
            {tab.errorMessage || "Open externally or retry loading this tab."}
          </p>
        </div>
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onExpand()}
            className="px-2.5 py-0.5 rounded-full bg-violet-600 text-white text-[11px] font-medium hover:bg-violet-500"
          >
            Details
          </button>
          {safeErrUrl && (
            <a
              href={safeErrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-slate-300 dark:border-violet-500/35 text-[11px] text-slate-700 dark:text-slate-200 hover:border-violet-400"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Open</span>
            </a>
          )}
        </div>
      </div>
    );
  }

  if (livePage && !tab.domain.includes("youtube.com") && !tab.domain.includes("google.com") && !tab.domain.includes("github.com") && !tab.domain.includes("discord.com") && tab.domain !== "x.com") {
    return (
      <div className="p-3 h-full flex flex-col justify-between gap-1.5 text-xs bg-white dark:bg-[#0a0819]">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
            <span className="truncate">{tab.domain}</span>
            <span>Live Frame</span>
          </div>
          <p className="font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
            {livePage.title}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {tab.url}
          </p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          className="self-start text-[11px] font-medium text-violet-600 dark:text-violet-300 hover:underline"
        >
          Open Live Frame
        </button>
      </div>
    );
  }

  if (tab.url === "yourword://home") {
    return (
      <div
        className="relative h-full min-h-[82px] flex flex-col items-center justify-center p-3"
        style={{
          background:
            "radial-gradient(ellipse at 50% 40%, rgba(124,58,237,0.45) 0%, rgba(59,7,100,0.28) 48%, rgba(8,6,22,0.96) 100%)",
        }}
      >
        <YourWordLogo className="w-10 h-10" />
        <p className="text-xs font-semibold text-white mt-0.5">Welcome to</p>
        <p className="text-xs font-semibold text-violet-300">Your Word</p>
      </div>
    );
  }

  if (tab.domain.includes("youtube.com")) {
    return (
      <div className="h-full min-h-[82px] flex flex-col justify-between p-3 bg-slate-900/90 dark:bg-[#0d0a1a] text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-xs">
            <DomainIcon url={tab.url} className="w-4 h-4" />
            <span>YouTube</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onExpand();
            }}
            className="px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[10px] text-slate-200 transition-colors"
          >
            Open Tab
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 mt-2">
          {["Trending", "Music", "Tech"].map((tag, idx) => (
            <button
              key={tag}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLoadPreset(`https://www.youtube.com/results?search_query=${encodeURIComponent(tag)}`);
              }}
              className="h-9 rounded-lg border border-white/10 flex items-end p-1.5 text-[10px] font-medium text-white/90 hover:border-violet-400 transition-colors"
              style={{
                background:
                  idx === 0
                    ? "linear-gradient(135deg, #334155 0%, #0f172a 100%)"
                    : idx === 1
                      ? "linear-gradient(135deg, #047857 0%, #064e3b 100%)"
                      : "linear-gradient(135deg, #5b21b6 0%, #312e81 100%)",
              }}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (tab.domain.includes("google.com")) {
    return (
      <div className="h-full min-h-[82px] flex flex-col items-center justify-center gap-2 p-3 bg-slate-50 dark:bg-[#0b0918]">
        <div className="text-lg font-bold tracking-tight select-none">
          <span className="text-[#4285F4]">G</span>
          <span className="text-[#EA4335]">o</span>
          <span className="text-[#FBBC05]">o</span>
          <span className="text-[#4285F4]">g</span>
          <span className="text-[#34A853]">l</span>
          <span className="text-[#EA4335]">e</span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = (googleCardInputRef.current?.value ?? "").trim();
            if (!q) return;
            onLoadPreset(`https://www.google.com/search?q=${encodeURIComponent(q)}`);
          }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[260px] flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#120f24]"
        >
          <Search className="w-3 h-3 text-slate-400 shrink-0" />
          <ImeSafeInput
            ref={googleCardInputRef}
            type="search"
            dir="auto"
            externalValue=""
            onCommit={noop}
            placeholder="Search Web..."
            ariaLabel="Search Web"
            className="flex-1 min-w-0 bg-transparent text-[11px] text-slate-800 dark:text-slate-100 focus:outline-none"
          />
          <Mic className="w-3 h-3 text-sky-400 shrink-0" />
        </form>
      </div>
    );
  }

  if (tab.domain.includes("github.com")) {
    return (
      <div className="h-full min-h-[82px] flex items-center justify-between gap-3 px-4 py-3 bg-slate-900 dark:bg-[#090814] text-white">
        <div className="flex items-center gap-2.5">
          <DomainIcon url={tab.url} className="w-8 h-8 text-white" />
          <span className="text-xs font-semibold text-slate-200">GitHub</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          className="px-3 py-1 rounded-lg border border-white/30 text-xs font-medium text-white hover:bg-white/10 transition-colors"
        >
          Open Tab
        </button>
      </div>
    );
  }

  if (tab.domain.includes("discord.com")) {
    return (
      <div
        className="h-full min-h-[82px] flex items-center justify-center gap-2.5 px-4 py-3 text-white cursor-pointer"
        style={{
          background:
            "radial-gradient(ellipse at 35% 50%, rgba(59,130,246,0.6) 0%, rgba(30,64,175,0.45) 45%, rgba(12,17,46,0.96) 100%)",
        }}
        onClick={(e) => {
          e.stopPropagation();
          onExpand();
        }}
      >
        <DomainIcon url={tab.url} className="w-7 h-7" />
        <span className="text-sm font-bold tracking-tight">Discord</span>
      </div>
    );
  }

  if (tab.domain === "x.com" || tab.domain.includes("twitter.com")) {
    return (
      <div className="h-full min-h-[82px] flex items-center justify-between gap-3 px-4 py-3 bg-slate-950 dark:bg-[#070611] text-white">
        <div className="flex items-center gap-3">
          <DomainIcon url={tab.url} className="w-5 h-5 text-white" />
          <span className="text-xs text-slate-300">Feed &amp; Posts</span>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          className="px-3 py-1 rounded-full bg-sky-500 text-white text-xs font-semibold hover:bg-sky-400"
        >
          Open Tab
        </button>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onExpand();
      }}
      className="h-full min-h-[82px] relative flex flex-col items-center justify-end p-3 overflow-hidden cursor-pointer text-white"
      style={{
        background:
          "radial-gradient(circle at 50% 130%, rgba(168,85,247,0.72) 0%, rgba(91,33,182,0.5) 48%, rgba(8,6,22,0.96) 80%)",
      }}
    >
      <Globe className="w-7 h-7 text-violet-200 mb-1 opacity-90" />
      <span className="text-[11px] font-medium text-violet-200/90">
        Click to browse live web
      </span>
    </div>
  );
});

interface InteractiveViewportProps {
  tab: TabSummary;
  mockPage?: (typeof MOCK_PAGES)[string];
  livePage?: LiveFetchedPage;
  clickNotice?: string;
  onLoadPreset: (url: string) => void;
  onResume: () => void;
  onExpand: () => void;
}

const InteractiveBrowserViewport: React.FC<InteractiveViewportProps> = React.memo(
  ({
    tab,
    mockPage,
    livePage,
    clickNotice,
    onLoadPreset,
    onResume,
    onExpand,
  }) => {
    const [iframeLoading, setIframeLoading] = useState(true);
    const [frameReloadKey, setFrameReloadKey] = useState(0);
    const [dismissedFrameNotice, setDismissedFrameNotice] = useState(false);

    const safeExternalUrl = getSafeHttpHref(tab.url);
    const watchVideoId = getYouTubeVideoId(tab.url);
    const frameSrc = watchVideoId
      ? `https://www.youtube-nocookie.com/embed/${watchVideoId}?rel=0`
      : safeExternalUrl;

    useEffect(() => {
      setDismissedFrameNotice(false);
    }, [tab.url]);

    useEffect(() => {
      if (!frameSrc || mockPage || tab.state === "empty" || tab.state === "suspended" || tab.state === "errored") {
        return;
      }
      setIframeLoading(true);
      const timer = setTimeout(() => setIframeLoading(false), 3500);
      return () => clearTimeout(timer);
    }, [frameSrc, frameReloadKey, mockPage, tab.state]);

    if (tab.state === "empty") {
      return (
        <div
          onClick={(e) => {
            e.stopPropagation();
            onExpand();
          }}
          className="h-full min-h-[160px] flex-1 overflow-y-auto yw-scroll-surface flex flex-col items-center justify-center p-4 text-center cursor-pointer"
        >
          <div className="max-w-md w-full space-y-3 text-left" onClick={(e) => e.stopPropagation()}>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Tab {tab.slot} is ready
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-300">
              Choose a quick destination or type any URL or search query in the address bar above.
            </p>
            <div className="flex flex-wrap gap-2">
              {LIVE_INTERNET_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => onLoadPreset(preset.url)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full border border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-200 hover:border-violet-400"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
            <details className="text-xs text-slate-400 pt-1">
              <summary className="cursor-pointer hover:text-slate-600 dark:hover:text-slate-300 select-none">
                Interactive Test Fixtures
              </summary>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {Object.keys(MOCK_PAGES).map((url) => (
                  <button
                    key={url}
                    type="button"
                    onClick={() => onLoadPreset(url)}
                    className="px-2.5 py-1 text-xs rounded-full border border-slate-200 dark:border-violet-500/25 bg-slate-50 dark:bg-[#120e29] text-slate-700 dark:text-slate-300 hover:border-violet-400"
                  >
                    {new URL(url).hostname}
                    {new URL(url).pathname}
                  </button>
                ))}
              </div>
            </details>
          </div>
        </div>
      );
    }

    if (tab.state === "suspended") {
      return (
        <div className="p-4 h-full min-h-[160px] flex-1 overflow-y-auto yw-scroll-surface flex flex-col items-center justify-center text-center space-y-2 bg-slate-50/70 dark:bg-[#090718]">
          <PauseCircle className="w-5 h-5 text-amber-500" />
          <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
            Tab {tab.slot} Suspended (Session &amp; Inputs Preserved)
          </p>
          {tab.url && (
            <p className="text-[11px] font-mono text-slate-400 max-w-sm truncate">{tab.url}</p>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onResume();
            }}
            className="px-3.5 py-1 text-xs font-medium rounded-full bg-violet-600 text-white hover:bg-violet-500"
          >
            Resume Tab
          </button>
        </div>
      );
    }

    if (tab.state === "errored" || mockPage?.blockedReason) {
      const errText = tab.errorMessage || mockPage?.blockedReason || "Page unavailable.";
      return (
        <div className="p-4 h-full min-h-[160px] flex-1 overflow-y-auto yw-scroll-surface flex flex-col justify-center space-y-2.5 bg-slate-50/80 dark:bg-[#0a071a]">
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <h4 className="text-xs sm:text-sm font-semibold truncate">
              {mockPage?.heading || `${tab.domain || "Page"} Could Not Load`}
            </h4>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {errText}
          </p>
          {!mockPage?.blockedReason && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={onResume}
                className="px-3 py-1 rounded-full bg-violet-600 text-white text-[11px] font-medium hover:bg-violet-500"
              >
                Retry
              </button>
              {safeExternalUrl && (
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-slate-300 dark:border-violet-500/30 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-violet-400"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Open in Chrome</span>
                </a>
              )}
            </div>
          )}
        </div>
      );
    }

    // Home tab workspace view
    if (tab.url === "yourword://home") {
      return (
        <div
          className="relative h-full min-h-[160px] flex-1 flex flex-col items-center justify-center p-3 overflow-y-auto yw-scroll-surface"
          style={{
            background:
              "radial-gradient(ellipse at 50% 40%, rgba(124,58,237,0.45) 0%, rgba(59,7,100,0.28) 48%, rgba(8,6,22,0.96) 100%)",
          }}
        >
          <YourWordLogo className="w-14 h-14" />
          <p className="text-xs font-semibold text-white mt-0.5">Welcome to</p>
          <p className="text-xs font-semibold text-violet-300">Your Word</p>
          <div className="w-full max-w-lg mt-4 space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-wrap justify-center gap-2">
              {LIVE_INTERNET_PRESETS.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => onLoadPreset(p.url)}
                  className="px-3 py-1 rounded-full bg-white/10 border border-violet-300/30 text-xs text-white hover:bg-violet-600/40"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <HomePromptComposer slot={tab.slot} clickNotice={clickNotice} />
          </div>
        </div>
      );
    }

    // Interactive test fixture pages
    if (mockPage) {
      return (
        <div
          className="p-4 space-y-3 text-xs bg-white dark:bg-[#090716] flex-1 overflow-y-auto yw-scroll-surface select-text"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-b border-slate-100 dark:border-violet-500/15 pb-1.5">
            <span>{tab.domain}</span>
            <span>Loaded</span>
          </div>
          {mockPage.notice && (
            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{mockPage.notice}</span>
            </div>
          )}
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{mockPage.heading}</h4>
          {mockPage.bodyParagraphs.map((p, i) => (
            <p key={i} className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {p}
            </p>
          ))}
          {mockPage.elements.some(
            (e) =>
              e.tag === "input" || e.tag === "textarea" || e.tag === "select" || e.tag === "button"
          ) && (
            <div className="pt-2 border-t border-slate-100 dark:border-violet-500/15 space-y-2">
              {clickNotice && (
                <div className="px-2.5 py-1 rounded border border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-200 text-[11px]">
                  {clickNotice}
                </div>
              )}
              {mockPage.elements
                .filter((e) => e.interactive && e.tag !== "a")
                .map((el) => {
                  if (el.tag === "input" || el.tag === "textarea") {
                    return (
                      <div key={el.ref} className="flex items-start gap-2">
                        <span className="font-mono text-[11px] text-slate-400 w-7 shrink-0 pt-1">
                          {el.ref}
                        </span>
                        {el.sensitiveRedacted ? (
                          <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-100 dark:bg-[#130e29] border border-slate-200 dark:border-violet-500/20 text-slate-500 flex-1">
                            <Lock className="w-3 h-3" />
                            <span>{el.name} — Redacted</span>
                          </div>
                        ) : el.tag === "textarea" ? (
                          <StoreBoundTabTextarea
                            slot={tab.slot}
                            elementRef={el.ref}
                            fallbackValue={el.value ?? ""}
                            dir={el.dir ?? "auto"}
                            rows={2}
                            placeholder={el.placeholder || el.name}
                            ariaLabel={el.name}
                            className="flex-1 px-2.5 py-1 rounded bg-slate-50 dark:bg-[#130e29] border border-slate-200 dark:border-violet-500/25 text-slate-800 dark:text-slate-100"
                          />
                        ) : (
                          <StoreBoundTabInput
                            slot={tab.slot}
                            elementRef={el.ref}
                            fallbackValue={el.value ?? ""}
                            dir={el.dir ?? "auto"}
                            type="text"
                            placeholder={el.placeholder || el.name}
                            ariaLabel={el.name}
                            className="flex-1 px-2.5 py-1 rounded bg-slate-50 dark:bg-[#130e29] border border-slate-200 dark:border-violet-500/25 text-slate-800 dark:text-slate-100"
                          />
                        )}
                      </div>
                    );
                  }
                  if (el.tag === "select" && el.options) {
                    return (
                      <div key={el.ref} className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400 w-7 shrink-0">
                          {el.ref}
                        </span>
                        <StoreBoundTabSelect
                          slot={tab.slot}
                          elementRef={el.ref}
                          options={el.options}
                          fallbackValue={el.value ?? el.options[0]}
                          ariaLabel={el.name}
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-violet-500/25 bg-slate-50 dark:bg-[#130e29] text-slate-800 dark:text-slate-100"
                        />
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
                          onClick={() =>
                            void useWorkspaceStore.getState().clickPageElement(tab.slot, el.ref)
                          }
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-violet-500/30 bg-slate-100 dark:bg-[#151030] text-slate-800 dark:text-slate-200 text-xs font-medium hover:border-violet-400"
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
    }

    // Default Browser Live Frame Renderer (Chrome-style iframe for all HTTP/HTTPS sites)
    if (frameSrc && safeExternalUrl) {
      const sameOriginFrame = isSameAppOrigin(frameSrc);
      const iframeSandbox = sameOriginFrame
        ? "allow-scripts allow-forms allow-popups allow-downloads"
        : "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-presentation allow-modals";
      const showFrameNotice =
        !watchVideoId &&
        !dismissedFrameNotice &&
        livePage?.iframeAllowed === false &&
        Boolean(livePage.frameRestrictionReason);

      return (
        <div
          className="h-full min-h-0 flex-1 flex flex-col text-xs bg-white dark:bg-[#090716]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Live Frame Status & External Controls */}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-100 dark:border-violet-500/15 bg-slate-50/70 dark:bg-[#100c24] shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{tab.domain}</span>
              <span className="text-slate-400">·</span>
              <span className="whitespace-nowrap">
                {watchVideoId ? "Live Video Frame" : "Live Frame"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIframeLoading(true);
                  setFrameReloadKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 dark:border-violet-500/30 text-[11px] text-slate-700 dark:text-slate-200 hover:border-violet-400"
                title="Reload Live Frame"
              >
                <RotateCw className="w-3 h-3" />
                <span className="hidden sm:inline">Reload</span>
              </button>
              <a
                href={safeExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-slate-200 dark:border-violet-500/30 text-[11px] text-slate-700 dark:text-slate-200 hover:border-violet-400 whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open in Chrome</span>
              </a>
            </div>
          </div>

          {showFrameNotice && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-amber-500/25 bg-amber-500/10 text-[11px] text-amber-800 dark:text-amber-200 shrink-0">
              <span className="truncate">
                {tab.domain} blocks third-party browser framing ({livePage?.frameRestrictionReason}). If blank below, tap Open in Chrome or use Android WebView.
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2 py-0.5 rounded-full bg-violet-600 text-white font-medium hover:bg-violet-500 whitespace-nowrap"
                >
                  Open
                </a>
                <button
                  type="button"
                  onClick={() => setDismissedFrameNotice(true)}
                  className="p-0.5 rounded-full hover:bg-amber-500/20"
                  aria-label="Dismiss framing notice"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Direct Chrome-style Interactive Website Viewport */}
          <div className="relative flex-1 min-h-0 bg-white flex flex-col">
            {iframeLoading && (
              <div className="absolute top-0 inset-x-0 z-10 h-0.5 bg-violet-500/25 overflow-hidden pointer-events-none">
                <div className="h-full w-1/2 bg-violet-500 animate-pulse" />
              </div>
            )}
            <iframe
              key={`${tab.slot}:${frameSrc}:${frameReloadKey}`}
              src={frameSrc}
              title={livePage?.title || tab.title || tab.domain}
              sandbox={iframeSandbox}
              allow="accelerometer; autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => setIframeLoading(false)}
              className="w-full h-full flex-1 min-h-0 border-0 bg-white"
            />
          </div>
        </div>
      );
    }

    return (
      <div className="p-6 h-full min-h-[160px] flex flex-col items-center justify-center text-center space-y-3 bg-slate-50/70 dark:bg-[#090718]">
        <Loader2 className="w-5 h-5 animate-spin text-violet-500" />
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Preparing {tab.title || tab.domain}
          </p>
          <p className="text-[11px] font-mono text-slate-400 max-w-sm truncate">{tab.url}</p>
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onResume();
          }}
          className="px-3.5 py-1 rounded-full bg-violet-600 text-white text-xs font-medium hover:bg-violet-500"
        >
          Load Page Now
        </button>
      </div>
    );
  }
);
