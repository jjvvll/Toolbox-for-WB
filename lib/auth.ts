// Single-password site auth: a cookie of "v2.<expiry>.<session id>.<HMAC-SHA256 signature>".
// The signing key is made from AUTH_SECRET and SITE_PASSWORD together, so changing either one ends
// every login. Logging out ends that one login (by its session id, see lib/auth-store.ts).
// Uses Web Crypto only, so it runs in both the proxy and route handlers.

export const AUTH_COOKIE = "site_auth";
export const SESSION_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type AuthConfig = { password: string; secret: string };
/** One login. `expires` is in seconds since 1970. */
export type Session = { id: string; expires: number };

const encoder = new TextEncoder();

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(s: string): Uint8Array<ArrayBuffer> | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function hmacKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}
const sessionKey = ({ secret, password }: AuthConfig) => hmacKey(JSON.stringify([secret, password]));

/** Both env vars must be set; otherwise nobody can log in (fail closed). */
export function authConfig(): AuthConfig | null {
  const password = process.env.SITE_PASSWORD;
  const secret = process.env.AUTH_SECRET;
  return password && secret ? { password, secret } : null;
}

export async function createToken(config: AuthConfig): Promise<string> {
  const id = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const payload = `v2.${Math.floor(Date.now() / 1000) + SESSION_SECONDS}.${id}`;
  const sig = await crypto.subtle.sign("HMAC", await sessionKey(config), encoder.encode(payload));
  return `${payload}.${toBase64Url(sig)}`;
}

/** The login a cookie stands for, or null when it's forged, expired or from before a password change. */
export async function verifyToken(token: string | undefined, config: AuthConfig): Promise<Session | null> {
  const match = token?.match(/^(v2\.(\d+)\.([\w-]{22}))\.([\w-]+)$/);
  if (!match) return null;
  const [, payload, expiry, id, sigText] = match;
  const expires = Number(expiry);
  if (expires * 1000 < Date.now()) return null;
  const sig = fromBase64Url(sigText);
  if (!sig) return null;
  // crypto.subtle.verify compares in constant time.
  return (await crypto.subtle.verify("HMAC", await sessionKey(config), sig, encoder.encode(payload))) ? { id, expires } : null;
}

/** Constant-time string comparison: compares HMACs of both values, not the values. */
export async function safeEqual(a: string, b: string, secret: string): Promise<boolean> {
  const key = await hmacKey(secret);
  const sigA = await crypto.subtle.sign("HMAC", key, encoder.encode(a));
  return crypto.subtle.verify("HMAC", key, sigA, encoder.encode(b));
}

/** A value that stands for `text` without showing it (used for the addresses password guesses come from). */
export async function fingerprint(text: string, secret: string): Promise<string> {
  return toBase64Url(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(text))).slice(0, 22);
}
