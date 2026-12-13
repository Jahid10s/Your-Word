export interface DeviceTokenPayload {
  sub: string; // deviceId
  jti: string;
  typ: "access" | "refresh";
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncode(data: Uint8Array): string {
  let str = "";
  for (let i = 0; i < data.length; i++) {
    str += String.fromCharCode(data[i]);
  }
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signJwt(
  payload: DeviceTokenPayload,
  secret: string
): Promise<string> {
  if (!secret || secret.length < 16) {
    throw new Error("JWT_SIGNING_KEY must be configured with at least 16 characters");
  }
  const headerB64 = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" }))
  );
  const payloadB64 = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${headerB64}.${payloadB64}`;
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput));
  return `${signingInput}.${base64UrlEncode(new Uint8Array(sig))}`;
}

export async function verifyJwt(
  token: string,
  secret: string,
  expectedType?: "access" | "refresh"
): Promise<DeviceTokenPayload> {
  if (!secret) {
    throw new Error("JWT_SIGNING_KEY not configured");
  }
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const key = await importHmacKey(secret);
  const sigBytes = base64UrlDecode(sigB64);
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    sigBytes,
    encoder.encode(`${headerB64}.${payloadB64}`)
  );
  if (!valid) {
    throw new Error("Invalid JWT signature");
  }
  const payload = JSON.parse(
    decoder.decode(base64UrlDecode(payloadB64))
  ) as DeviceTokenPayload;
  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp <= nowSec) {
    throw new Error("JWT expired");
  }
  if (expectedType && payload.typ !== expectedType) {
    throw new Error(`Invalid token type: expected ${expectedType}`);
  }
  return payload;
}

export async function signPairingCode(
  code: string,
  deviceId: string,
  expiresAtMs: number,
  secret: string
): Promise<string> {
  const key = await importHmacKey(secret);
  const input = `${code}:${deviceId}:${expiresAtMs}`;
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(input));
  return base64UrlEncode(new Uint8Array(sig));
}

export async function verifyPairingCodeSignature(
  code: string,
  deviceId: string,
  expiresAtMs: number,
  signature: string,
  secret: string
): Promise<boolean> {
  if (Date.now() > expiresAtMs) return false;
  const key = await importHmacKey(secret);
  const input = `${code}:${deviceId}:${expiresAtMs}`;
  return crypto.subtle.verify(
    "HMAC",
    key,
    base64UrlDecode(signature),
    encoder.encode(input)
  );
}

export function isOriginAllowed(
  originHeader: string | null,
  allowedOriginsCsv: string | undefined
): boolean {
  // Desktop Electron main process connections may omit Origin or send app://octobrowse
  if (!originHeader) return true;
  if (!allowedOriginsCsv) return false;
  const allowed = allowedOriginsCsv
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  for (const pattern of allowed) {
    if (pattern === originHeader) return true;
    if (pattern.includes("*")) {
      const escaped = pattern
        .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
        .replace(/\\\*/g, "[^/]+");
      if (new RegExp(`^${escaped}$`, "i").test(originHeader)) {
        return true;
      }
    }
  }
  return false;
}

export function generateNonce(byteLength = 12): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}
