// Reading a note's compliance parts, in whichever shape they were saved. No database here, so
// server code can use it too; db.ts passes these on.

import type { Compliance, ComplianceEntry, CompliancePart, Note } from "./db";

/**
 * A part's entries. Parts saved before entries existed are converted the same way the SQL
 * view does it: each older title becomes an entry, the first one taking the part's old link;
 * a link with no titles becomes one unnamed entry.
 */
export function complianceEntries(part: CompliancePart | undefined): ComplianceEntry[] {
  if (!part) return [];
  if (Array.isArray(part.entries)) return part.entries;
  const link = part.link?.trim() ?? "";
  if (part.titles?.length) return part.titles.map((title, i) => ({ title, link: i === 0 ? link : "" }));
  return link ? [{ title: "", link }] : [];
}

/** A note's compliance parts. Text from the first version (one text area) goes under State compliance. */
export function complianceOf(note: Pick<Note, "compliance">): Compliance {
  const c = note.compliance;
  if (typeof c === "string") return c ? { state: { notes: c } } : {};
  return c ?? {};
}
