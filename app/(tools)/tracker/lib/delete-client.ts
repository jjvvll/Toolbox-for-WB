// Deletes a client from the tracker with everything kept about them: their websites (with the BD,
// bio and page copy), revision rounds, note, colours and timer. Here and in the database.

import { askConfirm } from "@/components/ask-dialog";
import { forgetClient } from "@/lib/active-client";
import { db, deleteRecords, type TrackerEntry } from "../../notes/lib/db";
import { closeNoteWindowOf } from "../../notes/lib/note-window";
import { flushEdits } from "../../notes/lib/use-autosave";
import { clientKey, clientOf, num, totals } from "./model";
import { stopTask } from "./task-timer";

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Everything about the client of a website, read fresh. */
async function findClient(entry: TrackerEntry) {
  const key = clientKey(entry.name);
  const all = await db.tracker.toArray();
  const jobs = all.filter((e) => e.id === entry.id || (!!key && clientKey(e.name) === key));
  const ids = new Set(jobs.map((e) => e.id));
  // Their notes: linked to one of their jobs, or named like them. Not one another client's job uses.
  const linked = new Set(jobs.map((e) => e.noteId));
  const others = new Set(all.filter((e) => !ids.has(e.id)).map((e) => e.noteId));
  const notes = await db.notes.filter((n) => !others.has(n.id) && (linked.has(n.id) || (!!key && clientKey(n.title ?? "") === key))).toArray();
  // Colours and timer are kept under the note, page copy under the website.
  const state = await db.client_state.where("client").anyOf([...ids, ...notes.map((n) => n.id)]).toArray();
  return { jobs, notes, state };
}

/** Asks three times, then deletes it all. Returns whether it was deleted. */
export async function deleteClientWithConfirm(entry: TrackerEntry): Promise<boolean> {
  await flushEdits(); // nothing may be saved back afterwards
  const name = clientOf(entry);
  const { jobs, notes, state } = await findClient(entry);
  const websites = jobs.filter((e) => e.kind === "wd");
  const rounds = jobs.length - websites.length;
  const has = (...kinds: string[]) => state.some((s) => kinds.includes(s.kind) && s.value !== null);
  const list = [
    count(websites.length, "website"),
    rounds && count(rounds, "revision round"),
    notes.length && `${count(notes.length, "note")}: ${notes.map((n) => `“${n.title.trim() || "Untitled"}”`).join(", ")}`,
    websites.some((e) => e.bd) && "BD",
    websites.some((e) => e.bio?.trim()) && "Bio",
    has("seo", "verbiage") && "Page copy",
    has("palette") && "Colours",
    has("timer") && "Timer",
  ].filter(Boolean);
  const { eu } = totals(jobs);

  const ask = (title: string, message: string, confirmLabel: string) => askConfirm({ title, message, confirmLabel, danger: true });
  if (!(await ask(`Delete ${name}?`, `This deletes the client and everything about them:\n${list.map((l) => `• ${l}`).join("\n")}`, "Delete client"))) return false;
  if (!(await ask("Are you sure?", `Everything about ${name} is deleted here and from the database.${eu ? ` Their ${num(eu)} EU ${eu === 1 ? "comes" : "come"} off your dashboard too.` : ""}`, "Yes, delete everything"))) return false;
  if (!(await ask(`Last check: delete ${name} for good?`, "This can't be undone.", "Delete for good"))) return false;

  // Looked up again: something may have been added while it was asking.
  await flushEdits();
  const now = await findClient(entry);
  const noteIds = now.notes.map((n) => n.id);
  closeNoteWindowOf(noteIds);
  // All of it, or none of it.
  await db.transaction("rw", [db.tracker, db.notes, db.client_state, db.tombstones], async () => {
    await deleteRecords("tracker", now.jobs.map((e) => e.id));
    await deleteRecords("notes", noteIds);
    await deleteRecords("client_state", now.state.map((s) => s.id));
  });
  noteIds.forEach(forgetClient);
  now.jobs.forEach((e) => stopTask(e.id)); // a revision without a note runs on the general timer
  return true;
}
