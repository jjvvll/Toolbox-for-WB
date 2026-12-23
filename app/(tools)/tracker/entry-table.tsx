"use client";

import { useState } from "react";
import DmcaNotice from "../notes/dmca-notice";
import { openNote } from "../notes/lib/note-window";
import { syncKey, type TrackerEntry } from "../notes/lib/db";
import { useSyncState } from "../notes/lib/sync";
import { logError } from "@/lib/error-log";
import BdDialog from "./bd-dialog";
import { DateField, ScoreField, ShowcaseButton, StatusField, TagsField, TypeField, captionClass, smallButtonClass } from "./fields";
import { ensureNote } from "./lib/client-note";
import type { Lookup } from "./lib/lookup";
import PageCopyDialog from "./page-copy-dialog";
import { clientOf, dayOf, isCounted, isReady, isScored, longDate, num, rateOf, roundOf, shortDate, toUrl, type Kind } from "./lib/model";
import { useTaskTimers } from "./lib/task-timer";
import TimerButton from "./timer-button";
import Unit from "./unit";

function OutLink({ value, label }: { value: string; label: string }) {
  const url = toUrl(value);
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={url}>
      {label}
    </a>
  );
}

/** A job's links in two groups: the ones that open a site, then what's here in the app. Yellow has something in it. */
export function EntryLinks({ entry, lookup }: { entry: TrackerEntry; lookup: Lookup }) {
  const r = lookup.resolve(entry);
  const [bdOpen, setBdOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const filled = (yes: boolean) => (yes ? "text-[var(--accent)]" : "text-[var(--soft)]");
  // Revisions don't use notes: their checklist is in another tool.
  const note = entry.kind === "wd" ? r.note : undefined;
  return (
    <span className="flex flex-wrap gap-1.5">
      {[entry.salesforce, r.frontEnd, r.domain].some(toUrl) && (
        <span role="group" aria-label="Sites" className="ui-links">
          <OutLink value={entry.salesforce} label="Salesforce" />
          <OutLink value={r.frontEnd} label="Front end" />
          <OutLink value={r.domain} label="Domain" />
        </span>
      )}
      {(r.bd || note || r.missingNote) && (
        <span role="group" aria-label="In the app" className="ui-links">
          {r.bd && (
            <button type="button" onClick={() => setBdOpen(true)} className={filled(!!r.bd.bd)} title={r.bd.bd ? "The client's briefing document" : "The client's briefing document: nothing in it yet"}>
              BD
            </button>
          )}
          {r.bd && (
            <button
              type="button"
              onClick={() => setCopyOpen(true)}
              className={filled(lookup.hasCopy(r.bd.id))}
              title={lookup.hasCopy(r.bd.id) ? "The client's SEO and site verbiage" : "The client's SEO and site verbiage: get the prompts and import the CSVs"}
            >
              Page copy
            </button>
          )}
          {note && (
            <button type="button" onClick={() => openNote(note.id)} className={filled(true)} title={`Open the note “${note.title}”`}>
              Note
            </button>
          )}
          {r.missingNote && (
            <button
              type="button"
              onClick={() =>
                ensureNote(entry.id).then(
                  (made) => made && openNote(made.id),
                  (err) => logError("Tracker", "Couldn't make the note", String(err)),
                )
              }
              className={filled(false)}
              title={r.missingNote === "deleted" ? "This website's note was deleted. Make a new one with the client's name and links." : "Make a note for this website"}
            >
              {r.missingNote === "deleted" ? "Recreate note" : "Create note"}
            </button>
          )}
        </span>
      )}
      {copyOpen && r.bd && <PageCopyDialog entry={r.bd} lookup={lookup} onClose={() => setCopyOpen(false)} />}
      {bdOpen && r.bd && <BdDialog entry={r.bd} lookup={lookup} onClose={() => setBdOpen(false)} />}
    </span>
  );
}

// Each job is a tile: in columns where there's room, stacked where there isn't. The roles keep it a
// table to screen readers: changing `display` alone would take that away.
/** The first line of every cell is as tall as its fields, so names, dates and buttons line up. */
const line = "flex min-h-8.5 items-center";
/** Name and links, plan, status, date, score, buttons. A date to fill in takes more room than one that's there. */
const COLUMNS: Record<Kind, [string, string]> = {
  wd: ["@3xl:grid-cols-[minmax(0,1fr)_7rem_7.5rem_6.5rem_4rem_7.75rem]", "@3xl:grid-cols-[minmax(0,1fr)_7rem_7.5rem_9.5rem_4rem_7.75rem]"],
  rr: ["@3xl:grid-cols-[minmax(0,1fr)_10rem_7.5rem_6.5rem_4rem_7.75rem]", "@3xl:grid-cols-[minmax(0,1fr)_9rem_7.5rem_8.5rem_4rem_7.5rem]"],
};

/** The jobs of one week, inside its box. */
export default function EntryTable({ entries, kind, lookup, caption, onEdit }: { entries: TrackerEntry[]; kind: Kind; lookup: Lookup; caption: string; onEdit: (e: TrackerEntry) => void }) {
  const sync = useSyncState();
  const timers = useTaskTimers();
  const columns = COLUMNS[kind][entries.some((e) => !e.date) ? 1 : 0];
  return (
    <div role="region" aria-label={caption} className="@container relative">
      <table role="table" className="block w-full text-left text-sm">
        {/* Every field says what it is, so the headings are only read out. */}
        <thead role="rowgroup" className="sr-only">
          <tr role="row">
            {["Client and links", kind === "wd" ? "Plan" : "Type", "Status", "Date", "Score", "Timer"].map((h) => (
              <th key={h} role="columnheader" scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="ui-rows">
          {entries.map((e) => {
            const client = clientOf(e);
            const label = [client, roundOf(e)].filter(Boolean).join(", ");
            const r = lookup.resolve(e);
            const rate = rateOf(e);
            const timer = timers.get(e.id);
            const working = !!timer && timer.state.endsAt !== null;
            return (
              <tr
                key={e.id}
                role="row"
                aria-current={working || undefined}
                className={`flex flex-wrap items-start gap-x-3 gap-y-2 border-0! p-3 @3xl:grid @3xl:pr-4 ${columns}`}
              >
                <th role="rowheader" scope="row" className="flex min-w-0 basis-full gap-3 font-normal">
                  <Unit entry={e} />
                  <span className="min-w-0 flex-1">
                  <span className="flex min-h-8.5 flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {kind === "wd" && <ShowcaseButton entry={e} label={label} />}
                      <span className="min-w-0 break-words text-base leading-5 font-semibold" title={e.name}>
                        {client}
                      </span>
                      {/* A dot, so a row doesn't change its height each time it's saved. */}
                      {sync.pending.has(syncKey("tracker", e.id)) && (
                        <span className="text-xs text-amber-600" title="Saved in this browser; not in the database yet">
                          ●<span className="sr-only"> not in database yet</span>
                        </span>
                      )}
                    </span>
                    {roundOf(e) && <span className="text-[0.8125rem] text-[var(--ink)]">{roundOf(e)}</span>}
                    {r.template && <span className="text-[0.8125rem] text-[var(--soft)]">{r.template}</span>}
                    {kind === "wd" && <TagsField entry={e} label={label} suggestions={lookup.tags} />}
                  </span>
                  <span className="mt-1 flex flex-col gap-1.5">
                    <EntryLinks entry={e} lookup={lookup} />
                    <DmcaNotice mls={r.mls} />
                    {e.notes && (
                      <span className="line-clamp-2 text-xs break-words text-[var(--soft)]" title={e.notes}>
                        {e.notes}
                      </span>
                    )}
                  </span>
                  </span>
                </th>
                <td role="cell" className={`${kind === "wd" ? "w-28" : "w-40"} @3xl:w-auto`}>
                  <TypeField entry={e} label={label} />
                  {rate && (
                    <span className={`${captionClass} text-center`} title="The hours it stands for">
                      {num(rate.hours)} {rate.hours === 1 ? "hour" : "hours"}
                    </span>
                  )}
                </td>
                <td role="cell">
                  <StatusField entry={e} label={label} />
                </td>
                <td role="cell" className="whitespace-nowrap @3xl:pl-1">
                  <span className={line}>{e.date ? longDate(e.date) : <DateField entry={e} label={label} />}</span>
                  {(dayOf(e) !== e.date || (isCounted(e) && !isReady(e.status))) && (
                    <span className={captionClass} title="The day it was marked RFQA: its effort units count here">
                      RFQA {shortDate(dayOf(e))}
                    </span>
                  )}
                </td>
                <td role="cell" className={`w-16 @3xl:w-auto ${isScored(e) ? "" : "hidden @3xl:block"}`}>
                  {isScored(e) && <ScoreField entry={e} label={label} />}
                </td>
                <td role="cell" className="ml-auto">
                  <span className="flex items-start justify-end gap-2">
                    <TimerButton entry={e} timer={timer} lookup={lookup} label={label} />
                    <button type="button" className={smallButtonClass} onClick={() => onEdit(e)} aria-label={`Edit ${label}`}>
                      Edit
                    </button>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
