"use client";

import { useState } from "react";
import { db, type TrackerEntry } from "../notes/lib/db";
import TagInput from "../notes/tag-input";
import { PAUSE_REASONS, STATUSES, isDate, rateOf, ratesFor, stagesOf, statusChange, type Status } from "./lib/model";
import { taskChanged } from "./lib/task-timer";

// Fields changed right in a row; each change is saved at once.

export const selectClass = "rounded-md border border-zinc-300 bg-background px-3 py-1.5 text-[0.8125rem] leading-5";
/** The small line under a field: its time, its effort units. */
export const captionClass = "mt-1 block text-xs leading-4 whitespace-nowrap text-[var(--soft)] tabular-nums";
export const smallButtonClass = "rounded-md border border-zinc-300 bg-[var(--raised)] px-3.5 py-1.5 text-[0.8125rem] leading-5 font-semibold text-[var(--ink)] hover:bg-[var(--tint)] disabled:opacity-45";

function save(entry: TrackerEntry, changes: Partial<TrackerEntry>) {
  void db.tracker.update(entry.id, changes);
  taskChanged(entry, { ...entry, ...changes }); // its timer follows
}

/** The fill of each status (globals.css). */
const STATUS_TONE: Record<Status, string | undefined> = { "": undefined, rfqa: "sent", sfa: "sent", done: "good", paused: "wait" };

export function StatusField({ entry, label }: { entry: TrackerEntry; label: string }) {
  const stages = stagesOf(entry);
  const marked = stages.find((s) => s.key === entry.status);
  return (
    <span className="flex w-30 flex-col items-stretch">
      <select
        value={entry.status}
        aria-label={`Status of ${label}`}
        title={STATUSES.find((s) => s.key === entry.status)?.hint}
        onChange={(e) => save(entry, statusChange(e.target.value as Status, entry))}
        data-tone={STATUS_TONE[entry.status]}
        className={selectClass}
      >
        {STATUSES.map((s) => (
          <option key={s.key} value={s.key}>
            {s.label}
          </option>
        ))}
      </select>
      {marked && (
        <span className={`${captionClass} text-center`} title={stages.map((s) => `${s.label}: ${s.time}`).join("\n")}>
          {marked.time}
        </span>
      )}
      {entry.status === "paused" && (
        <select
          value={entry.pausedFor}
          aria-label={`Why ${label} is paused`}
          onChange={(e) => save(entry, { pausedFor: e.target.value as TrackerEntry["pausedFor"] })}
          className={`${selectClass} mt-1`}
        >
          <option value="">Waiting for…</option>
          {PAUSE_REASONS.map((r) => (
            <option key={r.key} value={r.key}>
              {r.label}
            </option>
          ))}
        </select>
      )}
      {entry.status === "paused" && entry.pausedFor === "other" && (
        <input
          key={entry.pausedNote}
          type="text"
          defaultValue={entry.pausedNote}
          placeholder="Waiting for what?"
          aria-label={`What ${label} is waiting for`}
          onBlur={(e) => e.target.value.trim() !== entry.pausedNote && save(entry, { pausedNote: e.target.value.trim() })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className={`${selectClass} mt-1`}
        />
      )}
    </span>
  );
}

export function TypeField({ entry, label }: { entry: TrackerEntry; label: string }) {
  return (
    <select
      value={rateOf(entry) ? entry.type : ""}
      aria-label={`${entry.kind === "wd" ? "Plan" : "Revision type"} of ${label}`}
      onChange={(e) => save(entry, { type: e.target.value })}
      className={`${selectClass} w-full`}
    >
      <option value="">{entry.kind === "wd" ? "No plan" : "No type"}</option>
      {ratesFor(entry.kind).map((r) => (
        <option key={r.key} value={r.key}>
          {r.label}
        </option>
      ))}
    </select>
  );
}

export function ScoreField({ entry, label }: { entry: TrackerEntry; label: string }) {
  return (
    <>
      <select
        value={entry.score ?? ""}
        aria-label={`Score of ${label}`}
        onChange={(e) => save(entry, { score: e.target.value ? Number(e.target.value) : null })}
        className={`${selectClass} w-full`}
      >
        <option value="">–</option>
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <span aria-hidden className={`${captionClass} text-center`}>
        Score
      </span>
    </>
  );
}

/** A star: this website is for the team lead's weekly call. */
export function ShowcaseButton({ entry, label }: { entry: TrackerEntry; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={!!entry.showcase}
      aria-label={`Showcase ${label}`}
      title={entry.showcase ? "On the list for the TL's weekly call: click to take it off" : "Show this site on the TL's weekly call"}
      onClick={() => void db.tracker.update(entry.id, { showcase: entry.showcase ? undefined : true })}
      className={`shrink-0 text-lg leading-5 hover:text-[var(--accent)] ${entry.showcase ? "text-[var(--accent)]" : "text-[var(--soft)]"}`}
    >
      {entry.showcase ? "★" : "☆"}
    </button>
  );
}

/** A website's tags; the input only shows while tags are being changed. */
export function TagsField({ entry, label, suggestions }: { entry: TrackerEntry; label: string; suggestions: string[] }) {
  const [editing, setEditing] = useState(false);
  const tags = entry.tags ?? [];
  if (editing) {
    return (
      <div className="min-w-48" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setEditing(false)} onKeyDown={(e) => e.key === "Escape" && setEditing(false)}>
        <TagInput autoFocus tags={tags} suggestions={suggestions} onChange={(next) => void db.tracker.update(entry.id, { tags: next })} />
      </div>
    );
  }
  return (
    <button type="button" onClick={() => setEditing(true)} aria-label={`${tags.length ? `Tags of ${label}: ${tags.join(", ")}. Change` : `Add a tag to ${label}`}`} className="flex flex-wrap gap-1 text-left text-xs text-[var(--soft)] hover:text-[var(--accent)]">
      {tags.length ? tags.map((t) => <span key={t} className="rounded-full bg-[var(--well)] px-2 py-0.5 text-[var(--ink)]">#{t}</span>) : "+ Tag"}
    </button>
  );
}

/** For a job without a date: picking one puts it in its week. */
export function DateField({ entry, label }: { entry: TrackerEntry; label: string }) {
  return (
    <input
      type="date"
      defaultValue={entry.date}
      aria-label={`Date of ${label}`}
      // While a year is being typed the value passes through ones like 0002; wait for a real one.
      onChange={(e) => isDate(e.target.value) && e.target.value > "2020" && save(entry, { date: e.target.value })}
      className={selectClass}
    />
  );
}
