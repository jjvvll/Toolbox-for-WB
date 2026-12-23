// The guideline pages in Notion for each state, MLS and brokerage: reading their links out of
// Notion's exports, and finding the pages for a name in a note. The list belongs to the company, so
// it's kept in the database (one client_state record), never in the code. No React or database here.

import { decodeCsv, parseCsv } from "@/lib/csv";
import type { ComplianceKey } from "./db";

export type GuidePage = { title: string; link: string };
/** A state, MLS or brokerage with its pages: usually one, but a big brokerage has many. */
export type GuideGroup = { name: string; pages: GuidePage[] };
export type Guides = Partial<Record<ComplianceKey, GuideGroup[]>>;

/** The one client_state record that holds them (kind "guides"). */
export const GUIDES_ID = "_app:guides";

export const pageCount = (groups: GuideGroup[] | undefined) => (groups ?? []).reduce((n, g) => n + g.pages.length, 0);

// ---------- reading the exports ----------

/** Notion writes linked pages as "Title (https://…), Title (https://…)". Titles can have commas and brackets. */
const pagesIn = (s: string): GuidePage[] => [...s.matchAll(/(.+?) \((https:\/\/[^\s)]+)\)(?:, |$)/g)].map(([, title, link]) => ({ title: title.trim(), link }));

/** The Brokerages table. Null for any other table: the exports come with some, one of them very big. */
function readTable(text: string): GuideGroup[] | null {
  if (!/compliance docs/i.test(text.split("\n", 1)[0])) return null;
  const [head, ...rows] = parseCsv(text);
  const name = head.findIndex((h) => /brokerage/i.test(h));
  const docs = head.findIndex((h) => /compliance docs/i.test(h));
  if (name < 0) return null;
  return rows.map((r) => ({ name: (r[name] ?? "").replace(/( compliance| - pending)$/i, "").trim(), pages: pagesIn(r[docs] ?? "") })).filter((g) => g.name);
}

/** The State or MLS page: its sub-items are the list. */
function readPage(text: string): { key: ComplianceKey; groups: GuideGroup[] } | null {
  const title = /^# (.+)$/m.exec(text)?.[1] ?? "";
  const key = /\bmls\b/i.test(title) ? "mls" : /\bstates?\b/i.test(title) ? "state" : null;
  const items = /^Sub-items?: (.+)$/im.exec(text)?.[1];
  return key && items ? { key, groups: pagesIn(items.trim()).map((p) => ({ name: p.title, pages: [p] })) } : null;
}

/** The lists in one file: a zip, or what's in one. */
async function readExport(name: string, bytes: ArrayBuffer): Promise<Guides> {
  if (/\.zip$/i.test(name)) {
    const found: Guides = {};
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(bytes);
    for (const f of Object.values(zip.files)) {
      if (f.dir || !/\.(zip|csv|md)$/i.test(f.name)) continue;
      const inside = await readExport(f.name, await f.async("arraybuffer"));
      // The same list can be in one zip twice (Notion adds an "_all" copy): the fuller one is kept.
      for (const key of Object.keys(inside) as ComplianceKey[]) if (pageCount(inside[key]) > pageCount(found[key])) found[key] = inside[key];
    }
    return found;
  }
  const text = decodeCsv(bytes);
  if (/\.csv$/i.test(name)) {
    const groups = readTable(text);
    return groups ? { brokerage: groups } : {};
  }
  const page = readPage(text);
  return page ? { [page.key]: page.groups } : {};
}

/** Reads Notion's export files. Lists that aren't in them are left out. */
export async function readGuides(files: File[]): Promise<Guides> {
  const found: Guides = {};
  // Oldest first, so the newest file wins: an old export can still have pages Notion has since dropped.
  for (const f of [...files].sort((x, y) => x.lastModified - y.lastModified)) Object.assign(found, await readExport(f.name, await f.arrayBuffer()));
  return found;
}

// ---------- finding a name's pages ----------

/** How agents shorten the big brands. */
const SHORT: Record<string, string> = {
  bhhs: "berkshire hathaway homeservices",
  kw: "keller williams",
  cb: "coldwell banker",
  sir: "sothebys international realty",
};
/** A name's words, the same however it's written: "RE/MAX", "Re/Max" and "REMAX" are one word. */
const words = (s: string) =>
  s
    .normalize("NFKD")
    .toLowerCase()
    .replace(/re\/max/g, "remax")
    .replace(/[.'‘’®°\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/\b(?:bhhs|kw|cb|sir)\b/g, (x) => SHORT[x])
    .replace(/\breal estate\b/g, "realestate") // or the brokerage "REAL" would be in every other name
    .split(/[^a-z0-9@]+/)
    .filter(Boolean);
export const nameKey = (s: string) => words(s).join(" ");

/** The same page, whichever way its link was copied: Notion links end in the page's id. */
const pageId = (link: string) => /([0-9a-f]{32})(?:[?#]|$)/i.exec(link.trim())?.[1].toLowerCase() ?? link.trim();
export const samePage = (a: string, b: string) => pageId(a) === pageId(b);

/** The states a title or name is about: "Maryland, DC, & Virginia" is three. */
const statesIn = (s: string) =>
  s
    .replace(/washington,? d\.?c\b\.?/gi, "DC")
    .replace(/\s+compliance$/i, "")
    .split(/[,&/]|\band\b/i)
    .map((x) => x.trim())
    .filter(Boolean);

/** Who a brokerage page is about: "Golden Gate Sotheby's International Realty - Brand Compliance". */
const subjectOf = (title: string) => /^(.+?) - (?:brand compliance|compliance|website design limits)$/i.exec(title)?.[1] ?? "";

const isDesignLimits = (title: string) => /website design limits$/i.test(title);

/** A brokerage's page without the brokerage's name in front: "Website Design Limits". */
export const shortTitle = (title: string, name: string) => {
  const n = name.trim();
  return title.toLowerCase().startsWith(`${n.toLowerCase()} `) ? title.slice(n.length).replace(/^[\s-]+/, "") : title;
};

/** Words that say nothing about which MLS it is. */
const COMMON = new Set(
  "mls idx association associations of realtors realtor realty board boards regional region multiple listing listings service services system systems information network the and area county inc llc ltd co company corporation formerly known as realestate data new greater".split(" "),
);
const telling = (list: string[]) => new Set(list.filter((w) => w.length > 2 && !COMMON.has(w)));
/** An MLS's short names: "NEIMLS/NEIRBR - Northeast Iowa…" has two; one without a dash is all of it. */
const shortNames = (label: string) => label.split(/\s*-\s/)[0].split("/").map((x) => [...telling(words(x))]).filter((x) => x.length > 0);

type Known = { label: string; words: string[]; pages: GuidePage[] };
export type Found = {
  /** The name is on the list, and this is its main page. */
  main: GuidePage | null;
  /** All its pages, or for a name that isn't on the list, pages that look like it. */
  pages: GuidePage[];
  /** For a name on the list: pages of other names much like it, such as a second page for the same MLS. */
  also: GuidePage[];
};
export type GuideIndex = { names: string[]; find: (name: string) => Found };

const contains = (all: string[], part: string[]) => part.length > 0 && all.some((_, i) => part.every((w, j) => all[i + j] === w));
const unique = (pages: GuidePage[]) => [...new Map(pages.map((p) => [p.link, p])).values()];
const NOTHING: Found = { main: null, pages: [], also: [] };

export function indexGuides(key: ComplianceKey, groups: GuideGroup[]): GuideIndex {
  const known = new Map<string, Known>();
  const add = (label: string, pages: GuidePage[]) => {
    const k = nameKey(label);
    const same = known.get(k);
    if (same) same.pages.push(...pages);
    else if (k) known.set(k, { label, words: words(label), pages: [...pages] });
  };
  for (const g of groups) {
    if (key === "state") for (const s of statesIn(g.name)) add(s, g.pages);
    else add(g.name, g.pages);
    // A regional office has its own page, listed under its brand: it can be picked by its own name.
    if (key === "brokerage") for (const s of new Set(g.pages.map((p) => subjectOf(p.title)))) if (s && nameKey(s) !== nameKey(g.name)) add(s, g.pages);
  }
  // The main page first: the name's own guidelines, then the design limits, then the rest of the brand's.
  for (const [k, entry] of known) {
    const rank = (p: GuidePage) => {
      if (key !== "brokerage") return nameKey(p.title) === k ? 0 : statesIn(p.title).length;
      const own = nameKey(subjectOf(p.title)) === k;
      // Next to every main page: what the website itself may and may not have.
      if (isDesignLimits(p.title)) return own ? 1 : 2;
      return (own ? 0 : 3) + (/compliance$/i.test(p.title) ? 0 : 1);
    };
    entry.pages = unique(entry.pages).sort((a, b) => rank(a) - rank(b));
  }
  const all = [...known.values()];

  /** Names from the spreadsheet or typed by hand: close, but not the list's own. `whole`: not half a word either. */
  function similar(name: string, whole: boolean): GuidePage[] {
    if (key === "state") return statesIn(name).flatMap((s) => known.get(nameKey(s))?.pages ?? []);
    const mine = words(name);
    if (key === "brokerage") {
      const start = mine.join(" ");
      return all
        .filter((e) => contains(mine, e.words) || (mine.length > 1 && contains(e.words, mine)) || (whole ? e.words[0] === start : start.length > 2 && e.words.join(" ").startsWith(start)))
        // The closest in length first: "Berkshire" is the brand before it's one of its offices.
        .sort((a, b) => Math.abs(a.words.length - mine.length) - Math.abs(b.words.length - mine.length))
        .flatMap((e) => e.pages);
    }
    const tell = telling(mine);
    const start = [...tell].join(" ");
    // All that was typed is in the MLS's name: "Georgia", "Canopy".
    const part = start.length > 2 ? all.filter((e) => ` ${[...telling(e.words)].join(" ")}`.includes(` ${start}`)) : [];
    if (part.length) return part.flatMap((e) => e.pages);
    // The same short name, or two telling words: one word like "San" or "Valley" isn't enough.
    const scored = all
      .map((e) => ({ e, score: [...telling(e.words)].filter((w) => tell.has(w)).length }))
      .filter((x) => x.score > 1 || shortNames(x.e.label).some((n) => n.every((w) => tell.has(w))));
    const best = Math.max(0, ...scored.map((x) => x.score));
    return scored
      .filter((x) => x.score > best / 2)
      .sort((a, b) => b.score - a.score)
      .flatMap((x) => x.e.pages);
  }

  return {
    names: all.map((e) => e.label).sort((a, b) => a.localeCompare(b)),
    find: (name) => {
      const k = nameKey(name);
      if (!k) return NOTHING;
      const exact = known.get(k);
      if (!exact) return { main: null, pages: unique(similar(name, false)), also: [] };
      return { main: exact.pages[0] ?? null, pages: exact.pages, also: unique(similar(name, true)).filter((p) => !exact.pages.some((x) => x.link === p.link)) };
    },
  };
}

/** Finds the MLS or brokerage on the list that a name written another way is: "NC - Carolina… / Canopy MLS (CMLS)" is "Canopy MLS". */
export function nameFinder(key: "mls" | "brokerage", groups: GuideGroup[]): (name: string) => string | null {
  if (key === "brokerage") {
    const index = indexGuides(key, groups);
    // An office's own page counts as its brand.
    const brand = new Map(groups.flatMap((g) => g.pages.map((p) => [p.link, g.name] as const)));
    return (name) => {
      const found = index.find(name);
      const page = found.main ?? found.pages[0];
      return (page && brand.get(page.link)) ?? null;
    };
  }
  const all = groups.map((g) => ({ name: g.name, key: nameKey(g.name), tell: telling(words(g.name)) }));
  return (name) => {
    const k = nameKey(name);
    const mine = telling(words(name));
    let best: string | null = null;
    let top = 0;
    for (const g of all) {
      if (g.key === k) return g.name;
      const shared = [...g.tell].filter((w) => mine.has(w)).length;
      // Short codes alone don't tell: BEAR is one MLS in California and another in Florida.
      if (shared > top && (shared > 1 || g.tell.size === 1)) [best, top] = [g.name, shared];
    }
    return best;
  };
}
