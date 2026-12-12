// Template placeholders left on a page: the address, email, phone number and social links
// an LP template ships with, which should have been replaced with the client's own.

import type { Row } from "./audit";
import { isPropertiesGrid } from "./collect";
import type { Comp } from "./labeler";
import { defaultSocialReason } from "./social";

export type DefaultKind = "Address" | "Email" | "Phone" | "Social link";
export type DefaultHit = { kind: DefaultKind; found: string; where: string; text: string; comp: Comp | null; path: string };

/**
 * The template's defaults. Spacing and punctuation may differ, so each is a pattern:
 * - 1808 Stanford Street Santa Monica, CA 90404 (also the 90010 variant with opening hours)
 * - contact@luxurypresence.com, agentone@mail.com
 * - (310) 555-4444, (232) 323-123, and the same numbers in tel: links
 */
const RULES: [DefaultKind, RegExp][] = [
  ["Address", /1808\s+Stanford\s+St(?:reet\b|\.|\b)(?:,?\s*Santa\s+Monica)?(?:,?\s*CA)?(?:\s*\d{5})?/i],
  ["Email", /(?<![\w.+-])(?:contact@luxurypresence\.com|agentone@mail\.com)(?![\w-])/i],
  ["Phone", /(?<!\d)(?:\+?1[\s.-]*)?\(?310\)?[\s.-]*555[\s.-]*4444(?!\d)|(?<!\d)\(?232\)?[\s.-]*323[\s.-]*123(?!\d)/],
];

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** Every template default on one page. Each element is listed once per default it holds. */
export function findDefaults(row: Row): DefaultHit[] {
  const hits: DefaultHit[] = [];
  const seen = new Set<string>();
  const add = (hit: DefaultHit) => {
    // The Properties Grid holds listings and their share buttons, not the client's details.
    if (isPropertiesGrid(hit.comp)) return;
    const key = [hit.kind, hit.found.toLowerCase(), hit.comp?.name ?? "", hit.path].join("\u0001");
    if (seen.has(key)) return;
    seen.add(key);
    hits.push(hit);
  };
  // Text, alt/title/aria text and link URLs (mailto: and tel: included).
  for (const p of row.parts) {
    const text = p.where === "link URL" ? decode(p.text) : p.text;
    for (const [kind, re] of RULES) {
      const m = text.match(re);
      if (m) add({ kind, found: m[0].trim(), where: p.where, text, comp: p.comp, path: p.path });
    }
  }
  for (const h of row.hrefs) {
    if (h.attr !== "href") continue;
    const reason = defaultSocialReason(h.abs);
    if (reason) add({ kind: "Social link", found: h.abs, where: reason, text: h.text, comp: h.comp, path: h.path });
  }
  return hits;
}

/** The pattern that matched, for highlighting. */
export const defaultPattern = (kind: DefaultKind): RegExp | null => RULES.find(([k]) => k === kind)?.[1] ?? null;
