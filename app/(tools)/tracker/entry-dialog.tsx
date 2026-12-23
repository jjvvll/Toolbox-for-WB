"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { askConfirm } from "@/components/ask-dialog";
import SuggestInput from "@/components/suggest-input";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { COMPLIANCE_PARTS, complianceEntries, complianceOf, db, deleteRecords, newId, type TrackerEntry } from "../notes/lib/db";
import DmcaNotice from "../notes/dmca-notice";
import Modal from "../notes/modal";
import TagInput from "../notes/tag-input";
import { smallButtonClass } from "./fields";
import { ensureNote } from "./lib/client-note";
import { deleteClientWithConfirm } from "./lib/delete-client";
import { jobKey } from "./lib/import-sheet";
import type { Lookup } from "./lib/lookup";
import { PAUSE_REASONS, STATUSES, TEMPLATES, clientOf, isCounted, isReady, isScored, num, parseName, ratesFor, roundOf, stagesOf, statusChange, toUrl, todayPH, type Kind } from "./lib/model";
import { COPY_KINDS, copyId } from "./lib/page-copy";
import { stopTask, taskChanged } from "./lib/task-timer";

type Draft = Omit<TrackerEntry, "id" | "createdAt" | "updatedAt" | "timer" | "bd" | "bio">;

/** The fields the form edits. The rest can change while it's open, so an old copy mustn't be saved back. */
function draftOf(entry: TrackerEntry): Draft {
  const draft: Partial<TrackerEntry> = { ...entry };
  delete draft.id;
  delete draft.createdAt;
  delete draft.updatedAt;
  delete draft.timer;
  delete draft.bd;
  delete draft.bio;
  return draft as Draft;
}

export const blankDraft = (kind: Kind): Draft => ({
  kind,
  name: "",
  type: "",
  status: "",
  pausedFor: "",
  pausedNote: "",
  date: todayPH(),
  score: null,
  template: "",
  salesforce: "",
  frontEnd: "",
  domain: "",
  notes: "",
});

const dangerButtonClass = "rounded-md border border-[var(--danger)] bg-[var(--raised)] px-2.5 py-1 text-xs font-bold text-[var(--danger)] hover:bg-[var(--tint)]";
const labelClass = "flex flex-col gap-1 text-xs font-bold";

/** One row of choice buttons; clicking the chosen one again clears it. */
function Choice<T extends string>({ legend, options, value, onChange }: { legend: string; options: { key: T; label: string; hint?: string }[]; value: T | ""; onChange: (v: T | "") => void }) {
  return (
    <fieldset>
      <legend className="mb-1 text-xs font-bold">{legend}</legend>
      <div className="ui-group">
        {options.map((o) => (
          <button key={o.key} type="button" aria-pressed={value === o.key} title={o.hint} className={`ui-chip ${value === o.key ? "ui-chip-on" : ""}`} onClick={() => onChange(value === o.key ? "" : o.key)}>
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Adds a job (no `entry`) or edits one. */
export default function EntryDialog({ entry, kind, lookup, onClose, onAdded }: { entry: TrackerEntry | null; kind: Kind; lookup: Lookup; onClose: () => void; onAdded: (message: string) => void }) {
  const [draft, setDraft] = useState<Draft>(() => (entry ? draftOf(entry) : blankDraft(kind)));
  const [error, setError] = useState("");
  const saving = useRef(false);
  const set = (changes: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...changes }));
    setError("");
  };

  const wd = draft.kind === "wd";
  const parsed = parseName(draft.name);
  const found = lookup.resolve({ ...draft, id: entry?.id ?? "" });
  const nextRound = (by: "Client" | "Internal") => `${parsed.client} - ${by} Revision - RR - ${lookup.lastRound(parsed.client, by) + 1}`;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (saving.current) return; // a double click would add it twice
    saving.current = true;
    try {
      await store();
    } catch (err) {
      setError(`Couldn't save it: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      saving.current = false;
    }
  }

  async function store() {
    const text = (s: string) => s.trim();
    const next: Draft = {
      ...draft,
      name: text(draft.name),
      salesforce: text(draft.salesforce),
      frontEnd: text(draft.frontEnd),
      domain: text(draft.domain),
      notes: text(draft.notes),
      pausedNote: draft.pausedFor === "other" ? text(draft.pausedNote) : "",
      score: isScored(draft) ? draft.score : null,
    };
    if (!entry && isCounted(next)) next.countedOn ??= next.date || undefined;
    if (!next.name) return setError("Add the client's name.");
    if (next.salesforce && !toUrl(next.salesforce)) return setError("The Salesforce link doesn't look like a web address.");
    const key = jobKey(next);
    const twin = await db.tracker.filter((t) => t.id !== entry?.id && jobKey(t) === key).first();
    if (twin && !entry) return setError("This job is already in the tracker, with the same name and Salesforce link.");
    if (entry) {
      const before = (await db.tracker.get(entry.id)) ?? entry;
      await db.tracker.update(entry.id, next);
      taskChanged(before, { ...before, ...next });
    } else {
      const now = Date.now();
      const id = newId();
      // A website comes with its note: both are saved, or neither.
      const note = await db.transaction("rw", db.notes, db.tracker, async () => {
        await db.tracker.add({ ...next, id, createdAt: now, updatedAt: now });
        return wd ? ensureNote(id) : null;
      });
      const what = [clientOf(next), roundOf(next)].filter(Boolean).join(", ");
      onAdded(note ? `Added ${what} ${note.made ? "and made its note" : "and linked its note"}.` : `Added ${what}.`);
    }
    onClose();
  }

  /** The client with everything about them. */
  async function removeClient() {
    if (!entry) return;
    try {
      if (!(await deleteClientWithConfirm(entry))) return;
      onAdded(`Deleted ${clientOf(entry)} and everything about them.`);
      onClose();
    } catch (err) {
      setError(`Couldn't delete it: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Only this job: a revision round, or one of a client's websites. */
  async function remove() {
    if (!entry) return;
    const kept = [entry.bd && "BD", entry.bio?.trim() && "bio", lookup.hasCopy(entry.id) && "page copy"].filter((x) => !!x) as string[];
    if (!(await askConfirm({ title: `Delete “${entry.name || clientOf(entry)}”?`, message: `It's deleted here and from the database.${entry.kind === "wd" && found.note ? " Its note is kept." : ""}${kept.length ? ` The client's ${new Intl.ListFormat("en").format(kept)} ${kept.length > 1 ? "are" : "is"} deleted with it.` : ""}`, confirmLabel: "Delete", danger: true }))) return;
    stopTask(entry.id);
    await deleteRecords("tracker", [entry.id]);
    if (lookup.hasCopy(entry.id)) await deleteRecords("client_state", COPY_KINDS.map((k) => copyId(entry.id, k.key)));
    onClose();
  }

  const title = entry ? `Edit ${clientOf(entry)}` : wd ? "Add a website (WD)" : "Add a revision round (RR)";
  const from = (own: string, inherited: string) => (!own && inherited ? inherited : undefined);

  return (
    <Modal onClose={onClose} label={title} className="max-w-2xl">
      <form onSubmit={save} className="flex min-h-0 flex-col">
        <div className="ui-titlebar px-5 py-3">
          <h2 className="text-base">{title}</h2>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5">
          <div>
            <label className={labelClass}>
              Name
              <SuggestInput
                aria-label="Name"
                autoFocus={!entry}
                options={wd ? [] : lookup.clients}
                value={draft.name}
                onChange={(name) => set({ name })}
                placeholder={wd ? "Paste from Salesforce: Jane Doe - T-14 Onboarding" : "Paste from Salesforce, or pick a client you built"}
                className={inputClass}
              />
            </label>
            {!wd && !parsed.by && found.site && (
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--soft)]">
                Next round:
                {(["Client", "Internal"] as const).map((by) => (
                  <button key={by} type="button" className={smallButtonClass} onClick={() => set({ name: nextRound(by) })}>
                    {by} Revision - RR - {lookup.lastRound(parsed.client, by) + 1}
                  </button>
                ))}
              </p>
            )}
          </div>

          <Choice
            legend={wd ? "Plan" : "Revision type"}
            options={ratesFor(draft.kind).map((r) => ({ key: r.key, label: `${r.label} · ${num(r.eu)}`, hint: `${num(r.hours)} hours, ${num(r.eu)} effort units` }))}
            value={draft.type}
            onChange={(type) => set({ type })}
          />

          <Choice
            legend="Status"
            options={STATUSES.filter((s) => s.key)}
            value={draft.status}
            onChange={(status) => {
              // Changing your mind in the form is no RFQA yet: it starts from what's saved, with the day and times it already had.
              const saved = entry ?? blankDraft(draft.kind);
              set({
                ...statusChange(status, isCounted(draft) && (isReady(status) || isCounted(saved)) ? draft : saved),
                ...(!entry && !isCounted(draft) ? { countedOn: undefined } : {}), // a new job counts on its date
              });
            }}
          />
          {(isCounted(draft) || (entry && isCounted(entry))) && (
            <label className={`${labelClass} self-start`}>
              RFQA date
              <input type="date" value={draft.countedOn ?? (isReady(draft.status) ? draft.date : "")} onChange={(e) => set({ countedOn: e.target.value || undefined })} className={inputClass} />
              <span className="font-normal text-[var(--soft)]">Its effort units count in this day&apos;s week{isReady(draft.status) ? "" : ". Empty it if it never was RFQA"}.</span>
              {draft.times && <span className="font-normal text-[var(--soft)]">Marked {stagesOf(draft).map((s) => `${s.label} ${s.time}`).join(" · ")}</span>}
            </label>
          )}
          {draft.status === "paused" && (
            <div className="flex flex-col gap-2">
              <Choice legend="Paused because" options={PAUSE_REASONS} value={draft.pausedFor} onChange={(pausedFor) => set({ pausedFor })} />
              {draft.pausedFor === "other" && (
                <input type="text" value={draft.pausedNote} onChange={(e) => set({ pausedNote: e.target.value })} placeholder="Waiting for what?" aria-label="Waiting for what?" className={inputClass} />
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelClass}>
              Date (Philippines)
              <input type="date" value={draft.date} onChange={(e) => set({ date: e.target.value })} className={inputClass} />
            </label>
            <label className={labelClass}>
              Score
              <select
                value={draft.score ?? ""}
                disabled={!isScored(draft)}
                onChange={(e) => set({ score: e.target.value ? Number(e.target.value) : null })}
                className={`${inputClass} disabled:opacity-45`}
              >
                <option value="">{isScored(draft) ? "Not scored yet" : "Not scored"}</option>
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              Template
              <select value={draft.template} onChange={(e) => set({ template: e.target.value })} className={inputClass}>
                <option value="">{from(draft.template, found.template) ? `${found.template} (from the website)` : "Not set"}</option>
                {[...new Set([...TEMPLATES, draft.template])].filter(Boolean).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className={labelClass}>
              Salesforce
              <input type="text" inputMode="url" autoComplete="off" value={draft.salesforce} onChange={(e) => set({ salesforce: e.target.value })} placeholder="https://…" className={inputClass} />
            </label>
            <label className={labelClass}>
              Front end
              <input type="text" inputMode="url" autoComplete="off" value={draft.frontEnd} onChange={(e) => set({ frontEnd: e.target.value })} placeholder={from(draft.frontEnd, found.frontEnd) ?? "https://…"} className={inputClass} />
            </label>
            <label className={labelClass}>
              Domain
              <input type="text" inputMode="url" autoComplete="off" value={draft.domain} onChange={(e) => set({ domain: e.target.value })} placeholder={from(draft.domain, found.domain) ?? "example.com"} className={inputClass} />
            </label>
          </div>

          <label className={labelClass}>
            Notes
            <textarea rows={2} value={draft.notes} onChange={(e) => set({ notes: e.target.value })} className={inputClass} />
          </label>

          {wd && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold">Tags</span>
              <div className="rounded-md border border-zinc-300 bg-background px-3 py-2">
                <TagInput tags={draft.tags ?? []} suggestions={lookup.tags} onChange={(tags) => set({ tags })} />
              </div>
            </div>
          )}
          {wd && (
          <section className="ui-box flex flex-col gap-2 p-3">
            <label className={labelClass}>
              Client&apos;s note
              <select value={lookup.notes.some((n) => n.id === draft.noteId) ? draft.noteId : ""} onChange={(e) => set({ noteId: e.target.value || undefined })} className={inputClass}>
                <option value="">{found.note && found.note.id !== draft.noteId
                    ? `${found.note.title.trim() || "Untitled"} (found automatically)`
                    : !entry
                      ? "A new note, made when you add it"
                      : found.missingNote === "deleted"
                        ? "Its note was deleted: recreate it from the list"
                        : "Find it by name"}</option>
                {lookup.notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title.trim() || "Untitled"}
                  </option>
                ))}
              </select>
            </label>
            <ClientDetails draft={draft} noteId={found.note?.id ?? null} />
          </section>
          )}
          {error && (
            <p role="alert" className={errorClass}>
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-[var(--line)] px-5 py-3">
          <button type="submit" className={primaryButtonClass}>
            {entry ? "Save" : "Add"}
          </button>
          <button type="button" className={smallButtonClass} onClick={onClose}>
            Cancel
          </button>
          {entry && (
            <span className="ml-auto flex flex-wrap justify-end gap-2">
              {(entry.kind === "rr" || lookup.websites(entry.name) > 1) && (
                <button type="button" onClick={remove} className={dangerButtonClass}>
                  {entry.kind === "rr" ? "Delete" : "Delete only this website"}
                </button>
              )}
              {entry.kind === "wd" && (
                <button type="button" onClick={removeClient} className={dangerButtonClass}>
                  Delete client
                </button>
              )}
            </span>
          )}
        </div>
      </form>
    </Modal>
  );
}

/** State, MLS and brokerage: read from the client's note, or what the spreadsheet had. Never typed here. */
function ClientDetails({ draft, noteId }: { draft: Draft; noteId: string | null }) {
  const note = useLiveQuery(() => (noteId ? db.notes.get(noteId) : undefined), [noteId]);
  const compliance = note ? complianceOf(note) : {};
  return (
    <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-[auto_1fr]">
      {COMPLIANCE_PARTS.map((p) => {
        const names = complianceEntries(compliance[p.key])
          .map((x) => x.title.trim())
          .filter(Boolean)
          .join(", ");
        const sheet = draft[p.key];
        return (
          <div key={p.key} className="contents">
            <dt className="font-bold">{{ state: "State", mls: "MLS", brokerage: "Brokerage" }[p.key]}</dt>
            <dd className="break-words text-[var(--soft)]">
              {names || (sheet ? `${sheet} (from the spreadsheet)` : "Not in the note")}
              {p.key === "mls" && <DmcaNotice mls={names || sheet || ""} />}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
