// What a job can take from elsewhere, so it isn't typed twice: a revision round uses its
// website's template, front end and domain. The client's note is found by name; a revision has none
// of its own, but one that exists is where its timer runs and may have the front end.

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { COMPLIANCE_PARTS, db, type TrackerEntry } from "../../notes/lib/db";
import { dmcaFor } from "../../notes/lib/dmca";
import { GUIDES_ID, type Guides } from "../../notes/lib/guides";
import { useNoteIndex, type NoteSummary } from "../../notes/lib/note-index";
import { holdsClient } from "./bd";
import { clientKey, parseName } from "./model";
import { COPY_KINDS, copyId } from "./page-copy";
import { placeReader, splitCell, type Places } from "./places";

export type Resolved = { template: string; frontEnd: string; domain: string; /** From their note, or what the spreadsheet had. */ mls: string; note: NoteSummary | null; /** What a website without a note needs. */ missingNote: "new" | "deleted" | null; site: TrackerEntry | null; /** The website that holds the client's one BD, bio and page copy, filled in or not. */ bd: TrackerEntry | null };
export type Lookup = {
  /** The notes are loaded, so a missing note really is missing. */
  ready: boolean;
  resolve: (e: Pick<TrackerEntry, "id" | "kind" | "name" | "template" | "frontEnd" | "domain" | "noteId" | "mls">) => Resolved;
  /** Does the site need a DMCA notice, going by its MLS? */
  needsDmca: (e: TrackerEntry) => boolean;
  /** Its state, MLS and brokerage: from the client's note, or what the spreadsheet had. */
  places: (e: TrackerEntry) => Places;
  notes: NoteSummary[];
  /** Every client with a website, newest first, for suggestions. */
  clients: string[];
  /** How many websites this client has. */
  websites: (name: string) => number;
  /** Does this website have any SEO or verbiage imported? */
  hasCopy: (entryId: string) => boolean;
  /** Every tag in use, for suggestions. */
  tags: string[];
  /** The highest round so far for a client, per who asked for it. */
  lastRound: (client: string, by: "Client" | "Internal") => number;
};

export function useLookup(entries: TrackerEntry[]): Lookup {
  const index = useNoteIndex();
  const saved = useLiveQuery(() => db.client_state.toCollection().primaryKeys(), []);
  const guides = useLiveQuery(() => db.client_state.get(GUIDES_ID).then((r) => (r?.value as Guides | null | undefined) ?? null), []);
  const readPlace = useMemo(() => placeReader(guides ?? null), [guides]);
  return useMemo(() => {
    const notes = index ?? [];
    const records = new Set(saved);
    const noteById = new Map(notes.map((n) => [n.id, n]));
    const noteByClient = new Map<string, NoteSummary>();
    // Newest first, so the newest note wins when two have the same name.
    for (const n of notes) {
      const key = clientKey(n.title);
      if (key && !noteByClient.has(key)) noteByClient.set(key, n);
    }
    const sites = new Map<string, TrackerEntry>();
    const bds = new Map<string, TrackerEntry>();
    const websites = new Map<string, number>();
    const clients: string[] = [];
    const rounds = new Map<string, number>();
    for (const e of [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)) {
      const key = clientKey(e.name);
      if (!key) continue;
      const { client, by, round } = parseName(e.name);
      if (e.kind === "wd") websites.set(key, (websites.get(key) ?? 0) + 1);
      if (e.kind === "wd" && holdsClient(e) && !bds.has(key)) bds.set(key, e);
      if (e.kind === "wd" && !sites.has(key)) {
        sites.set(key, e);
        clients.push(client);
      }
      if (e.kind === "rr" && by && round) rounds.set(`${key}:${by}`, Math.max(round, rounds.get(`${key}:${by}`) ?? 0));
    }
    const lookup: Lookup = {
      ready: !!index,
      notes,
      clients,
      websites: (name) => websites.get(clientKey(name)) ?? 0,
      hasCopy: (id) => COPY_KINDS.some((k) => records.has(copyId(id, k.key))),
      tags: [...new Set(entries.flatMap((e) => e.tags ?? []))].sort(),
      lastRound: (client, by) => rounds.get(`${clientKey(client)}:${by}`) ?? 0,
      needsDmca: (e) => dmcaFor(lookup.resolve(e).mls).length > 0,
      places: (e) => {
        const { note, site } = lookup.resolve(e);
        return Object.fromEntries(
          COMPLIANCE_PARTS.map(({ key }) => [key, readPlace(key, note?.places[key].length ? note.places[key] : splitCell(key, e[key] || site?.[key]))]),
        ) as Places;
      },
      resolve: (e) => {
        const key = clientKey(e.name);
        const site = e.kind === "rr" ? (sites.get(key) ?? null) : null;
        // A revision also follows its website's note, which may have been renamed since.
        const linked = (id?: string) => (id ? noteById.get(id) : undefined);
        const note = linked(e.noteId) ?? linked(site?.noteId) ?? noteByClient.get(key) ?? null;
        return {
          site,
          bd: bds.get(key) ?? sites.get(key) ?? null,
          note,
          // Not until the notes are loaded: before that, every note would look missing.
          missingNote: e.kind === "wd" && index && !note ? (e.noteId ? "deleted" : "new") : null,
          template: e.template || site?.template || "",
          frontEnd: e.frontEnd || site?.frontEnd || note?.links.frontEnd || "",
          domain: e.domain || site?.domain || "",
          mls: note?.places.mls.join(" / ") || e.mls || site?.mls || "",
        };
      },
    };
    return lookup;
  }, [entries, index, saved, readPlace]);
}
