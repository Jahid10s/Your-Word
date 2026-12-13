import { TabSlotSchema } from "@octobrowse/protocol";
import { z } from "zod";
import {
  generateNonce,
  isOriginAllowed,
  signJwt,
  signPairingCode,
  verifyJwt,
  verifyPairingCodeSignature,
} from "./auth.js";
import { AgentSession, type WorkerEnv } from "./durable-object.js";
import { pingLlmHealth } from "./llm.js";

export { AgentSession };

const PairStartBodySchema = z.object({
  deviceId: z.string().min(6).max(128),
  pairingSecret: z.string().min(1).optional(),
});

const PairCompleteBodySchema = z.object({
  deviceId: z.string().min(6).max(128),
  code: z.string().min(6),
  expiresAtMs: z.number().int(),
  signature: z.string().min(10),
});

const TaskStartBodySchema = z.object({
  goal: z.string().min(2).max(4000),
  targetTabs: z.array(TabSlotSchema).min(1).max(8),
  llmOverride: z
    .object({
      provider: z.enum(["openai-compatible", "gemini", "workers-ai"]).optional(),
      endpoint: z.string().url().optional(),
      model: z.string().min(1).optional(),
      maxTokens: z.number().int().min(128).max(8192).optional(),
    })
    .optional(),
});

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (!isOriginAllowed(origin, env.ALLOWED_ORIGINS)) {
      return Response.json({ error: "Origin not allowed" }, { status: 403 });
    }

    const corsHeaders: Record<string, string> = origin
      ? {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Authorization",
          Vary: "Origin",
        }
      : {};

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return jsonWithCors(
        {
          ok: true,
          service: "octobrowse-agent",
          version: "1.0.0",
          secretsConfigured: {
            LLM_API_KEY: Boolean(env.LLM_API_KEY),
            PAIRING_SECRET: Boolean(env.PAIRING_SECRET),
            JWT_SIGNING_KEY: Boolean(env.JWT_SIGNING_KEY),
          },
          model: env.LLM_MODEL ?? "gpt-4o-mini",
          provider: env.LLM_PROVIDER ?? "openai-compatible",
        },
        200,
        corsHeaders
      );
    }

    if (request.method === "POST" && url.pathname === "/pair/start") {
      if (!env.PAIRING_SECRET) {
        return jsonWithCors(
          { error: "PAIRING_SECRET is not configured on Worker" },
          500,
          corsHeaders
        );
      }
      let rawJson: unknown;
      try {
        rawJson = await request.json();
      } catch {
        return jsonWithCors({ error: "Invalid JSON request body" }, 400, corsHeaders);
      }
      const body = PairStartBodySchema.safeParse(rawJson);
      if (!body.success) {
        return jsonWithCors({ error: body.error.message }, 400, corsHeaders);
      }
      if (
        !body.data.pairingSecret ||
        body.data.pairingSecret.trim() !== env.PAIRING_SECRET.trim()
      ) {
        return jsonWithCors({ error: "Invalid or missing pairing secret" }, 401, corsHeaders);
      }
      const code = generateNonce(6).toUpperCase().slice(0, 8);
      const expiresAtMs = Date.now() + 5 * 60_000;
      const signature = await signPairingCode(
        code,
        body.data.deviceId,
        expiresAtMs,
        env.PAIRING_SECRET
      );
      return jsonWithCors(
        { code, expiresAtMs, signature },
        200,
        corsHeaders
      );
    }

    if (request.method === "POST" && url.pathname === "/pair/complete") {
      if (!env.PAIRING_SECRET || !env.JWT_SIGNING_KEY) {
        return jsonWithCors(
          { error: "Worker pairing/JWT secrets not configured" },
          500,
          corsHeaders
        );
      }
      let rawJson: unknown;
      try {
        rawJson = await request.json();
      } catch {
        return jsonWithCors({ error: "Invalid JSON request body" }, 400, corsHeaders);
      }
      const body = PairCompleteBodySchema.safeParse(rawJson);
      if (!body.success) {
        return jsonWithCors({ error: body.error.message }, 400, corsHeaders);
      }
      const ok = await verifyPairingCodeSignature(
        body.data.code,
        body.data.deviceId,
        body.data.expiresAtMs,
        body.data.signature,
        env.PAIRING_SECRET
      );
      if (!ok) {
        return jsonWithCors(
          { error: "Invalid or expired pairing confirmation" },
          401,
          corsHeaders
        );
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const accessToken = await signJwt(
        {
          sub: body.data.deviceId,
          jti: crypto.randomUUID(),
          typ: "access",
          iat: nowSec,
          exp: nowSec + 900,
        },
        env.JWT_SIGNING_KEY
      );
      const refreshToken = await signJwt(
        {
          sub: body.data.deviceId,
          jti: crypto.randomUUID(),
          typ: "refresh",
          iat: nowSec,
          exp: nowSec + 7 * 86400,
        },
        env.JWT_SIGNING_KEY
      );
      return jsonWithCors(
        { accessToken, refreshToken, expiresInSec: 900 },
        200,
        corsHeaders
      );
    }

    if (request.method === "POST" && url.pathname === "/pair/refresh") {
      if (!env.JWT_SIGNING_KEY) {
        return jsonWithCors({ error: "JWT_SIGNING_KEY not set" }, 500, corsHeaders);
      }
      const auth = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
      if (!auth) {
        return jsonWithCors({ error: "Missing refresh token" }, 401, corsHeaders);
      }
      try {
        const payload = await verifyJwt(auth, env.JWT_SIGNING_KEY, "refresh");
        const stub = getSessionStub(env, payload.sub);
        const revResp = await stub.fetch("https://do/internal/revoked");
        const revData = (await revResp.json()) as { revoked: boolean };
        if (revData.revoked) {
          return jsonWithCors({ error: "Device has been revoked" }, 401, corsHeaders);
        }
        const nowSec = Math.floor(Date.now() / 1000);
        const accessToken = await signJwt(
          {
            sub: payload.sub,
            jti: crypto.randomUUID(),
            typ: "access",
            iat: nowSec,
            exp: nowSec + 900,
          },
          env.JWT_SIGNING_KEY
        );
        const refreshToken = await signJwt(
          {
            sub: payload.sub,
            jti: crypto.randomUUID(),
            typ: "refresh",
            iat: nowSec,
            exp: nowSec + 7 * 86400,
          },
          env.JWT_SIGNING_KEY
        );
        return jsonWithCors(
          { accessToken, refreshToken, expiresInSec: 900 },
          200,
          corsHeaders
        );
      } catch (err) {
        return jsonWithCors(
          { error: err instanceof Error ? err.message : "Unauthorized" },
          401,
          corsHeaders
        );
      }
    }

    // Authenticated routes below
    const token =
      request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ??
      url.searchParams.get("token");

    if (!token || !env.JWT_SIGNING_KEY) {
      return jsonWithCors({ error: "Unauthorized" }, 401, corsHeaders);
    }

    let deviceId: string;
    try {
      const payload = await verifyJwt(token, env.JWT_SIGNING_KEY, "access");
      deviceId = payload.sub;
    } catch (err) {
      return jsonWithCors(
        { error: err instanceof Error ? err.message : "Unauthorized" },
        401,
        corsHeaders
      );
    }

    const stub = getSessionStub(env, deviceId);
    const revCheck = await stub.fetch("https://do/internal/revoked");
    const revStatus = (await revCheck.json()) as { revoked: boolean };
    if (revStatus.revoked) {
      return jsonWithCors({ error: "Device revoked" }, 401, corsHeaders);
    }

    if (request.method === "GET" && url.pathname === "/bridge") {
      if (request.headers.get("Upgrade") !== "websocket") {
        return jsonWithCors({ error: "Expected WebSocket upgrade" }, 426, corsHeaders);
      }
      return stub.fetch(request);
    }

    if (request.method === "POST" && url.pathname === "/pair/revoke") {
      const resp = await stub.fetch("https://do/internal/revoke", { method: "POST" });
      return jsonWithCors(await resp.json(), resp.status, corsHeaders);
    }

    if (request.method === "POST" && url.pathname === "/test-llm") {
      const health = await pingLlmHealth({
        provider: env.LLM_PROVIDER ?? "openai-compatible",
        endpoint:
          env.LLM_ENDPOINT ?? "https://api.openai.com/v1/chat/completions",
        model: env.LLM_MODEL ?? "gpt-4o-mini",
        apiKey: env.LLM_API_KEY,
        maxTokens: 32,
        aiBinding: env.AI,
      });
      return jsonWithCors(health, health.ok ? 200 : 502, corsHeaders);
    }

    if (request.method === "POST" && url.pathname === "/task") {
      let rawJson: unknown;
      try {
        rawJson = await request.json();
      } catch {
        return jsonWithCors({ error: "Invalid JSON request body" }, 400, corsHeaders);
      }
      const body = TaskStartBodySchema.safeParse(rawJson);
      if (!body.success) {
        return jsonWithCors({ error: body.error.message }, 400, corsHeaders);
      }
      const resp = await stub.fetch("https://do/internal/task", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body.data),
      });
      return jsonWithCors(await resp.json(), resp.status, corsHeaders);
    }

    if (request.method === "GET" && url.pathname.startsWith("/task/")) {
      const taskId = url.pathname.slice("/task/".length);
      const resp = await stub.fetch(`https://do/internal/task/${taskId}`);
      return jsonWithCors(await resp.json(), resp.status, corsHeaders);
    }

    if (
      request.method === "POST" &&
      url.pathname.startsWith("/task/") &&
      url.pathname.endsWith("/cancel")
    ) {
      const taskId = url.pathname.slice("/task/".length, -"/cancel".length);
      const resp = await stub.fetch(`https://do/internal/task/${taskId}/cancel`, {
        method: "POST",
      });
      return jsonWithCors(await resp.json(), resp.status, corsHeaders);
    }

    if (request.method === "GET" && url.pathname === "/logs") {
      const resp = await stub.fetch("https://do/internal/logs");
      return jsonWithCors(await resp.json(), resp.status, corsHeaders);
    }

    return jsonWithCors({ error: "Not found" }, 404, corsHeaders);
  },
};

function getSessionStub(env: WorkerEnv, deviceId: string): DurableObjectStub {
  const id = env.AGENT_SESSIONS.idFromName(deviceId);
  return env.AGENT_SESSIONS.get(id);
}

function jsonWithCors(
  data: unknown,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
    },
  });
}
