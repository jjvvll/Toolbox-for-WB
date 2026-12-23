// Server-side fetching of other websites for the tools that read them (browsers
// can't read other sites' HTML). Every hop of a redirect is checked so these
// routes can't be used to reach internal or private addresses, and the check is
// made on the very address that gets connected to: a site whose name first points
// somewhere public and then somewhere private is refused too.

import { lookup as lookupWithCallback } from "node:dns";
import { lookup } from "node:dns/promises";
import { BlockList, isIP, type LookupFunction } from "node:net";
import { Agent, fetch as fetchWith } from "undici";

export const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

/** An error whose message is safe and useful to show in the tool. */
export class PageError extends Error {}
const NOT_PUBLIC = "That address isn't a public website.";

type SafeFetchOptions = {
  method?: "GET" | "HEAD";
  accept?: string;
  signal?: AbortSignal;
  maxRedirects?: number;
  /** When false, a redirect loop or too many hops throws; otherwise the last response is returned. */
  strictRedirects?: boolean;
};

/** Looks up a site's address for a connection, refusing private ones. */
const lookupPublic: LookupFunction = (hostname, options, callback) => {
  lookupWithCallback(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "");
    if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) return callback(new PageError(NOT_PUBLIC), "");
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};
const publicOnly = new Agent({ connect: { lookup: lookupPublic } });

/**
 * Fetches a public http(s) URL, following redirects by hand so every hop gets
 * the same address check. Returns the final response and where it ended up.
 */
export async function safeFetch(
  start: URL,
  { method = "GET", accept = "text/html,application/xhtml+xml", signal, maxRedirects = 5, strictRedirects = true }: SafeFetchOptions = {},
): Promise<{ res: Response; url: URL }> {
  let url = start;
  for (let hop = 0; ; hop++) {
    await assertPublic(url);
    const res = (await fetchWith(url, {
      method,
      redirect: "manual",
      signal,
      dispatcher: publicOnly,
      headers: { "user-agent": USER_AGENT, accept, "cache-control": "no-cache", pragma: "no-cache" },
    }).catch((err: unknown) => {
      // The connection's own refusal comes wrapped in a "fetch failed".
      throw err instanceof Error && err.cause instanceof PageError ? err.cause : err;
    })) as unknown as Response;
    if (res.status < 300 || res.status >= 400) return { res, url };
    const location = res.headers.get("location");
    if (!location) return { res, url };
    if (hop >= maxRedirects) {
      if (strictRedirects) throw new PageError("The page redirects too many times.");
      return { res, url };
    }
    // Drain the redirect's body so the connection can be reused.
    await res.body?.cancel().catch(() => {});
    url = new URL(location, url);
  }
}

/** Refuses anything but public http(s) hosts, so this can't be used to read internal services. */
export async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new PageError("Only http and https links can be checked.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = (await lookup(host, { all: true })).map((a) => a.address);
    } catch {
      throw new PageError("That site couldn't be found.");
    }
  }
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    throw new PageError(NOT_PUBLIC);
  }
}

// Everything that isn't the public internet: this computer, home and office networks, cloud
// services' own addresses, and the ranges kept for tests, multicast and later use.
const NOT_INTERNET = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) NOT_INTERNET.addSubnet(net, bits, "ipv4");
// The last three carry an IPv4 address inside (old tunnels), which could be a private one.
for (const [net, bits] of [["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8], ["::", 96], ["2002::", 16], ["2001::", 32]] as const) NOT_INTERNET.addSubnet(net, bits, "ipv6");

export function isPrivateAddress(ip: string): boolean {
  const family = isIP(ip);
  if (!family) return true;
  if (family === 4) return NOT_INTERNET.check(ip, "ipv4");
  const v6 = ip.toLowerCase();
  // An IPv4 address written as IPv6, or reached through an IPv6-only network (64:ff9b::): judged by the IPv4 one.
  const inside = v6.match(/^(?:::ffff:|64:ff9b::)(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/);
  if (inside) {
    const [, dotted, high, low] = inside;
    const [h, l] = [parseInt(high, 16), parseInt(low, 16)];
    return isPrivateAddress(dotted ?? [h >> 8, h & 255, l >> 8, l & 255].join("."));
  }
  return v6.startsWith("::ffff:") || v6.startsWith("64:ff9b:") || NOT_INTERNET.check(ip, "ipv6");
}

/** The response body as text, refusing anything over `maxBytes`. */
export async function readText(res: Response, maxBytes: number): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      throw new PageError("That page is too large to check.");
    }
    chunks.push(value);
  }
  const type = res.headers.get("content-type") ?? "";
  const charset = type.match(/charset=["']?([\w-]+)/i)?.[1];
  const bytes = Buffer.concat(chunks);
  try {
    return new TextDecoder(charset ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes); // unknown charset label
  }
}

/** A message for a failed fetch that's safe to show. */
export function fetchErrorMessage(err: unknown): string {
  if (err instanceof PageError) return err.message;
  if (err instanceof Error && err.name === "TimeoutError") return "The site took too long to respond.";
  return "Couldn't reach that site.";
}
