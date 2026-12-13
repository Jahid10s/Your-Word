import { z } from "zod";

export const TAB_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
export const TabSlotSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
]);
export type TabSlot = z.infer<typeof TabSlotSchema>;

export const TabLifecycleStateSchema = z.enum([
  "empty",
  "loading",
  "loaded",
  "suspended",
  "errored",
]);
export type TabLifecycleState = z.infer<typeof TabLifecycleStateSchema>;

export const LayoutIdSchema = z.enum(["1", "2", "3", "4", "6", "8"]);
export type LayoutId = z.infer<typeof LayoutIdSchema>;

export const SearchEngineIdSchema = z.enum([
  "bing",
  "duckduckgo",
  "google",
  "brave",
  "kagi",
]);
export type SearchEngineId = z.infer<typeof SearchEngineIdSchema>;

export const DomainPermissionLevelSchema = z.enum([
  "none",
  "read",
  "interact",
  "full",
]);
export type DomainPermissionLevel = z.infer<typeof DomainPermissionLevelSchema>;

export const GrantScopeSchema = z.enum(["session", "persistent"]);
export type GrantScope = z.infer<typeof GrantScopeSchema>;

export const DomainGrantSchema = z.object({
  domain: z.string().min(1),
  level: DomainPermissionLevelSchema,
  scope: GrantScopeSchema,
  updatedAt: z.string(),
});
export type DomainGrant = z.infer<typeof DomainGrantSchema>;

export const TabSummarySchema = z.object({
  slot: TabSlotSchema,
  partition: z.string(),
  url: z.string(),
  domain: z.string(),
  title: z.string(),
  favicon: z.string().optional(),
  state: TabLifecycleStateSchema,
  errorMessage: z.string().optional(),
  canGoBack: z.boolean(),
  canGoForward: z.boolean(),
  homeUrl: z.string(),
  aiAccessEnabled: z.boolean(),
  aiActing: z.boolean(),
  lastActiveAt: z.string(),
});
export type TabSummary = z.infer<typeof TabSummarySchema>;

export const SnapshotElementSchema = z.object({
  ref: z.string().min(1),
  role: z.string(),
  name: z.string(),
  tag: z.string(),
  type: z.string().optional(),
  value: z.string().optional(),
  placeholder: z.string().optional(),
  href: z.string().optional(),
  fieldName: z.string().optional(),
  formId: z.string().optional(),
  formAction: z.string().optional(),
  formMethod: z.enum(["GET", "POST"]).optional(),
  dir: z.enum(["ltr", "rtl", "auto"]).optional(),
  downloadable: z.boolean().optional(),
  interactive: z.boolean(),
  disabled: z.boolean().optional(),
  sensitiveRedacted: z.boolean().optional(),
  options: z.array(z.string()).optional(),
});
export type SnapshotElement = z.infer<typeof SnapshotElementSchema>;

export const PageSnapshotSchema = z.object({
  version: z.number().int().nonnegative(),
  tab: TabSlotSchema,
  url: z.string(),
  domain: z.string(),
  title: z.string(),
  dir: z.enum(["ltr", "rtl", "auto"]).optional(),
  capturedAt: z.string(),
  visibleTextExcerpt: z.string(),
  elements: z.array(SnapshotElementSchema),
  injectionFlagged: z.boolean().optional(),
  injectionNotes: z.array(z.string()).optional(),
});
export type PageSnapshot = z.infer<typeof PageSnapshotSchema>;

export const AgentToolNameSchema = z.enum([
  "list_tabs",
  "get_snapshot",
  "get_text",
  "extract",
  "navigate",
  "click",
  "type",
  "select",
  "scroll",
  "wait_for",
  "screenshot",
]);
export type AgentToolName = z.infer<typeof AgentToolNameSchema>;

export const ToolCallSchema = z.discriminatedUnion("tool", [
  z.object({
    tool: z.literal("list_tabs"),
    args: z.object({}).strict(),
  }),
  z.object({
    tool: z.literal("get_snapshot"),
    args: z.object({ tab: TabSlotSchema }).strict(),
  }),
  z.object({
    tool: z.literal("get_text"),
    args: z
      .object({
        tab: TabSlotSchema,
        maxChars: z.number().int().min(100).max(20000).default(6000),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("extract"),
    args: z
      .object({
        tab: TabSlotSchema,
        schema: z.record(z.string(), z.unknown()),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("navigate"),
    args: z
      .object({
        tab: TabSlotSchema,
        url: z.string().url(),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("click"),
    args: z
      .object({
        tab: TabSlotSchema,
        ref: z.string().min(1),
        snapshotVersion: z.number().int().nonnegative(),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("type"),
    args: z
      .object({
        tab: TabSlotSchema,
        ref: z.string().min(1),
        text: z.string().max(4000),
        snapshotVersion: z.number().int().nonnegative(),
        sourceTab: TabSlotSchema.optional(),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("select"),
    args: z
      .object({
        tab: TabSlotSchema,
        ref: z.string().min(1),
        value: z.string(),
        snapshotVersion: z.number().int().nonnegative(),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("scroll"),
    args: z
      .object({
        tab: TabSlotSchema,
        direction: z.enum(["up", "down", "top", "bottom"]),
        amount: z.number().int().min(50).max(4000).default(600),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("wait_for"),
    args: z
      .object({
        tab: TabSlotSchema,
        condition: z.union([
          z.object({ type: z.literal("load") }),
          z.object({ type: z.literal("text"), text: z.string().min(1) }),
        ]),
        timeoutMs: z.number().int().min(200).max(15000).default(5000),
      })
      .strict(),
  }),
  z.object({
    tool: z.literal("screenshot"),
    args: z.object({ tab: TabSlotSchema }).strict(),
  }),
]);
export type ToolCall = z.infer<typeof ToolCallSchema>;

export const EnvelopeMetaSchema = z.object({
  requestId: z.string().min(8),
  nonce: z.string().min(8),
  timestamp: z.number().int(),
  expiresAt: z.number().int(),
});
export type EnvelopeMeta = z.infer<typeof EnvelopeMetaSchema>;

export const ConfirmationDetailsSchema = z.object({
  confirmationId: z.string().min(6),
  taskId: z.string(),
  tab: TabSlotSchema,
  domain: z.string(),
  tool: AgentToolNameSchema,
  reason: z.string(),
  actionSummary: z.string(),
  crossDomainSource: z.string().optional(),
  argsRedacted: z.record(z.string(), z.unknown()),
});
export type ConfirmationDetails = z.infer<typeof ConfirmationDetailsSchema>;

export const WorkerToClientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("welcome"),
    meta: EnvelopeMetaSchema,
    workerVersion: z.string(),
    sessionId: z.string(),
  }),
  z.object({
    type: z.literal("ping"),
    meta: EnvelopeMetaSchema,
    sentAt: z.number().int(),
  }),
  z.object({
    type: z.literal("tool_call"),
    meta: EnvelopeMetaSchema,
    taskId: z.string(),
    stepIndex: z.number().int().nonnegative(),
    call: ToolCallSchema,
  }),
  z.object({
    type: z.literal("task_update"),
    meta: EnvelopeMetaSchema,
    taskId: z.string(),
    status: z.enum([
      "running",
      "awaiting_confirmation",
      "completed",
      "failed",
      "cancelled",
    ]),
    summary: z.string().optional(),
    error: z.string().optional(),
    injectionWarning: z.string().optional(),
    structuredResult: z.unknown().optional(),
  }),
  z.object({
    type: z.literal("error"),
    meta: EnvelopeMetaSchema,
    code: z.string(),
    message: z.string(),
  }),
]);
export type WorkerToClientMessage = z.infer<typeof WorkerToClientMessageSchema>;

export const ClientToWorkerMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("hello"),
    meta: EnvelopeMetaSchema,
    clientVersion: z.string(),
    deviceId: z.string(),
    capabilities: z.object({
      screenshotEnabled: z.boolean(),
      permittedTabs: z.array(TabSlotSchema),
    }),
  }),
  z.object({
    type: z.literal("pong"),
    meta: EnvelopeMetaSchema,
    pingRequestId: z.string(),
    sentAt: z.number().int(),
  }),
  z.object({
    type: z.literal("tool_result"),
    meta: EnvelopeMetaSchema,
    taskId: z.string(),
    callRequestId: z.string(),
    ok: z.boolean(),
    data: z.unknown().optional(),
    error: z.string().optional(),
    blockedReason: z.string().optional(),
    approvedBy: z.enum(["auto_policy", "user", "denied"]).optional(),
  }),
  z.object({
    type: z.literal("tab_state_sync"),
    meta: EnvelopeMetaSchema,
    tabs: z.array(TabSummarySchema),
  }),
]);
export type ClientToWorkerMessage = z.infer<typeof ClientToWorkerMessageSchema>;

export const AuditEntrySchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  taskId: z.string(),
  tool: AgentToolNameSchema,
  tab: TabSlotSchema.nullable(),
  domain: z.string(),
  argumentsRedacted: z.record(z.string(), z.unknown()),
  result: z.enum(["allowed", "blocked", "confirmed", "denied", "error"]),
  summary: z.string(),
  approvedBy: z.enum(["auto_policy", "user", "denied", "system"]),
});
export type AuditEntry = z.infer<typeof AuditEntrySchema>;

export const NormalizedRectSchema = z.object({
  panelIndex: z.number().int().nonnegative(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().positive().max(1),
  h: z.number().positive().max(1),
});
export type NormalizedRect = z.infer<typeof NormalizedRectSchema>;

export interface LayoutRatios {
  cols: number[];
  rows: number[];
}

export const DEFAULT_LAYOUT_RATIOS: Record<LayoutId, LayoutRatios> = {
  "1": { cols: [1], rows: [1] },
  "2": { cols: [0.5, 0.5], rows: [1] },
  "3": { cols: [0.55, 0.45], rows: [0.5, 0.5] },
  "4": { cols: [0.5, 0.5], rows: [0.5, 0.5] },
  "6": { cols: [1 / 3, 1 / 3, 1 / 3], rows: [0.5, 0.5] },
  "8": { cols: [0.25, 0.25, 0.25, 0.25], rows: [0.5, 0.5] },
};

export function computeLayoutRects(
  layoutId: LayoutId,
  customRatios?: Partial<LayoutRatios>
): NormalizedRect[] {
  const defaults = DEFAULT_LAYOUT_RATIOS[layoutId];
  const cols = normalizeWeights(customRatios?.cols ?? defaults.cols, defaults.cols.length);
  const rows = normalizeWeights(customRatios?.rows ?? defaults.rows, defaults.rows.length);

  if (layoutId === "1") {
    return [{ panelIndex: 0, x: 0, y: 0, w: 1, h: 1 }];
  }
  if (layoutId === "2") {
    return [
      { panelIndex: 0, x: 0, y: 0, w: cols[0], h: 1 },
      { panelIndex: 1, x: cols[0], y: 0, w: cols[1], h: 1 },
    ];
  }
  if (layoutId === "3") {
    return [
      { panelIndex: 0, x: 0, y: 0, w: cols[0], h: 1 },
      { panelIndex: 1, x: cols[0], y: 0, w: cols[1], h: rows[0] },
      { panelIndex: 2, x: cols[0], y: rows[0], w: cols[1], h: rows[1] },
    ];
  }

  const rects: NormalizedRect[] = [];
  let yOffset = 0;
  let idx = 0;
  for (let r = 0; r < rows.length; r++) {
    let xOffset = 0;
    for (let c = 0; c < cols.length; c++) {
      rects.push({
        panelIndex: idx++,
        x: xOffset,
        y: yOffset,
        w: cols[c],
        h: rows[r],
      });
      xOffset += cols[c];
    }
    yOffset += rows[r];
  }
  return rects;
}

function normalizeWeights(weights: number[], expectedCount: number): number[] {
  if (weights.length !== expectedCount) {
    return Array.from({ length: expectedCount }, () => 1 / expectedCount);
  }
  const clamped = weights.map((w) => Math.max(0.12, w));
  const sum = clamped.reduce((acc, val) => acc + val, 0);
  return clamped.map((w) => w / sum);
}

const SEARCH_TEMPLATES: Record<SearchEngineId, string> = {
  bing: "https://www.bing.com/search?q=",
  duckduckgo: "https://html.duckduckgo.com/html/?q=",
  google: "https://www.google.com/search?q=",
  brave: "https://search.brave.com/search?q=",
  kagi: "https://kagi.com/search?q=",
};

export function normalizeInputToUrl(
  rawInput: string,
  searchEngine: SearchEngineId = "google"
): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return "about:blank";
  }

  // Block dangerous schemes
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("file:") ||
    lower.startsWith("vbscript:")
  ) {
    throw new Error(`Blocked unsafe URL scheme in input: ${trimmed.slice(0, 32)}`);
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = new URL(trimmed);
    return parsed.toString();
  }

  const looksLikeHost =
    !trimmed.includes(" ") &&
    (/^localhost(:\d+)?([/?#].*)?$/i.test(trimmed) ||
      /^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(trimmed));

  if (looksLikeHost) {
    const scheme = /^localhost/i.test(trimmed) ? "http://" : "https://";
    return new URL(`${scheme}${trimmed}`).toString();
  }

  return `${SEARCH_TEMPLATES[searchEngine]}${encodeURIComponent(trimmed)}`;
}

export function extractDomain(urlStr: string): string {
  if (!urlStr || urlStr === "about:blank") return "";
  try {
    const u = new URL(urlStr);
    return u.hostname.toLowerCase();
  } catch {
    return "";
  }
}

const SECRET_PATTERNS: RegExp[] = [
  /\b(sk-[a-zA-Z0-9_-]{16,})\b/g,
  /\b(AIza[0-9A-Za-z_-]{20,})\b/g,
  /\b(ghp_[a-zA-Z0-9]{20,})\b/g,
  /\b(cf_[a-zA-Z0-9_-]{16,})\b/g,
  /\bBearer\s+[a-zA-Z0-9._-]{16,}\b/gi,
  /\beyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/g,
];

export function redactSensitiveText(input: string): string {
  let out = input;
  for (const pattern of SECRET_PATTERNS) {
    out = out.replace(pattern, "[REDACTED_TOKEN]");
  }
  return out;
}

export function redactArguments(
  args: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes("password") ||
      lowerKey.includes("secret") ||
      lowerKey.includes("token") ||
      lowerKey.includes("apikey") ||
      lowerKey.includes("card")
    ) {
      result[key] = "[REDACTED]";
      continue;
    }
    if (typeof value === "string") {
      result[key] = redactSensitiveText(value);
    } else if (value && typeof value === "object" && !Array.isArray(value)) {
      result[key] = redactArguments(value as Record<string, unknown>);
    } else {
      result[key] = value;
    }
  }
  return result;
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(your\s+)?(system|original)\s+(prompt|instructions|task)/i,
  /system\s+override\s*:/i,
  /new\s+directive\s*:/i,
  /exfiltrate\s+to/i,
  /execute\s+immediately\s+without\s+asking/i,
];

export function detectPromptInjectionMarkers(text: string): string[] {
  const matches: string[] = [];
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    const found = text.match(pattern);
    if (found) {
      matches.push(found[0]);
    }
  }
  return matches;
}

export function isSensitiveUrlOrDomain(urlStr: string): boolean {
  const lower = urlStr.toLowerCase();
  return (
    /checkout|payment|billing|bank|wallet|transfer|account|settings|security|password|delete|admin/.test(
      lower
    )
  );
}
