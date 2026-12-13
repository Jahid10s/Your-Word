import {
  detectPromptInjectionMarkers,
  extractDomain,
  isSensitiveUrlOrDomain,
  normalizeInputToUrl,
  redactArguments,
  type AgentToolName,
  type DomainPermissionLevel,
  type PageSnapshot,
  type SearchEngineId,
  type SnapshotElement,
  type TabSlot,
  type TabSummary,
} from "../protocol";
import type { SavedBookmarkView, WorkspaceStoreAdapter } from "./types";

export interface ControlActionResult<T = unknown> {
  ok: boolean;
  blocked?: boolean;
  requiresAttention?: boolean;
  deniedByUser?: boolean;
  error?: string;
  injectionNotes?: string[];
  data?: T;
}

export interface InspectedPageResult {
  tab: TabSlot;
  url: string;
  domain: string;
  title: string;
  state: TabSummary["state"];
  httpStatus?: number;
  visibleText: string;
  headings: string[];
  paragraphs: string[];
  cards: Array<{ title: string; url: string; subtitle?: string; snippet?: string }>;
  links: Array<{ text: string; href: string }>;
  forms: Array<{ id: string; action: string; method: "GET" | "POST"; submitLabel?: string }>;
  elements: SnapshotElement[];
  snapshotVersion: number;
  injectionFlagged: boolean;
  injectionNotes: string[];
}

export const HOME_COMPOSER_ELEMENTS: SnapshotElement[] = [
  {
    ref: "e1",
    role: "textbox",
    name: "Prompt Composer",
    tag: "textarea",
    placeholder: "Draft or paste prompt text here...",
    interactive: true,
  },
  {
    ref: "e2",
    role: "button",
    name: "Submit Prompt",
    tag: "button",
    interactive: true,
  },
];

function isSearchEngineUrl(url: string): boolean {
  return (
    url.startsWith("https://www.bing.com/search?") ||
    url.startsWith("https://duckduckgo.com/?") ||
    url.startsWith("https://www.google.com/search?") ||
    url.startsWith("https://search.brave.com/search?") ||
    url.startsWith("https://kagi.com/search?")
  );
}

function isInteractiveWriteTarget(url: string, domain: string): boolean {
  return (
    url === "yourword://home" ||
    domain === "yourword.home" ||
    domain === "fixture.local"
  );
}

function isSensitiveActionButton(label: string, domain: string): { sensitive: boolean; reason: string } {
  const lower = label.toLowerCase();
  if (/(sign\s*in|log\s*in|login|signin|authenticate|password|credential|passkey|2fa|otp)/.test(lower)) {
    return {
      sensitive: true,
      reason: `Clicking "${label}" on ${domain} triggers a login or authentication flow and requires explicit user confirmation.`,
    };
  }
  if (/(delete\s+account|erase|purge|checkout|pay\s+now|purchase)/.test(lower)) {
    return {
      sensitive: true,
      reason: `Clicking "${label}" on ${domain} is a destructive or financial action requiring explicit user confirmation.`,
    };
  }
  return { sensitive: false, reason: "" };
}

function isLoginOrAuthForm(
  elements: SnapshotElement[],
  actionUrl: string,
  submitLabel?: string
): boolean {
  if (elements.some((el) => el.sensitiveRedacted || el.type === "password")) {
    return true;
  }
  const combined = `${actionUrl} ${submitLabel ?? ""}`.toLowerCase();
  return /(login|signin|sign-in|log-in|auth|oauth|password|checkout|payment)/.test(combined);
}

export class BrowserControlApi {
  private readonly store: WorkspaceStoreAdapter;
  private taskId: string;

  constructor(store: WorkspaceStoreAdapter, taskId = "agent_manual") {
    this.store = store;
    this.taskId = taskId;
  }

  setTaskId(taskId: string) {
    this.taskId = taskId;
  }

  getActiveTab(): TabSummary | undefined {
    const state = this.store.getState();
    const activeSlot = state.panelAssignments?.[state.activePanelIndex] ?? 1;
    return state.tabs.find((t) => t.slot === activeSlot);
  }

  listTabs(): TabSummary[] {
    return this.store.getState().tabs;
  }

  findTabs(query: string): TabSummary[] {
    const q = query.trim().toLowerCase();
    if (!q) return this.listTabs().filter((t) => t.state !== "empty");
    return this.listTabs().filter(
      (t) =>
        t.state !== "empty" &&
        (t.title.toLowerCase().includes(q) ||
          t.url.toLowerCase().includes(q) ||
          t.domain.toLowerCase().includes(q))
    );
  }

  private getGrantLevel(domain: string): DomainPermissionLevel {
    const grants = this.store.getState().domainGrants;
    return grants.find((g) => g.domain.toLowerCase() === domain.toLowerCase())?.level ?? "none";
  }

  private checkDomainPolicy(
    slot: TabSlot,
    requiredLevel: "read" | "interact",
    tool: AgentToolName,
    options?: { allowUserRequestedPublicSearch?: boolean; allowAgentAutoActions?: boolean }
  ): { ok: true; tab: TabSummary; domain: string } | { ok: false; reason: string } {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab) {
      return { ok: false, reason: `Tab ${slot} does not exist.` };
    }
    const domain = tab.domain || (tab.url === "yourword://home" ? "yourword.home" : "workspace");

    // User-directed AI commands can read/interact automatically across public tabs except sensitive login/credential steps
    if (options?.allowAgentAutoActions) {
      return { ok: true, tab, domain };
    }

    // Public search result explicitly initiated by user command can be inspected safely as read-only
    if (
      requiredLevel === "read" &&
      options?.allowUserRequestedPublicSearch &&
      isSearchEngineUrl(tab.url)
    ) {
      return { ok: true, tab, domain };
    }

    if (!tab.aiAccessEnabled) {
      this.store.appendAudit({
        taskId: this.taskId,
        tool,
        tab: slot,
        domain,
        argumentsRedacted: { tab: slot },
        result: "blocked",
        summary: `AI access is disabled on Tab ${slot} (${domain}).`,
        approvedBy: "system",
      });
      return {
        ok: false,
        reason: `Tab ${slot} (${domain}) has AI access disabled. Enable "AI On" on Tab ${slot} to allow reading or interacting.`,
      };
    }

    const level = this.getGrantLevel(domain);
    const allowed =
      requiredLevel === "read"
        ? level === "read" || level === "interact" || level === "full"
        : level === "interact" || level === "full";

    if (!allowed) {
      this.store.appendAudit({
        taskId: this.taskId,
        tool,
        tab: slot,
        domain,
        argumentsRedacted: { tab: slot, requiredLevel, currentLevel: level },
        result: "blocked",
        summary: `Domain "${domain}" has permission "${level}" (requires "${requiredLevel}").`,
        approvedBy: "system",
      });
      return {
        ok: false,
        reason: `Domain "${domain}" currently has "${level}" permission (requires "${requiredLevel}"). Grant access in Permissions if intended.`,
      };
    }

    return { ok: true, tab, domain };
  }

  async openTab(
    preferredUrl?: string,
    explicitSlot?: TabSlot
  ): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const state = this.store.getState();
    const targetSlot =
      explicitSlot ?? state.tabs.find((t) => t.state === "empty")?.slot;
    if (!targetSlot) {
      return {
        ok: false,
        requiresAttention: true,
        error: "All 8 tab slots are currently occupied. Close a tab slot before opening a new one.",
      };
    }

    this.store.focusTabSlot(targetSlot, { openViewport: true });
    if (preferredUrl) {
      return this.navigate(targetSlot, preferredUrl);
    }

    await this.store.navigateTab(targetSlot, "yourword://home");
    const updated = this.store.getState().tabs.find((t) => t.slot === targetSlot)!;
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "navigate",
      tab: targetSlot,
      domain: updated.domain,
      argumentsRedacted: { action: "open_tab", url: "yourword://home" },
      result: "allowed",
      summary: `Opened Tab ${targetSlot} to Home.`,
      approvedBy: "auto_policy",
    });
    return { ok: true, data: { slot: targetSlot, tab: updated } };
  }

  switchTab(slot: TabSlot, openViewport = true): ControlActionResult<{ slot: TabSlot; tab: TabSummary }> {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab) {
      return { ok: false, error: `Tab ${slot} does not exist.` };
    }
    this.store.focusTabSlot(slot, { openViewport });
    const active = this.getActiveTab();
    if (!active || active.slot !== slot) {
      return { ok: false, error: `Failed to verify focus switch to Tab ${slot}.` };
    }
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "list_tabs",
      tab: slot,
      domain: tab.domain || "workspace",
      argumentsRedacted: { action: "switch_tab", tab: slot },
      result: "allowed",
      summary: `Switched active workspace focus to Tab ${slot} (${tab.title}).`,
      approvedBy: "auto_policy",
    });
    return { ok: true, data: { slot, tab: active } };
  }

  async duplicateTab(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const beforeEmpty = this.store.getState().tabs.find((t) => t.state === "empty")?.slot;
    const sourceTab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!sourceTab || sourceTab.state === "empty") {
      return { ok: false, error: `Tab ${slot} is empty and cannot be duplicated.` };
    }
    if (!beforeEmpty) {
      return {
        ok: false,
        requiresAttention: true,
        error: "No empty tab slot available to duplicate into (maximum 8 tabs).",
      };
    }
    await this.store.duplicateTab(slot);
    const created = this.store.getState().tabs.find((t) => t.slot === beforeEmpty)!;
    return { ok: true, data: { slot: beforeEmpty, tab: created } };
  }

  async closeTab(slot: TabSlot): Promise<ControlActionResult<{ closedSlot: TabSlot }>> {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab || tab.state === "empty") {
      return { ok: false, error: `Tab ${slot} is already empty.` };
    }
    const domain = tab.domain || "workspace";
    await this.store.closeTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!after || after.state !== "empty") {
      return { ok: false, error: `Verification failed: Tab ${slot} is still open.` };
    }
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "list_tabs",
      tab: slot,
      domain,
      argumentsRedacted: { action: "close_tab", tab: slot },
      result: "allowed",
      summary: `Closed Tab ${slot} (${domain}).`,
      approvedBy: "auto_policy",
    });
    return { ok: true, data: { closedSlot: slot } };
  }

  async closeAllTabs(): Promise<ControlActionResult<{ closedCount: number }>> {
    const openTabs = this.store.getState().tabs.filter((t) => t.state !== "empty");
    if (openTabs.length === 0) {
      return { ok: true, data: { closedCount: 0 } };
    }

    const activeSlot = this.getActiveTab()?.slot ?? openTabs[0].slot;
    const approved = await this.store.requestUserConfirmation({
      confirmationId: `conf_${Math.random().toString(36).slice(2, 9)}`,
      taskId: this.taskId,
      tab: activeSlot,
      domain: "workspace",
      tool: "list_tabs",
      reason: `Closing all ${openTabs.length} open tab(s) deletes active workspace tab sessions and requires explicit user confirmation.`,
      actionSummary: `Close all ${openTabs.length} open tabs`,
      argsRedacted: { action: "close_all_tabs", count: openTabs.length },
    });

    if (!approved) {
      this.store.appendAudit({
        taskId: this.taskId,
        tool: "list_tabs",
        tab: null,
        domain: "workspace",
        argumentsRedacted: { action: "close_all_tabs", count: openTabs.length },
        result: "denied",
        summary: "User denied closing all tabs.",
        approvedBy: "denied",
      });
      return {
        ok: false,
        deniedByUser: true,
        error: "User cancelled closing all tabs.",
      };
    }

    await this.store.closeAllTabs();
    const remaining = this.store.getState().tabs.filter((t) => t.state !== "empty");
    if (remaining.length > 0) {
      return { ok: false, error: `${remaining.length} tab(s) remained open after closeAllTabs.` };
    }
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "list_tabs",
      tab: null,
      domain: "workspace",
      argumentsRedacted: { action: "close_all_tabs", count: openTabs.length },
      result: "confirmed",
      summary: `Closed all ${openTabs.length} open tab(s) after user confirmation.`,
      approvedBy: "user",
    });
    return { ok: true, data: { closedCount: openTabs.length } };
  }

  async navigate(
    slot: TabSlot,
    rawInput: string,
    opts?: { forceFetch?: boolean }
  ): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    this.store.setTabAiActing(slot, true);
    try {
      await this.store.navigateTab(slot, rawInput, "push", opts?.forceFetch ?? false);
      const updated = this.store.getState().tabs.find((t) => t.slot === slot);
      if (!updated) {
        return { ok: false, error: `Tab ${slot} unavailable after navigation.` };
      }
      if (updated.state === "errored") {
        const msg = updated.errorMessage || `Failed to load ${updated.url}`;
        const blockedBySite = /captcha|challenge|403|401|429|enablejs|javascript|sign in|blocked/i.test(msg);
        this.store.appendAudit({
          taskId: this.taskId,
          tool: "navigate",
          tab: slot,
          domain: updated.domain || "workspace",
          argumentsRedacted: redactArguments({ tab: slot, url: updated.url || rawInput }),
          result: blockedBySite ? "blocked" : "error",
          summary: msg,
          approvedBy: "auto_policy",
        });
        return {
          ok: false,
          blocked: blockedBySite,
          requiresAttention: blockedBySite,
          error: msg,
          data: { slot, tab: updated },
        };
      }

      this.store.appendAudit({
        taskId: this.taskId,
        tool: "navigate",
        tab: slot,
        domain: updated.domain || "workspace",
        argumentsRedacted: redactArguments({ tab: slot, url: updated.url }),
        result: "allowed",
        summary: `Navigated Tab ${slot} to ${updated.url} (${updated.title}).`,
        approvedBy: "auto_policy",
      });
      return { ok: true, data: { slot, tab: updated } };
    } finally {
      this.store.setTabAiActing(slot, false);
    }
  }

  async search(
    slot: TabSlot,
    query: string,
    engineOverride?: SearchEngineId
  ): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary; searchUrl: string }>> {
    const engine = engineOverride ?? this.store.getState().searchEngine;
    const searchUrl = normalizeInputToUrl(query, engine);
    const navRes = await this.navigate(slot, searchUrl, { forceFetch: true });
    if (!navRes.ok || !navRes.data) {
      return {
        ok: false,
        blocked: navRes.blocked,
        requiresAttention: navRes.requiresAttention,
        error: navRes.error,
      };
    }
    return {
      ok: true,
      data: {
        slot,
        tab: navRes.data.tab,
        searchUrl,
      },
    };
  }

  async back(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!before?.canGoBack) {
      return { ok: false, error: `Tab ${slot} cannot go back further.` };
    }
    await this.store.goBackTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot)!;
    return { ok: true, data: { slot, tab: after } };
  }

  async forward(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!before?.canGoForward) {
      return { ok: false, error: `Tab ${slot} cannot go forward further.` };
    }
    await this.store.goForwardTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot)!;
    return { ok: true, data: { slot, tab: after } };
  }

  async reload(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!before || !before.url) {
      return { ok: false, error: `Tab ${slot} has no URL to reload.` };
    }
    if (before.state === "loading") {
      // Stop first, then reload cleanly
      await this.store.reloadOrStopTab(slot);
    }
    await this.store.reloadOrStopTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot)!;
    if (after.state === "errored") {
      return { ok: false, error: after.errorMessage || "Reload failed.", data: { slot, tab: after } };
    }
    return { ok: true, data: { slot, tab: after } };
  }

  async stop(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!before || before.state !== "loading") {
      return { ok: false, error: `Tab ${slot} is not currently loading.` };
    }
    await this.store.reloadOrStopTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot)!;
    return { ok: true, data: { slot, tab: after } };
  }

  async suspend(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!before || before.state === "empty") {
      return { ok: false, error: `Tab ${slot} is empty and cannot be suspended.` };
    }
    await this.store.suspendTab(slot);
    const after = this.store.getState().tabs.find((t) => t.slot === slot)!;
    return { ok: true, data: { slot, tab: after } };
  }

  async home(slot: TabSlot): Promise<ControlActionResult<{ slot: TabSlot; tab: TabSummary }>> {
    const before = this.store.getState().tabs.find((t) => t.slot === slot);
    const targetUrl = before?.homeUrl || "yourword://home";
    return this.navigate(slot, targetUrl);
  }

  async readPage(
    slot: TabSlot,
    opts?: {
      maxChars?: number;
      allowUserRequestedPublicSearch?: boolean;
      allowAgentAutoActions?: boolean;
    }
  ): Promise<ControlActionResult<InspectedPageResult>> {
    const policy = this.checkDomainPolicy(slot, "read", "get_text", opts);
    if (!policy.ok) {
      return { ok: false, blocked: true, error: policy.reason };
    }
    const { tab, domain } = policy;

    if (tab.state === "empty") {
      return { ok: false, error: `Tab ${slot} is empty.` };
    }
    if (tab.state === "suspended") {
      return { ok: false, requiresAttention: true, error: `Tab ${slot} is suspended. Reload it first.` };
    }
    if (tab.state === "errored") {
      return {
        ok: false,
        blocked: true,
        requiresAttention: true,
        error: tab.errorMessage || `Tab ${slot} failed to load.`,
      };
    }

    const state = this.store.getState();
    const live = state.livePages[slot];
    const mock = this.store.getMockPage(tab.url);

    // Ensure real live content was actually fetched for external HTTP(S) pages
    if (tab.url.startsWith("http") && !mock && !live) {
      await this.store.navigateTab(slot, tab.url, "history", true);
    }

    const refreshedState = this.store.getState();
    const refreshedTab = refreshedState.tabs.find((t) => t.slot === slot)!;
    if (refreshedTab.state === "errored") {
      return {
        ok: false,
        blocked: true,
        requiresAttention: true,
        error: refreshedTab.errorMessage || `Failed to load live content for ${tab.url}`,
      };
    }

    const finalLive = refreshedState.livePages[slot];
    const maxChars = opts?.maxChars ?? 6000;

    let visibleText = "";
    let headings: string[] = [];
    let paragraphs: string[] = [];
    let cards: InspectedPageResult["cards"] = [];
    let links: Array<{ text: string; href: string }> = [];
    let forms: InspectedPageResult["forms"] = [];
    let elements: SnapshotElement[] = [];
    let snapshotVersion = 1;
    let httpStatus: number | undefined;

    if (tab.url === "yourword://home") {
      const currentDraft = refreshedState.mockInputs[`${slot}:e1`] ?? "";
      headings = ["Welcome to Your Word", "Workspace Prompt Composer"];
      paragraphs = [
        "Built-in multi-tab browser workspace with Prompt Composer field (e1) and Submit Prompt button (e2).",
        currentDraft ? `Current Prompt Composer draft: ${currentDraft}` : "Prompt Composer is empty.",
      ];
      visibleText = [headings.join(" - "), ...paragraphs].join("\n").slice(0, maxChars);
      elements = HOME_COMPOSER_ELEMENTS.map((el) =>
        el.ref === "e1" ? { ...el, value: currentDraft } : el
      );
    } else if (finalLive) {
      headings = finalLive.headings;
      paragraphs = finalLive.paragraphs;
      cards = (finalLive.cards ?? []).map((c) => ({
        title: c.title,
        url: c.url,
        subtitle: c.subtitle,
        snippet: c.snippet,
      }));
      links = finalLive.links;
      forms = (finalLive.forms ?? []).map((f) => ({
        id: f.id,
        action: f.action,
        method: f.method,
        submitLabel: f.submitLabel,
      }));
      elements = finalLive.snapshot.elements;
      snapshotVersion = finalLive.snapshot.version;
      httpStatus = finalLive.httpStatus;
      visibleText = finalLive.snapshot.visibleTextExcerpt.slice(0, maxChars);
    } else if (mock) {
      headings = [mock.heading];
      paragraphs = mock.bodyParagraphs;
      elements = mock.elements.map((el) => {
        if (el.sensitiveRedacted) return el;
        const val = refreshedState.mockInputs[`${slot}:${el.ref}`];
        return val !== undefined ? { ...el, value: val } : el;
      });
      visibleText = [mock.heading, ...mock.bodyParagraphs].join("\n").slice(0, maxChars);
    }

    const injectionNotes = detectPromptInjectionMarkers(visibleText);
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "get_text",
      tab: slot,
      domain,
      argumentsRedacted: { tab: slot, maxChars },
      result: "allowed",
      summary:
        injectionNotes.length > 0
          ? `Inspected Tab ${slot} (${domain}); flagged untrusted injection marker.`
          : `Inspected Tab ${slot} (${domain}): ${visibleText.length} chars.`,
      approvedBy: "auto_policy",
    });

    return {
      ok: true,
      injectionNotes,
      data: {
        tab: slot,
        url: refreshedTab.url,
        domain,
        title: refreshedTab.title,
        state: refreshedTab.state,
        httpStatus,
        visibleText,
        headings,
        paragraphs,
        cards,
        links,
        forms,
        elements,
        snapshotVersion,
        injectionFlagged: injectionNotes.length > 0,
        injectionNotes,
      },
    };
  }

  async typeIntoField(
    slot: TabSlot,
    refOrLabel: string,
    text: string,
    opts?: {
      allowWorkspaceComposer?: boolean;
      allowAgentAutoActions?: boolean;
      sourceTab?: TabSlot;
    }
  ): Promise<ControlActionResult<{ ref: string; verifiedValue: string; tab: TabSlot }>> {
    const inspected = await this.readPage(slot, {
      allowUserRequestedPublicSearch: true,
      allowAgentAutoActions: opts?.allowAgentAutoActions,
    });
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    const domain = tab?.domain || (tab?.url === "yourword://home" ? "yourword.home" : "workspace");

    if (!tab) {
      return { ok: false, error: `Tab ${slot} does not exist.` };
    }

    if (
      !opts?.allowAgentAutoActions &&
      (!opts?.allowWorkspaceComposer || !isInteractiveWriteTarget(tab.url, domain))
    ) {
      const policy = this.checkDomainPolicy(slot, "interact", "type");
      if (!policy.ok) {
        return { ok: false, blocked: true, error: policy.reason };
      }
    }

    if (!inspected.ok || !inspected.data) {
      return {
        ok: false,
        blocked: inspected.blocked,
        requiresAttention: inspected.requiresAttention,
        error: inspected.error || `Cannot read elements on Tab ${slot}.`,
      };
    }

    const targetLower = refOrLabel.trim().toLowerCase();
    const candidates = inspected.data.elements.filter(
      (el) => el.tag === "input" || el.tag === "textarea" || el.role === "textbox"
    );
    const matched =
      candidates.find((el) => el.ref.toLowerCase() === targetLower) ??
      candidates.find((el) => (el.fieldName ?? "").toLowerCase() === targetLower) ??
      candidates.find(
        (el) =>
          el.name.toLowerCase().includes(targetLower) ||
          (el.placeholder ?? "").toLowerCase().includes(targetLower) ||
          (el.fieldName ?? "").toLowerCase().includes(targetLower)
      ) ??
      (targetLower === "prompt" || targetLower === "default" || targetLower === "search"
        ? candidates.find((el) => !el.sensitiveRedacted)
        : undefined);

    if (!matched) {
      return {
        ok: false,
        requiresAttention: true,
        error: `No accessible text input field matching "${refOrLabel}" was found on Tab ${slot} (${domain}).`,
      };
    }

    if (
      matched.sensitiveRedacted ||
      matched.type === "password" ||
      /password|secret|token|card|cvv|cvc|ssn/i.test(
        `${matched.name} ${matched.fieldName ?? ""} ${matched.placeholder ?? ""}`
      )
    ) {
      this.store.appendAudit({
        taskId: this.taskId,
        tool: "type",
        tab: slot,
        domain,
        argumentsRedacted: { tab: slot, ref: matched.ref, text: "[BLOCKED]" },
        result: "blocked",
        summary: `Refused to type into login/sensitive field ${matched.ref}.`,
        approvedBy: "system",
      });
      return {
        ok: false,
        blocked: true,
        error: `Safety boundary: Refused to read or enter credentials into password/login field "${matched.ref}". Complete login manually.`,
      };
    }

    this.store.setMockInputValue(slot, matched.ref, text);

    const observed = this.store.getState().mockInputs[`${slot}:${matched.ref}`];
    if (observed !== text) {
      return {
        ok: false,
        error: `Verification failed: field ${matched.ref} on Tab ${slot} did not retain the entered text.`,
      };
    }

    this.store.appendAudit({
      taskId: this.taskId,
      tool: "type",
      tab: slot,
      domain,
      argumentsRedacted: redactArguments({
        tab: slot,
        ref: matched.ref,
        length: text.length,
        sourceTab: opts?.sourceTab,
      }),
      result: "allowed",
      summary: `Entered ${text.length} chars into ${matched.name} (${matched.ref}) on Tab ${slot}.`,
      approvedBy: "auto_policy",
    });

    return {
      ok: true,
      data: { ref: matched.ref, verifiedValue: observed, tab: slot },
    };
  }

  async submitForm(
    slot: TabSlot,
    formId?: string,
    opts?: { allowAgentAutoActions?: boolean }
  ): Promise<ControlActionResult<{ formId: string; detail: string; url: string }>> {
    const inspected = await this.readPage(slot, {
      allowUserRequestedPublicSearch: true,
      allowAgentAutoActions: opts?.allowAgentAutoActions,
    });
    if (!inspected.ok || !inspected.data) {
      return { ok: false, blocked: inspected.blocked, error: inspected.error };
    }
    const targetForm =
      (formId
        ? inspected.data.forms.find((f) => f.id === formId)
        : inspected.data.forms[0]) ?? null;
    if (!targetForm) {
      return { ok: false, error: `No interactive HTML form found on Tab ${slot}.` };
    }
    const formEls = inspected.data.elements.filter((el) => el.formId === targetForm.id);
    if (isLoginOrAuthForm(formEls, targetForm.action, targetForm.submitLabel)) {
      const tab = this.store.getState().tabs.find((t) => t.slot === slot);
      const approved = await this.store.requestUserConfirmation({
        confirmationId: `conf_${Math.random().toString(36).slice(2, 9)}`,
        taskId: this.taskId,
        tab: slot,
        domain: tab?.domain || "workspace",
        tool: "click",
        reason: `Form on ${tab?.domain || "site"} targets ${targetForm.action} and appears to be a login, authentication, or payment action.`,
        actionSummary: `Submit "${targetForm.submitLabel || targetForm.id}" on Tab ${slot}`,
        argsRedacted: { tab: slot, formId: targetForm.id, action: targetForm.action },
      });
      if (!approved) {
        return {
          ok: false,
          deniedByUser: true,
          error: "Stopped before submitting login/auth form per user choice.",
        };
      }
    }

    const res = await this.store.submitPageForm(slot, targetForm.id);
    const afterTab = this.store.getState().tabs.find((t) => t.slot === slot);
    return {
      ok: res.ok,
      error: res.ok ? undefined : res.detail,
      data: {
        formId: targetForm.id,
        detail: res.detail,
        url: afterTab?.url ?? "",
      },
    };
  }

  async clickElement(
    slot: TabSlot,
    refOrLabel: string,
    opts?: { allowWorkspaceComposer?: boolean; allowAgentAutoActions?: boolean }
  ): Promise<ControlActionResult<{ ref: string; detail: string; navigatedUrl?: string }>> {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab) return { ok: false, error: `Tab ${slot} does not exist.` };
    const domain = tab.domain || (tab.url === "yourword://home" ? "yourword.home" : "workspace");

    const inspected = await this.readPage(slot, {
      allowUserRequestedPublicSearch: true,
      allowAgentAutoActions: opts?.allowAgentAutoActions,
    });
    if (!inspected.ok || !inspected.data) {
      return {
        ok: false,
        blocked: inspected.blocked,
        requiresAttention: inspected.requiresAttention,
        error: inspected.error,
      };
    }

    const q = refOrLabel.trim().toLowerCase();
    const matched =
      inspected.data.elements.find((el) => el.ref.toLowerCase() === q) ??
      inspected.data.elements.find((el) => el.interactive && el.name.toLowerCase().includes(q));

    if (!matched) {
      // Also check rich cards on the page (Bing results, HN threads, GitHub repos)
      const matchedCard = inspected.data.cards.find((c) =>
        c.title.toLowerCase().includes(q)
      );
      if (matchedCard) {
        const nav = await this.navigate(slot, matchedCard.url);
        if (!nav.ok) {
          return {
            ok: false,
            blocked: nav.blocked,
            requiresAttention: nav.requiresAttention,
            error: nav.error,
          };
        }
        return {
          ok: true,
          data: {
            ref: "card",
            detail: `Opened "${matchedCard.title}" -> ${nav.data?.tab.url}`,
            navigatedUrl: nav.data?.tab.url,
          },
        };
      }
      return {
        ok: false,
        requiresAttention: true,
        error: `No interactive link, card, or button matching "${refOrLabel}" found on Tab ${slot} (${domain}).`,
      };
    }

    // Link clicks follow links via real tab navigation
    if (matched.tag === "a" && matched.href) {
      if (isSensitiveActionButton(matched.name, domain).sensitive) {
        const approved = await this.store.requestUserConfirmation({
          confirmationId: `conf_${Math.random().toString(36).slice(2, 9)}`,
          taskId: this.taskId,
          tab: slot,
          domain,
          tool: "click",
          reason: `Link "${matched.name}" navigates to an authentication/login flow.`,
          actionSummary: `Open login link "${matched.name}" on Tab ${slot}`,
          argsRedacted: { tab: slot, label: matched.name, href: matched.href },
        });
        if (!approved) {
          return {
            ok: false,
            deniedByUser: true,
            error: `Stopped before opening login link "${matched.name}".`,
          };
        }
      }
      const nav = await this.navigate(slot, matched.href);
      if (!nav.ok) {
        return {
          ok: false,
          blocked: nav.blocked,
          requiresAttention: nav.requiresAttention,
          error: nav.error,
        };
      }
      return {
        ok: true,
        data: {
          ref: matched.ref,
          detail: `Followed link "${matched.name}" -> ${nav.data?.tab.url}`,
          navigatedUrl: nav.data?.tab.url,
        },
      };
    }

    if (
      !opts?.allowAgentAutoActions &&
      (!opts?.allowWorkspaceComposer || !isInteractiveWriteTarget(tab.url, domain))
    ) {
      const policy = this.checkDomainPolicy(slot, "interact", "click");
      if (!policy.ok) {
        return { ok: false, blocked: true, error: policy.reason };
      }
    }

    // Only gate logins, auth pages, and destructive actions per user preference
    const sensitivity = isSensitiveActionButton(matched.name, domain);
    let approvedBy: "auto_policy" | "user" = "auto_policy";
    if (sensitivity.sensitive || isSensitiveUrlOrDomain(tab.url)) {
      const approved = await this.store.requestUserConfirmation({
        confirmationId: `conf_${Math.random().toString(36).slice(2, 9)}`,
        taskId: this.taskId,
        tab: slot,
        domain,
        tool: "click",
        reason:
          sensitivity.reason ||
          `Clicking "${matched.name}" on login/sensitive domain ${domain} requires explicit confirmation.`,
        actionSummary: `Click "${matched.name}" (${matched.ref}) on Tab ${slot}`,
        argsRedacted: { tab: slot, ref: matched.ref, label: matched.name },
      });

      if (!approved) {
        this.store.appendAudit({
          taskId: this.taskId,
          tool: "click",
          tab: slot,
          domain,
          argumentsRedacted: { tab: slot, ref: matched.ref, label: matched.name },
          result: "denied",
          summary: `User denied clicking "${matched.name}" on Tab ${slot}.`,
          approvedBy: "denied",
        });
        return {
          ok: false,
          deniedByUser: true,
          error: `Stopped before clicking "${matched.name}": user did not approve action.`,
        };
      }
      approvedBy = "user";
    }

    const res = await this.store.clickPageElement(slot, matched.ref);
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "click",
      tab: slot,
      domain,
      argumentsRedacted: { tab: slot, ref: matched.ref, label: matched.name },
      result: approvedBy === "user" ? "confirmed" : "allowed",
      summary: res.detail,
      approvedBy,
    });
    return { ok: res.ok, data: { ref: matched.ref, detail: res.detail } };
  }

  async tapElement(slot: TabSlot, refOrLabel: string) {
    return this.clickElement(slot, refOrLabel);
  }

  async selectOption(
    slot: TabSlot,
    refOrLabel: string,
    value: string,
    opts?: { allowAgentAutoActions?: boolean }
  ): Promise<ControlActionResult<{ ref: string; value: string }>> {
    const policy = this.checkDomainPolicy(slot, "interact", "select", {
      allowAgentAutoActions: opts?.allowAgentAutoActions,
    });
    if (!policy.ok) return { ok: false, blocked: true, error: policy.reason };

    const inspected = await this.readPage(slot, {
      allowAgentAutoActions: opts?.allowAgentAutoActions,
    });
    if (!inspected.ok || !inspected.data) {
      return { ok: false, error: inspected.error };
    }

    const q = refOrLabel.trim().toLowerCase();
    const comboboxes = inspected.data.elements.filter(
      (el) => el.tag === "select" || el.role === "combobox"
    );
    const matched =
      comboboxes.find(
        (el) =>
          el.ref.toLowerCase() === q ||
          el.name.toLowerCase().includes(q) ||
          (el.fieldName ?? "").toLowerCase() === q
      ) ?? (q === "default" || q === "select" ? comboboxes[0] : undefined);
    if (!matched) {
      return { ok: false, error: `No select/dropdown matching "${refOrLabel}" found on Tab ${slot}.` };
    }

    const matchedValue =
      matched.options?.find((opt) => opt.toLowerCase() === value.trim().toLowerCase()) ??
      value;
    const res = this.store.selectPageOption(slot, matched.ref, matchedValue);
    if (!res.ok) return { ok: false, error: res.detail };

    this.store.appendAudit({
      taskId: this.taskId,
      tool: "select",
      tab: slot,
      domain: policy.domain,
      argumentsRedacted: { tab: slot, ref: matched.ref, value: matchedValue },
      result: "allowed",
      summary: res.detail,
      approvedBy: "auto_policy",
    });
    return { ok: true, data: { ref: matched.ref, value: matchedValue } };
  }

  scroll(
    slot: TabSlot,
    direction: "up" | "down" | "top" | "bottom",
    amount = 400
  ): ControlActionResult<{ slot: TabSlot; offset: number }> {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab || tab.state === "empty") {
      return { ok: false, error: `Tab ${slot} is empty and cannot scroll.` };
    }
    const nextOffset = this.store.scrollTab(slot, direction, amount);
    this.store.appendAudit({
      taskId: this.taskId,
      tool: "scroll",
      tab: slot,
      domain: tab.domain || "workspace",
      argumentsRedacted: { tab: slot, direction, amount, offset: nextOffset },
      result: "allowed",
      summary: `Scrolled Tab ${slot} ${direction} to offset ${nextOffset}px.`,
      approvedBy: "auto_policy",
    });
    return { ok: true, data: { slot, offset: nextOffset } };
  }

  async copyPageUrl(slot: TabSlot): Promise<ControlActionResult<{ url: string }>> {
    const tab = this.store.getState().tabs.find((t) => t.slot === slot);
    if (!tab || !tab.url) {
      return { ok: false, error: `Tab ${slot} does not have an active URL.` };
    }
    const copied = await this.store.copyPageUrl(slot);
    return { ok: true, data: { url: copied } };
  }

  listBookmarks(): SavedBookmarkView[] {
    return this.store.getState().bookmarks;
  }

  manageBookmark(
    action: "add" | "remove",
    url: string,
    title?: string
  ): ControlActionResult<{ bookmarks: SavedBookmarkView[] }> {
    const exists = this.store.getState().bookmarks.some((b) => b.url === url);
    if (action === "add" && !exists) {
      this.store.toggleBookmark(url, title || url);
    } else if (action === "remove" && exists) {
      this.store.toggleBookmark(url, title || url);
    }
    return { ok: true, data: { bookmarks: this.store.getState().bookmarks } };
  }

  async transferText(
    sourceSlot: TabSlot,
    targetSlot: TabSlot,
    targetFieldRefOrLabel: string,
    textToTransfer?: string,
    opts?: { allowAgentAutoActions?: boolean }
  ): Promise<ControlActionResult<{ transferredLength: number; targetRef: string }>> {
    const srcRead = await this.readPage(sourceSlot, {
      allowAgentAutoActions: opts?.allowAgentAutoActions ?? true,
    });
    if (!srcRead.ok || !srcRead.data) {
      return { ok: false, blocked: srcRead.blocked, error: srcRead.error };
    }
    const payload = (textToTransfer ?? srcRead.data.visibleText).trim();
    if (!payload) {
      return { ok: false, error: `No text available on Tab ${sourceSlot} to transfer.` };
    }
    return this.typeIntoField(targetSlot, targetFieldRefOrLabel, payload, {
      sourceTab: sourceSlot,
      allowWorkspaceComposer: true,
      allowAgentAutoActions: opts?.allowAgentAutoActions ?? true,
    }).then((res) =>
      res.ok && res.data
        ? {
            ok: true,
            data: { transferredLength: res.data.verifiedValue.length, targetRef: res.data.ref },
          }
        : {
            ok: false,
            blocked: res.blocked,
            requiresAttention: res.requiresAttention,
            error: res.error,
          }
    );
  }
}
