import React from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

export const ConfirmationModal: React.FC = () => {
  const { pendingConfirmation, resolveConfirmation } = useWorkspaceStore();

  if (!pendingConfirmation) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-xl">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3
              id="confirm-title"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              Confirm Sensitive Agent Action
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {pendingConfirmation.reason}
            </p>
          </div>
        </div>

        <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Action</span>
            <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
              {pendingConfirmation.tool}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Target Tab / Domain</span>
            <span className="font-mono text-slate-900 dark:text-slate-100">
              Tab {pendingConfirmation.tab} · {pendingConfirmation.domain}
            </span>
          </div>
          {pendingConfirmation.crossDomainSource && (
            <div className="flex items-center gap-1.5 pt-1 text-amber-700 dark:text-amber-300">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Cross-domain context includes {pendingConfirmation.crossDomainSource}
              </span>
            </div>
          )}
          <pre className="mt-2 p-2 rounded bg-slate-100 dark:bg-slate-900 text-[11px] font-mono text-slate-700 dark:text-slate-300 overflow-x-auto">
            {JSON.stringify(pendingConfirmation.argsRedacted, null, 2)}
          </pre>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => resolveConfirmation(false)}
            className="px-4 py-2 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Deny
          </button>
          <button
            type="button"
            onClick={() => resolveConfirmation(true)}
            className="px-4 py-2 text-xs font-medium rounded bg-amber-600 text-white hover:bg-amber-500"
          >
            Approve Once
          </button>
        </div>
      </div>
    </div>
  );
};
