// The note of a website (WD): made when the website is added, and made again if it was deleted.

import { COMPLIANCE_PARTS, createNote, db, type Compliance, type Note, type TrackerEntry } from "../../notes/lib/db";
import { noteSearchText } from "../../notes/lib/convert";
import { clientKey, parseName } from "./model";

/** What a new note can already say: the client, the front end, and any state, MLS and brokerage from the spreadsheet. */
function startingFields(e: TrackerEntry): Partial<Note> {
  const compliance: Compliance = {};
  for (const { key } of COMPLIANCE_PARTS) if (e[key]) compliance[key] = { entries: [{ title: e[key], link: "" }], notes: "" };
  const fields: Partial<Note> = {
    title: parseName(e.name).client,
    ...(e.frontEnd ? { links: { frontEnd: e.frontEnd } } : {}),
    ...(Object.keys(compliance).length ? { compliance } : {}),
  };
  return { ...fields, text: noteSearchText({ content: "", ...fields } as Note) };
}

/**
 * Makes sure a website has its note, and links the two. A note already named after the client is
 * used as it is. Nothing is made twice: a second click finds the note the first one made.
 * A deleted note gets a new id, never its old one: if the old note is only late in arriving from
 * the database, a blank note under the same id would replace it.
 */
export function ensureNote(entryId: string): Promise<{ id: string; made: boolean } | null> {
  return db.transaction("rw", db.notes, db.tracker, async () => {
    const entry = await db.tracker.get(entryId);
    if (!entry) return null;
    if (entry.noteId && (await db.notes.get(entry.noteId))) return { id: entry.noteId, made: false };
    const key = clientKey(entry.name);
    const named = key ? (await db.notes.filter((n) => clientKey(n.title ?? "") === key).toArray()).sort((a, b) => b.updatedAt - a.updatedAt)[0] : undefined;
    const id = named?.id ?? (await createNote(startingFields(entry)));
    await db.tracker.update(entryId, { noteId: id });
    return { id, made: !named };
  });
}
