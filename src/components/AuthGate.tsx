import React, { useState } from "react";
import { Globe, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { signInWithGoogle } from "../firebase";
import { useWorkspaceStore } from "../store/useWorkspaceStore";
import { YourWordLogo } from "./BrandVisuals";

interface AuthGateProps {
  authReady: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({ authReady }) => {
  const isAndroidWebView = useWorkspaceStore((s) => s.isAndroidWebView);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("popup-closed-by-user") || msg.includes("cancelled")) {
        setError("Google Sign-In was closed before completing authentication.");
      } else if (msg.includes("popup-blocked")) {
        setError(
          "Browser blocked the Google sign-in popup. Please allow popups for this site and try again."
        );
      } else {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#05040c] dark:yw-nebula-bg text-slate-700 dark:text-slate-300 gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-violet-500" />
        <p className="text-xs font-medium">Checking sign-in session...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-screen flex items-center justify-center bg-slate-50 dark:bg-[#05040c] dark:yw-nebula-bg p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-violet-500/35 bg-white dark:bg-[#0c091e]/95 p-8 space-y-6 shadow-2xl">
        <div className="flex items-center gap-3">
          <YourWordLogo className="w-10 h-10 shrink-0" />
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Your Word
            </h1>
            <p className="text-xs text-slate-500 dark:text-violet-300/80">
              8-Tab AI Browser Workspace
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {isAndroidWebView
            ? "Sign in with Google via Android Credential Manager to unlock your 8-tab workspace and sync your saved tabs."
            : "Sign in with your Google account to launch your 8-tab workspace and connect your Cloudflare Worker agent."}
        </p>

        <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 border-t border-b border-slate-200 dark:border-violet-500/20 py-4">
          <div className="flex items-start gap-2.5">
            <Globe className="w-4 h-4 text-violet-500 dark:text-violet-400 shrink-0 mt-0.5" />
            <span>
              Browse live internet pages across 8 isolated tab slots with instant multi-screen switching.
            </span>
          </div>
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-violet-500 dark:text-violet-400 shrink-0 mt-0.5" />
            <span>
              Your Google session secures live fetches, Worker relays, and your saved tabs and permissions.
            </span>
          </div>
        </div>

        {error && (
          <div
            className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300"
            role="alert"
          >
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGoogleSignIn()}
          disabled={signingIn}
          className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-full yw-active-pill text-white text-sm font-semibold hover:brightness-110 transition-all disabled:opacity-50"
        >
          {signingIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <LogIn className="w-4 h-4" />
          )}
          <span>{signingIn ? "Signing in with Google..." : "Sign in with Google"}</span>
        </button>
      </div>
    </div>
  );
};
