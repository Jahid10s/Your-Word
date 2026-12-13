import type {
  AuditEntry,
  ConfirmationDetails,
  DomainGrant,
  DomainPermissionLevel,
  GrantScope,
  PageSnapshot,
  SearchEngineId,
  TabSlot,
  TabSummary,
} from "../protocol";

export type AgentTaskStatus =
  | "idle"
  | "planning"
  | "awaiting_confirmation"
  | "running"
  | "verifying"
  | "paused"
  | "completed"
  | "needs_attention"
  | "failed"
  | "cancelled";

export interface AgentPlanStep {
  id: string;
  index: number;
  title: string;
  requiresApproval?: boolean;
  status: "pending" | "running" | "verifying" | "done" | "blocked" | "skipped" | "failed";
  detail?: string;
}

export interface AgentTimelineStep {
  id: string;
  stepIndex: number;
  tool: string;
  tab: TabSlot | null;
  domain: string;
  argsRedacted: Record<string, unknown>;
  status: "running" | "ok" | "blocked" | "confirmed" | "denied" | "error";
  summary: string;
  injectionWarning?: string;
  timestamp: string;
}

export interface AgentTaskView {
  id: string;
  goal: string;
  status: AgentTaskStatus;
  engineLabel:
    | "Live Worker"
    | "Gemini Browser Agent"
    | "Built-In Local Planner (Rule-Based)";
  currentAction?: string;
  progressCurrent: number;
  progressTotal: number;
  repetitionCurrent?: number;
  repetitionTotal?: number;
  plan: AgentPlanStep[];
  steps: AgentTimelineStep[];
  finalSummary?: string;
  errorDetails?: string;
  structuredResult?: unknown;
  isSimulation: boolean;
}

export interface PageFormView {
  id: string;
  action: string;
  method: "GET" | "POST";
  hiddenFields: Record<string, string>;
  submitLabel?: string;
}

export interface PageImageView {
  src: string;
  alt: string;
  href?: string;
}

export interface PageVideoCardView {
  videoId: string;
  title: string;
  channel?: string;
  lengthText?: string;
  viewCountText?: string;
  url: string;
  thumbnail: string;
}

export interface PageContentBlockView {
  kind: "heading" | "paragraph" | "list" | "code" | "quote";
  level?: number;
  text?: string;
  items?: string[];
}

export interface PageCardView {
  title: string;
  url: string;
  subtitle?: string;
  snippet?: string;
  domain?: string;
  thumbnail?: string;
}

export interface LiveFetchedPageView {
  title: string;
  dir?: "ltr" | "rtl" | "auto";
  headings: string[];
  paragraphs: string[];
  blocks?: PageContentBlockView[];
  cards?: PageCardView[];
  links: Array<{ text: string; href: string; download?: boolean }>;
  images?: PageImageView[];
  forms?: PageFormView[];
  videos?: PageVideoCardView[];
  iframeAllowed?: boolean;
  frameRestrictionReason?: string;
  snapshot: PageSnapshot;
  fetchedAt: string;
  httpStatus?: number;
}

export interface MockPageView {
  title: string;
  heading: string;
  bodyParagraphs: string[];
  elements: PageSnapshot["elements"];
  blockedReason?: string;
}

export interface SavedBookmarkView {
  title: string;
  url: string;
  addedAt: string;
}

export interface WorkspaceStoreAdapter {
  getState: () => {
    tabs: TabSummary[];
    panelAssignments: TabSlot[];
    activePanelIndex: number;
    searchEngine: SearchEngineId;
    domainGrants: DomainGrant[];
    targetTabs: TabSlot[];
    livePages: Record<number, LiveFetchedPageView>;
    mockInputs: Record<string, string>;
    tabScrollOffsets: Record<number, number>;
    bookmarks: SavedBookmarkView[];
    task: AgentTaskView;
    lastCopiedText: string;
  };
  getIdToken: () => Promise<string | null>;
  getMockPage: (url: string) => MockPageView | undefined;
  navigateTab: (
    slot: TabSlot,
    rawInput: string,
    historyMode?: "push" | "history",
    forceFetch?: boolean
  ) => Promise<void>;
  submitPageForm: (slot: TabSlot, formId: string) => Promise<{ ok: boolean; detail: string }>;
  goBackTab: (slot: TabSlot) => Promise<void>;
  goForwardTab: (slot: TabSlot) => Promise<void>;
  reloadOrStopTab: (slot: TabSlot) => Promise<void>;
  suspendTab: (slot: TabSlot) => Promise<void>;
  closeTab: (slot: TabSlot) => Promise<void>;
  closeAllTabs: () => Promise<void>;
  duplicateTab: (slot?: TabSlot) => Promise<void>;
  focusTabSlot: (slot: TabSlot, opts?: { openViewport?: boolean }) => void;
  setTabAiAccess: (slot: TabSlot, enabled: boolean) => Promise<void>;
  upsertDomainGrant: (
    domain: string,
    level: DomainPermissionLevel,
    scope: GrantScope
  ) => Promise<void>;
  setMockInputValue: (tab: TabSlot, ref: string, value: string) => void;
  clickPageElement: (slot: TabSlot, ref: string) => Promise<{ ok: boolean; detail: string }>;
  selectPageOption: (slot: TabSlot, ref: string, value: string) => { ok: boolean; detail: string };
  scrollTab: (
    slot: TabSlot,
    direction: "up" | "down" | "top" | "bottom",
    amount?: number
  ) => number;
  copyPageUrl: (slot: TabSlot) => Promise<string>;
  toggleBookmark: (url: string, title: string) => void;
  appendAudit: (entry: Omit<AuditEntry, "id" | "timestamp">) => void;
  requestUserConfirmation: (details: ConfirmationDetails) => Promise<boolean>;
  setTaskState: (updater: (prev: AgentTaskView) => AgentTaskView) => void;
  setTabAiActing: (slot: TabSlot | null, acting: boolean) => void;
  shouldCancelTask: () => boolean;
  waitIfPaused: () => Promise<"resumed" | "cancelled">;
}
