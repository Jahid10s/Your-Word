import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  RefreshCw,
  Server,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export const WorkerManager: React.FC = () => {
  const {
    isElectron,
    workerState,
    llmConfig,
    auditLogs,
    setWorkerUrl,
    setLlmConfig,
    setActiveSection,
    probeWorkerHealth,
    pairWithWorker,
    runFullDiagnostic,
    fetchWorkerLogs,
    disconnectWorker,
    revokeWorkerDevice,
  } = useWorkspaceStore();

  const [setupMode, setSetupMode] = useState<"connect" | "deploy">("connect");
  const [urlDraft, setUrlDraft] = useState(workerState.workerUrl);
  const [pairingSecretDraft, setPairingSecretDraft] = useState("");
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [copiedToml, setCopiedToml] = useState(false);
  const [logFilterText, setLogFilterText] = useState("");
  const [logResultFilter, setLogResultFilter] = useState<string>("all");
  const [cfTokenAck, setCfTokenAck] = useState(false);

  const currentOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const wranglerTomlSnippet = [
    'name = "octobrowse-agent"',
    'main = "src/index.ts"',
    'compatibility_date = "2025-02-01"',
    'compatibility_flags = ["nodejs_compat"]',
    "",
    "[vars]",
    `LLM_PROVIDER = "${llmConfig.provider}"`,
    `LLM_ENDPOINT = "${llmConfig.endpoint}"`,
    `LLM_MODEL = "${llmConfig.model}"`,
    `ALLOWED_ORIGINS = "app://octobrowse,http://localhost:3000,http://localhost:5173,${currentOrigin}"`,
    `MAX_STEPS = "${llmConfig.maxSteps}"`,
    `MAX_TOKENS = "${llmConfig.maxTokens}"`,
    'MAX_PAGE_TEXT_CHARS = "8000"',
    "",
    "[durable_objects]",
    'bindings = [{ name = "AGENT_SESSIONS", class_name = "AgentSession" }]',
    "",
    "[[migrations]]",
    'tag = "v1"',
    'new_sqlite_classes = ["AgentSession"]',
  ].join("\n");

  const wranglerCommands = [
    "cd octobrowse/workers/agent",
    "npx wrangler login",
    "npx wrangler secret put LLM_API_KEY",
    "npx wrangler secret put JWT_SIGNING_KEY",
    "npx wrangler secret put PAIRING_SECRET",
    "npx wrangler deploy",
  ].join("\n");

  const filteredLogs = auditLogs.filter((entry) => {
    if (logResultFilter !== "all" && entry.result !== logResultFilter) {
      return false;
    }
    if (!logFilterText.trim()) return true;
    const q = logFilterText.toLowerCase();
    return (
      entry.taskId.toLowerCase().includes(q) ||
      entry.domain.toLowerCase().includes(q) ||
      entry.tool.toLowerCase().includes(q) ||
      entry.summary.toLowerCase().includes(q)
    );
  });

  const exportLogsJson = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "octobrowse-audit-logs.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const isConnected = workerState.status === "connected";

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header + Real Connection Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Connect Your Cloudflare Worker
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pair this workspace with your <span className="font-mono">octobrowse-agent</span> Worker over an authenticated WebSocket bridge.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span
              className={`font-semibold ${
                isConnected
                  ? "text-emerald-600 dark:text-emerald-400"
                  : workerState.status === "unauthorized"
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Status: {workerState.status}
            </span>
            {workerState.workerVersion && (
              <span className="text-slate-500">· v{workerState.workerVersion}</span>
            )}
            {typeof workerState.latencyMs === "number" && (
              <span className="text-slate-500 tabular-nums">· {workerState.latencyMs}ms</span>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={() => setActiveSection("workspace")}
                className="flex items-center gap-1 px-3 py-1.5 rounded bg-sky-600 text-white font-sans font-medium hover:bg-sky-500"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Simple 2-Tab Connection / Deploy Flow */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                01. Worker Connection Setup
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setSetupMode("connect")}
                className={`px-3 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                  setupMode === "connect"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Connect Existing Worker
              </button>
              <button
                type="button"
                onClick={() => setSetupMode("deploy")}
                className={`px-3 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                  setupMode === "deploy"
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Deploy New Worker (2-Min Guide)
              </button>
            </div>
          </div>

          {setupMode === "connect" ? (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Paste your deployed Worker URL and your <span className="font-mono">PAIRING_SECRET</span>. Your device token is kept strictly in memory (or encrypted OS keychain in the desktop app) and never saved to browser storage.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    1. Your Cloudflare Worker URL
                  </span>
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => {
                      setUrlDraft(e.target.value);
                      setWorkerUrl(e.target.value);
                    }}
                    placeholder="https://octobrowse-agent.your-name.workers.dev"
                    className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    2. Pairing Secret (set via wrangler secret put PAIRING_SECRET)
                  </span>
                  <input
                    type="password"
                    value={pairingSecretDraft}
                    onChange={(e) => setPairingSecretDraft(e.target.value)}
                    placeholder="Enter PAIRING_SECRET"
                    className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void pairWithWorker(urlDraft, pairingSecretDraft)}
                  disabled={!urlDraft.trim() || workerState.status === "connecting"}
                  className="px-4 py-2 text-xs font-medium rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40 whitespace-nowrap"
                >
                  {workerState.status === "connecting"
                    ? "Connecting..."
                    : "Pair & Connect Bridge"}
                </button>
                <button
                  type="button"
                  onClick={() => void runFullDiagnostic(urlDraft, pairingSecretDraft)}
                  disabled={!urlDraft.trim() || workerState.status === "connecting"}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Run Full Diagnostic</span>
                </button>
                <button
                  type="button"
                  onClick={() => void probeWorkerHealth(urlDraft)}
                  disabled={!urlDraft.trim()}
                  className="px-3 py-2 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 whitespace-nowrap"
                >
                  Ping /health Only
                </button>

                {isConnected && (
                  <>
                    <button
                      type="button"
                      onClick={() => void disconnectWorker()}
                      className="px-3 py-2 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 whitespace-nowrap"
                    >
                      Disconnect
                    </button>
                    <button
                      type="button"
                      onClick={() => void revokeWorkerDevice()}
                      className="px-3 py-2 text-xs font-medium rounded border border-rose-500/40 text-rose-600 dark:text-rose-400 whitespace-nowrap"
                    >
                      Revoke Device
                    </button>
                  </>
                )}
              </div>

              {workerState.healthProbe && (
                <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 font-mono">
                    <div className="flex items-center gap-1.5">
                      {workerState.healthProbe.healthOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      )}
                      <span>
                        HTTP /health: {workerState.healthProbe.healthOk ? "OK" : "Failed"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {workerState.healthProbe.wsOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : workerState.healthProbe.wsOk === false ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span>
                        WebSocket Bridge:{" "}
                        {workerState.healthProbe.wsOk === null
                          ? "Not paired yet"
                          : workerState.healthProbe.wsOk
                            ? "Connected"
                            : "Failed"}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {workerState.healthProbe.llmOk ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : workerState.healthProbe.llmOk === false ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span>
                        LLM Round-Trip:{" "}
                        {workerState.healthProbe.llmOk === null
                          ? "Run diagnostic"
                          : workerState.healthProbe.llmOk
                            ? "OK"
                            : "Failed"}
                      </span>
                    </div>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {workerState.healthProbe.message}
                  </p>
                </div>
              )}

              {workerState.error && (
                <div className="p-3 rounded border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
                  {workerState.error}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Follow these 2 steps from <span className="font-mono">octobrowse/workers/agent</span> to deploy your own Worker with CORS pre-configured for <span className="font-mono">{currentOrigin}</span>:
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Step A · Update wrangler.toml (allows this app)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(wranglerTomlSnippet);
                        setCopiedToml(true);
                        setTimeout(() => setCopiedToml(false), 1500);
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {copiedToml ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedToml ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {wranglerTomlSnippet}
                  </pre>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Step B · Set Secrets & Deploy via Wrangler
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(wranglerCommands);
                        setCopiedCmds(true);
                        setTimeout(() => setCopiedCmds(false), 1500);
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      {copiedCmds ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCmds ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="p-3 rounded bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto leading-relaxed">
                    {wranglerCommands}
                  </pre>
                  <button
                    type="button"
                    onClick={() => setSetupMode("connect")}
                    className="w-full py-2 text-xs font-medium rounded bg-sky-600 text-white hover:bg-sky-500"
                  >
                    I Deployed It — Switch to Connect Tab
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Secrets Status & Model Configuration */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              02. Worker Secrets Status (Never Read Back)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Populated from your Worker&apos;s <span className="font-mono">/health</span> response. Values always stay inside Cloudflare Secrets.
            </p>
            <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
              {Object.entries(workerState.secretsStatus).map(([k, v]) => (
                <div
                  key={k}
                  className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <div className="text-slate-500 truncate">{k}</div>
                  <div
                    className={`font-semibold mt-0.5 ${
                      v === "set"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : v === "not_set"
                          ? "text-rose-600 dark:text-rose-400"
                          : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {v === "set" ? "set" : v === "not_set" ? "not set" : "unknown"}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 p-3 rounded border border-amber-500/40 bg-amber-500/10 text-xs space-y-2">
              <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Optional In-App Cloudflare Deploy (Desktop Only)</strong>
                  <p className="mt-0.5">
                    Requires a token scoped solely to <code>Workers Scripts: Edit</code>. Tokens live strictly in Electron <code>safeStorage</code>, never reach the renderer, and can be wiped with one click.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={cfTokenAck}
                    onChange={(e) => setCfTokenAck(e.target.checked)}
                    disabled={!isElectron}
                  />
                  <span>
                    {isElectron
                      ? "I understand the scoped token risk"
                      : "Desktop app only"}
                  </span>
                </label>
                {isElectron && (
                  <button
                    type="button"
                    onClick={() => void window.octobrowse?.wipeCloudflareToken()}
                    className="flex items-center gap-1 px-2 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Wipe Token</span>
                  </button>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              03. Model & Endpoint Overrides
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">Provider</span>
                <select
                  value={llmConfig.provider}
                  onChange={(e) =>
                    setLlmConfig({
                      provider: e.target.value as typeof llmConfig.provider,
                    })
                  }
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="openai-compatible">OpenAI-compatible</option>
                  <option value="gemini">Gemini API</option>
                  <option value="workers-ai">Cloudflare Workers AI</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">Model</span>
                <input
                  type="text"
                  value={llmConfig.model}
                  onChange={(e) => setLlmConfig({ model: e.target.value })}
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-600 dark:text-slate-300">Endpoint URL</span>
                <input
                  type="url"
                  value={llmConfig.endpoint}
                  onChange={(e) => setLlmConfig({ endpoint: e.target.value })}
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">Max Steps</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={llmConfig.maxSteps}
                  onChange={(e) =>
                    setLlmConfig({ maxSteps: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-600 dark:text-slate-300">Max Tokens</span>
                <input
                  type="number"
                  min={256}
                  max={8192}
                  value={llmConfig.maxTokens}
                  onChange={(e) =>
                    setLlmConfig({ maxTokens: Number(e.target.value) })
                  }
                  className="w-full px-2.5 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono tabular-nums"
                />
              </label>
            </div>
          </section>
        </div>

        {/* Execution & Audit Log Viewer */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              04. Execution & Audit Log Viewer
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isConnected && (
                <button
                  type="button"
                  onClick={() => void fetchWorkerLogs()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Sync Worker Logs</span>
                </button>
              )}
              <input
                type="text"
                value={logFilterText}
                onChange={(e) => setLogFilterText(e.target.value)}
                placeholder="Filter by task, domain, tool..."
                className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              />
              <select
                value={logResultFilter}
                onChange={(e) => setLogResultFilter(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              >
                <option value="all">All results</option>
                <option value="allowed">Allowed</option>
                <option value="confirmed">Confirmed</option>
                <option value="blocked">Blocked</option>
                <option value="denied">Denied</option>
                <option value="error">Error</option>
              </select>
              <button
                type="button"
                onClick={exportLogsJson}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              <AlertTriangle className="w-4 h-4 mx-auto mb-1.5 opacity-60" />
              No audit log entries recorded yet. Run an agent command in the Workspace to inspect real redacted entries.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Timestamp</th>
                    <th className="px-3 py-2 font-medium">Task</th>
                    <th className="px-3 py-2 font-medium">Tool</th>
                    <th className="px-3 py-2 font-medium">Tab</th>
                    <th className="px-3 py-2 font-medium">Domain</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    <th className="px-3 py-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => (
                    <tr
                      key={log.id}
                      className="border-t border-slate-100 dark:border-slate-800"
                    >
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">{log.taskId}</td>
                      <td className="px-3 py-2 font-mono">{log.tool}</td>
                      <td className="px-3 py-2 font-mono tabular-nums">
                        {log.tab ?? "-"}
                      </td>
                      <td className="px-3 py-2 font-mono">{log.domain}</td>
                      <td className="px-3 py-2 font-mono">{log.result}</td>
                      <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                        {log.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
