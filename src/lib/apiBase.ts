const STORAGE_KEY = "yourword_api_base_url";

function cleanBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return `${parsed.protocol}//${parsed.host}`;
    }
  } catch {
    // ignore invalid URL
  }
  return "";
}

export function isBundledAndroidOrigin(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.location.hostname === "appassets.androidplatform.net" ||
    window.location.protocol === "file:"
  );
}

export function getApiBaseUrl(): string {
  if (typeof window === "undefined") return "";

  try {
    const saved = cleanBaseUrl(localStorage.getItem(STORAGE_KEY) ?? "");
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }

  const fromAndroidBridge = window.yourwordAndroid?.getApiBaseUrl?.();
  if (fromAndroidBridge) {
    const cleaned = cleanBaseUrl(fromAndroidBridge);
    if (cleaned) return cleaned;
  }

  if (isBundledAndroidOrigin()) {
    return "https://ais-pre-e73rls33dnzj5pxdgcqokz-538833166753.asia-east1.run.app";
  }

  return "";
}

export function setApiBaseUrl(url: string): string {
  const cleaned = cleanBaseUrl(url);
  try {
    if (cleaned) {
      localStorage.setItem(STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function wsApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    const wsBase = base
      .replace(/^https:\/\//i, "wss://")
      .replace(/^http:\/\//i, "ws://");
    return `${wsBase}${normalizedPath}`;
  }
  const wsProto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${wsProto}//${window.location.host}${normalizedPath}`;
}
