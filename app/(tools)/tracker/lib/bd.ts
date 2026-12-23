// A client's briefing document (BD), ready to show and copy: for the companion extension, which
// gets it from the open tab (components/extension-bridge) or the server (api/companion). No React
// or database here, so both can use it.

import { readPhone } from "@/lib/phone";
import { BD_LINKS } from "../../notes/lib/bd-links";
import { complianceEntries, complianceOf } from "../../notes/lib/compliance";
import type { Note, TrackerEntry } from "../../notes/lib/db";
import { clientKey, parseName, toUrl } from "./model";

/** The client's brokerage: from their note, or what the spreadsheet had. */
export function brokerageOf(entry: Pick<TrackerEntry, "brokerage">, note: Pick<Note, "compliance"> | null | undefined) {
  const names = note ? complianceEntries(complianceOf(note).brokerage).map((b) => b.title.trim()).filter(Boolean) : [];
  return names.join(", ") || entry.brokerage || "";
}
/** Sotheby's International Realty writes phone numbers with dots. */
export const usesDots = (brokerage: string) => /sotheby/i.test(brokerage);

export type BdView = {
  client: string;
  name: string;
  email: string;
  /** The main one first. `copy` has the label with it. */
  phones: { label: string; number: string; main: boolean; copy: string }[];
  address: string;
  links: { label: string; value: string; url: string | null }[];
  linkNotes: string;
  /** Nothing has been filled in yet. */
  empty: boolean;
};

/** Is this the website where the client's BD, bio and page copy were put? A newer website of theirs doesn't take over. */
export const holdsClient = (e: Pick<TrackerEntry, "bd" | "bio">) => !!e.bd || e.bio !== undefined;

/** The client's website, which holds what's kept once per client (the BD, bio and page copy). */
export function websiteOf(entries: TrackerEntry[], note: Pick<Note, "id" | "title"> | null, name = note?.title ?? ""): TrackerEntry | null {
  const key = clientKey(name);
  const mine = entries
    .filter((e) => e.kind === "wd" && ((!!note && e.noteId === note.id) || (!!key && clientKey(e.name) === key)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  return mine.find(holdsClient) ?? mine[0] ?? null;
}

/** A website's BD. Null when the client has no website in the tracker. */
export function bdView(entry: TrackerEntry | null, note: Pick<Note, "compliance"> | null): BdView | null {
  if (!entry) return null;

  const { client } = parseName(entry.name);
  const bd = entry.bd;
  if (!bd) return { client, name: "", email: "", phones: [], address: "", links: [], linkNotes: "", empty: true };
  const dots = usesDots(brokerageOf(entry, note));
  const main = bd.phones.find((p) => p.id === bd.mainPhone) ?? bd.phones[0];
  return {
    client,
    name: bd.name.trim(),
    email: bd.email.trim(),
    phones: bd.phones
      .filter((p) => p.number.trim())
      .sort((a, b) => Number(b === main) - Number(a === main))
      .map((p) => {
        const label = p.label.trim();
        const { number } = readPhone(p.number, dots);
        return { label, number, main: p === main, copy: label ? `${label}: ${number}` : number };
      }),
    address: bd.address.trim(),
    links: BD_LINKS.flatMap((l) => {
      const value = bd.links[l.key]?.trim() ?? "";
      return value ? [{ label: l.label, value, url: toUrl(value) }] : [];
    }),
    linkNotes: bd.linkNotes.trim(),
    empty: false,
  };
}
