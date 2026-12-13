import {
  BaseWindow,
  BrowserWindow,
  WebContentsView,
  dialog,
  ipcMain,
  session,
} from "electron";
import path from "path";
import {
  TAB_SLOTS,
  extractDomain,
  normalizeInputToUrl,
  type SearchEngineId,
  type TabSlot,
  type TabSummary,
} from "@octobrowse/protocol";

export interface PanelBoundPayload {
  tabSlot: TabSlot;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PendingPageCall {
  resolve: (value: { ok: boolean; data?: unknown; error?: string }) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

export class TabManager {
  private hostWindow: BaseWindow;
  private pageAgentPreloadPath: string;
  private views = new Map<TabSlot, WebContentsView>();
  private summaries = new Map<TabSlot, TabSummary>();
  private pendingPageCalls = new Map<string, PendingPageCall>();
  private overlayOpen = false;
  private lastBounds: PanelBoundPayload[] = [];
  private onStateChanged: (tabs: TabSummary[]) => void;
  private autoSuspendMs = 15 * 60_000;
  private suspendTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    hostWindow: BaseWindow,
    pageAgentPreloadPath: string,
    initialTabs: TabSummary[] | undefined,
    onStateChanged: (tabs: TabSummary[]) => void
  ) {
    this.hostWindow = hostWindow;
    this.pageAgentPreloadPath = pageAgentPreloadPath;
    this.onStateChanged = onStateChanged;

    for (const slot of TAB_SLOTS) {
      const saved = initialTabs?.find((t) => t.slot === slot);
      this.summaries.set(slot, {
        slot,
        partition: `persist:tab-${slot}`,
        url: saved?.url ?? "",
        domain: saved?.domain ?? "",
        title: saved?.title ?? `Tab ${slot}`,
        favicon: saved?.favicon,
        state: saved?.url ? "suspended" : "empty",
        canGoBack: false,
        canGoForward: false,
        homeUrl: saved?.homeUrl ?? "https://example.com",
        aiAccessEnabled: false,
        aiActing: false,
        lastActiveAt: new Date().toISOString(),
      });
    }

    ipcMain.on(
      "octobrowse-page-agent:reply",
      (
        _event,
        payload: { callId: string; ok: boolean; data?: unknown; error?: string }
      ) => {
        const pending = this.pendingPageCalls.get(payload.callId);
        if (pending) {
          clearTimeout(pending.timeoutId);
          this.pendingPageCalls.delete(payload.callId);
          pending.resolve({
            ok: payload.ok,
            data: payload.data,
            error: payload.error,
          });
        }
      }
    );

    this.suspendTimer = setInterval(() => this.checkAutoSuspend(), 60_000);
  }

  private ensureView(slot: TabSlot): WebContentsView {
    const existing = this.views.get(slot);
    if (existing) return existing;

    const partition = `persist:tab-${slot}`;
    const tabSession = session.fromPartition(partition);

    tabSession.setPermissionRequestHandler((_wc, permission, callback) => {
      const allowedPermissions = ["media", "geolocation", "notifications"];
      if (!allowedPermissions.includes(permission)) {
        callback(false);
        return;
      }
      const win = BrowserWindow.fromWebContents(this.hostWindow as unknown as Electron.WebContents);
      dialog
        .showMessageBox(win ?? (this.hostWindow as unknown as BrowserWindow), {
          type: "question",
          buttons: ["Deny", "Allow"],
          defaultId: 0,
          title: `Tab ${slot} Permission Request`,
          message: `Allow ${this.summaries.get(slot)?.domain || "this site"} to access ${permission}?`,
        })
        .then((res) => callback(res.response === 1))
        .catch(() => callback(false));
    });

    const view = new WebContentsView({
      webPreferences: {
        partition,
        preload: this.pageAgentPreloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });

    const wc = view.webContents;

    // Restrictive navigation & popup policy: never bypass security, block file://
    wc.on("will-navigate", (event, targetUrl) => {
      if (targetUrl.startsWith("file://")) {
        event.preventDefault();
      }
    });

    wc.setWindowOpenHandler(({ url }) => {
      if (url.startsWith("https://") || url.startsWith("http://")) {
        // Load inside the same tab rather than spawning unmanaged popups
        wc.loadURL(url).catch(() => {});
      }
      return { action: "deny" };
    });

    wc.on("certificate-error", (event, url, error, _cert, callback) => {
      event.preventDefault();
      callback(false);
      this.updateSummary(slot, {
        state: "errored",
        errorMessage: `Blocked untrusted TLS certificate for ${url}: ${error}`,
      });
    });

    wc.on("did-start-loading", () => {
      this.updateSummary(slot, {
        state: "loading",
        errorMessage: undefined,
        lastActiveAt: new Date().toISOString(),
      });
    });

    wc.on("did-stop-loading", () => {
      const current = this.summaries.get(slot);
      if (current && current.state !== "errored") {
        this.updateSummary(slot, {
          state: current.url ? "loaded" : "empty",
          canGoBack: wc.navigationHistory.canGoBack(),
          canGoForward: wc.navigationHistory.canGoForward(),
          lastActiveAt: new Date().toISOString(),
        });
      }
    });

    wc.on("did-fail-load", (_e, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return; // ignore aborted navigations
      this.updateSummary(slot, {
        state: "errored",
        url: validatedURL,
        domain: extractDomain(validatedURL),
        errorMessage: `Load failed (${errorCode}): ${errorDescription}. Note: Some sites block embedded browsers and OctoBrowse does not evade site policies.`,
      });
    });

    wc.on("did-navigate", (_e, url) => {
      this.updateSummary(slot, {
        url,
        domain: extractDomain(url),
        canGoBack: wc.navigationHistory.canGoBack(),
        canGoForward: wc.navigationHistory.canGoForward(),
        lastActiveAt: new Date().toISOString(),
      });
    });

    wc.on("page-title-updated", (_e, title) => {
      this.updateSummary(slot, { title: title || `Tab ${slot}` });
    });

    wc.on("page-favicon-updated", (_e, favicons) => {
      if (favicons.length > 0) {
        this.updateSummary(slot, { favicon: favicons[0] });
      }
    });

    this.views.set(slot, view);
    this.hostWindow.contentView.addChildView(view);
    view.setVisible(false);
    return view;
  }

  private updateSummary(slot: TabSlot, patch: Partial<TabSummary>): void {
    const prev = this.summaries.get(slot);
    if (!prev) return;
    this.summaries.set(slot, { ...prev, ...patch });
    this.onStateChanged(this.listTabs());
  }

  listTabs(): TabSummary[] {
    return TAB_SLOTS.map((slot) => this.summaries.get(slot)!);
  }

  getTabMap(): Map<TabSlot, TabSummary> {
    return new Map(this.summaries);
  }

  async navigate(
    slot: TabSlot,
    rawInput: string,
    searchEngine: SearchEngineId = "duckduckgo"
  ): Promise<TabSummary> {
    const url = normalizeInputToUrl(rawInput, searchEngine);
    const view = this.ensureView(slot);
    this.updateSummary(slot, {
      url,
      domain: extractDomain(url),
      state: "loading",
      errorMessage: undefined,
      lastActiveAt: new Date().toISOString(),
    });
    await view.webContents.loadURL(url);
    return this.summaries.get(slot)!;
  }

  goBack(slot: TabSlot): void {
    const wc = this.views.get(slot)?.webContents;
    if (wc?.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
  }

  goForward(slot: TabSlot): void {
    const wc = this.views.get(slot)?.webContents;
    if (wc?.navigationHistory.canGoForward()) wc.navigationHistory.goForward();
  }

  reloadOrStop(slot: TabSlot): void {
    const summary = this.summaries.get(slot);
    const view = this.views.get(slot);
    if (!view) {
      if (summary?.url) {
        void this.navigate(slot, summary.url);
      }
      return;
    }
    if (view.webContents.isLoading()) {
      view.webContents.stop();
    } else {
      view.webContents.reload();
    }
  }

  suspendTab(slot: TabSlot): void {
    const view = this.views.get(slot);
    if (view) {
      this.hostWindow.contentView.removeChildView(view);
      view.webContents.close();
      this.views.delete(slot);
    }
    const summary = this.summaries.get(slot);
    if (summary && summary.url) {
      this.updateSummary(slot, { state: "suspended" });
    }
  }

  closeTab(slot: TabSlot): void {
    const view = this.views.get(slot);
    if (view) {
      this.hostWindow.contentView.removeChildView(view);
      view.webContents.close();
      this.views.delete(slot);
    }
    this.updateSummary(slot, {
      url: "",
      domain: "",
      title: `Tab ${slot}`,
      favicon: undefined,
      state: "empty",
      errorMessage: undefined,
      canGoBack: false,
      canGoForward: false,
      aiActing: false,
    });
  }

  setTabAiAccess(slot: TabSlot, enabled: boolean): void {
    this.updateSummary(slot, { aiAccessEnabled: enabled });
  }

  setTabAiActing(slot: TabSlot, acting: boolean): void {
    this.updateSummary(slot, { aiActing: acting });
  }

  setHomeUrl(slot: TabSlot, homeUrl: string): void {
    this.updateSummary(slot, { homeUrl });
  }

  setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    this.applyBounds(this.lastBounds);
  }

  applyBounds(panels: PanelBoundPayload[]): void {
    this.lastBounds = panels;
    const visibleSlots = new Set<TabSlot>();

    if (!this.overlayOpen) {
      for (const p of panels) {
        const summary = this.summaries.get(p.tabSlot);
        if (!summary || summary.state === "empty" || summary.state === "suspended") {
          continue;
        }
        const view = this.ensureView(p.tabSlot);
        view.setBounds({
          x: Math.round(p.x),
          y: Math.round(p.y),
          width: Math.max(0, Math.round(p.width)),
          height: Math.max(0, Math.round(p.height)),
        });
        view.setVisible(p.width > 10 && p.height > 10);
        visibleSlots.add(p.tabSlot);
      }
    }

    for (const [slot, view] of this.views.entries()) {
      if (!visibleSlots.has(slot)) {
        view.setVisible(false);
      }
    }
  }

  async invokePageAgent(
    slot: TabSlot,
    action: string,
    args: Record<string, unknown>
  ): Promise<{ ok: boolean; data?: unknown; error?: string }> {
    const summary = this.summaries.get(slot);
    if (!summary || !summary.url) {
      return { ok: false, error: `Tab ${slot} is empty.` };
    }
    if (summary.state === "suspended") {
      await this.navigate(slot, summary.url);
    }
    const view = this.ensureView(slot);
    const callId = `pa_${crypto.randomUUID()}`;
    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        this.pendingPageCalls.delete(callId);
        resolve({ ok: false, error: `Page agent timed out on Tab ${slot}` });
      }, 15_000);
      this.pendingPageCalls.set(callId, { resolve, timeoutId });
      view.webContents.send("octobrowse-page-agent:request", {
        callId,
        tabSlot: slot,
        action,
        args,
      });
    });
  }

  async captureScreenshot(slot: TabSlot): Promise<{ ok: boolean; data?: unknown; error?: string }> {
    const view = this.views.get(slot);
    if (!view) return { ok: false, error: `Tab ${slot} has no active view.` };
    const image = await view.webContents.capturePage();
    return { ok: true, data: { dataUrl: image.toDataURL() } };
  }

  setAutoSuspendMinutes(minutes: number): void {
    this.autoSuspendMs = minutes * 60_000;
  }

  private checkAutoSuspend(): void {
    if (this.autoSuspendMs <= 0) return;
    const now = Date.now();
    const visibleSlots = new Set(this.lastBounds.map((b) => b.tabSlot));
    for (const slot of TAB_SLOTS) {
      if (visibleSlots.has(slot)) continue;
      const summary = this.summaries.get(slot);
      if (
        summary &&
        summary.state === "loaded" &&
        !summary.aiActing &&
        now - Date.parse(summary.lastActiveAt) > this.autoSuspendMs
      ) {
        this.suspendTab(slot);
      }
    }
  }

  destroy(): void {
    if (this.suspendTimer) clearInterval(this.suspendTimer);
    for (const slot of TAB_SLOTS) {
      const v = this.views.get(slot);
      if (v) v.webContents.close();
    }
    this.views.clear();
  }
}

export function resolvePageAgentPreloadPath(baseDir: string): string {
  return path.join(baseDir, "..", "page-agent", "preload.js");
}
