import {
  ClientToWorkerMessageSchema,
  WorkerToClientMessageSchema,
  extractDomain,
  type AuditEntry,
  type ConfirmationDetails,
  type TabSlot,
  type ToolCall,
} from "@octobrowse/protocol";
import crypto from "crypto";
import WebSocket from "ws";
import { AuditLogger } from "./audit.js";
import { KeychainStore } from "./keychain.js";
import { PermissionEngine } from "./permissions.js";
import { TabManager } from "./tab-manager.js";

export type BridgeStatus =
  | "offline"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "unauthorized";

export interface WorkerStatusSnapshot {
  status: BridgeStatus;
  workerUrl: string;
  workerVersion?: string;
  latencyMs?: number;
  lastHeartbeatAt?: string;
  error?: string;
}

export class BridgeClient {
  private ws: WebSocket | null = null;
  private status: BridgeStatus = "offline";
  private workerVersion?: string;
  private latencyMs?: number;
  private lastHeartbeatAt?: string;
  private lastError?: string;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingConfirmations = new Map<
    string,
    (approved: boolean) => void
  >();
  private screenshotEnabled = false;

  constructor(
    private keychain: KeychainStore,
    private tabManager: TabManager,
    private permissions: PermissionEngine,
    private audit: AuditLogger,
    private emitStatus: (snapshot: WorkerStatusSnapshot) => void,
    private emitTaskUpdate: (msg: unknown) => void,
    private requestUserConfirmation: (details: ConfirmationDetails) => void
  ) {}

  getStatus(): WorkerStatusSnapshot {
    const secrets = this.keychain.readSecrets();
    return {
      status: this.status,
      workerUrl: secrets.workerUrl ?? "",
      workerVersion: this.workerVersion,
      latencyMs: this.latencyMs,
      lastHeartbeatAt: this.lastHeartbeatAt,
      error: this.lastError,
    };
  }

  setScreenshotEnabled(enabled: boolean): void {
    this.screenshotEnabled = enabled;
  }

  async connect(): Promise<void> {
    const secrets = this.keychain.readSecrets();
    if (!secrets.workerUrl || !secrets.accessToken) {
      this.status = "offline";
      this.lastError = "Worker URL or pairing token not configured.";
      this.emitStatus(this.getStatus());
      return;
    }

    this.disconnect(false);
    this.status = "connecting";
    this.lastError = undefined;
    this.emitStatus(this.getStatus());

    const wsUrl = secrets.workerUrl
      .replace(/^https:\/\//i, "wss://")
      .replace(/^http:\/\//i, "ws://")
      .replace(/\/$/, "");
    const bridgeEndpoint = `${wsUrl}/bridge`;

    const ws = new WebSocket(bridgeEndpoint, {
      headers: {
        Authorization: `Bearer ${secrets.accessToken}`,
        Origin: "app://octobrowse",
      },
    });
    this.ws = ws;

    ws.on("open", () => {
      this.status = "connected";
      this.emitStatus(this.getStatus());
      const permittedTabs = this.tabManager
        .listTabs()
        .filter((t) => t.aiAccessEnabled)
        .map((t) => t.slot);
      this.send({
        type: "hello",
        meta: this.makeMeta(),
        clientVersion: "1.0.0",
        deviceId: secrets.deviceId ?? "desktop-default",
        capabilities: {
          screenshotEnabled: this.screenshotEnabled,
          permittedTabs,
        },
      });
      this.heartbeatTimer = setInterval(() => {
        if (this.ws?.readyState === WebSocket.OPEN) {
          this.send({
            type: "tab_state_sync",
            meta: this.makeMeta(),
            tabs: this.tabManager.listTabs(),
          });
        }
      }, 25_000);
    });

    ws.on("message", async (raw) => {
      try {
        const msg = WorkerToClientMessageSchema.parse(
          JSON.parse(raw.toString())
        );
        if (msg.type === "welcome") {
          this.workerVersion = msg.workerVersion;
          this.emitStatus(this.getStatus());
          return;
        }
        if (msg.type === "ping") {
          this.latencyMs = Math.max(1, Date.now() - msg.sentAt);
          this.lastHeartbeatAt = new Date().toISOString();
          this.send({
            type: "pong",
            meta: this.makeMeta(),
            pingRequestId: msg.meta.requestId,
            sentAt: msg.sentAt,
          });
          this.emitStatus(this.getStatus());
          return;
        }
        if (msg.type === "task_update") {
          this.emitTaskUpdate(msg);
          return;
        }
        if (msg.type === "tool_call") {
          await this.handleToolCall(
            msg.taskId,
            msg.meta.requestId,
            msg.call
          );
        }
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        this.emitStatus(this.getStatus());
      }
    });

    ws.on("unexpected-response", (_req, res) => {
      this.status = res.statusCode === 401 ? "unauthorized" : "offline";
      this.lastError = `WebSocket rejected with HTTP ${res.statusCode}`;
      this.emitStatus(this.getStatus());
    });

    ws.on("close", (code, reason) => {
      if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
      if (code === 4001) {
        this.status = "unauthorized";
        this.lastError = reason.toString() || "Device revoked";
      } else if (this.status !== "offline") {
        this.status = "reconnecting";
        this.reconnectTimer = setTimeout(() => void this.connect(), 5_000);
      }
      this.emitStatus(this.getStatus());
    });

    ws.on("error", (err) => {
      this.lastError = err.message;
      this.emitStatus(this.getStatus());
    });
  }

  disconnect(setOffline = true): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.close();
      this.ws = null;
    }
    if (setOffline) {
      this.status = "offline";
      this.emitStatus(this.getStatus());
    }
  }

  resolveConfirmation(confirmationId: string, approved: boolean): void {
    const resolver = this.pendingConfirmations.get(confirmationId);
    if (resolver) {
      this.pendingConfirmations.delete(confirmationId);
      resolver(approved);
    }
  }

  private async handleToolCall(
    taskId: string,
    callRequestId: string,
    call: ToolCall
  ): Promise<void> {
    const tabsMap = this.tabManager.getTabMap();
    const evaluation = this.permissions.evaluate(
      call,
      tabsMap,
      this.screenshotEnabled
    );
    const tabSlot: TabSlot | null =
      "tab" in call.args ? call.args.tab : null;
    const domain =
      call.tool === "navigate"
        ? extractDomain(call.args.url)
        : tabSlot
          ? tabsMap.get(tabSlot)?.domain ?? ""
          : "workspace";
    const redactedArgs = PermissionEngine.redactCallArgs(call);

    if (evaluation.decision === "deny") {
      this.recordAudit({
        taskId,
        tool: call.tool,
        tab: tabSlot,
        domain,
        argumentsRedacted: redactedArgs,
        result: "blocked",
        summary: evaluation.reason,
        approvedBy: "system",
      });
      this.send({
        type: "tool_result",
        meta: this.makeMeta(),
        taskId,
        callRequestId,
        ok: false,
        blockedReason: evaluation.reason,
        approvedBy: "denied",
      });
      return;
    }

    let approvedBy: "auto_policy" | "user" = "auto_policy";
    if (evaluation.decision === "confirm" && tabSlot) {
      const confirmationId = `conf_${crypto.randomUUID().slice(0, 8)}`;
      const approved = await new Promise<boolean>((resolve) => {
        this.pendingConfirmations.set(confirmationId, resolve);
        this.requestUserConfirmation({
          confirmationId,
          taskId,
          tab: tabSlot,
          domain,
          tool: call.tool,
          reason: evaluation.reason,
          actionSummary: `${call.tool} on Tab ${tabSlot} (${domain})`,
          crossDomainSource: evaluation.crossDomainSource,
          argsRedacted: redactedArgs,
        });
      });
      if (!approved) {
        this.recordAudit({
          taskId,
          tool: call.tool,
          tab: tabSlot,
          domain,
          argumentsRedacted: redactedArgs,
          result: "denied",
          summary: "User denied sensitive action confirmation.",
          approvedBy: "denied",
        });
        this.send({
          type: "tool_result",
          meta: this.makeMeta(),
          taskId,
          callRequestId,
          ok: false,
          blockedReason: "User denied sensitive action confirmation.",
          approvedBy: "denied",
        });
        return;
      }
      approvedBy = "user";
    }

    if (tabSlot) this.tabManager.setTabAiActing(tabSlot, true);
    try {
      const execResult = await this.executeToolLocally(call);
      if (
        execResult.ok &&
        tabSlot &&
        (call.tool === "get_snapshot" ||
          call.tool === "get_text" ||
          call.tool === "extract")
      ) {
        this.permissions.recordReadOnTab(tabSlot, domain);
      }

      this.recordAudit({
        taskId,
        tool: call.tool,
        tab: tabSlot,
        domain,
        argumentsRedacted: redactedArgs,
        result: execResult.ok
          ? approvedBy === "user"
            ? "confirmed"
            : "allowed"
          : "error",
        summary: execResult.ok
          ? "Executed"
          : execResult.error ?? "Execution failed",
        approvedBy,
      });

      this.send({
        type: "tool_result",
        meta: this.makeMeta(),
        taskId,
        callRequestId,
        ok: execResult.ok,
        data: execResult.data,
        error: execResult.error,
        approvedBy,
      });
    } finally {
      if (tabSlot) this.tabManager.setTabAiActing(tabSlot, false);
    }
  }

  private async executeToolLocally(
    call: ToolCall
  ): Promise<{ ok: boolean; data?: unknown; error?: string }> {
    switch (call.tool) {
      case "list_tabs":
        return {
          ok: true,
          data: this.tabManager
            .listTabs()
            .filter((t) => t.aiAccessEnabled)
            .map((t) => ({
              slot: t.slot,
              title: t.title,
              url: t.url,
              domain: t.domain,
              state: t.state,
            })),
        };
      case "navigate": {
        const summary = await this.tabManager.navigate(
          call.args.tab,
          call.args.url
        );
        return { ok: true, data: summary };
      }
      case "screenshot":
        return this.tabManager.captureScreenshot(call.args.tab);
      case "extract":
        // First capture snapshot on client; Worker LLM performs structured extraction on snapshot
        return this.tabManager.invokePageAgent(
          call.args.tab,
          "get_snapshot",
          {}
        );
      default:
        return this.tabManager.invokePageAgent(
          call.args.tab,
          call.tool,
          call.args as Record<string, unknown>
        );
    }
  }

  private recordAudit(entry: Omit<AuditEntry, "id" | "timestamp">): void {
    this.audit.append({
      id: `aud_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      ...entry,
    });
  }

  private send(msg: unknown): void {
    const validated = ClientToWorkerMessageSchema.parse(msg);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(validated));
    }
  }

  private makeMeta() {
    const now = Date.now();
    return {
      requestId: `req_${crypto.randomUUID()}`,
      nonce: crypto.randomBytes(12).toString("base64url"),
      timestamp: now,
      expiresAt: now + 60_000,
    };
  }
}
