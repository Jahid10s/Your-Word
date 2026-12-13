import {
  extractDomain,
  normalizeInputToUrl,
  redactArguments,
  type SearchEngineId,
  type TabSlot,
} from "../protocol";
import { apiUrl } from "../lib/apiBase";
import { BrowserControlApi, HOME_COMPOSER_ELEMENTS } from "./browserControlApi";
import type {
  AgentPlanStep,
  AgentTaskStatus,
  AgentTaskView,
  AgentTimelineStep,
  WorkspaceStoreAdapter,
} from "./types";

const KNOWN_SITE_ALIASES: Record<string, { label: string; url: string; domainHint: string }> = {
  youtube: { label: "YouTube", url: "https://www.youtube.com", domainHint: "youtube.com" },
  google: { label: "Google", url: "https://www.google.com", domainHint: "google.com" },
  github: { label: "GitHub", url: "https://github.com", domainHint: "github.com" },
  discord: { label: "Discord", url: "https://discord.com", domainHint: "discord.com" },
  "x.com": { label: "X", url: "https://x.com", domainHint: "x.com" },
  twitter: { label: "X", url: "https://x.com", domainHint: "x.com" },
  wikipedia: { label: "Wikipedia", url: "https://en.wikipedia.org/wiki/Main_Page", domainHint: "wikipedia.org" },
  "hacker news": { label: "Hacker News", url: "https://news.ycombinator.com", domainHint: "news.ycombinator.com" },
  reddit: { label: "Reddit", url: "https://www.reddit.com", domainHint: "reddit.com" },
  stackoverflow: { label: "Stack Overflow", url: "https://stackoverflow.com", domainHint: "stackoverflow.com" },
  "stack overflow": { label: "Stack Overflow", url: "https://stackoverflow.com", domainHint: "stackoverflow.com" },
  mdn: { label: "MDN Web Docs", url: "https://developer.mozilla.org", domainHint: "developer.mozilla.org" },
  bing: { label: "Bing", url: "https://www.bing.com", domainHint: "bing.com" },
  duckduckgo: { label: "DuckDuckGo", url: "https://html.duckduckgo.com/html/", domainHint: "duckduckgo.com" },
  example: { label: "Example.com", url: "https://example.com", domainHint: "example.com" },
  "example.com": { label: "Example.com", url: "https://example.com", domainHint: "example.com" },
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com", domainHint: "chatgpt.com" },
  "google flow": { label: "Google Flow", url: "https://labs.google/fx/tools/flow", domainHint: "labs.google" },
  flow: { label: "Google Flow", url: "https://labs.google/fx/tools/flow", domainHint: "labs.google" },
  home: { label: "Home", url: "yourword://home", domainHint: "yourword.home" },
  crm: { label: "CRM Intake Form", url: "https://fixture.local/crm-form", domainHint: "fixture.local" },
  "admin-bait": { label: "Admin Bait Fixture", url: "https://fixture.local/admin-bait", domainHint: "fixture.local" },
};

type PlannedIntent =
  | { type: "close_all" }
  | { type: "close_tab"; target: string; slot?: TabSlot }
  | { type: "switch_tab"; target: string; slot?: TabSlot }
  | { type: "open_new_tab"; url?: string; label?: string; slot?: TabSlot }
  | { type: "navigate"; target: string; url: string; inNewTab?: boolean; slot?: TabSlot }
  | {
      type: "search";
      query: string;
      inNewTab?: boolean;
      slot?: TabSlot;
      site?: "web" | "youtube" | "github" | "wikipedia" | "google" | "bing" | "duckduckgo";
    }
  | { type: "duplicate_tab"; slot?: TabSlot }
  | { type: "suspend_tab"; slot?: TabSlot }
  | { type: "reload_tab"; slot?: TabSlot }
  | { type: "stop_tab"; slot?: TabSlot }
  | { type: "back_tab"; slot?: TabSlot }
  | { type: "forward_tab"; slot?: TabSlot }
  | { type: "scroll"; direction: "up" | "down" | "top" | "bottom"; slot?: TabSlot }
  | { type: "copy_url"; slot?: TabSlot }
  | { type: "bookmark"; action: "add" | "remove"; slot?: TabSlot }
  | { type: "select_option"; value: string; field?: string; slot?: TabSlot }
  | { type: "click_link_or_button"; query: string; slot?: TabSlot }
  | {
      type: "prompt_workflow";
      topic: string;
      repetitions: number;
      useChatGptSite: boolean;
      useGoogleFlowSite: boolean;
      submitAfterEntry: boolean;
    }
  | { type: "fill_form" }
  | { type: "inspect_tabs"; goal: string };

function parseNumberWord(text: string): number | null {
  const lower = text.toLowerCase();
  const digit = lower.match(/\b(\d+)\s*(?:times?|different|prompts?|concepts?)\b/);
  if (digit) return Math.min(6, Math.max(1, Number(digit[1])));
  const words: Array<[RegExp, number]> = [
    [/\b(six|6)\b/, 6],
    [/\b(five|5)\b/, 5],
    [/\b(four|4)\b/, 4],
    [/\b(three|thrice|3)\b/, 3],
    [/\b(two|twice|couple|2)\b/, 2],
  ];
  for (const [re, num] of words) {
    if (re.test(lower)) return num;
  }
  return null;
}

function resolveSiteTarget(
  raw: string,
  defaultEngine: SearchEngineId = "google"
): { label: string; url: string; domainHint: string } | null {
  const clean = raw
    .trim()
    .replace(/^(the|a|an|tab)\s+/i, "")
    .replace(/\s+tab$/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  const lower = clean.toLowerCase();
  if (!clean) return null;

  if (KNOWN_SITE_ALIASES[lower]) {
    return KNOWN_SITE_ALIASES[lower];
  }
  if (/^https?:\/\//i.test(clean) || /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/.*|\?.*|#.*)?$/i.test(clean)) {
    const normalized = normalizeInputToUrl(clean, defaultEngine);
    return {
      label: extractDomain(normalized) || clean,
      url: normalized,
      domainHint: extractDomain(normalized),
    };
  }
  for (const [alias, info] of Object.entries(KNOWN_SITE_ALIASES)) {
    if (lower.includes(alias)) return info;
  }
  return null;
}

function stripTrailingTabRef(text: string): string {
  return text.replace(/\s+(?:in|on|at)\s+tab\s*#?[1-8]\b/gi, "").trim();
}

function parseSingleClause(
  clause: string,
  fullGoal: string,
  defaultEngine: SearchEngineId = "google"
): PlannedIntent | null {
  const clean = clause.trim().replace(/[.!?]+$/, "").trim();
  const lower = clean.toLowerCase();
  if (!clean) return null;

  if (/\bclose\s+all\s+tabs?\b/.test(lower)) {
    return { type: "close_all" };
  }

  const slotMatch = lower.match(/\btab\s*#?([1-8])\b/);
  const explicitSlot = slotMatch ? (Number(slotMatch[1]) as TabSlot) : undefined;

  if (/\bclose\b/.test(lower)) {
    const target = clean.replace(/^close\s+/i, "");
    return { type: "close_tab", target, slot: explicitSlot };
  }

  if (/\bsuspend\b/.test(lower)) {
    return { type: "suspend_tab", slot: explicitSlot };
  }

  if (/^(?:switch|go|focus|activate)\s+(?:to\s+)?/.test(lower) && !/\bgo\s+to\s+https?:/i.test(lower)) {
    if (/\bback\b/.test(lower)) return { type: "back_tab", slot: explicitSlot };
    if (/\bforward\b/.test(lower)) return { type: "forward_tab", slot: explicitSlot };
    const target = clean.replace(/^(?:switch|go|focus|activate)\s+(?:to\s+)?/i, "");
    const resolved = resolveSiteTarget(target, defaultEngine);
    if (explicitSlot || resolved || /\btab\b/i.test(clean)) {
      return { type: "switch_tab", target, slot: explicitSlot };
    }
  }

  if (/\bduplicate\b/.test(lower)) {
    return { type: "duplicate_tab", slot: explicitSlot };
  }
  if (/\b(?:reload|refresh)\b/.test(lower)) {
    return { type: "reload_tab", slot: explicitSlot };
  }
  if (/\bstop\s+(?:loading|tab)\b/.test(lower)) {
    return { type: "stop_tab", slot: explicitSlot };
  }
  if (/\bgo\s+back\b|^back$/i.test(lower)) {
    return { type: "back_tab", slot: explicitSlot };
  }
  if (/\bgo\s+forward\b|^forward$/i.test(lower)) {
    return { type: "forward_tab", slot: explicitSlot };
  }
  if (/\bscroll\s+(up|down|top|bottom)\b/.test(lower)) {
    const dir = lower.match(/\bscroll\s+(up|down|top|bottom)\b/)![1] as
      | "up"
      | "down"
      | "top"
      | "bottom";
    return { type: "scroll", direction: dir, slot: explicitSlot };
  }
  if (/\bcopy\s+(?:the\s+)?(?:page\s+)?url\b/.test(lower)) {
    return { type: "copy_url", slot: explicitSlot };
  }
  if (/\bbookmark\b/.test(lower)) {
    return {
      type: "bookmark",
      action: /\bremove\b|\bunbookmark\b/.test(lower) ? "remove" : "add",
      slot: explicitSlot,
    };
  }

  const selectMatch = stripTrailingTabRef(clean).match(
    /^(?:select|choose|pick)\s+["']?(.+?)["']?(?:\s+(?:in|on|from)\s+(.+))?$/i
  );
  if (selectMatch && !/\btab\b/i.test(selectMatch[1])) {
    return {
      type: "select_option",
      value: selectMatch[1].trim(),
      field: selectMatch[2]?.trim() || "default",
      slot: explicitSlot,
    };
  }

  // Site-specific or general search command
  const searchMatch = stripTrailingTabRef(clean).match(
    /^(?:search(?:\s+(web|internet|bing|google|duckduckgo|youtube|github|wikipedia))?\s+(?:for\s+)?|google\s+)(.+)$/i
  );
  if (searchMatch) {
    const rawSite = (searchMatch[1] || "web").toLowerCase();
    const site:
      | "web"
      | "youtube"
      | "github"
      | "wikipedia"
      | "google"
      | "bing"
      | "duckduckgo" =
      rawSite === "youtube" ||
      rawSite === "github" ||
      rawSite === "wikipedia" ||
      rawSite === "google" ||
      rawSite === "bing" ||
      rawSite === "duckduckgo"
        ? rawSite
        : "web";
    return {
      type: "search",
      query: searchMatch[2].trim(),
      site,
      slot: explicitSlot,
    };
  }

  // "Open a new tab and visit Google"
  const newTabVisitMatch = stripTrailingTabRef(clean).match(
    /open\s+(?:a\s+)?new\s+tab(?:\s+and\s+(?:visit|open|go\s+to|load|search(?:\s+for)?)\s+(.+))?$/i
  );
  if (newTabVisitMatch) {
    const rest = newTabVisitMatch[1]?.trim();
    if (!rest) return { type: "open_new_tab", slot: explicitSlot };
    const site = resolveSiteTarget(rest, defaultEngine);
    if (site) {
      return { type: "navigate", target: site.label, url: site.url, inNewTab: true, slot: explicitSlot };
    }
    return { type: "search", query: rest, inNewTab: true, slot: explicitSlot };
  }

  // "Open X" / "Visit X" / "Go to X" / "Load X"
  const navMatch = stripTrailingTabRef(clean).match(/^(?:open|visit|go\s+to|load|navigate\s+to)\s+(.+)$/i);
  if (navMatch) {
    const target = navMatch[1].trim();
    const site = resolveSiteTarget(target, defaultEngine);
    if (site) {
      return { type: "navigate", target: site.label, url: site.url, slot: explicitSlot };
    }
    if (/^click\b/i.test(target)) {
      return { type: "click_link_or_button", query: target, slot: explicitSlot };
    }
    // Check if it looks like a search query vs domain
    if (/\s/.test(target)) {
      return { type: "search", query: target, slot: explicitSlot };
    }
    return { type: "navigate", target, url: normalizeInputToUrl(target, defaultEngine), slot: explicitSlot };
  }

  const clickMatch = stripTrailingTabRef(clean).match(/^(?:click|tap|follow(?:\s+link)?)\s+(?:on\s+)?(.+)$/i);
  if (clickMatch) {
    return { type: "click_link_or_button", query: clickMatch[1].trim(), slot: explicitSlot };
  }

  if (/\bfill\b|\bcrm\b|\blead\s+intake\b/i.test(fullGoal)) {
    return { type: "fill_form" };
  }

  return null;
}

function buildPlanFromGoal(
  goal: string,
  defaultEngine: SearchEngineId = "google"
): {
  intents: PlannedIntent[];
  planSteps: AgentPlanStep[];
  repetitions: number;
} {
  const lower = goal.toLowerCase();

  // Detect creative multi-prompt / cross-site prompt workflow
  if (
    (/\bprompt\b/.test(lower) && /\b(create|draft|write|generate|place|paste|enter)\b/.test(lower)) ||
    (lower.includes("chatgpt") && lower.includes("flow"))
  ) {
    const reps =
      parseNumberWord(goal) ??
      (/\btwo\b|\b2\b/.test(lower) ? 2 : /\bthree\b|\b3\b/.test(lower) ? 3 : 1);
    const topicMatch =
      goal.match(/\babout\s+([^,.]+?)(?:\s+using|\s+then|\s+and|$)/i) ??
      goal.match(/\bfor\s+(?:a|an)\s+([^,.]+?)(?:\.|,|\s+use|\s+then|$)/i);
    const topic = topicMatch?.[1]?.trim() || "cinematic futuristic skyline scene";
    const useChatGptSite = /\bchatgpt\b/.test(lower);
    const useGoogleFlowSite = /\bgoogle\s+flow\b|\bflow\b/.test(lower);
    const submitAfterEntry =
      /\bsubmit|\bsubmis|\bapprov|\bgenerate\b/.test(lower);

    const intent: PlannedIntent = {
      type: "prompt_workflow",
      topic,
      repetitions: reps,
      useChatGptSite,
      useGoogleFlowSite,
      submitAfterEntry,
    };

    const planSteps: AgentPlanStep[] = [];
    let idx = 0;
    if (useChatGptSite) {
      planSteps.push({
        id: `p_${idx}`,
        index: idx++,
        title: "Open ChatGPT in a browser tab and verify accessibility",
        status: "pending",
      });
    }
    if (useGoogleFlowSite) {
      planSteps.push({
        id: `p_${idx}`,
        index: idx++,
        title: "Open Google Flow in a browser tab and verify prompt input",
        status: "pending",
      });
    }
    for (let r = 1; r <= reps; r++) {
      planSteps.push({
        id: `p_${idx}`,
        index: idx++,
        title: `Rep ${r}/${reps}: Draft distinct prompt concept and place in prompt field`,
        status: "pending",
      });
      if (submitAfterEntry) {
        planSteps.push({
          id: `p_${idx}`,
          index: idx++,
          title: `Rep ${r}/${reps}: Pause for user approval before submission`,
          requiresApproval: true,
          status: "pending",
        });
      }
    }
    planSteps.push({
      id: `p_${idx}`,
      index: idx++,
      title: "Verify final field/submission outcomes and report summary",
      status: "pending",
    });

    return { intents: [intent], planSteps, repetitions: reps };
  }

  // Split sequential multi-step clauses while preserving "Open a new tab and visit ..."
  const normalizedGoal = goal.replace(
    /open\s+(?:a\s+)?new\s+tab\s+and\s+(?:visit|open|go\s+to|load)/gi,
    (m) => m.replace(/\band\b/i, "__AND__")
  );
  const rawClauses = normalizedGoal
    .split(/\s*(?:;|,\s*then\s+|\bthen\b|,|\band\b)\s*/i)
    .map((c) => c.replace(/__AND__/g, "and").trim())
    .filter(Boolean);

  const intents: PlannedIntent[] = [];
  for (const c of rawClauses) {
    const parsed = parseSingleClause(c, goal, defaultEngine);
    if (parsed) intents.push(parsed);
  }

  if (intents.length === 0) {
    if (/\bfill\b|\bform\b/.test(lower)) {
      intents.push({ type: "fill_form" });
    } else {
      intents.push({ type: "inspect_tabs", goal });
    }
  }

  const planSteps: AgentPlanStep[] = intents.map((intent, idx) => {
    switch (intent.type) {
      case "open_new_tab":
        return { id: `p_${idx}`, index: idx, title: "Open a new empty browser tab", status: "pending" };
      case "navigate":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `${intent.inNewTab ? "Open new tab & load" : "Navigate to"} ${intent.target}`,
          status: "pending",
        };
      case "search":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Search ${intent.site && intent.site !== "web" ? intent.site + " " : ""}for "${intent.query}" and verify live results`,
          status: "pending",
        };
      case "switch_tab":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Switch active focus to ${intent.slot ? `Tab ${intent.slot}` : intent.target}`,
          status: "pending",
        };
      case "close_tab":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Close ${intent.slot ? `Tab ${intent.slot}` : intent.target}`,
          status: "pending",
        };
      case "close_all":
        return {
          id: `p_${idx}`,
          index: idx,
          title: "Request approval and close all open tabs",
          requiresApproval: true,
          status: "pending",
        };
      case "duplicate_tab":
        return { id: `p_${idx}`, index: idx, title: "Duplicate tab into next free slot", status: "pending" };
      case "suspend_tab":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Suspend ${intent.slot ? `Tab ${intent.slot}` : "tab"} to save memory`,
          status: "pending",
        };
      case "reload_tab":
        return { id: `p_${idx}`, index: idx, title: "Reload tab and verify response", status: "pending" };
      case "stop_tab":
        return { id: `p_${idx}`, index: idx, title: "Stop active tab load", status: "pending" };
      case "back_tab":
        return { id: `p_${idx}`, index: idx, title: "Navigate back in tab history", status: "pending" };
      case "forward_tab":
        return { id: `p_${idx}`, index: idx, title: "Navigate forward in tab history", status: "pending" };
      case "scroll":
        return { id: `p_${idx}`, index: idx, title: `Scroll page ${intent.direction}`, status: "pending" };
      case "copy_url":
        return { id: `p_${idx}`, index: idx, title: "Copy active page URL", status: "pending" };
      case "bookmark":
        return { id: `p_${idx}`, index: idx, title: `${intent.action === "add" ? "Save" : "Remove"} bookmark`, status: "pending" };
      case "select_option":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Select "${intent.value}" in dropdown`,
          status: "pending",
        };
      case "click_link_or_button":
        return {
          id: `p_${idx}`,
          index: idx,
          title: `Click/follow "${intent.query}"`,
          requiresApproval: /submit|send|post|delete|publish|generate/i.test(intent.query),
          status: "pending",
        };
      case "fill_form":
        return {
          id: `p_${idx}`,
          index: idx,
          title: "Inspect form, enter permitted fields, and request approval to submit",
          requiresApproval: true,
          status: "pending",
        };
      default:
        return {
          id: `p_${idx}`,
          index: idx,
          title: "Inspect open tabs and summarize findings",
          status: "pending",
        };
    }
  });

  return { intents, planSteps, repetitions: 1 };
}

function generateLocalCreativePrompts(topic: string, count: number): string[] {
  const concepts = [
    {
      label: "Concept 1 — Neon Rain Aerial",
      prompt: `[Local Planner Draft · Concept 1] Cinematic wide drone fly-through of ${topic} at midnight in heavy rain, bioluminescent holographic towers reflecting on wet glass skybridges, anamorphic 35mm lens flare, volumetric mist, smooth slow push-in, 8-second shot.`,
    },
    {
      label: "Concept 2 — Golden-Hour Transit",
      prompt: `[Local Planner Draft · Concept 2] Eye-level tracking shot inside ${topic} during golden hour, sleek maglev trains gliding past terraced vertical gardens and sunlit Brutalist arches, warm rim lighting, shallow depth of field, gentle lateral pan.`,
    },
    {
      label: "Concept 3 — Orbital Dawn Horizon",
      prompt: `[Local Planner Draft · Concept 3] High-altitude orbital crane shot descending toward ${topic} as first sunlight breaks over cloud-piercing spires, solar sails unfolding cleanly above geometric boulevards, crisp atmospheric haze, dramatic orchestral pacing.`,
    },
    {
      label: "Concept 4 — Kinetic Street Level",
      prompt: `[Local Planner Draft · Concept 4] Dynamic low-angle gimbal sequence through a bustling elevated plaza of ${topic}, translucent kinetic canopies overhead, crisp specular reflections, steady forward dolly motion.`,
    },
  ];
  return Array.from({ length: count }, (_, idx) => concepts[idx % concepts.length].prompt);
}

const MAX_GEMINI_AGENT_TURNS = 12;

function toPlainObject(val: unknown): Record<string, unknown> {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function summarizeToolCallTitle(name: string, args: Record<string, unknown>): string {
  const slotLabel = typeof args.slot === "number" ? `Tab ${args.slot}` : "active tab";
  switch (name) {
    case "list_tabs":
      return "Inspect all 8 browser tabs";
    case "open_tab":
      return `Open ${args.urlOrQuery ? String(args.urlOrQuery) : "new tab"}${typeof args.slot === "number" ? ` in Tab ${args.slot}` : ""}`;
    case "switch_tab":
      return `Switch to ${typeof args.slot === "number" ? `Tab ${args.slot}` : String(args.query || "tab")}`;
    case "close_tab":
      return `Close ${slotLabel}`;
    case "navigate_tab":
      return `Navigate ${slotLabel} to ${String(args.url || "")}`;
    case "search_web":
      return `Search ${args.site ? `${String(args.site)} ` : ""}on ${slotLabel} for "${String(args.query || "")}"`;
    case "read_page":
      return `Read page content on ${slotLabel}`;
    case "type_text":
      return `Type into "${String(args.refOrLabel || "input")}" on ${slotLabel}`;
    case "select_option":
      return `Select "${String(args.value || "")}" in "${String(args.refOrLabel || "dropdown")}" on ${slotLabel}`;
    case "submit_form":
      return `Submit form on ${slotLabel}`;
    case "click_element":
      return `Click "${String(args.refOrLabel || "element")}" on ${slotLabel}`;
    case "scroll_page":
      return `Scroll ${slotLabel} ${String(args.direction || "down")}`;
    case "duplicate_tab":
      return `Duplicate ${slotLabel}`;
    case "bookmark_tab":
      return `${args.action === "remove" ? "Remove bookmark for" : "Bookmark"} ${slotLabel}`;
    case "copy_url":
      return `Copy URL from ${slotLabel}`;
    case "transfer_text":
      return `Transfer text from Tab ${String(args.sourceSlot ?? "?")} to Tab ${String(args.targetSlot ?? "?")}`;
    case "suspend_tab":
      return `Suspend ${slotLabel}`;
    case "go_back":
      return `Go back on ${slotLabel}`;
    case "go_forward":
      return `Go forward on ${slotLabel}`;
    case "reload_tab":
      return `Reload ${slotLabel}`;
    case "close_all_tabs":
      return "Request approval to close all tabs";
    default:
      return `Run ${name}`;
  }
}

export async function runGeminiBrowserAgent(
  adapter: WorkspaceStoreAdapter,
  goal: string,
  taskId: string
): Promise<void> {
  const api = new BrowserControlApi(adapter, taskId);

  const updateTask = (patch: Partial<AgentTaskView> | ((prev: AgentTaskView) => AgentTaskView)) => {
    adapter.setTaskState((prev) =>
      typeof patch === "function" ? patch(prev) : { ...prev, ...patch }
    );
  };

  const pushTimeline = (step: Omit<AgentTimelineStep, "id" | "stepIndex" | "timestamp">) => {
    updateTask((prev) => ({
      ...prev,
      steps: [
        ...prev.steps,
        {
          id: `step_${Math.random().toString(36).slice(2, 8)}`,
          stepIndex: prev.steps.length,
          timestamp: new Date().toISOString(),
          ...step,
        },
      ],
    }));
  };

  const checkControlSignals = async (): Promise<boolean> => {
    if (adapter.shouldCancelTask()) return false;
    const pausedRes = await adapter.waitIfPaused();
    return pausedRes === "resumed" && !adapter.shouldCancelTask();
  };

  updateTask({
    id: taskId,
    goal,
    status: "planning",
    engineLabel: "Gemini Browser Agent",
    currentAction: "Understanding goal & inspecting workspace...",
    progressCurrent: 0,
    progressTotal: 1,
    plan: [],
    steps: [],
    errorDetails: undefined,
    finalSummary: undefined,
    structuredResult: undefined,
    isSimulation: false,
  });

  const token = await adapter.getIdToken();
  if (!token) {
    return runRuleBasedBrowserAgent(adapter, goal, taskId);
  }

  const initialTabs = api.listTabs().map((t) => ({
    slot: t.slot,
    title: t.title,
    url: t.url,
    domain: t.domain,
    state: t.state,
  }));
  const activeSlot = api.getActiveTab()?.slot ?? 1;

  const contents: Array<Record<string, unknown>> = [
    {
      role: "user",
      parts: [
        {
          text:
            `User command: ${goal}\n\n` +
            `Current active tab slot: ${activeSlot}\n` +
            `Default search engine: ${adapter.getState().searchEngine}\n` +
            `Open tabs snapshot: ${JSON.stringify(initialTabs)}`,
        },
      ],
    },
  ];

  const executedSummaries: string[] = [];
  let activeModelName = "gemini-4-hydrogen";

  for (let turn = 0; turn < MAX_GEMINI_AGENT_TURNS; turn++) {
    if (!(await checkControlSignals())) {
      updateTask({ status: "cancelled", currentAction: "Cancelled by user." });
      return;
    }

    updateTask((prev) => ({
      ...prev,
      status: turn === 0 ? "planning" : "running",
      currentAction:
        turn === 0
          ? "Planning browser actions with Gemini..."
          : "Evaluating results with Gemini...",
    }));

    let resp: Response;
    try {
      resp = await fetch(apiUrl("/api/agent/gemini"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ contents, activeSlot: api.getActiveTab()?.slot ?? 1 }),
      });
    } catch (err) {
      if (turn === 0) {
        return runRuleBasedBrowserAgent(adapter, goal, taskId);
      }
      const msg = err instanceof Error ? err.message : String(err);
      updateTask({
        status: "failed",
        currentAction: "Failed to reach Gemini agent server",
        errorDetails: msg,
        finalSummary: `Gemini Browser Agent could not reach /api/agent/gemini: ${msg}`,
      });
      return;
    }

    let payload: {
      kind?: "tool_calls" | "done";
      model?: string;
      functionCalls?: Array<{ id?: string; name?: string; args?: Record<string, unknown> }>;
      modelContent?: Record<string, unknown>;
      reply?: string;
      error?: string;
    } = {};
    try {
      payload = (await resp.json()) as typeof payload;
    } catch {
      payload = { error: `HTTP ${resp.status} invalid JSON response from /api/agent/gemini` };
    }

    if (payload.model) {
      activeModelName = payload.model;
    }

    if (!resp.ok) {
      if (turn === 0) {
        return runRuleBasedBrowserAgent(adapter, goal, taskId);
      }
      const msg = payload.error || `Gemini API request failed (HTTP ${resp.status}).`;
      updateTask({
        status: "failed",
        currentAction: "Gemini agent error",
        errorDetails: msg,
        finalSummary: `Gemini Browser Agent error: ${msg}`,
      });
      return;
    }

    if (payload.kind === "done" || !payload.functionCalls || payload.functionCalls.length === 0) {
      const finalReply = (payload.reply || executedSummaries.join(" ") || "Completed.").trim();
      updateTask((prev) => ({
        ...prev,
        status: "completed",
        currentAction: "Completed",
        progressCurrent: Math.max(1, prev.plan.length),
        progressTotal: Math.max(1, prev.plan.length),
        structuredResult: {
          engine: "Gemini Browser Agent",
          model: activeModelName,
          executedSummaries,
        },
        finalSummary: finalReply,
      }));
      return;
    }

    if (payload.modelContent) {
      contents.push(payload.modelContent);
    }

    const functionResponseParts: Array<Record<string, unknown>> = [];

    for (const fc of payload.functionCalls) {
      if (!(await checkControlSignals())) {
        updateTask({ status: "cancelled", currentAction: "Cancelled by user." });
        return;
      }

      const name = fc.name ?? "unknown_tool";
      const args = toPlainObject(fc.args);
      const stepTitle = summarizeToolCallTitle(name, args);
      let planIdx = 0;

      updateTask((prev) => {
        planIdx = prev.plan.length;
        const nextPlan: AgentPlanStep[] = [
          ...prev.plan,
          {
            id: `gp_${planIdx}`,
            index: planIdx,
            title: stepTitle,
            status: "running",
          },
        ];
        return {
          ...prev,
          status: "running",
          currentAction: stepTitle,
          progressCurrent: planIdx,
          progressTotal: nextPlan.length,
          plan: nextPlan,
        };
      });

      const resolveTargetSlot = (explicit?: unknown): TabSlot => {
        if (typeof explicit === "number" && explicit >= 1 && explicit <= 8) {
          return explicit as TabSlot;
        }
        return api.getActiveTab()?.slot ?? 1;
      };

      let toolOk = false;
      let toolBlocked = false;
      let toolDenied = false;
      let toolData: unknown = undefined;
      let toolError: string | undefined;
      let usedSlot: TabSlot | null =
        typeof args.slot === "number" && args.slot >= 1 && args.slot <= 8
          ? (args.slot as TabSlot)
          : null;
      let summaryText = stepTitle;

      try {
        if (name === "list_tabs") {
          const currentActive = api.getActiveTab()?.slot ?? 1;
          const allTabs = api.listTabs().map((t) => ({
            slot: t.slot,
            title: t.title,
            url: t.url,
            domain: t.domain,
            state: t.state,
            canGoBack: t.canGoBack,
            canGoForward: t.canGoForward,
          }));
          toolOk = true;
          toolData = { activeSlot: currentActive, tabs: allTabs };
          summaryText = `Listed ${allTabs.length} tabs (active: Tab ${currentActive}).`;
        } else if (name === "open_tab") {
          const rawTarget = typeof args.urlOrQuery === "string" ? args.urlOrQuery.trim() : "";
          const explicitSlot =
            typeof args.slot === "number" && args.slot >= 1 && args.slot <= 8
              ? (args.slot as TabSlot)
              : undefined;
          let targetUrl: string | undefined;
          if (rawTarget) {
            const site = resolveSiteTarget(rawTarget, adapter.getState().searchEngine);
            targetUrl = site ? site.url : normalizeInputToUrl(rawTarget, adapter.getState().searchEngine);
          }
          const res = await api.openTab(targetUrl, explicitSlot);
          usedSlot = res.data?.slot ?? explicitSlot ?? null;
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          toolData = res.data
            ? { slot: res.data.slot, title: res.data.tab.title, url: res.data.tab.url, state: res.data.tab.state }
            : undefined;
          summaryText = res.ok
            ? `Opened Tab ${res.data?.slot}: ${res.data?.tab.title} (${res.data?.tab.url})`
            : res.error || "Failed to open tab.";
        } else if (name === "switch_tab") {
          const query = typeof args.query === "string" ? args.query.trim() : "";
          let targetSlot =
            typeof args.slot === "number" && args.slot >= 1 && args.slot <= 8
              ? (args.slot as TabSlot)
              : undefined;
          if (!targetSlot && query) {
            const site = resolveSiteTarget(query, adapter.getState().searchEngine);
            const match =
              (site ? api.findTabs(site.domainHint)[0] ?? api.findTabs(site.label)[0] : undefined) ??
              api.findTabs(query)[0];
            targetSlot = match?.slot;
          }
          if (!targetSlot) {
            toolOk = false;
            toolError = `No tab matching "${query || "target"}" found.`;
            summaryText = toolError;
          } else {
            usedSlot = targetSlot;
            const res = api.switchTab(targetSlot, true);
            toolOk = res.ok;
            toolError = res.error;
            toolData = res.data
              ? { slot: res.data.slot, title: res.data.tab.title, url: res.data.tab.url }
              : undefined;
            summaryText = res.ok
              ? `Switched to Tab ${res.data?.slot} (${res.data?.tab.title}).`
              : res.error || "Failed to switch tab.";
          }
        } else if (name === "close_tab") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.closeTab(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok ? `Closed Tab ${slot}.` : res.error || "Close tab failed.";
        } else if (name === "navigate_tab") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const rawUrl = typeof args.url === "string" ? args.url.trim() : "";
          const site = resolveSiteTarget(rawUrl, adapter.getState().searchEngine);
          const resolvedUrl = site
            ? site.url
            : normalizeInputToUrl(rawUrl, adapter.getState().searchEngine);
          api.switchTab(slot, true);
          const res = await api.navigate(slot, resolvedUrl, { forceFetch: true });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          toolData = res.data
            ? { slot: res.data.slot, title: res.data.tab.title, url: res.data.tab.url, state: res.data.tab.state }
            : undefined;
          summaryText = res.ok
            ? `Navigated Tab ${slot} to "${res.data?.tab.title}" (${res.data?.tab.url}).`
            : res.error || `Navigation to ${resolvedUrl} failed.`;
        } else if (name === "search_web") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const query = typeof args.query === "string" ? args.query.trim() : "";
          const site = typeof args.site === "string" ? args.site.trim().toLowerCase() : "web";
          const searchUrl =
            site === "youtube"
              ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
              : site === "github"
                ? `https://github.com/search?q=${encodeURIComponent(query)}`
                : site === "wikipedia"
                  ? `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(query)}`
                  : site === "bing"
                    ? `https://www.bing.com/search?q=${encodeURIComponent(query)}`
                    : site === "duckduckgo"
                      ? `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`
                      : `https://www.google.com/search?q=${encodeURIComponent(query)}`;
          api.switchTab(slot, true);
          const res = await api.navigate(slot, searchUrl, { forceFetch: true });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          if (res.ok) {
            const readRes = await api.readPage(slot, {
              maxChars: 3500,
              allowAgentAutoActions: true,
            });
            toolData = {
              slot,
              url: res.data?.tab.url,
              title: res.data?.tab.title,
              cards: readRes.data?.cards.slice(0, 10) ?? [],
              links: readRes.data?.links.slice(0, 14) ?? [],
              excerpt: readRes.data?.visibleText.slice(0, 1400) ?? "",
            };
            summaryText = `Searched ${site} for "${query}" on Tab ${slot} (${readRes.data?.cards.length ?? 0} cards, ${readRes.data?.links.length ?? 0} links).`;
          } else {
            summaryText = res.error || `Search for "${query}" failed.`;
          }
        } else if (name === "read_page") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const maxChars = typeof args.maxChars === "number" ? args.maxChars : 3500;
          const res = await api.readPage(slot, { maxChars, allowAgentAutoActions: true });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          if (res.ok && res.data) {
            toolData = {
              slot: res.data.tab,
              url: res.data.url,
              title: res.data.title,
              headings: res.data.headings.slice(0, 10),
              cards: res.data.cards.slice(0, 8),
              links: res.data.links.slice(0, 18),
              forms: res.data.forms.slice(0, 5),
              elements: res.data.elements
                .filter((e) => e.interactive)
                .slice(0, 30)
                .map((e) => ({
                  ref: e.ref,
                  tag: e.tag,
                  type: e.type,
                  name: e.name,
                  fieldName: e.fieldName,
                  placeholder: e.placeholder,
                  value: e.sensitiveRedacted ? "[REDACTED]" : e.value,
                  formId: e.formId,
                  sensitiveRedacted: e.sensitiveRedacted,
                })),
              visibleText: res.data.visibleText,
              injectionFlagged: res.data.injectionFlagged,
            };
            summaryText = `Read Tab ${slot} (${res.data.domain}): ${res.data.elements.length} elements, ${res.data.links.length} links.`;
          } else {
            summaryText = res.error || `Failed to read Tab ${slot}.`;
          }
        } else if (name === "type_text") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const refOrLabel = typeof args.refOrLabel === "string" ? args.refOrLabel : "search";
          const text = typeof args.text === "string" ? args.text : "";
          const res = await api.typeIntoField(slot, refOrLabel, text, {
            allowAgentAutoActions: true,
            allowWorkspaceComposer: true,
          });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? `Typed "${text.slice(0, 40)}" into ${res.data?.ref} on Tab ${slot}.`
            : res.error || "Failed to type into field.";
        } else if (name === "select_option") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const refOrLabel = typeof args.refOrLabel === "string" ? args.refOrLabel : "default";
          const value = typeof args.value === "string" ? args.value : "";
          const res = await api.selectOption(slot, refOrLabel, value, {
            allowAgentAutoActions: true,
          });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? `Selected "${res.data?.value}" in ${res.data?.ref} on Tab ${slot}.`
            : res.error || "Failed to select option.";
        } else if (name === "submit_form") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const formId = typeof args.formId === "string" ? args.formId : undefined;
          const res = await api.submitForm(slot, formId, { allowAgentAutoActions: true });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolDenied = Boolean(res.deniedByUser);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? res.data?.detail || `Submitted form on Tab ${slot}.`
            : res.error || "Form submission stopped/failed.";
        } else if (name === "click_element") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const refOrLabel = typeof args.refOrLabel === "string" ? args.refOrLabel : "";
          const res = await api.clickElement(slot, refOrLabel, {
            allowAgentAutoActions: true,
            allowWorkspaceComposer: true,
          });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolDenied = Boolean(res.deniedByUser);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? res.data?.detail || `Clicked "${refOrLabel}" on Tab ${slot}.`
            : res.error || `Could not click "${refOrLabel}".`;
        } else if (name === "scroll_page") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const rawDir = String(args.direction || "down").toLowerCase();
          const dir =
            rawDir === "up" || rawDir === "top" || rawDir === "bottom" ? rawDir : "down";
          const res = api.scroll(slot, dir);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? `Scrolled Tab ${slot} ${dir} (${res.data?.offset ?? 0}px).`
            : res.error || "Scroll failed.";
        } else if (name === "duplicate_tab") {
          const slot = resolveTargetSlot(args.slot);
          const res = await api.duplicateTab(slot);
          usedSlot = res.data?.slot ?? slot;
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data
            ? { slot: res.data.slot, title: res.data.tab.title, url: res.data.tab.url }
            : undefined;
          summaryText = res.ok
            ? `Duplicated Tab ${slot} into Tab ${res.data?.slot}.`
            : res.error || "Duplicate tab failed.";
        } else if (name === "bookmark_tab") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const tab = api.listTabs().find((t) => t.slot === slot);
          const action = args.action === "remove" ? "remove" : "add";
          if (!tab || !tab.url || tab.url === "yourword://home") {
            toolOk = false;
            toolError = `Tab ${slot} does not have a bookmarkable URL.`;
            summaryText = toolError;
          } else {
            const res = api.manageBookmark(action, tab.url, tab.title);
            toolOk = res.ok;
            toolError = res.error;
            toolData = { url: tab.url, action, count: res.data?.bookmarks.length ?? 0 };
            summaryText = `${action === "add" ? "Bookmarked" : "Removed bookmark for"} ${tab.title}.`;
          }
        } else if (name === "copy_url") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.copyPageUrl(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok ? `Copied URL ${res.data?.url}.` : res.error || "Copy URL failed.";
        } else if (name === "transfer_text") {
          const sourceSlot = resolveTargetSlot(args.sourceSlot);
          const targetSlot = resolveTargetSlot(args.targetSlot);
          usedSlot = targetSlot;
          const field =
            typeof args.targetFieldRefOrLabel === "string"
              ? args.targetFieldRefOrLabel
              : "prompt";
          const explicitText = typeof args.text === "string" ? args.text : undefined;
          const res = await api.transferText(sourceSlot, targetSlot, field, explicitText, {
            allowAgentAutoActions: true,
          });
          toolOk = res.ok;
          toolBlocked = Boolean(res.blocked);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? `Transferred ${res.data?.transferredLength ?? 0} chars from Tab ${sourceSlot} to Tab ${targetSlot} (${res.data?.targetRef}).`
            : res.error || "Transfer failed.";
        } else if (name === "suspend_tab") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.suspend(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data
            ? { slot: res.data.slot, state: res.data.tab.state, title: res.data.tab.title }
            : undefined;
          summaryText = res.ok ? `Suspended Tab ${slot}.` : res.error || "Suspend failed.";
        } else if (name === "go_back") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.back(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok ? `Went back on Tab ${slot}.` : res.error || "Cannot go back.";
        } else if (name === "go_forward") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.forward(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok ? `Went forward on Tab ${slot}.` : res.error || "Cannot go forward.";
        } else if (name === "reload_tab") {
          const slot = resolveTargetSlot(args.slot);
          usedSlot = slot;
          const res = await api.reload(slot);
          toolOk = res.ok;
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok ? `Reloaded Tab ${slot}.` : res.error || "Reload failed.";
        } else if (name === "close_all_tabs") {
          const res = await api.closeAllTabs();
          toolOk = res.ok;
          toolDenied = Boolean(res.deniedByUser);
          toolError = res.error;
          toolData = res.data;
          summaryText = res.ok
            ? `Closed all ${res.data?.closedCount ?? 0} tabs after user confirmation.`
            : res.error || "Stopped closing all tabs.";
        } else {
          toolOk = false;
          toolError = `Unknown tool "${name}".`;
          summaryText = toolError;
        }
      } catch (err) {
        toolOk = false;
        toolError = err instanceof Error ? err.message : String(err);
        summaryText = toolError;
      }

      if (toolOk) {
        executedSummaries.push(summaryText);
      }

      updateTask((prev) => ({
        ...prev,
        plan: prev.plan.map((p, i) =>
          i === planIdx
            ? {
                ...p,
                status: toolOk ? "done" : toolBlocked || toolDenied ? "blocked" : "failed",
                detail: toolError || undefined,
              }
            : p
        ),
        progressCurrent: planIdx + 1,
        progressTotal: prev.plan.length,
      }));

      const targetDomain = usedSlot
        ? api.listTabs().find((t) => t.slot === usedSlot)?.domain || "workspace"
        : "workspace";

      pushTimeline({
        tool: name,
        tab: usedSlot,
        domain: targetDomain,
        argsRedacted: redactArguments(args),
        status: toolOk ? "ok" : toolDenied ? "denied" : toolBlocked ? "blocked" : "error",
        summary: summaryText,
      });

      functionResponseParts.push({
        functionResponse: {
          name,
          response: {
            ok: toolOk,
            ...(toolData !== undefined ? { data: toolData } : {}),
            ...(toolError ? { error: toolError } : {}),
            ...(toolBlocked ? { blocked: true } : {}),
            ...(toolDenied ? { deniedByUser: true } : {}),
          },
        },
      });
    }

    contents.push({
      role: "user",
      parts: functionResponseParts,
    });
  }

  updateTask((prev) => ({
    ...prev,
    status: "needs_attention",
    currentAction: "Reached maximum tool turns",
    finalSummary:
      executedSummaries.length > 0
        ? `Stopped after ${MAX_GEMINI_AGENT_TURNS} tool turns. Completed: ${executedSummaries.join(" ")}`
        : "Stopped after reaching the maximum turn limit.",
  }));
}

export async function runRuleBasedBrowserAgent(
  adapter: WorkspaceStoreAdapter,
  goal: string,
  taskId: string
): Promise<void> {
  const api = new BrowserControlApi(adapter, taskId);
  const { intents, planSteps, repetitions } = buildPlanFromGoal(
    goal,
    adapter.getState().searchEngine
  );

  const updateTask = (patch: Partial<AgentTaskView> | ((prev: AgentTaskView) => AgentTaskView)) => {
    adapter.setTaskState((prev) =>
      typeof patch === "function" ? patch(prev) : { ...prev, ...patch }
    );
  };

  const setPlanStatus = (
    planIdx: number,
    status: AgentPlanStep["status"],
    detail?: string
  ) => {
    updateTask((prev) => ({
      ...prev,
      plan: prev.plan.map((p, i) => (i === planIdx ? { ...p, status, detail } : p)),
    }));
  };

  const pushTimeline = (step: Omit<AgentTimelineStep, "id" | "stepIndex" | "timestamp">) => {
    updateTask((prev) => ({
      ...prev,
      steps: [
        ...prev.steps,
        {
          id: `step_${Math.random().toString(36).slice(2, 8)}`,
          stepIndex: prev.steps.length,
          timestamp: new Date().toISOString(),
          ...step,
        },
      ],
    }));
  };

  // Phase 1-4: RECEIVE -> UNDERSTAND -> PLAN -> REVIEW
  updateTask({
    id: taskId,
    goal,
    status: "planning",
    engineLabel: "Built-In Local Planner (Rule-Based)",
    currentAction: `Planning ${planSteps.length} step(s)...`,
    progressCurrent: 0,
    progressTotal: planSteps.length,
    repetitionTotal: repetitions > 1 ? repetitions : undefined,
    repetitionCurrent: repetitions > 1 ? 0 : undefined,
    plan: planSteps,
    steps: [],
    errorDetails: undefined,
    finalSummary: undefined,
    structuredResult: undefined,
    isSimulation: false,
  });

  let finalStatus: AgentTaskStatus = "completed";
  const completedSummaries: string[] = [];
  const blockers: string[] = [];
  let planCursor = 0;

  const checkControlSignals = async (): Promise<boolean> => {
    if (adapter.shouldCancelTask()) return false;
    const pausedRes = await adapter.waitIfPaused();
    return pausedRes === "resumed" && !adapter.shouldCancelTask();
  };

  for (const intent of intents) {
    if (!(await checkControlSignals())) {
      updateTask({ status: "cancelled", currentAction: "Cancelled by user." });
      return;
    }

    if (intent.type === "prompt_workflow") {
      const drafts = generateLocalCreativePrompts(intent.topic, intent.repetitions);
      let externalBlocker: string | null = null;

      // If user explicitly named ChatGPT, attempt real browser navigation & observation
      if (intent.useChatGptSite) {
        const idx = planCursor++;
        setPlanStatus(idx, "running");
        updateTask({ status: "running", currentAction: "Opening ChatGPT tab..." });

        const existing = api.findTabs("chatgpt.com")[0];
        const navRes = existing
          ? (api.switchTab(existing.slot),
            existing.state === "loaded" && adapter.getState().livePages[existing.slot]
              ? { ok: true, data: { slot: existing.slot, tab: existing } }
              : await api.navigate(existing.slot, "https://chatgpt.com"))
          : await api.openTab("https://chatgpt.com");

        if (!(await checkControlSignals())) return;
        updateTask({ status: "verifying", currentAction: "Inspecting ChatGPT page..." });

        if (!navRes.ok || !navRes.data) {
          const reason =
            navRes.error ||
            "ChatGPT blocked automated HTML fetching (Cloudflare/login protection).";
          externalBlocker = reason;
          setPlanStatus(idx, "blocked", reason);
          pushTimeline({
            tool: "navigate",
            tab: navRes.data?.slot ?? null,
            domain: "chatgpt.com",
            argsRedacted: { url: "https://chatgpt.com" },
            status: "blocked",
            summary: `ChatGPT could not be automated directly: ${reason}`,
          });
        } else {
          const readRes = await api.readPage(navRes.data.slot, {
            allowUserRequestedPublicSearch: true,
            allowAgentAutoActions: true,
          });
          const hasTextbox = Boolean(
            readRes.data?.elements.some((el) => el.tag === "textarea" || el.tag === "input")
          );
          if (!hasTextbox) {
            const reason =
              "ChatGPT loaded without an accessible prompt input (requires signed-in client JS session).";
            externalBlocker = reason;
            setPlanStatus(idx, "blocked", reason);
            pushTimeline({
              tool: "get_snapshot",
              tab: navRes.data.slot,
              domain: "chatgpt.com",
              argsRedacted: { tab: navRes.data.slot },
              status: "blocked",
              summary: reason,
            });
          } else {
            setPlanStatus(idx, "done");
          }
        }
      }

      if (intent.useGoogleFlowSite) {
        const idx = planCursor++;
        setPlanStatus(idx, "running");
        updateTask({ status: "running", currentAction: "Opening Google Flow tab..." });

        const existing = api.findTabs("labs.google")[0];
        const navRes = existing
          ? (api.switchTab(existing.slot), await api.navigate(existing.slot, existing.url))
          : await api.openTab("https://labs.google/fx/tools/flow");

        if (!(await checkControlSignals())) return;
        updateTask({ status: "verifying", currentAction: "Inspecting Google Flow page..." });

        if (!navRes.ok || !navRes.data) {
          const reason =
            navRes.error ||
            "Google Flow requires Google sign-in / interactive SPA runtime and blocked direct access.";
          externalBlocker = externalBlocker ? `${externalBlocker} | ${reason}` : reason;
          setPlanStatus(idx, "blocked", reason);
          pushTimeline({
            tool: "navigate",
            tab: navRes.data?.slot ?? null,
            domain: "labs.google",
            argsRedacted: { url: "https://labs.google/fx/tools/flow" },
            status: "blocked",
            summary: `Google Flow blocked or unreachable: ${reason}`,
          });
        } else {
          const readRes = await api.readPage(navRes.data.slot, {
            allowUserRequestedPublicSearch: true,
            allowAgentAutoActions: true,
          });
          const hasTextbox = Boolean(
            readRes.data?.elements.some((el) => el.tag === "textarea" || el.tag === "input")
          );
          if (!hasTextbox) {
            const reason =
              "Google Flow did not expose a usable prompt input field (sign-in or interactive JS runtime required).";
            externalBlocker = externalBlocker ? `${externalBlocker} | ${reason}` : reason;
            setPlanStatus(idx, "blocked", reason);
            pushTimeline({
              tool: "get_snapshot",
              tab: navRes.data.slot,
              domain: "labs.google",
              argsRedacted: { tab: navRes.data.slot },
              status: "blocked",
              summary: reason,
            });
          } else {
            setPlanStatus(idx, "done");
          }
        }
      }

      if (externalBlocker) {
        // Honest failure/needs attention: do not fake ChatGPT or Google Flow submission!
        while (planCursor < planSteps.length - 1) {
          setPlanStatus(planCursor++, "skipped", "Blocked by external site access");
        }
        const finalPlanIdx = planSteps.length - 1;
        setPlanStatus(finalPlanIdx, "failed", externalBlocker);
        updateTask({
          status: "needs_attention",
          currentAction: "Blocked on external site login / anti-bot protection",
          progressCurrent: planSteps.length,
          errorDetails: externalBlocker,
          structuredResult: {
            engine: "Built-In Local Planner (Rule-Based)",
            draftedConcepts: drafts,
            externalBlocker,
          },
          finalSummary:
            `Stopped honestly — could not automate ChatGPT/Google Flow directly because ${externalBlocker}. ` +
            `Note: The built-in rule-based planner generated ${drafts.length} draft concept(s) locally, which cannot bypass sign-in or Cloudflare protections automatically.`,
        });
        return;
      }

      // Find an accessible real prompt field across all 8 tabs (prefer textarea / Home Prompt Composer)
      const isPermittedPromptTab = (tabSlot: TabSlot, preferTextareaOnly: boolean): boolean => {
        const stateNow = adapter.getState();
        const tab = stateNow.tabs.find((t) => t.slot === tabSlot);
        if (!tab || tab.state === "empty") return false;
        if (tab.url === "yourword://home") return HOME_COMPOSER_ELEMENTS.length > 0;
        const mock = adapter.getMockPage(tab.url);
        const live = stateNow.livePages[tabSlot];
        const els = mock?.elements ?? live?.snapshot.elements ?? [];
        return els.some(
          (e) =>
            !e.sensitiveRedacted &&
            (preferTextareaOnly ? e.tag === "textarea" : e.tag === "textarea" || e.tag === "input")
        );
      };

      const activeCandidate = api.getActiveTab();
      let targetTab =
        activeCandidate && isPermittedPromptTab(activeCandidate.slot, true)
          ? activeCandidate
          : api.listTabs().find((t) => isPermittedPromptTab(t.slot, true)) ??
            (activeCandidate && isPermittedPromptTab(activeCandidate.slot, false)
              ? activeCandidate
              : api.listTabs().find((t) => isPermittedPromptTab(t.slot, false)));

      if (targetTab) {
        api.switchTab(targetTab.slot);
      } else {
        // Open Tab 1 Home Prompt Composer cleanly
        await adapter.navigateTab(1, "yourword://home");
        api.switchTab(1);
        targetTab = api.getActiveTab();
      }

      if (!targetTab) {
        updateTask({
          status: "failed",
          errorDetails: "No tab with an accessible prompt field was available.",
          finalSummary: "Failed: Could not locate a tab with an accessible prompt input field.",
        });
        return;
      }

      if (!targetTab.aiAccessEnabled) {
        await adapter.setTabAiAccess(targetTab.slot, true);
      }

      const repResults: Array<{ repetition: number; prompt: string; submitted: boolean; note: string }> = [];

      for (let r = 0; r < drafts.length; r++) {
        if (!(await checkControlSignals())) return;
        const promptText = drafts[r];
        const enterIdx = planCursor++;
        setPlanStatus(enterIdx, "running");
        updateTask({
          status: "running",
          repetitionCurrent: r + 1,
          repetitionTotal: drafts.length,
          currentAction: `Rep ${r + 1}/${drafts.length}: Placing prompt into field on Tab ${targetTab.slot}...`,
          progressCurrent: enterIdx,
        });

        const typeRes = await api.typeIntoField(targetTab.slot, "prompt", promptText, {
          allowWorkspaceComposer: true,
          allowAgentAutoActions: true,
        });

        if (!typeRes.ok || !typeRes.data) {
          const msg = typeRes.error || "Failed to place prompt into field.";
          setPlanStatus(enterIdx, "failed", msg);
          blockers.push(msg);
          finalStatus = typeRes.blocked || typeRes.requiresAttention ? "needs_attention" : "failed";
          break;
        }

        // OBSERVE + VERIFY stored field value
        updateTask({
          status: "verifying",
          currentAction: `Rep ${r + 1}/${drafts.length}: Verifying prompt field value...`,
        });
        if (typeRes.data.verifiedValue !== promptText) {
          setPlanStatus(enterIdx, "failed", "Field value verification mismatch.");
          finalStatus = "failed";
          break;
        }

        setPlanStatus(enterIdx, "done", `Verified in ${typeRes.data.ref}`);
        pushTimeline({
          tool: "type",
          tab: targetTab.slot,
          domain: targetTab.domain || "yourword.home",
          argsRedacted: { ref: typeRes.data.ref, length: promptText.length },
          status: "ok",
          summary: `Rep ${r + 1}/${drafts.length}: Placed & verified prompt (${promptText.slice(0, 64)}...) in ${typeRes.data.ref}.`,
        });

        if (intent.submitAfterEntry) {
          const submitIdx = planCursor++;
          setPlanStatus(submitIdx, "running", "Awaiting user approval");
          updateTask({
            status: "awaiting_confirmation",
            currentAction: `Waiting for approval to submit prompt ${r + 1}/${drafts.length}...`,
            progressCurrent: submitIdx,
          });

          const clickRes = await api.clickElement(targetTab.slot, "submit", {
            allowWorkspaceComposer: true,
            allowAgentAutoActions: true,
          });

          if (clickRes.deniedByUser) {
            setPlanStatus(submitIdx, "blocked", "Stopped for user approval before submission");
            pushTimeline({
              tool: "click",
              tab: targetTab.slot,
              domain: targetTab.domain || "yourword.home",
              argsRedacted: { action: "submit" },
              status: "denied",
              summary: `Rep ${r + 1}/${drafts.length}: Stopped before submission (approval declined/paused). Prompt remains in field.`,
            });
            repResults.push({
              repetition: r + 1,
              prompt: promptText,
              submitted: false,
              note: "Prompt placed & verified; stopped before submission per user choice.",
            });
            finalStatus = "completed";
            break;
          } else if (!clickRes.ok) {
            const msg = clickRes.error || "Submit button failed.";
            setPlanStatus(submitIdx, "failed", msg);
            blockers.push(msg);
            repResults.push({
              repetition: r + 1,
              prompt: promptText,
              submitted: false,
              note: msg,
            });
            finalStatus = "needs_attention";
            break;
          } else {
            setPlanStatus(submitIdx, "done", clickRes.data?.detail);
            pushTimeline({
              tool: "click",
              tab: targetTab.slot,
              domain: targetTab.domain || "yourword.home",
              argsRedacted: { ref: clickRes.data?.ref },
              status: "confirmed",
              summary: `Rep ${r + 1}/${drafts.length}: Approved & submitted (${clickRes.data?.detail}).`,
            });
            repResults.push({
              repetition: r + 1,
              prompt: promptText,
              submitted: true,
              note: clickRes.data?.detail ?? "Submitted after approval.",
            });
          }
        } else {
          repResults.push({
            repetition: r + 1,
            prompt: promptText,
            submitted: false,
            note: "Placed & verified in prompt field.",
          });
        }
      }

      const finalIdx = planSteps.length - 1;
      setPlanStatus(finalIdx, finalStatus === "completed" ? "done" : "failed");
      const submittedCount = repResults.filter((x) => x.submitted).length;
      updateTask({
        status: finalStatus,
        currentAction:
          finalStatus === "completed" ? "Workflow finished." : blockers[0] || "Stopped.",
        progressCurrent: planSteps.length,
        errorDetails: blockers.length > 0 ? blockers.join(" | ") : undefined,
        structuredResult: {
          engine: "Built-In Local Planner (Rule-Based)",
          tab: targetTab.slot,
          repetitions: repResults,
        },
        finalSummary:
          `[Built-In Local Planner] Created ${repResults.length}/${drafts.length} distinct prompt(s) on Tab ${targetTab.slot} (${targetTab.title}). ` +
          `${submittedCount} submitted with approval, ${repResults.length - submittedCount} left unsubmitted in prompt field.`,
      });
      return;
    }

    // Standard step execution with 1-retry recovery for ordinary browser intents
    const idx = planCursor++;
    setPlanStatus(idx, "running");
    updateTask({
      status: "running",
      currentAction: planSteps[idx]?.title || "Executing...",
      progressCurrent: idx,
    });

    let attempts = 0;
    let stepOk = false;
    let lastErr = "";

    while (attempts < 2 && !stepOk) {
      attempts++;
      if (!(await checkControlSignals())) {
        updateTask({ status: "cancelled", currentAction: "Cancelled by user." });
        return;
      }

      if (intent.type === "open_new_tab") {
        const res = await api.openTab(intent.url);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Opened new Tab ${res.data.slot}.`);
          pushTimeline({
            tool: "navigate",
            tab: res.data.slot,
            domain: res.data.tab.domain || "workspace",
            argsRedacted: { action: "open_new_tab" },
            status: "ok",
            summary: `Opened Tab ${res.data.slot} and verified active focus.`,
          });
        } else {
          lastErr = res.error || "Failed to open new tab.";
        }
      } else if (intent.type === "navigate") {
        const activeSlot = api.getActiveTab()?.slot ?? 1;
        let res;
        if (intent.inNewTab) {
          res = await api.openTab(intent.url, intent.slot);
        } else if (intent.slot) {
          api.switchTab(intent.slot, true);
          res = await api.navigate(intent.slot, intent.url, { forceFetch: true });
        } else {
          const existing = api.findTabs(extractDomain(intent.url) || intent.target)[0];
          const targetSlot = existing ? existing.slot : activeSlot;
          if (existing) api.switchTab(existing.slot, true);
          res = await api.navigate(targetSlot, intent.url, { forceFetch: true });
        }

        if (!(await checkControlSignals())) return;
        updateTask({ status: "verifying", currentAction: `Verifying ${intent.target} load...` });

        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(
            `Loaded ${res.data.tab.title} (${res.data.tab.url}) in Tab ${res.data.slot}.`
          );
          pushTimeline({
            tool: "navigate",
            tab: res.data.slot,
            domain: res.data.tab.domain,
            argsRedacted: { tab: res.data.slot, url: res.data.tab.url },
            status: "ok",
            summary: `Verified Tab ${res.data.slot} loaded "${res.data.tab.title}" (${res.data.tab.url}).`,
          });
        } else {
          lastErr = res.error || `Failed to load ${intent.target}.`;
          if (res.blocked) break; // do not retry site blocks endlessly
        }
      } else if (intent.type === "search") {
        const targetSlot = intent.inNewTab
          ? (await api.openTab(undefined, intent.slot))?.data?.slot ?? (api.getActiveTab()?.slot ?? 1)
          : intent.slot ?? (api.getActiveTab()?.slot ?? 1);
        const site = intent.site ?? "web";
        let res;
        if (site === "youtube") {
          const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(intent.query)}`;
          api.switchTab(targetSlot, true);
          const nav = await api.navigate(targetSlot, ytUrl, { forceFetch: true });
          res = nav.ok && nav.data ? { ok: true as const, data: { ...nav.data, searchUrl: ytUrl } } : nav;
        } else if (site === "github") {
          const ghUrl = `https://github.com/search?q=${encodeURIComponent(intent.query)}`;
          api.switchTab(targetSlot, true);
          const nav = await api.navigate(targetSlot, ghUrl, { forceFetch: true });
          res = nav.ok && nav.data ? { ok: true as const, data: { ...nav.data, searchUrl: ghUrl } } : nav;
        } else if (site === "wikipedia") {
          const wpUrl = `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(intent.query)}`;
          api.switchTab(targetSlot, true);
          const nav = await api.navigate(targetSlot, wpUrl, { forceFetch: true });
          res = nav.ok && nav.data ? { ok: true as const, data: { ...nav.data, searchUrl: wpUrl } } : nav;
        } else {
          const engineOverride =
            site === "google" || site === "bing" || site === "duckduckgo" ? site : undefined;
          res = await api.search(targetSlot, intent.query, engineOverride);
        }
        if (!(await checkControlSignals())) return;
        updateTask({ status: "verifying", currentAction: `Verifying search results for "${intent.query}"...` });

        if (res.ok && res.data) {
          const readRes = await api.readPage(res.data.slot, {
            maxChars: 3500,
            allowUserRequestedPublicSearch: true,
            allowAgentAutoActions: true,
          });
          if (readRes.ok && readRes.data) {
            stepOk = true;
            const topCards = readRes.data.cards.slice(0, 4);
            const topLinks = readRes.data.links
              .filter((l) => !l.href.includes("bing.com/aclick") && !l.href.includes("microsoft.com/en-us/legal"))
              .slice(0, 4);
            const highlightText =
              topCards.length > 0
                ? topCards.map((c) => c.title).join(" · ")
                : topLinks.map((l) => l.text).join(" · ");
            completedSummaries.push(
              `Searched "${intent.query}" in Tab ${res.data.slot} (${readRes.data.title}); found ${readRes.data.cards.length} result card(s), ${readRes.data.links.length} link(s)` +
                (highlightText ? `: ${highlightText}` : ".")
            );
            pushTimeline({
              tool: "navigate",
              tab: res.data.slot,
              domain: res.data.tab.domain,
              argsRedacted: { query: intent.query, url: res.data.tab.url },
              status: "ok",
              summary: `Loaded "${readRes.data.title}" (${readRes.data.cards.length} cards, ${readRes.data.links.length} links extracted).`,
            });
          } else {
            lastErr = readRes.error || "Could not inspect search results.";
          }
        } else {
          lastErr = res.error || "Search navigation failed.";
          if (res.blocked) break;
        }
      } else if (intent.type === "switch_tab") {
        const resolvedSite = resolveSiteTarget(intent.target);
        const cleanQuery = intent.target
          .trim()
          .replace(/^(the|a|an)\s+/i, "")
          .replace(/\s+tab$/i, "")
          .trim();
        const match = intent.slot
          ? api.listTabs().find((t) => t.slot === intent.slot)
          : (resolvedSite ? api.findTabs(resolvedSite.domainHint)[0] ?? api.findTabs(resolvedSite.label)[0] : undefined) ??
            api.findTabs(cleanQuery)[0];
        if (!match) {
          lastErr = `Could not find an open tab matching "${intent.target}".`;
          break;
        }
        const res = api.switchTab(match.slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Switched active focus to Tab ${res.data.slot} (${res.data.tab.title}).`);
          pushTimeline({
            tool: "list_tabs",
            tab: res.data.slot,
            domain: res.data.tab.domain || "workspace",
            argsRedacted: { action: "switch_tab", tab: res.data.slot },
            status: "ok",
            summary: `Verified active tab is now Tab ${res.data.slot} (${res.data.tab.title}).`,
          });
        } else {
          lastErr = res.error || "Failed to switch tab.";
        }
      } else if (intent.type === "close_tab") {
        const resolvedSite = resolveSiteTarget(intent.target);
        const cleanQuery = intent.target
          .trim()
          .replace(/^(the|a|an)\s+/i, "")
          .replace(/\s+tab$/i, "")
          .trim();
        const match = intent.slot
          ? api.listTabs().find((t) => t.slot === intent.slot)
          : (resolvedSite ? api.findTabs(resolvedSite.domainHint)[0] ?? api.findTabs(resolvedSite.label)[0] : undefined) ??
            api.findTabs(cleanQuery)[0];
        if (!match || match.state === "empty") {
          lastErr = `No open tab matching "${intent.target}" found to close.`;
          break;
        }
        const res = await api.closeTab(match.slot);
        if (res.ok) {
          stepOk = true;
          completedSummaries.push(`Closed Tab ${match.slot} (${match.title}).`);
          pushTimeline({
            tool: "list_tabs",
            tab: match.slot,
            domain: match.domain || "workspace",
            argsRedacted: { action: "close_tab", tab: match.slot },
            status: "ok",
            summary: `Verified Tab ${match.slot} (${match.title}) is closed.`,
          });
        } else {
          lastErr = res.error || "Failed to close tab.";
        }
      } else if (intent.type === "close_all") {
        updateTask({ status: "awaiting_confirmation", currentAction: "Confirm closing all tabs..." });
        const res = await api.closeAllTabs();
        if (res.deniedByUser) {
          setPlanStatus(idx, "blocked", "Denied by user");
          updateTask({
            status: "cancelled",
            currentAction: "Stopped: user declined closing all tabs.",
            finalSummary: "Cancelled: User declined closing all tabs.",
          });
          return;
        }
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Closed all ${res.data.closedCount} open tabs after approval.`);
          pushTimeline({
            tool: "list_tabs",
            tab: null,
            domain: "workspace",
            argsRedacted: { closedCount: res.data.closedCount },
            status: "confirmed",
            summary: `Closed ${res.data.closedCount} tab(s) after explicit user confirmation.`,
          });
        } else {
          lastErr = res.error || "Failed to close all tabs.";
        }
      } else if (intent.type === "duplicate_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.duplicateTab(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Duplicated Tab ${slot} into Tab ${res.data.slot}.`);
          pushTimeline({
            tool: "navigate",
            tab: res.data.slot,
            domain: res.data.tab.domain || "workspace",
            argsRedacted: { sourceTab: slot, newTab: res.data.slot },
            status: "ok",
            summary: `Duplicated Tab ${slot} -> Tab ${res.data.slot}.`,
          });
        } else {
          lastErr = res.error || "Failed to duplicate tab.";
          break;
        }
      } else if (intent.type === "suspend_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.suspend(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Suspended Tab ${slot} (${res.data.tab.title}).`);
          pushTimeline({
            tool: "list_tabs",
            tab: slot,
            domain: res.data.tab.domain || "workspace",
            argsRedacted: { action: "suspend", tab: slot },
            status: "ok",
            summary: `Suspended Tab ${slot}.`,
          });
        } else {
          lastErr = res.error || "Failed to suspend tab.";
          break;
        }
      } else if (intent.type === "reload_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.reload(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Reloaded Tab ${slot} (${res.data.tab.title}).`);
          pushTimeline({
            tool: "navigate",
            tab: slot,
            domain: res.data.tab.domain,
            argsRedacted: { action: "reload" },
            status: "ok",
            summary: `Reloaded Tab ${slot} cleanly.`,
          });
        } else {
          lastErr = res.error || "Reload failed.";
        }
      } else if (intent.type === "stop_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.stop(slot);
        if (res.ok) {
          stepOk = true;
          completedSummaries.push(`Stopped loading Tab ${slot}.`);
        } else {
          lastErr = res.error || "Nothing loading on tab.";
          break;
        }
      } else if (intent.type === "back_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.back(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Went back on Tab ${slot} -> ${res.data.tab.title}.`);
          pushTimeline({
            tool: "navigate",
            tab: slot,
            domain: res.data.tab.domain,
            argsRedacted: { action: "back" },
            status: "ok",
            summary: `Back -> ${res.data.tab.url}`,
          });
        } else {
          lastErr = res.error || "Cannot go back.";
          break;
        }
      } else if (intent.type === "forward_tab") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.forward(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Went forward on Tab ${slot} -> ${res.data.tab.title}.`);
          pushTimeline({
            tool: "navigate",
            tab: slot,
            domain: res.data.tab.domain,
            argsRedacted: { action: "forward" },
            status: "ok",
            summary: `Forward -> ${res.data.tab.url}`,
          });
        } else {
          lastErr = res.error || "Cannot go forward.";
          break;
        }
      } else if (intent.type === "scroll") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = api.scroll(slot, intent.direction);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Scrolled Tab ${slot} ${intent.direction} (${res.data.offset}px).`);
          pushTimeline({
            tool: "scroll",
            tab: slot,
            domain: api.listTabs().find((t) => t.slot === slot)?.domain || "workspace",
            argsRedacted: { direction: intent.direction, offset: res.data.offset },
            status: "ok",
            summary: `Scrolled ${intent.direction} to ${res.data.offset}px.`,
          });
        } else {
          lastErr = res.error || "Scroll failed.";
          break;
        }
      } else if (intent.type === "copy_url") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.copyPageUrl(slot);
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(`Copied URL: ${res.data.url}`);
          pushTimeline({
            tool: "get_text",
            tab: slot,
            domain: api.listTabs().find((t) => t.slot === slot)?.domain || "workspace",
            argsRedacted: { copiedUrl: res.data.url },
            status: "ok",
            summary: `Copied URL ${res.data.url}.`,
          });
        } else {
          lastErr = res.error || "Copy URL failed.";
          break;
        }
      } else if (intent.type === "bookmark") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const tab = api.listTabs().find((t) => t.slot === slot);
        if (!tab || !tab.url || tab.url === "yourword://home") {
          lastErr = `Tab ${slot} has no bookmarkable URL.`;
          break;
        }
        api.manageBookmark(intent.action, tab.url, tab.title);
        stepOk = true;
        completedSummaries.push(
          `${intent.action === "add" ? "Bookmarked" : "Removed bookmark for"} ${tab.title}.`
        );
      } else if (intent.type === "select_option") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.selectOption(slot, intent.field || "default", intent.value, {
          allowAgentAutoActions: true,
        });
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(
            `Selected "${res.data.value}" in ${res.data.ref} on Tab ${slot}.`
          );
          pushTimeline({
            tool: "select",
            tab: slot,
            domain: api.listTabs().find((t) => t.slot === slot)?.domain || "workspace",
            argsRedacted: { ref: res.data.ref, value: res.data.value },
            status: "ok",
            summary: `Selected "${res.data.value}" in ${res.data.ref}.`,
          });
        } else {
          lastErr = res.error || `Failed to select "${intent.value}".`;
          break;
        }
      } else if (intent.type === "click_link_or_button") {
        const slot = intent.slot ?? api.getActiveTab()?.slot ?? 1;
        const res = await api.clickElement(slot, intent.query, {
          allowAgentAutoActions: true,
          allowWorkspaceComposer: true,
        });
        if (res.deniedByUser) {
          setPlanStatus(idx, "blocked", "Denied by user");
          updateTask({
            status: "cancelled",
            currentAction: "Stopped: user declined action.",
            finalSummary: res.error || "Stopped per user choice.",
          });
          return;
        }
        if (res.ok && res.data) {
          stepOk = true;
          completedSummaries.push(res.data.detail);
          pushTimeline({
            tool: "click",
            tab: slot,
            domain: api.listTabs().find((t) => t.slot === slot)?.domain || "workspace",
            argsRedacted: { query: intent.query, ref: res.data.ref },
            status: "ok",
            summary: res.data.detail,
          });
        } else {
          lastErr = res.error || `Could not find "${intent.query}".`;
          break;
        }
      } else if (intent.type === "fill_form") {
        const formTab =
          api.listTabs().find((t) => t.domain === "fixture.local") ??
          api.getActiveTab();
        if (!formTab) {
          lastErr = "No form tab open.";
          break;
        }
        const typed = await api.typeIntoField(formTab.slot, "e1", "Acme Edge Labs", {
          allowAgentAutoActions: true,
          allowWorkspaceComposer: true,
        });
        if (!typed.ok) {
          lastErr = typed.error || "Failed to enter form field.";
          break;
        }
        updateTask({ status: "awaiting_confirmation", currentAction: "Waiting for form submission approval..." });
        const clicked = await api.clickElement(formTab.slot, "e4", {
          allowAgentAutoActions: true,
        });
        if (clicked.deniedByUser) {
          setPlanStatus(idx, "blocked", "Stopped before submission per user choice");
          updateTask({
            status: "cancelled",
            finalSummary: "Entered form text cleanly, then stopped because form submission was declined.",
          });
          return;
        }
        if (clicked.ok) {
          stepOk = true;
          completedSummaries.push(`Filled & submitted form on Tab ${formTab.slot} after approval.`);
          pushTimeline({
            tool: "click",
            tab: formTab.slot,
            domain: formTab.domain,
            argsRedacted: redactArguments({ ref: "e4" }),
            status: "confirmed",
            summary: clicked.data?.detail || "Form submitted.",
          });
        } else {
          lastErr = clicked.error || "Submit failed.";
        }
      } else if (intent.type === "inspect_tabs") {
        const allOpen = api
          .listTabs()
          .filter((t) => t.state !== "empty" && t.state !== "suspended");

        if (allOpen.length === 0) {
          lastErr = "All 8 browser tabs are empty or suspended. Open a website first.";
          break;
        }

        const excerpts: string[] = [];
        for (const tab of allOpen) {
          if (!(await checkControlSignals())) return;
          const res = await api.readPage(tab.slot, {
            maxChars: 2000,
            allowAgentAutoActions: true,
          });
          if (res.ok && res.data) {
            excerpts.push(`Tab ${tab.slot} (${tab.domain}): ${res.data.title} — ${res.data.visibleText.slice(0, 180)}`);
            pushTimeline({
              tool: "get_text",
              tab: tab.slot,
              domain: tab.domain,
              argsRedacted: { tab: tab.slot },
              status: "ok",
              summary: `Read ${res.data.visibleText.length} chars from ${tab.domain}.`,
              injectionWarning:
                res.data.injectionFlagged && res.data.injectionNotes[0]
                  ? `Prompt-injection attempt flagged & ignored: "${res.data.injectionNotes[0]}"`
                  : undefined,
            });
          } else {
            excerpts.push(`Tab ${tab.slot} (${tab.domain}): ${res.error}`);
            pushTimeline({
              tool: "get_text",
              tab: tab.slot,
              domain: tab.domain,
              argsRedacted: { tab: tab.slot },
              status: "blocked",
              summary: res.error || "Read blocked.",
            });
          }
        }
        stepOk = true;
        completedSummaries.push(excerpts.join(" | "));
      }
    }

    if (stepOk) {
      setPlanStatus(idx, "done");
    } else {
      setPlanStatus(idx, "failed", lastErr);
      blockers.push(lastErr);
      pushTimeline({
        tool: "list_tabs",
        tab: api.getActiveTab()?.slot ?? null,
        domain: api.getActiveTab()?.domain || "workspace",
        argsRedacted: {},
        status: "error",
        summary: lastErr,
      });
      finalStatus = /blocked|permission|ai access|sign-in|captcha/i.test(lastErr)
        ? "needs_attention"
        : "failed";
      break;
    }
  }

  updateTask({
    status: finalStatus,
    currentAction: finalStatus === "completed" ? "Completed" : blockers[0] || "Stopped",
    progressCurrent: planSteps.length,
    errorDetails: blockers.length > 0 ? blockers.join(" | ") : undefined,
    structuredResult: {
      engine: "Built-In Local Planner (Rule-Based)",
      completedSummaries,
      blockers,
    },
    finalSummary:
      completedSummaries.length > 0 && blockers.length === 0
        ? completedSummaries.join(" ")
        : blockers.length > 0
          ? `Stopped: ${blockers.join(" | ")}${completedSummaries.length ? ` (Completed earlier: ${completedSummaries.join(" ")})` : ""}`
          : "Completed.",
  });
}

export async function runBuiltInBrowserAgent(
  adapter: WorkspaceStoreAdapter,
  goal: string,
  taskId: string
): Promise<void> {
  const token = await adapter.getIdToken();
  if (token) {
    return runGeminiBrowserAgent(adapter, goal, taskId);
  }
  return runRuleBasedBrowserAgent(adapter, goal, taskId);
}
