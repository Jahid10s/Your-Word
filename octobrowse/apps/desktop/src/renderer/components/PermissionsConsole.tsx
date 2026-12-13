import React, { useState } from "react";
import { Lock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { DomainPermissionLevel, GrantScope } from "../protocol";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export const PermissionsConsole: React.FC = () => {
  const {
    tabs,
    domainGrants,
    setTabAiAccess,
    upsertDomainGrant,
    revokeDomainGrant,
  } = useWorkspaceStore();

  const [newDomain, setNewDomain] = useState("");
  const [newLevel, setNewLevel] = useState<DomainPermissionLevel>("read");
  const [newScope, setNewScope] = useState<GrantScope>("session");

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Permissions & Security Console
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enforced strictly inside the desktop main process. Every domain defaults to <span className="font-mono">none</span> and every tab AI toggle defaults to off.
          </p>
        </div>

        {/* Per-tab Allow AI access switches */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            01. Per-Tab AI Access Switches
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {tabs.map((tab) => (
              <div
                key={tab.slot}
                className="flex items-center justify-between gap-2 p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    Tab {tab.slot}
                  </div>
                  <div className="text-slate-500 truncate">
                    {tab.domain || "Empty slot"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void setTabAiAccess(tab.slot, !tab.aiAccessEnabled)}
                  className={`px-2.5 py-1 rounded font-medium border whitespace-nowrap shrink-0 ${
                    tab.aiAccessEnabled
                      ? "bg-sky-600 border-sky-600 text-white"
                      : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.aiAccessEnabled ? "Allowed" : "Off"}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Per-domain permission grants */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              02. Per-Domain Grants (Default: none)
            </h2>
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void upsertDomainGrant(newDomain, newLevel, newScope);
              setNewDomain("");
            }}
          >
            <input
              type="text"
              value={newDomain}
              onChange={(e) => setNewDomain(e.target.value)}
              placeholder="e.g. docs.example.com"
              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={newLevel}
              onChange={(e) =>
                setNewLevel(e.target.value as DomainPermissionLevel)
              }
              className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            >
              <option value="none">none</option>
              <option value="read">read</option>
              <option value="interact">interact</option>
              <option value="full">full</option>
            </select>
            <select
              value={newScope}
              onChange={(e) => setNewScope(e.target.value as GrantScope)}
              className="px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
            >
              <option value="session">session-only</option>
              <option value="persistent">persistent</option>
            </select>
            <button
              type="submit"
              disabled={!newDomain.trim()}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-sky-600 text-white hover:bg-sky-500 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Save Grant</span>
            </button>
          </form>

          <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Domain</th>
                  <th className="px-3 py-2 font-medium">Access Level</th>
                  <th className="px-3 py-2 font-medium">Scope</th>
                  <th className="px-3 py-2 font-medium">Updated</th>
                  <th className="px-3 py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {domainGrants.map((grant) => (
                  <tr
                    key={grant.domain}
                    className="border-t border-slate-100 dark:border-slate-800"
                  >
                    <td className="px-3 py-2 font-mono text-slate-900 dark:text-slate-100">
                      {grant.domain}
                    </td>
                    <td className="px-3 py-2 font-mono">{grant.level}</td>
                    <td className="px-3 py-2 text-slate-500">{grant.scope}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-slate-500">
                      {new Date(grant.updatedAt).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void revokeDomainGrant(grant.domain)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Revoke</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Honest Limitations & Hardening Summary */}
        <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-semibold text-sm">
            <Lock className="w-4 h-4 text-slate-500" />
            <span>Hardening & Known Limitations</span>
          </div>
          <ul className="list-disc pl-5 space-y-1">
            <li>Sites that block embedded or automated browsers (e.g., Google sign-in) refuse to load; OctoBrowse never strips headers or spoofs user agents.</li>
            <li>CAPTCHAs, bot challenges, and 2FA always require manual user intervention.</li>
            <li>Password fields and payment card inputs are never read or filled by the page agent.</li>
            <li>Form submission, banking/payment pages, cross-domain navigation, and cross-tab data transfers always require explicit confirmation.</li>
            <li>Google AI Studio preview runs in UI-only Simulation mode without live Chromium views.</li>
          </ul>
        </section>
      </div>
    </div>
  );
};
