import React from "react";
import { Globe, Home, Plus } from "lucide-react";

export const YourWordLogo: React.FC<{ className?: string }> = ({
  className = "w-8 h-8",
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="ywLogoLeft" x1="8" y1="12" x2="36" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#c084fc" />
        <stop offset="55%" stopColor="#7c3aed" />
        <stop offset="100%" stopColor="#4338ca" />
      </linearGradient>
      <linearGradient id="ywLogoRight" x1="28" y1="12" x2="58" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#a78bfa" />
        <stop offset="50%" stopColor="#6366f1" />
        <stop offset="100%" stopColor="#3b82f6" />
      </linearGradient>
      <filter id="ywGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="2.5" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <g filter="url(#ywGlow)">
      <path
        d="M8.5 16.5C7.6 14 9.5 11.5 12.1 11.5C13.9 11.5 15.5 12.6 16.1 14.3L23.5 36.2L30.2 21.8C31.2 19.6 34.4 19.6 35.4 21.8L41.8 36.2L48.7 14.4C49.3 12.7 50.9 11.5 52.7 11.5C55.3 11.5 57.2 14.1 56.3 16.6L46.4 47.6C45.3 51.1 40.5 51.4 39 48L32.8 33.8L26.2 48C24.7 51.4 19.8 51.1 18.7 47.6L8.5 16.5Z"
        fill="url(#ywLogoLeft)"
      />
      <path
        d="M32.8 33.8L39 48C40.5 51.4 45.3 51.1 46.4 47.6L56.3 16.6C57.2 14.1 55.3 11.5 52.7 11.5C50.9 11.5 49.3 12.7 48.7 14.4L41.8 36.2L35.4 21.8C34.8 20.6 33.8 20 32.8 20V33.8Z"
        fill="url(#ywLogoRight)"
        opacity="0.92"
      />
    </g>
  </svg>
);

export const AiCompanionAvatar: React.FC<{ className?: string }> = ({
  className = "w-14 h-14",
}) => (
  <svg
    viewBox="0 0 80 80"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="aiAura" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#a855f7" stopOpacity="0.65" />
        <stop offset="65%" stopColor="#6366f1" stopOpacity="0.2" />
        <stop offset="100%" stopColor="#05040c" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="botShell" x1="20" y1="16" x2="60" y2="66" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#e9d5ff" />
        <stop offset="45%" stopColor="#a78bfa" />
        <stop offset="100%" stopColor="#4c1d95" />
      </linearGradient>
      <linearGradient id="visor" x1="24" y1="28" x2="56" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0f0a2a" />
        <stop offset="100%" stopColor="#1e1145" />
      </linearGradient>
    </defs>
    <circle cx="40" cy="40" r="38" fill="url(#aiAura)" />
    {/* Ears / headphones */}
    <rect x="13" y="31" width="7" height="16" rx="3.5" fill="#7c3aed" />
    <rect x="60" y="31" width="7" height="16" rx="3.5" fill="#7c3aed" />
    {/* Head */}
    <rect x="18" y="19" width="44" height="36" rx="16" fill="url(#botShell)" />
    {/* Antenna sparkle */}
    <circle cx="40" cy="13" r="3" fill="#e9d5ff" />
    <rect x="38.8" y="15" width="2.4" height="5" rx="1" fill="#c4b5fd" />
    {/* Dark glass visor */}
    <rect x="23" y="26" width="34" height="21" rx="10" fill="url(#visor)" stroke="#8b5cf6" strokeOpacity="0.6" strokeWidth="1.2" />
    {/* Glowing eyes */}
    <ellipse cx="32.5" cy="36.5" rx="3.2" ry="4.4" fill="#f5f3ff" />
    <ellipse cx="47.5" cy="36.5" rx="3.2" ry="4.4" fill="#f5f3ff" />
    {/* Subtle shoulders */}
    <path d="M24 64C24 57.5 31 54 40 54C49 54 56 57.5 56 64V68H24V64Z" fill="url(#botShell)" opacity="0.92" />
    {/* Sparkle accent */}
    <path d="M64 17L65.4 20.6L69 22L65.4 23.4L64 27L62.6 23.4L59 22L62.6 20.6L64 17Z" fill="#d8b4fe" />
  </svg>
);

export const DomainIcon: React.FC<{
  url?: string;
  domain?: string;
  state?: string;
  className?: string;
}> = ({ url = "", domain = "", state = "loaded", className = "w-4 h-4" }) => {
  const lower = `${url} ${domain}`.toLowerCase();

  if (state === "empty" && !url) {
    return <Plus className={`${className} text-violet-400 shrink-0`} />;
  }
  if (lower.includes("yourword://home") || lower === "home") {
    return <Home className={`${className} text-slate-900 dark:text-white shrink-0`} />;
  }
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
        <rect x="2" y="5" width="20" height="14" rx="4" fill="#ef4444" />
        <path d="M10 9L15.5 12L10 15V9Z" fill="#ffffff" />
      </svg>
    );
  }
  if (lower.includes("google.com")) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4c-.2 1.2-.9 2.3-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
        <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.7-5.6-4.1H3.1v2.6C4.8 19.7 8.1 22 12 22z" />
        <path fill="#FBBC05" d="M6.4 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8V7.6H3.1C2.4 9 2 10.5 2 12s.4 3 1.1 4.4l3.3-2.6z" />
        <path fill="#EA4335" d="M12 6.1c1.5 0 2.8.5 3.8 1.5l2.8-2.8C17 3.2 14.7 2 12 2 8.1 2 4.8 4.3 3.1 7.6l3.3 2.6c.8-2.4 3-4.1 5.6-4.1z" />
      </svg>
    );
  }
  if (lower.includes("github.com")) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} text-slate-900 dark:text-white shrink-0`} fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.38-2.22-.26-4.55-1.13-4.55-5.05 0-1.12.39-2.03 1.03-2.74-.1-.26-.45-1.3.1-2.71 0 0 .84-.27 2.75 1.05a9.4 9.4 0 0 1 5 0c1.91-1.32 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.71 1.03 1.62 1.03 2.74 0 3.93-2.34 4.79-4.57 5.04.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.81 0 .27.18.6.69.49A10.22 10.22 0 0 0 22 12.23C22 6.58 17.52 2 12 2z"
        />
      </svg>
    );
  }
  if (lower.includes("discord.com")) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} shrink-0`} fill="#5865F2" aria-hidden="true">
        <path d="M19.54 5.33A16.3 16.3 0 0 0 15.5 4l-.2.4a14.8 14.8 0 0 1 3.6 1.8 12.2 12.2 0 0 0-13.8 0A14.8 14.8 0 0 1 8.7 4.4L8.5 4a16.3 16.3 0 0 0-4.04 1.33C1.92 9.15 1.22 12.88 1.57 16.56a16.5 16.5 0 0 0 5 2.54l1.07-1.46a10.7 10.7 0 0 1-1.68-.81c.14-.1.28-.21.41-.32a11.7 11.7 0 0 0 11.26 0c.13.11.27.22.41.32-.54.33-1.1.6-1.69.81l1.08 1.46a16.5 16.5 0 0 0 5-2.54c.42-4.27-.71-7.97-2.89-11.23zM8.68 14.3c-.98 0-1.78-.91-1.78-2.02 0-1.12.78-2.03 1.78-2.03s1.8.91 1.78 2.03c0 1.11-.78 2.02-1.78 2.02zm6.64 0c-.98 0-1.78-.91-1.78-2.02 0-1.12.78-2.03 1.78-2.03s1.8.91 1.78 2.03c0 1.11-.78 2.02-1.78 2.02z" />
      </svg>
    );
  }
  if (lower.includes("x.com") || lower.includes("twitter.com")) {
    return (
      <svg viewBox="0 0 24 24" className={`${className} text-slate-900 dark:text-white shrink-0`} fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
      </svg>
    );
  }

  return <Globe className={`${className} text-sky-400 shrink-0`} />;
};
