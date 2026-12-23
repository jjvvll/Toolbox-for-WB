// A client's page copy: the SEO and the site verbiage. The prompts below make an AI write each as a
// CSV file, and this reads those files back. The prompts, the reader and the order things are shown
// in all use the same lists, so they can't drift apart. No React or database here: the companion
// extension's server route uses it too.

import { parseCsv } from "@/lib/csv";
import { complianceEntries, complianceOf } from "../../notes/lib/compliance";
import type { ClientState, Note, TrackerEntry } from "../../notes/lib/db";
import { parseName } from "./model";

export type CopyKind = "seo" | "verbiage";
export const COPY_KINDS: { key: CopyKind; label: string }[] = [
  { key: "seo", label: "SEO" },
  { key: "verbiage", label: "Verbiage" },
];

/** One page's SEO, or one section's verbiage, by column. */
export type CopyRow = Record<string, string>;
export type PageCopy = { rows: CopyRow[]; importedAt: number; file: string; /** Changed by hand since the import. */ edited?: boolean };
/** Its record in the client_state table, under the website (WD) it belongs to. */
export const copyId = (entryId: string, kind: CopyKind) => `${entryId}:${kind}`;
export const copyOf = (record: Pick<ClientState, "value"> | null | undefined): PageCopy | null => {
  const v = record?.value as PageCopy | null | undefined;
  return v && Array.isArray(v.rows) ? v : null;
};

// ---------- the columns ----------

type Column = {
  key: string;
  /** Its heading in the CSV. */
  heading: string;
  /** Other headings it's known by, without spaces or capitals. */
  also?: string[];
  /** Allowed lengths, in characters. */
  ranges?: [number, number][];
  /** Not for every row: see `rangesFor`. */
  introOnly?: boolean;
};
/** The first column names the row. */
export const COLUMNS: Record<CopyKind, Column[]> = {
  seo: [
    { key: "page", heading: "Page", also: ["pagename"] },
    { key: "path", heading: "Path", also: ["suggestedpath", "url", "slug"] },
    { key: "pageTitle", heading: "Page Title", also: ["suggestedpagetitle"] },
    { key: "title", heading: "SEO Title", also: ["title", "metatitle"], ranges: [[46, 60]] },
    { key: "description", heading: "SEO Description", also: ["description", "metadescription"], ranges: [[146, 160]] },
  ],
  verbiage: [
    { key: "section", heading: "Section", also: ["page", "element", "pagesection"] },
    { key: "pretitle", heading: "Pre-title", also: ["pretitletext"] },
    { key: "title", heading: "Title" },
    { key: "description", heading: "Description", also: ["briefdescription", "subtitle"], ranges: [[92, 99], [150, 156]], introOnly: true },
  ],
};
const COUNTED = { title: "SEO Title Count", description: "SEO Description Count" };

type Section = { group: string; name: string; /** A page's intro, with its own length. */ intro?: boolean; /** What the prompt says about it. */ note?: string };
const TEAM = "only if the client is a team";
const group = (name: string, sections: Omit<Section, "group">[]) => sections.map((s) => ({ group: name, ...s }));
/** Every section of a site that needs verbiage, in the order it's shown. */
export const SECTIONS: Section[] = [
  ...group("Homepage", [
    { name: "Homepage Hero Section" },
    { name: "Homepage Services Section" },
    { name: "Homepage About Section" },
    { name: "Homepage Stats Section", note: "take the numbers from the bio; leave this row out if there are none" },
    { name: "Homepage Team Grid Element", note: TEAM },
    { name: "Homepage Featured Testimonials Section" },
    { name: "Homepage Featured Properties" },
    { name: "Homepage Past Transactions" },
    { name: "Homepage Portfolio" },
    { name: "Homepage Primary Neighborhood Description" },
    { name: "Homepage Featured Neighborhood" },
    { name: "Homepage Featured Blog Section" },
    { name: "Homepage Featured Press and Media" },
    { name: "Homepage Lead Capture Section" },
  ]),
  ...group("Pages", [
    { name: "About Page", intro: true, note: "only if the client is NOT a team" },
    { name: "Office Page", intro: true, note: TEAM },
    { name: "Office Details Page", intro: true, note: TEAM },
    { name: "Team Page", intro: true, note: TEAM },
    { name: "Team Page Team Grid Element", note: TEAM },
    { name: "Agent Details Page", intro: true, note: TEAM },
    { name: "Agent Details Page Agent's Featured Listings Element", note: TEAM },
    { name: "Portfolio Page", intro: true },
    { name: "Featured Properties Page", intro: true },
    { name: "Past Transactions Page", intro: true },
    { name: "Home Search Page", intro: true },
    { name: "Home Valuation Page", intro: true },
    { name: "Neighborhoods Page", intro: true },
    { name: "Neighborhoods Page Neighborhood Grid Section" },
    { name: "Neighborhood Details Page Similar Neighborhoods Element" },
    { name: "Testimonials Page", intro: true },
    { name: "Buyers Guide", intro: true },
    { name: "Sellers Guide", intro: true },
    { name: "Mortgage Calculator", intro: true },
    { name: "Developments Page", intro: true },
    { name: "Press & Media Page", intro: true },
    { name: "Blog Page", intro: true },
    { name: "Blog Details Page More Blogs Element" },
    { name: "Video Gallery", intro: true },
    { name: "Contact Page", intro: true },
    { name: "Contact Page Form Element" },
    { name: "404 Page", intro: true },
  ]),
  ...group("Modals", [
    { name: "Contact Overlay Modal" },
    { name: "Email Signup Section Modal" },
    { name: "Blog Modal - Page 1", note: 'the title is exactly "Are you interested in buying a home?"; the description is its subtitle, one sentence only' },
    { name: "Blog Modal - Page 2", note: "same title; the description encourages the visitor to sign up, one sentence only" },
  ]),
  ...group("Shared sections", [
    { name: "Newsletter Section", note: "make the title a bit catchy and base it on the client's bio, and their tagline if possible" },
    { name: "Find Your Dream Home Section" },
    { name: "Work With Us Section", note: "3 sentences that reflect the client's bio; make the title and description a bit catchy" },
  ]),
];
const tidy = (s: string) => s.toLowerCase().replace(/mogal/g, "modal").replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const placeOf = new Map(SECTIONS.map((s, i) => [tidy(s.name), i]));

export const nameOf = (kind: CopyKind, row: CopyRow) => row[COLUMNS[kind][0].key] ?? "";
/** The lengths a field may have; none for most of the verbiage. */
export function rangesFor(kind: CopyKind, column: Column, row: CopyRow) {
  if (!column.ranges || (column.introOnly && !SECTIONS[placeOf.get(tidy(nameOf(kind, row))) ?? -1]?.intro)) return null;
  return column.ranges;
}
export const lengthOf = (s: string) => [...s.trim()].length;
export const fits = (s: string, ranges: [number, number][]) => ranges.some(([min, max]) => lengthOf(s) >= min && lengthOf(s) <= max);
export const rangeText = (ranges: [number, number][]) => ranges.map(([a, b]) => `${a}–${b}`).join(" or ");

/** The rows as they're shown. Verbiage goes by the list above whatever order the file has; SEO keeps the file's. */
export function arrange(kind: CopyKind, rows: CopyRow[]): { group: string; rows: { row: CopyRow; index: number }[] }[] {
  const items = rows.map((row, index) => ({ row, index }));
  if (kind === "seo") return items.length ? [{ group: "", rows: items }] : [];
  const at = (r: CopyRow) => placeOf.get(tidy(nameOf(kind, r))) ?? SECTIONS.length;
  items.sort((a, b) => at(a.row) - at(b.row) || a.index - b.index);
  const out: { group: string; rows: typeof items }[] = [];
  for (const item of items) {
    const name = SECTIONS[at(item.row)]?.group ?? "Other";
    if (out.at(-1)?.group !== name) out.push({ group: name, rows: [] });
    out.at(-1)!.rows.push(item);
  }
  return out;
}

// ---------- reading a CSV ----------

/** Reads an SEO or verbiage file; which one it is shows from its headings. Throws with what's wrong. */
export function readCopyCsv(text: string): { kind: CopyKind; rows: CopyRow[] } {
  const [head = [], ...body] = parseCsv(text);
  const headings = head.map(tidy);
  const kind: CopyKind = headings.includes("pretitle") ? "verbiage" : "seo";
  const columns = COLUMNS[kind].map((c) => {
    const names = [tidy(c.heading), ...(c.also ?? [])];
    return { key: c.key, heading: c.heading, at: names.map((n) => headings.indexOf(n)).find((i) => i >= 0) ?? -1 };
  });
  const need = kind === "seo" ? ["page", "title", "description"] : ["section", "title", "description"];
  const missing = columns.filter((c) => need.includes(c.key) && c.at < 0).map((c) => c.heading);
  if (missing.length) throw new Error(`This isn't a page copy CSV: it has no ${missing.join(" or ")} column. Use the prompt here to make the file.`);
  // A comma outside quotes pushes the rest of a row along: better to stop than to save it shifted.
  const shifted = body.find((r) => r.length > head.length && r.slice(head.length).some(Boolean));
  if (shifted) throw new Error(`The row “${shifted[0]}” has more cells than there are columns: a text with a comma isn't in quotes. Ask the AI to put every field in double quotes.`);
  const rows = body.map((r) => Object.fromEntries(columns.map((c) => [c.key, c.at < 0 ? "" : (r[c.at] ?? "")]))).filter((r) => r[columns[0].key]);
  if (!rows.length) throw new Error("That CSV has headings but no rows.");
  return { kind, rows };
}

// ---------- the prompts ----------

export type PromptClient = { name: string; state: string; bio: string };
export function promptClient(entry: TrackerEntry | null, note: Pick<Note, "compliance"> | null | undefined): PromptClient {
  if (!entry) return { name: "", state: "", bio: "" };
  const states = note ? complianceEntries(complianceOf(note).state).map((s) => s.title.trim()).filter(Boolean).join(", ") : "";
  return { name: entry.bd?.name.trim() || parseName(entry.name).client, state: states || entry.state || "", bio: entry.bio?.trim() ?? "" };
}

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "client";
// The current copy comes from an internal tool that isn't always accurate, so the bio decides.
const sources = (c: PromptClient, copy: string) => `BIO (the source of truth)
"""
${c.bio || "[paste the agent's or team's bio here]"}
"""

HOW TO USE THE BIO AND THE CURRENT ${copy.toUpperCase()}
- The current ${copy} is at the end of this prompt. It comes from an internal tool and can be wrong, so check every line of it against the bio.
- If the two disagree, the bio is right.
- Remove claims the bio doesn't support (numbers, years, awards, specialties, service areas). Don't make up facts.
- Keep what is already accurate and follows the rules below. Rewrite the rest, using the bio for what makes this client different.`;
const pasteHere = (copy: string) => `CURRENT ${copy.toUpperCase()} FROM OUR INTERNAL TOOL (pasted or attached below)
`;
const csvRules = (kind: CopyKind, name: string, headings: string[]) => `CSV FORMAT (my tool imports this file, so follow it exactly)
- One downloadable file named ${slug(name)}-${kind}.csv, saved as UTF-8. If you can't attach files, put the CSV in one code block instead.
- The first line is exactly this:
${headings.join(",")}
- One row per ${kind === "seo" ? "page" : "section"}. Never merge, split or repeat rows.
- Put every field in double quotes. Write a double quote inside a field as two ("").
- No line breaks inside a field. No Markdown, numbering, notes or extra rows and columns.
- When I ask for a change later, give me the complete file again with every row, not only the changed ones: importing replaces everything.`;

function seoPrompt(c: PromptClient) {
  return `Update and correct the SEO for this client's website and give me one .csv file.

CLIENT
- Team/agent name: ${c.name || "[team/agent name]"}
- State: ${c.state || "[state]"}
- City: take it from the bio. If it isn't there, take it from the current SEO.
- Pages: use the pages in the current SEO. If I haven't given you any, ask me for the list first.

${sources(c, "SEO")}

CHARACTER LIMITS
- SEO titles: 46–60 characters
- SEO descriptions: 146–160 characters
- Put the exact count of each in its count column.

REQUIRED IN EVERY TITLE AND DESCRIPTION
- The team/agent name, written in full (never cut or abbreviated)
- The location as "City, State" (city first, then state, both spelled out, e.g., "Austin, Texas")
- If the team/agent name already contains the city, don't repeat the city. Write the name followed by the state (e.g., "James Clarke Palm Beach, Florida") so the location appears only once.

IF THE TITLE IS TOO LONG
- Keep the team/agent name and location; drop or shorten the page-related words instead.
- If both still can't fit, keep the name and drop the location.
- Never cut a name or address mid-word.

RULES
- No abbreviations (no "TX," "St.," "&," etc.).
- Don't use the word "REALTOR."
- Don't start a title or description with the team/agent name; lead with the page topic.
- Rephrase freely so each one reads naturally and fits its page.

PAGE-SPECIFIC
- Featured Properties: for-sale listings only.
- Past Transactions: sold listings only.
- Add a new "Portfolio" page covering both featured (for sale) and sold listings.

ADD FOR EACH PAGE
- A suggested path (e.g., /featured-properties)
- A suggested page title

QA (do this BEFORE giving me anything)
Review the SEO you generated. Fix every issue you find, then review again. Keep repeating until a full pass finds nothing to fix. Each pass must be a real reread of every title and description, not just a repeat of an automated count check.

On every pass, check every page for:
1. Accuracy
   - Nothing goes against the bio or claims more than it says.
2. Character counts
   - Title: 46–60 characters
   - Description: 146–160 characters
3. Spelling and grammar
   - Check every word, including names, place names, and brand names.
   - Fix typos, double spaces, missing/extra punctuation, and inconsistent capitalization.
4. Page match
   - Each title/description must fit the page it's on (e.g., the Buyers page talks about buying, not selling).
   - Nothing swapped or placed on the wrong page.
   - Terms and Conditions and Privacy Policy intentionally share the same SEO. That is fine.
5. Context and quality
   - Reads naturally and makes sense.
   - Location and agent name are consistent across pages.
   - No duplicate titles or descriptions (except Terms/Privacy).
   - No keyword stuffing, filler, or vague, generic wording (e.g., "satisfied clients," "make confident decisions").
6. The CSV
   - It follows the format below: the same columns in every row, and every field in quotes.

${csvRules("seo", c.name, COLUMNS.seo.flatMap((x) => [x.heading, ...(x.key === "title" || x.key === "description" ? [COUNTED[x.key]] : [])]))}

FINAL OUTPUT
- Deliver only the final, fully QA'd CSV file. It must be clean enough that a later QA of the same text finds nothing to fix.
- No issue list, no "extra suggestions," no notes about phrasing you could improve. If something could be improved, improve it before delivering.
- Only mention something if it truly needs my decision (e.g., a rule conflict you can't resolve).

${pasteHere("SEO")}`;
}

function verbiagePrompt(c: PromptClient) {
  const groups = [...new Set(SECTIONS.map((s) => s.group))];
  const list = groups
    .map((g) => `${g}\n${SECTIONS.filter((s) => s.group === g).map((s) => `- ${s.name}${s.intro ? " [page intro]" : ""}${s.note ? ` (${s.note})` : ""}`).join("\n")}`)
    .join("\n\n");
  return `Update and correct the pre-title, title, and brief description for each section below, based on my client's bio, and give me one .csv file.

CLIENT
- Team/agent name: ${c.name || "[team/agent name]"}

${sources(c, "verbiage")}
- Write the sections below that the current verbiage doesn't have, from the bio. If I haven't given you any current verbiage, write them all.

LENGTH
- For every section marked [page intro], the description must be either one line (92–99 characters) or two full lines (150–156 characters). Count the characters, including spaces.

RULES
- Use the team/agent name instead of pronouns. Don't use "the agent" everywhere.
- If the client is a team, you can use "us". If the client is a single agent, use only the agent's first name.
- Keep it all generic, not tied to any location.
- If you need to use the word REALTOR®, write it exactly like that: all capitals, with the ® symbol.

SECTIONS
Write each name in the Section column exactly as it is here, without the [page intro] mark or the instructions in parentheses. Leave out the sections that don't apply to this client.

${list}

QA (do this BEFORE giving me anything)
Reread every row and fix what you find, until a full pass finds nothing to fix: nothing that goes against the bio, lengths of the page intros, spelling and grammar, the right text on the right section, no repeated titles or descriptions (the two Blog Modal pages share a title), and no pronouns or locations that break the rules above.

${csvRules("verbiage", c.name, COLUMNS.verbiage.map((x) => x.heading))}

FINAL OUTPUT
- Deliver only the final CSV file, with no notes or suggestions.

${pasteHere("verbiage")}`;
}

export const promptFor = (kind: CopyKind, client: PromptClient) => (kind === "seo" ? seoPrompt(client) : verbiagePrompt(client));

// ---------- for the companion extension ----------

export type PageCopyView = { kind: CopyKind; label: string; prompt: string; groups: { group: string; items: { name: string; fields: { label: string; value: string }[] }[] }[] }[];
/** Both sets with their prompts. With no client the prompts have blanks to fill in. */
export function pageCopyView(entry: TrackerEntry | null, note: Pick<Note, "compliance"> | null, saved: Partial<Record<CopyKind, PageCopy | null>>): PageCopyView {
  const client = promptClient(entry, note);
  return COPY_KINDS.map(({ key, label }) => ({
    kind: key,
    label,
    prompt: promptFor(key, client),
    groups: arrange(key, saved[key]?.rows ?? []).map((g) => ({
      group: g.group,
      items: g.rows.map(({ row }) => ({
        name: nameOf(key, row),
        fields: COLUMNS[key].slice(1).flatMap((c) => (row[c.key]?.trim() ? [{ label: c.heading, value: row[c.key].trim() }] : [])),
      })),
    })),
  }));
}
