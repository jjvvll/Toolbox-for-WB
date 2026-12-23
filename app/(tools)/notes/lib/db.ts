import Dexie, { type EntityTable } from "dexie";
import { askConfirm, askText } from "@/components/ask-dialog";
import { BD_LINKS } from "./bd-links";

export { BD_LINKS };
export { complianceEntries, complianceOf } from "./compliance";

/** The link fields at the top of a note. */
export const LINK_FIELDS = [
  { key: "frontEnd", label: "Front End", title: "Front End" },
  { key: "clientFolder", label: "Client Folder", title: "Client Folder" },
  { key: "briefing", label: "BD", title: "Briefing Document" },
  { key: "onboarding", label: "Onboarding Folder", title: "Onboarding Folder" },
] as const;
export type LinkKey = (typeof LINK_FIELDS)[number]["key"];

/** The sections after the opportunity, each with its own notes. */
export const NOTE_SECTIONS = [
  { key: "business", label: "Business Details" },
  { key: "agents", label: "Agents" },
  { key: "neighborhoods", label: "Neighborhoods" },
  { key: "pricepoint", label: "Client pricepoint" },
  { key: "design", label: "Design" },
] as const;
export type SectionKey = (typeof NOTE_SECTIONS)[number]["key"];

/** The opportunity: the client's notes, the reference they picked, and why they picked it. */
export type Opportunity = {
  /** Tiptap HTML. */
  notes: string;
  /** Usually a link, or a short description. */
  reference: string;
  /** Tiptap HTML. */
  reason: string;
};
export const EMPTY_OPPORTUNITY: Opportunity = { notes: "", reference: "", reason: "" };

/** Extra fields of the Design section. */
export type DesignDetails = {
  /** A link to the moodboard (or a short description). */
  moodboard: string;
  /** Tiptap HTML. */
  typography: string;
  /** Tiptap HTML. */
  summary: string;
  /** Tiptap HTML. */
  more: string;
};
export const EMPTY_DESIGN: DesignDetails = { moodboard: "", typography: "", summary: "", more: "" };
export const DESIGN_FIELDS = [
  { key: "typography", label: "Typography" },
  { key: "summary", label: "Summary" },
  { key: "more", label: "More details" },
] as const;

/** The parts of the compliance page: each lists its states / MLSs / brokerages (a name and a link each) and the pasted guidelines. */
export const COMPLIANCE_PARTS = [
  { key: "state", label: "State compliance", item: "state" },
  { key: "mls", label: "MLS compliance", item: "MLS" },
  { key: "brokerage", label: "Brokerage compliance", item: "brokerage" },
] as const;
export type ComplianceKey = (typeof COMPLIANCE_PARTS)[number]["key"];
/** One state, MLS or brokerage: its name and a link to its guidelines. */
export type ComplianceEntry = { title: string; link: string };
export type CompliancePart = {
  /** Usually one, sometimes two or more. Read through `complianceEntries`, which also reads the older shapes below. */
  entries?: ComplianceEntry[];
  /** Older shape: one link for the whole part. */
  link?: string;
  /** Older shape (briefly): names without their own links. */
  titles?: string[];
  /** Tiptap HTML. */
  notes: string;
};
export type Compliance = Partial<Record<ComplianceKey, CompliancePart>>;
export const EMPTY_COMPLIANCE_PART: CompliancePart = { notes: "" };

export type Note = {
  id: string;
  title: string;
  /** Main ticket notes (Tiptap HTML). Notes made before the redesign keep their text here. */
  content: string;
  /** Plain text of every field, kept for search and previews. */
  text: string;
  /** Missing on notes made before the redesign. */
  links?: Partial<Record<LinkKey, string>>;
  opportunity?: Opportunity;
  /** Notes for each section (Tiptap HTML). */
  sections?: Partial<Record<SectionKey, string>>;
  /** A link for each section. */
  sectionLinks?: Partial<Record<SectionKey, string>>;
  /** The Design section's extra fields. */
  design?: DesignDetails;
  /** Notes for the RFQA message, a bullet each (Tiptap HTML). */
  rfqa?: string;
  /**
   * Page 2 of the note window: pasted compliance guidelines, in three parts. A plain string
   * is the first version (one big text area); `complianceOf` reads either.
   */
  compliance?: Compliance | string;
  /**
   * The first version of the layout kept notes, reference and reason per section. Read
   * once by `sectionsOf`, which moves them into `sections`; not written any more.
   */
  opportunities?: Partial<Record<SectionKey, Opportunity>>;
  folderId: string | null;
  tags: string[];
  createdAt: number;
  updatedAt: number;
};

export type Folder = {
  id: string;
  name: string;
  /** Its place in the list, once folders have been rearranged. Folders without one come last, by name. */
  order?: number;
  createdAt: number;
  /** Set automatically on every change (older folders get it on their next change). */
  updatedAt?: number;
};

export type Template = {
  id: string;
  name: string;
  content: string;
  createdAt: number;
  updatedAt: number;
};

/** A saved link (the Links tool). */
export type Link = {
  id: string;
  title: string;
  url: string;
  /** A group name, like "Clients" or "Docs"; empty for none. */
  category: string;
  /** A short note about the link. */
  note: string;
  /** Pinned links come first. */
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
};

/**
 * A client's color palette or timer (each note is a client), so they follow you to other
 * computers. Worked on in localStorage (see lib/active-client); notes/lib/client-sync.ts copies
 * it here and back. Also a client's page copy (tracker/lib/page-copy) and the guideline links
 * (notes/lib/guides), which only live here.
 */
export type ClientState = {
  /** `<note id>:palette` or `<note id>:timer`; `_general:…` with no client open. `<website id>:seo` or `:verbiage`. */
  id: string;
  /** The note's id (for page copy, the tracker website's); empty for no client. */
  client: string;
  /** Two are one record for the whole app: `active` (`_app:active`, which client is open: { client }) and `guides` (`_app:guides`). */
  kind: "palette" | "timer" | "active" | "seo" | "verbiage" | "guides";
  /** What the tool saves; null once removed (a stopped timer). */
  value: unknown;
  updatedAt: number;
};

export type BdPhone = { id: string; label: string; number: string };
/** What a client's briefing document (BD) says. The link to the document itself is on their note. */
export type BriefingDoc = {
  name: string;
  email: string;
  phones: BdPhone[];
  /** The id of the main one; the first when not picked. */
  mainPhone?: string;
  address: string;
  links: Partial<Record<(typeof BD_LINKS)[number]["key"], string>>;
  linkNotes: string;
};

/**
 * One job in the Tracker tool: a website built from scratch (WD) or a revision round (RR).
 * What each plan and type is worth, and how the name is read, is in tracker/lib/model.ts.
 */
export type TrackerEntry = {
  id: string;
  kind: "wd" | "rr";
  /** The full Salesforce name, like "Jane Doe - Client Revision - RR - 2"; the client and round are read from it. */
  name: string;
  /** The plan (WD) or revision type (RR): a key of RATES; empty when not known. */
  type: string;
  status: "" | "rfqa" | "sfa" | "done" | "paused";
  /** Why it's paused; empty when it isn't. */
  pausedFor: "" | "hic" | "ds" | "other";
  /** What "other" is. */
  pausedNote: string;
  /** The work day in the Philippines, YYYY-MM-DD; empty when not known. */
  date: string;
  /** The day it was first marked RFQA (or SFA or Done, if it skipped that): when its effort units count, also if it's paused later. Not on spreadsheet jobs, which count on their date. */
  countedOn?: string;
  /** When it was marked RFQA, SFA and Done. */
  times?: { rfqa?: number; sfa?: number; done?: number };
  /** 1 to 5, or null. */
  score: number | null;
  template: string;
  salesforce: string;
  frontEnd: string;
  domain: string;
  notes: string;
  /** The client's note, when picked by hand (otherwise it's found by name). */
  noteId?: string;
  /** Websites only: the user's own tags. */
  tags?: string[];
  /** Websites only: picked to show on the team lead's weekly call. */
  showcase?: boolean;
  /** The client's briefing document: one per client, on their website (WD). */
  bd?: BriefingDoc;
  /** The agent's or team's bio, which the page copy is written from. Set (even if empty) once this website holds page copy. */
  bio?: string;
  /** Time left on its timer, kept here while the client's timer is on another of their jobs. */
  timer?: { totalMs: number; pausedMs: number };
  /** Only on entries from the spreadsheet: the client's note is where these are kept now. */
  brokerage?: string;
  mls?: string;
  state?: string;
  createdAt: number;
  updatedAt: number;
};

/** The tables copied to the database (Supabase). The newest is last: until its SQL is run, the ones before it still save. */
export const SYNCED_TABLES = ["notes", "folders", "templates", "links", "client_state", "tracker"] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

/** The last version of a record the database has: `rev` is the record's updatedAt when it was saved there. */
export type SyncMark = { key: string; rev: number };
/** A record deleted here that the database doesn't know about yet. */
export type Tombstone = { key: string; table: SyncedTable; id: string; at: number };
export const syncKey = (table: SyncedTable, id: string) => `${table}:${id}`;

// Everything is saved in this browser's IndexedDB first, so typing never waits on the
// network; lib/sync.ts then copies changes to the database and keeps retrying until it has them.
export const db = new Dexie("toolbox-notes") as Dexie & {
  notes: EntityTable<Note, "id">;
  folders: EntityTable<Folder, "id">;
  templates: EntityTable<Template, "id">;
  links: EntityTable<Link, "id">;
  client_state: EntityTable<ClientState, "id">;
  tracker: EntityTable<TrackerEntry, "id">;
  synced: EntityTable<SyncMark, "key">;
  tombstones: EntityTable<Tombstone, "key">;
};

db.version(1).stores({
  notes: "id, folderId, *tags, updatedAt",
  folders: "id, name",
  templates: "id, name, updatedAt",
});
db.version(2).stores({
  synced: "key",
  tombstones: "key",
});
db.version(3).stores({
  links: "id, category, updatedAt",
});
db.version(4).stores({
  client_state: "id, client",
});
db.version(5).stores({
  tracker: "id, kind, date",
});

// Every change gets a fresh updatedAt, which is how the sync spots what the database
// doesn't have yet. A write that sets updatedAt itself (like a record coming from the
// database) keeps its own.
for (const table of [db.notes, db.folders, db.templates, db.links, db.client_state, db.tracker]) {
  const t = table as unknown as EntityTable<{ id: string; updatedAt?: number }, "id">;
  t.hook("creating", (_key, obj) => {
    if (!obj.updatedAt) obj.updatedAt = Date.now();
  });
  t.hook("updating", (mods) => ("updatedAt" in mods ? undefined : { updatedAt: Date.now() }));
}

// ---------- the change feed ----------
//
// Which records were just written, with their new values, so the notes grid and the sync
// can update only what changed instead of reloading every note after each save. Reported
// once the write is committed (nothing for a write that's rolled back), and also for writes
// made in other tabs of this browser.

export type SyncedRecord = { id: string; updatedAt?: number } & Record<string, unknown>;
export type RecordChanges = {
  table: SyncedTable;
  /** New values of records added or changed here. Null when the change came from another tab (read it if needed). */
  puts: Map<string, SyncedRecord | null>;
  deletes: Set<string>;
  /** True when the write was made in another tab. */
  remote: boolean;
};

const changeListeners = new Set<(c: RecordChanges) => void>();
/** Calls `fn` after every committed write to a synced table. Returns the unsubscribe. */
export function onRecordsChanged(fn: (c: RecordChanges) => void) {
  changeListeners.add(fn);
  return () => void changeListeners.delete(fn);
}
const emitChanges = (c: RecordChanges) => changeListeners.forEach((fn) => fn(c));

type Pending = Map<SyncedTable, { puts: Map<string, SyncedRecord>; deletes: Set<string> }>;
const pendingByTrans = new WeakMap<object, Pending>();
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("toolbox-notes-changes") : null;

type DexieTrans = { parent?: DexieTrans; on: (event: "complete", fn: () => void) => void };
function track(trans: DexieTrans, table: SyncedTable, id: string, value: SyncedRecord | null) {
  let root = trans;
  while (root.parent) root = root.parent; // a nested transaction commits with its outermost one
  let pending = pendingByTrans.get(root);
  if (!pending) {
    const p: Pending = new Map();
    pending = p;
    pendingByTrans.set(root, p);
    root.on("complete", () => {
      for (const [t, { puts, deletes }] of p) {
        emitChanges({ table: t, puts, deletes, remote: false });
        channel?.postMessage({ table: t, puts: [...puts.keys()], deletes: [...deletes] });
      }
    });
  }
  let c = pending.get(table);
  if (!c) pending.set(table, (c = { puts: new Map(), deletes: new Set() }));
  if (value) {
    c.puts.set(id, value);
    c.deletes.delete(id);
  } else {
    c.puts.delete(id);
    c.deletes.add(id);
  }
}

for (const name of SYNCED_TABLES) {
  const t = db[name] as unknown as EntityTable<SyncedRecord, "id">;
  t.hook("creating", function (key, obj, trans) {
    // `obj` is the stored object; the hook above has already given it its updatedAt.
    track(trans as unknown as DexieTrans, name, String(key ?? obj.id), obj);
  });
  t.hook("updating", function (_mods, key, _obj, trans) {
    // Called with the stored value once the write has gone through.
    this.onsuccess = (updated: SyncedRecord) => track(trans as unknown as DexieTrans, name, String(key), updated);
  });
  t.hook("deleting", function (key, _obj, trans) {
    track(trans as unknown as DexieTrans, name, String(key), null);
  });
}

channel?.addEventListener("message", (e: MessageEvent<{ table: SyncedTable; puts: string[]; deletes: string[] }>) => {
  const { table, puts, deletes } = e.data;
  emitChanges({ table, puts: new Map(puts.map((id) => [id, null])), deletes: new Set(deletes), remote: true });
});

/**
 * Deletes a note after asking twice ("Are you sure?", then "Are you really sure?").
 * Returns whether it was deleted. It's deleted here and in the database.
 */
export async function deleteNoteWithConfirm(note: Pick<Note, "id" | "title">): Promise<boolean> {
  const name = note.title.trim() || "Untitled";
  if (!(await askConfirm({ title: `Delete “${name}”?`, message: "Are you sure you want to delete this note?", confirmLabel: "Delete", danger: true }))) return false;
  if (!(await askConfirm({ title: "Are you really sure?", message: `“${name}” will be deleted here and from the database, and it can't be undone.`, confirmLabel: "Delete for good", danger: true }))) return false;
  await deleteRecords("notes", [note.id]);
  return true;
}

/** Deletes records here and remembers to delete them in the database too. */
export async function deleteRecords(table: SyncedTable, ids: string[]) {
  const at = Date.now();
  await db.transaction("rw", db[table], db.tombstones, async () => {
    await db[table].bulkDelete(ids);
    await db.tombstones.bulkPut(ids.map((id) => ({ key: syncKey(table, id), table, id, at })));
  });
}

export const newId = () => crypto.randomUUID();

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * A note's section notes. Notes from the first version of the layout had notes,
 * reference and reason in every section; those are joined into the section's notes.
 */
export function sectionsOf(note: Pick<Note, "sections" | "opportunities">): Partial<Record<SectionKey, string>> {
  if (note.sections || !note.opportunities) return note.sections ?? {};
  const out: Partial<Record<SectionKey, string>> = {};
  for (const s of NOTE_SECTIONS) {
    const o = note.opportunities[s.key];
    if (!o) continue;
    const html = [
      o.notes,
      o.reference.trim() && `<p><strong>Reference:</strong> ${escapeHtml(o.reference.trim())}</p>`,
      o.reason && `<p><strong>Reason:</strong></p>${o.reason}`,
    ]
      .filter(Boolean)
      .join("");
    if (html) out[s.key] = html;
  }
  return out;
}

export async function createNote(fields: Partial<Note> = {}): Promise<string> {
  const now = Date.now();
  const note: Note = {
    id: newId(),
    title: "",
    content: "",
    text: "",
    folderId: null,
    tags: [],
    createdAt: now,
    updatedAt: now,
    ...fields,
  };
  await db.notes.add(note);
  return note.id;
}

/** The last few updatedAt values this tab wrote to each note, to tell its own saves from changes made elsewhere. */
const ownWrites = new Map<string, number[]>();
/** Whether this tab saved the note's version with this updatedAt (rather than another tab, the database or an import). */
export const isOwnWrite = (id: string, updatedAt: number) => !!ownWrites.get(id)?.includes(updatedAt);

/** Settles once every note save started so far has finished. */
let savesDone: Promise<unknown> = Promise.resolve();

export function updateNote(id: string, changes: Partial<Omit<Note, "id">>) {
  const updatedAt = Date.now();
  ownWrites.set(id, [...(ownWrites.get(id) ?? []).slice(-19), updatedAt]);
  const save = Promise.resolve(db.notes.update(id, { ...changes, updatedAt }));
  savesDone = Promise.allSettled([savesDone, save]);
  return save;
}

/** A note as it is now, with any save still on its way included. */
export async function readNote(id: string) {
  await savesDone;
  return db.notes.get(id);
}

/** Adds a folder and returns its id. A name already in use gives that folder instead of a second one. */
export async function createFolder(name: string): Promise<string> {
  const wanted = name.trim().toLowerCase();
  const existing = (await db.folders.toArray()).find((f) => f.name.trim().toLowerCase() === wanted);
  if (existing) return existing.id;
  const id = newId();
  await db.folders.add({ id, name: name.trim(), createdAt: Date.now() });
  return id;
}

/** Every folder, in the order the user arranged them. */
export async function listFolders(): Promise<Folder[]> {
  const byName = await db.folders.orderBy("name").toArray();
  return byName.sort((a, b) => (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER));
}

/** Saves a new folder order. Only folders whose place changed are written. */
export async function reorderFolders(ids: string[]) {
  await db.transaction("rw", db.folders, async () => {
    const current = await db.folders.bulkGet(ids);
    for (const [i, folder] of current.entries()) if (folder && folder.order !== i) await db.folders.update(folder.id, { order: i });
  });
}

/** Asks for a new folder's name and adds it. Returns its id, or null when cancelled. */
export async function askNewFolder(): Promise<string | null> {
  const name = await askText({ title: "New folder", placeholder: "Folder name", confirmLabel: "Create" });
  return name?.trim() ? createFolder(name) : null;
}

export async function deleteFolder(id: string) {
  // Notes in a deleted folder move back to "no folder" rather than being lost.
  await db.transaction("rw", db.folders, db.notes, db.tombstones, async () => {
    await db.notes.where("folderId").equals(id).modify({ folderId: null });
    await db.folders.delete(id);
    await db.tombstones.put({ key: syncKey("folders", id), table: "folders", id, at: Date.now() });
  });
}

export const normalizeTag = (tag: string) => tag.trim().replace(/^#/, "").toLowerCase();
