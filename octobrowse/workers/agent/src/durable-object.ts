import {
  ClientToWorkerMessageSchema,
  redactArguments,
  type AuditEntry,
  type TabSlot,
  type ToolCall,
  type WorkerToClientMessage,
} from "@octobrowse/protocol";
import { generateNonce } from "./auth.js";
import {
  buildAgentSystemPrompt,
  runLlmTurn,
  wrapUntrustedPageData,
  type AgentTurnMessage,
  type LlmConfig,
} from "./llm.js";

export interface AgentTaskRecord {
  id: string;
  goal: string;
  targetTabs: TabSlot[];
  status: "running" | "awaiting_confirmation" | "completed" | "failed" | "cancelled";
  steps: Array<{
    stepIndex: number;
    tool: string;
    tab: TabSlot | null;
    argsRedacted: Record<string, unknown>;
    ok?: boolean;
    summary: string;
    timestamp: string;
  }>;
  summary?: string;
  error?: string;
  structuredResult?: unknown;
  createdAt: string;
  updatedAt: string;
}

interface PendingToolResolver {
  resolve: (result: {
    ok: boolean;
    data?: unknown;
    error?: string;
    blockedReason?: string;
    approvedBy?: "auto_policy" | "user" | "denied";
  }) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

export interface WorkerEnv {
  AGENT_SESSIONS: DurableObjectNamespace;
  LLM_API_KEY?: string;
  PAIRING_SECRET?: string;
  JWT_SIGNING_KEY?: string;
  LLM_PROVIDER?: "openai-compatible" | "gemini" | "workers-ai";
  LLM_ENDPOINT?: string;
  LLM_MODEL?: string;
  ALLOWED_ORIGINS?: string;
  MAX_STEPS?: string;
  MAX_TOKENS?: string;
  MAX_PAGE_TEXT_CHARS?: string;
  AI?: { run: (model: string, input: unknown) => Promise<{ response?: string }> };
}

export class AgentSession implements DurableObject {
  private state: DurableObjectState;
  private env: WorkerEnv;
  private pendingCalls = new Map<string, PendingToolResolver>();
  private seenNonces = new Map<string, number>();
  private cancelledTasks = new Set<string>();
  private rateTimestamps: number[] = [];

  constructor(state: DurableObjectState, env: WorkerEnv) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.headers.get("Upgrade") === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.state.acceptWebSocket(server);
      this.sendToSocket(server, {
        type: "welcome",
        meta: this.makeMeta(),
        workerVersion: "1.0.0",
        sessionId: this.state.id.toString(),
      });
      return new Response(null, { status: 101, webSocket: client });
    }

    if (request.method === "POST" && url.pathname === "/internal/task") {
      const body = (await request.json()) as {
        goal: string;
        targetTabs: TabSlot[];
        llmOverride?: Partial<LlmConfig>;
      };
      if (!this.checkRateLimit()) {
        return Response.json(
          { error: "Rate limit exceeded for this device session" },
          { status: 429 }
        );
      }
      const taskId = `task_${crypto.randomUUID().slice(0, 8)}`;
      const task: AgentTaskRecord = {
        id: taskId,
        goal: body.goal,
        targetTabs: body.targetTabs,
        status: "running",
        steps: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await this.state.storage.put(`task:${taskId}`, task);
      this.state.waitUntil(this.executeTaskLoop(task, body.llmOverride));
      return Response.json({ task }, { status: 202 });
    }

    if (request.method === "GET" && url.pathname.startsWith("/internal/task/")) {
      const taskId = url.pathname.split("/").pop() ?? "";
      const task = await this.state.storage.get<AgentTaskRecord>(`task:${taskId}`);
      if (!task) {
        return Response.json({ error: "Task not found" }, { status: 404 });
      }
      return Response.json({ task });
    }

    if (request.method === "POST" && url.pathname.endsWith("/cancel")) {
      const parts = url.pathname.split("/");
      const taskId = parts[parts.length - 2];
      this.cancelledTasks.add(taskId);
      const task = await this.state.storage.get<AgentTaskRecord>(`task:${taskId}`);
      if (task && task.status === "running") {
        task.status = "cancelled";
        task.updatedAt = new Date().toISOString();
        await this.state.storage.put(`task:${taskId}`, task);
        this.broadcast({
          type: "task_update",
          meta: this.makeMeta(),
          taskId,
          status: "cancelled",
          summary: "Task cancelled by user.",
        });
      }
      return Response.json({ cancelled: true });
    }

    if (request.method === "GET" && url.pathname === "/internal/logs") {
      const logs = (await this.state.storage.get<AuditEntry[]>("audit_logs")) ?? [];
      return Response.json({ logs });
    }

    if (request.method === "POST" && url.pathname === "/internal/revoke") {
      await this.state.storage.put("revoked", true);
      for (const ws of this.state.getWebSockets()) {
        ws.close(4001, "Device revoked");
      }
      return Response.json({ revoked: true });
    }

    if (request.method === "GET" && url.pathname === "/internal/revoked") {
      const revoked = (await this.state.storage.get<boolean>("revoked")) ?? false;
      return Response.json({ revoked });
    }

    return Response.json({ error: "Not found" }, { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      const text =
        typeof message === "string" ? message : new TextDecoder().decode(message);
      const parsed = ClientToWorkerMessageSchema.parse(JSON.parse(text));

      // Replay protection check
      if (!this.acceptNonce(parsed.meta.nonce, parsed.meta.expiresAt)) {
        this.sendToSocket(ws, {
          type: "error",
          meta: this.makeMeta(),
          code: "REPLAY_REJECTED",
          message: "Duplicate or expired message nonce rejected.",
        });
        return;
      }

      if (parsed.type === "hello") {
        await this.state.storage.put("capabilities", parsed.capabilities);
        this.sendToSocket(ws, {
          type: "ping",
          meta: this.makeMeta(),
          sentAt: Date.now(),
        });
        return;
      }

      if (parsed.type === "pong") {
        return;
      }

      if (parsed.type === "tab_state_sync") {
        await this.state.storage.put("lastTabs", parsed.tabs);
        return;
      }

      if (parsed.type === "tool_result") {
        const pending = this.pendingCalls.get(parsed.callRequestId);
        if (pending) {
          clearTimeout(pending.timeoutId);
          this.pendingCalls.delete(parsed.callRequestId);
          pending.resolve({
            ok: parsed.ok,
            data: parsed.data,
            error: parsed.error,
            blockedReason: parsed.blockedReason,
            approvedBy: parsed.approvedBy,
          });
        }
      }
    } catch (err) {
      this.sendToSocket(ws, {
        type: "error",
        meta: this.makeMeta(),
        code: "INVALID_MESSAGE",
        message: err instanceof Error ? err.message : "Invalid protocol message",
      });
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    ws.close(code, reason);
  }

  private async executeTaskLoop(
    task: AgentTaskRecord,
    llmOverride?: Partial<LlmConfig>
  ): Promise<void> {
    const maxSteps = Number(this.env.MAX_STEPS ?? "12");
    const maxPageTextChars = Number(this.env.MAX_PAGE_TEXT_CHARS ?? "8000");
    const llmConfig: LlmConfig = {
      provider: llmOverride?.provider ?? this.env.LLM_PROVIDER ?? "openai-compatible",
      endpoint:
        llmOverride?.endpoint ??
        this.env.LLM_ENDPOINT ??
        "https://api.openai.com/v1/chat/completions",
      model: llmOverride?.model ?? this.env.LLM_MODEL ?? "gpt-4o-mini",
      apiKey: this.env.LLM_API_KEY,
      maxTokens: llmOverride?.maxTokens ?? Number(this.env.MAX_TOKENS ?? "2048"),
      aiBinding: this.env.AI,
    };

    const messages: AgentTurnMessage[] = [
      { role: "system", content: buildAgentSystemPrompt(task.goal) },
      {
        role: "user",
        content: `Permitted target tab slots: ${JSON.stringify(task.targetTabs)}. Begin executing the user task.`,
      },
    ];

    try {
      for (let step = 0; step < maxSteps; step++) {
        if (this.cancelledTasks.has(task.id)) {
          return;
        }

        const decision = await runLlmTurn(llmConfig, messages);

        if (decision.kind === "final") {
          task.status = "completed";
          task.summary = decision.summary;
          task.structuredResult = decision.structuredResult;
          task.updatedAt = new Date().toISOString();
          await this.state.storage.put(`task:${task.id}`, task);
          this.broadcast({
            type: "task_update",
            meta: this.makeMeta(),
            taskId: task.id,
            status: "completed",
            summary: decision.summary,
            structuredResult: decision.structuredResult,
          });
          return;
        }

        // Enforce target tab scope
        const tabArg = "tab" in decision.call.args ? decision.call.args.tab : null;
        if (tabArg !== null && !task.targetTabs.includes(tabArg)) {
          messages.push({
            role: "user",
            content: `Tool rejected: tab ${tabArg} is outside targetTabs ${JSON.stringify(task.targetTabs)}.`,
          });
          continue;
        }

        const result = await this.dispatchToolCall(task.id, step, decision.call);
        const argsRedacted = redactArguments(
          decision.call.args as Record<string, unknown>
        );
        const summaryStr = result.ok
          ? "Completed"
          : result.blockedReason ?? result.error ?? "Failed";

        task.steps.push({
          stepIndex: step,
          tool: decision.call.tool,
          tab: tabArg,
          argsRedacted,
          ok: result.ok,
          summary: summaryStr,
          timestamp: new Date().toISOString(),
        });
        task.updatedAt = new Date().toISOString();
        await this.state.storage.put(`task:${task.id}`, task);

        await this.appendAuditLog({
          id: `audit_${crypto.randomUUID().slice(0, 8)}`,
          timestamp: new Date().toISOString(),
          taskId: task.id,
          tool: decision.call.tool,
          tab: tabArg,
          domain: "bridge-session",
          argumentsRedacted: argsRedacted,
          result: result.ok
            ? result.approvedBy === "user"
              ? "confirmed"
              : "allowed"
            : result.blockedReason
              ? "blocked"
              : "error",
          summary: summaryStr,
          approvedBy: result.approvedBy ?? "system",
        });

        const truncatedData =
          typeof result.data === "string"
            ? result.data.slice(0, maxPageTextChars)
            : JSON.stringify(result.data ?? result.error ?? null).slice(
                0,
                maxPageTextChars
              );

        const wrappedObservation =
          decision.call.tool === "get_snapshot" ||
          decision.call.tool === "get_text" ||
          decision.call.tool === "extract"
            ? wrapUntrustedPageData(tabArg ?? 0, "tab", truncatedData)
            : truncatedData;

        messages.push({
          role: "assistant",
          content: JSON.stringify(decision),
        });
        messages.push({
          role: "user",
          content: `Tool "${decision.call.tool}" result (ok=${result.ok}):\n${wrappedObservation}`,
        });
      }

      task.status = "failed";
      task.error = `Step cap (${maxSteps}) reached before completion.`;
      task.updatedAt = new Date().toISOString();
      await this.state.storage.put(`task:${task.id}`, task);
      this.broadcast({
        type: "task_update",
        meta: this.makeMeta(),
        taskId: task.id,
        status: "failed",
        error: task.error,
      });
    } catch (err) {
      task.status = "failed";
      task.error = err instanceof Error ? err.message : String(err);
      task.updatedAt = new Date().toISOString();
      await this.state.storage.put(`task:${task.id}`, task);
      this.broadcast({
        type: "task_update",
        meta: this.makeMeta(),
        taskId: task.id,
        status: "failed",
        error: task.error,
      });
    }
  }

  private dispatchToolCall(
    taskId: string,
    stepIndex: number,
    call: ToolCall
  ): Promise<{
    ok: boolean;
    data?: unknown;
    error?: string;
    blockedReason?: string;
    approvedBy?: "auto_policy" | "user" | "denied";
  }> {
    const sockets = this.state.getWebSockets();
    if (sockets.length === 0) {
      return Promise.resolve({
        ok: false,
        error: "Desktop bridge client is disconnected.",
      });
    }
    const meta = this.makeMeta();
    const msg: WorkerToClientMessage = {
      type: "tool_call",
      meta,
      taskId,
      stepIndex,
      call,
    };

    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        this.pendingCalls.delete(meta.requestId);
        resolve({
          ok: false,
          error: "Tool execution timed out waiting for desktop response.",
        });
      }, 45_000);

      this.pendingCalls.set(meta.requestId, { resolve, timeoutId });
      this.sendToSocket(sockets[0], msg);
    });
  }

  private async appendAuditLog(entry: AuditEntry): Promise<void> {
    const existing =
      (await this.state.storage.get<AuditEntry[]>("audit_logs")) ?? [];
    const next = [entry, ...existing].slice(0, 250);
    await this.state.storage.put("audit_logs", next);
  }

  private acceptNonce(nonce: string, expiresAt: number): boolean {
    const now = Date.now();
    if (expiresAt < now) return false;
    if (this.seenNonces.has(nonce)) return false;
    this.seenNonces.set(nonce, expiresAt);
    if (this.seenNonces.size > 500) {
      for (const [k, exp] of this.seenNonces.entries()) {
        if (exp < now) this.seenNonces.delete(k);
      }
    }
    return true;
  }

  private checkRateLimit(): boolean {
    const now = Date.now();
    this.rateTimestamps = this.rateTimestamps.filter((t) => now - t < 60_000);
    if (this.rateTimestamps.length >= 20) return false;
    this.rateTimestamps.push(now);
    return true;
  }

  private makeMeta() {
    const now = Date.now();
    return {
      requestId: `req_${crypto.randomUUID()}`,
      nonce: generateNonce(12),
      timestamp: now,
      expiresAt: now + 60_000,
    };
  }

  private sendToSocket(ws: WebSocket, msg: WorkerToClientMessage): void {
    ws.send(JSON.stringify(msg));
  }

  private broadcast(msg: WorkerToClientMessage): void {
    for (const ws of this.state.getWebSockets()) {
      ws.send(JSON.stringify(msg));
    }
  }
}
