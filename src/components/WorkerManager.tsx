import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Server,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  normalizeWorkerUrl,
  useWorkspaceStore,
} from "../store/useWorkspaceStore";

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
  const [showSecret, setShowSecret] = useState(false);
  const [copiedCmds, setCopiedCmds] = useState(false);
  const [copiedToml, setCopiedToml] = useState(false);
  const [logFilterText, setLogFilterText] = useState("");
  const [logResultFilter, setLogResultFilter] = useState<string>("all");
  const [cfTokenAck, setCfTokenAck] = useState(false);

  useEffect(() => {
    if (workerState.workerUrl && workerState.workerUrl !== urlDraft) {
      setUrlDraft(workerState.workerUrl);
    }
  }, [workerState.workerUrl]);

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
    `ALLOWED_ORIGINS = "app://octobrowse,http://localhost:3000,http://localhost:5173,https://*.run.app,${currentOrigin}"`,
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
  const isConnecting = workerState.status === "connecting";

  const handleConnectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizeWorkerUrl(urlDraft);
    setUrlDraft(normalized);
    void pairWithWorker(normalized, pairingSecretDraft);
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-[#05040c] dark:yw-nebula-bg">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header + Connection Status */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-violet-500/20 pb-4">
          <div>
            <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
              Connect Your Cloudflare Worker
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Link your deployed Cloudflare Worker to run AI commands across your open tabs.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span
              className={`font-semibold ${
                isConnected
                  ? "text-emerald-600 dark:text-emerald-400"
                  : isConnecting
                    ? "text-violet-600 dark:text-violet-400"
                    : workerState.status === "unauthorized"
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {isConnected
                ? "Connected"
                : isConnecting
                  ? "Connecting..."
                  : workerState.status === "unauthorized"
                    ? "Unauthorized"
                    : "Not connected"}
            </span>
            {typeof workerState.latencyMs === "number" && (
              <span className="text-slate-500 tabular-nums">· {workerState.latencyMs}ms</span>
            )}
            {isConnected && (
              <button
                type="button"
                onClick={() => setActiveSection("workspace")}
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-full yw-active-pill text-white font-sans font-medium hover:brightness-110"
              >
                <span>Back to Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Simple 2-Tab Connection / Deploy Card */}
        <section className="rounded-2xl border border-slate-200 dark:border-violet-500/30 bg-white dark:bg-[#0c091e]/95 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-violet-500" />
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Worker Connection
              </h2>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-[#130e2c] border border-slate-200 dark:border-violet-500/25 text-xs">
              <button
                type="button"
                onClick={() => setSetupMode("connect")}
                className={`px-3 py-1 rounded-full font-medium transition-colors whitespace-nowrap ${
                  setupMode === "connect"
                    ? "bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Pair Existing Worker
              </button>
              <button
                type="button"
                onClick={() => setSetupMode("deploy")}
                className={`px-3 py-1 rounded-full font-medium transition-colors whitespace-nowrap ${
                  setupMode === "deploy"
                    ? "bg-white dark:bg-violet-600 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                Deploy Guide
              </button>
            </div>
          </div>

          {setupMode === "connect" ? (
            <form onSubmit={handleConnectSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    Worker URL
                  </span>
                  <input
                    type="text"
                    value={urlDraft}
                    onChange={(e) => {
                      setUrlDraft(e.target.value);
                      setWorkerUrl(e.target.value);
                    }}
                    onBlur={() => {
                      if (urlDraft.trim()) {
                        const norm = normalizeWorkerUrl(urlDraft);
                        setUrlDraft(norm);
                        setWorkerUrl(norm);
                      }
                    }}
                    placeholder="https://octobrowse-agent.your-name.workers.dev"
                    className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-medium">
                    Pairing Secret
                  </span>
                  <div className="relative flex items-center">
                    <input
                      type={showSecret ? "text" : "password"}
                      value={pairingSecretDraft}
                      onChange={(e) => setPairingSecretDraft(e.target.value)}
                      placeholder="Your PAIRING_SECRET value"
                      className="w-full px-3 py-2 pr-9 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 font-mono text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((s) => !s)}
                      className="absolute right-2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showSecret ? "Hide pairing secret" : "Show pairing secret"}
                    >
                      {showSecret ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  disabled={!urlDraft.trim() || isConnecting}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full yw-active-pill text-white hover:brightness-110 disabled:opacity-40 whitespace-nowrap"
                >
                  {isConnecting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isConnecting ? "Pairing..." : "Pair & Connect"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const norm = normalizeWorkerUrl(urlDraft);
                    setUrlDraft(norm);
                    void runFullDiagnostic(norm, pairingSecretDraft);
                  }}
                  disabled={!urlDraft.trim() || isConnecting}
                  className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Test Connection & AI</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const norm = normalizeWorkerUrl(urlDraft);
                    setUrlDraft(norm);
                    void probeWorkerHealth(norm);
                  }}
                  disabled={!urlDraft.trim() || isConnecting}
                  className="px-3.5 py-2 text-xs font-medium rounded-full border border-slate-300 dark:border-violet-500/30 text-slate-700 dark:text-slate-200 disabled:opacity-40 whitespace-nowrap"
                >
                  Ping /health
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
                        1. Reachable: {workerState.healthProbe.healthOk ? "OK" : "Failed"}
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
                        2. Bridge:{" "}
                        {workerState.healthProbe.wsOk === null
                          ? "Pending"
                          : workerState.healthProbe.wsOk
                            ? "Paired"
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
                        3. AI Test:{" "}
                        {workerState.healthProbe.llmOk === null
                          ? "Not run"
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
            </form>
          ) : (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Deploy the agent inside <span className="font-mono">octobrowse/workers/agent</span> to your Cloudflare account, then switch back to <span className="font-medium">Pair Existing Worker</span>.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      1. wrangler.toml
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
                      2. Set Secrets &amp; Deploy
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
                    className="w-full py-2 text-xs font-medium rounded-full yw-active-pill text-white hover:brightness-110"
                  >
                    Switch to Pair Existing Worker
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Secrets Status & Model Configuration */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Worker Secrets Status
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Checked via <span className="font-mono">/health</span>. Secret values always stay encrypted inside Cloudflare.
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

            {isElectron && (
              <div className="mt-3 p-3 rounded border border-amber-500/40 bg-amber-500/10 text-xs space-y-2">
                <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Desktop Deploy Token</strong>
                    <p className="mt-0.5">
                      Stored in OS keychain (<code>safeStorage</code>) and never exposed to renderer code.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={cfTokenAck}
                      onChange={(e) => setCfTokenAck(e.target.checked)}
                    />
                    <span>I understand the scoped token risk</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void window.octobrowse?.wipeCloudflareToken()}
                    className="flex items-center gap-1 px-2 py-1 rounded border border-rose-500/40 text-rose-600 dark:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Wipe Token</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Model &amp; Endpoint Overrides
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
        <section className="rounded-2xl border border-slate-200 dark:border-violet-500/25 bg-white dark:bg-[#0c091e]/90 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Execution &amp; Audit Log Viewer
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
