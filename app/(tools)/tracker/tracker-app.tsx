"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useRef, useState } from "react";
import { askConfirm } from "@/components/ask-dialog";
import SqlModal from "@/components/sql-modal";
import SuggestInput from "@/components/suggest-input";
import ToolHeader from "@/components/tool-header";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { logError } from "@/lib/error-log";
import { COMPLIANCE_PARTS, db, type ComplianceKey, type TrackerEntry } from "../notes/lib/db";
import { nameKey } from "../notes/lib/guides";
import { useSyncState } from "../notes/lib/sync";
import { SyncBanner } from "../notes/sync-status";
import Dashboard from "./dashboard";
import EntryDialog from "./entry-dialog";
import EntryTable from "./entry-table";
import { smallButtonClass } from "./fields";
import { compareSheet, readTrackerSheet } from "./lib/import-sheet";
import { useLookup } from "./lib/lookup";
import { COUNT_FROM, STATUSES, dayOf, isRestDay, isScored, num, pauseLabel, rateOf, statusLabel, todayPH, totals, weekLabel, weekOf, type Kind, type Status } from "./lib/model";
import { placeMatcher, placeOptions } from "./lib/places";
import { taskChanged } from "./lib/task-timer";

type Tab = "dashboard" | Kind;
const TABS: { key: Tab; label: string }[] = [
  { key: "dashboard", label: "Dashboard" },
  { key: "wd", label: "Websites" },
  { key: "rr", label: "Revisions" },
];
const tabFromHash = (): Tab => TABS.find((t) => `#${t.key}` === window.location.hash)?.key ?? "dashboard";

export default function TrackerApp() {
  const entries = useLiveQuery(() => db.tracker.toArray(), []);
  if (!entries)
    return (
      <>
        <ToolHeader title="Tracker" />
        <p className="px-3 text-sm text-zinc-500">Loading the tracker…</p>
      </>
    );
  return <Tracker entries={entries} />;
}

function Tracker({ entries }: { entries: TrackerEntry[] }) {
  const sync = useSyncState();
  const lookup = useLookup(entries);
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [dialog, setDialog] = useState<{ entry: TrackerEntry | null; kind: Kind } | null>(null);
  /** The query whose popup was closed, so it doesn't come back with every retry. */
  const [closedSql, setClosedSql] = useState("");
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function show(next: Tab) {
    setTab(next);
    window.history.replaceState(window.history.state, "", next === "dashboard" ? window.location.pathname : `#${next}`);
  }

  async function importFile(file: File) {
    setMessage(null);
    try {
      const found = await readTrackerSheet(file);
      const { fresh, updates } = compareSheet(entries, found);
      if (!fresh.length && !updates.length) return setMessage({ text: `Nothing new: all ${found.length} jobs in the spreadsheet are already here.` });
      const count = (k: Kind) => fresh.filter((e) => e.kind === k).length;
      const jobs = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;
      const dates = updates.filter((u) => u.changes.date).length;
      const filled = `${jobs(updates.length)} already here${dates ? ` (${dates} missing ${dates === 1 ? "date" : "dates"})` : ""}`;
      const ok = await askConfirm({
        title: fresh.length ? `Add ${jobs(fresh.length)}?` : `Fill in ${jobs(updates.length)}?`,
        message: [
          fresh.length > 0 && `${count("wd")} websites and ${count("rr")} revision rounds from the WD and RR tabs.`,
          updates.length > 0 && `Fills in blanks on ${filled}.`,
          entries.length > 0 && "Nothing you've already filled in here is changed.",
        ]
          .filter(Boolean)
          .join(" "),
        confirmLabel: fresh.length ? "Add them" : "Fill them in",
      });
      if (!ok) return;
      await db.transaction("rw", db.tracker, async () => {
        await db.tracker.bulkAdd(fresh);
        for (const u of updates) await db.tracker.update(u.entry.id, u.changes);
      });
      // A plan, type or status that was filled in: its timer follows.
      for (const u of updates) if (u.changes.type || u.changes.status) taskChanged(u.entry, { ...u.entry, ...u.changes });
      setMessage({
        text: [fresh.length > 0 && `Added ${count("wd")} websites and ${count("rr")} revision rounds.`, updates.length > 0 && `Filled in blanks on ${filled}.`].filter(Boolean).join(" "),
      });
    } catch (err) {
      const text = err instanceof Error ? err.message : "That file couldn't be read.";
      logError("Tracker", "Couldn't import the spreadsheet", text);
      setMessage({ text, bad: true });
    }
  }

  const importButton = (
    <button type="button" className={smallButtonClass} onClick={() => fileRef.current?.click()}>
      Import spreadsheet
    </button>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="-mb-5">
        <ToolHeader
          title="Tracker"
          actions={
            <>
              <div role="group" aria-label="Show" className="ui-group ui-large">
                {TABS.map((t) => (
                  <button key={t.key} type="button" aria-pressed={tab === t.key} className={`ui-chip ${tab === t.key ? "ui-chip-on" : ""}`} onClick={() => show(t.key)}>
                    {t.label}
                    {t.key !== "dashboard" && <span className="ml-1.5 text-xs opacity-70">{entries.filter((e) => e.kind === t.key).length}</span>}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Add" className="ui-group ui-large">
                <button type="button" className="ui-act" onClick={() => setDialog({ entry: null, kind: "wd" })}>
                  + Website
                </button>
                <button type="button" className="ui-act" onClick={() => setDialog({ entry: null, kind: "rr" })}>
                  + Revision
                </button>
              </div>
            </>
          }
        />
      </div>
      <SyncBanner />
      {sync.sql && closedSql === sync.sql && (
        <button type="button" className={`${smallButtonClass} self-start`} onClick={() => setClosedSql("")}>
          Show the query to run in Supabase
        </button>
      )}

      <input
        ref={fileRef}
        type="file"
        accept=".xlsx"
        hidden
        aria-label="Tracker spreadsheet"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = ""; // so the same file can be picked again
          if (file) void importFile(file);
        }}
      />
      {message && (
        <p role="status" className={message.bad ? errorClass : "ui-box px-5 py-3 text-sm"}>
          {message.text}
        </p>
      )}

      {entries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-zinc-300 px-6 py-12 text-center text-sm">
          <p>Bring in your Personal Tracker.xlsx. Only the WD and RR tabs are read, and the file stays on your computer.</p>
          <button type="button" className={primaryButtonClass} onClick={() => fileRef.current?.click()}>
            Import spreadsheet
          </button>
        </div>
      ) : tab === "dashboard" ? (
        <Dashboard entries={entries} lookup={lookup} onEdit={(entry) => setDialog({ entry, kind: entry.kind })} />
      ) : (
        <JobList key={tab} kind={tab} entries={entries} lookup={lookup} onEdit={(entry) => setDialog({ entry, kind: entry.kind })} />
      )}
      {entries.length > 0 && <div className="mt-2 flex justify-center">{importButton}</div>}

      {dialog && <EntryDialog entry={dialog.entry} kind={dialog.kind} lookup={lookup} onClose={() => setDialog(null)} onAdded={(text) => setMessage({ text })} />}
      {sync.sql && closedSql !== sync.sql && <SqlModal sql={sync.sql} onClose={() => setClosedSql(sync.sql)} />}
    </div>
  );
}

const PAGE = 8; // weeks shown before "Show older weeks"

function JobList({ kind, entries, lookup, onEdit }: { kind: Kind; entries: TrackerEntry[]; lookup: ReturnType<typeof useLookup>; onEdit: (e: TrackerEntry) => void }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Status | null>(null); // null: all
  /** The key of the one "Only show" button that's on, if any. */
  const [mark, setMark] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);
  /** What's typed in the state, MLS and brokerage filters. */
  const [where, setWhere] = useState<Record<ComplianceKey, string>>({ state: "", mls: "", brokerage: "" });

  const mine = useMemo(() => entries.filter((e) => e.kind === kind), [entries, kind]);
  const places = useMemo(() => new Map(mine.map((e) => [e.id, lookup.places(e)])), [mine, lookup]);
  const q = query.trim().toLowerCase();
  const marks = [
    // Not the Xpress rounds and re-assigns: those never get one.
    { key: "unscored", label: "No score yet", has: (e: TrackerEntry) => isScored(e) && e.score === null },
    { key: "showcase", label: "★ For the weekly call", has: (e: TrackerEntry) => !!e.showcase },
    { key: "dmca", label: "⚠ DMCA notice", has: lookup.needsDmca },
    ...lookup.tags.map((t) => ({ key: `#${t}`, label: `#${t}`, has: (e: TrackerEntry) => !!e.tags?.includes(t) })),
  ]
    .map((m) => ({ ...m, n: mine.filter(m.has).length }))
    .filter((m) => m.n > 0 || m.key === mark);
  const only = marks.find((m) => m.key === mark);
  const found = mine
    .filter((e) => !only || only.has(e))
    .filter((e) => status === null || e.status === status)
    .filter((e) => {
      if (!q) return true;
      const r = lookup.resolve(e);
      return [e.name, r.template, r.domain, r.frontEnd, e.salesforce, e.notes, rateOf(e)?.label ?? "", statusLabel(e.status), pauseLabel(e), ...(e.tags ?? []).map((t) => `#${t}`)].some((s) => s.toLowerCase().includes(q));
    });
  const fits = Object.fromEntries(COMPLIANCE_PARTS.map(({ key }) => [key, placeMatcher(where[key], [...places.values()].map((p) => p[key]))])) as Record<ComplianceKey, ReturnType<typeof placeMatcher>>;
  /** The jobs that fit the state, MLS and brokerage, or all of them but one: what's left to pick from for that one. */
  const fitting = (except?: ComplianceKey) => found.filter((e) => COMPLIANCE_PARTS.every(({ key }) => key === except || fits[key](places.get(e.id)![key])));
  const visible = fitting();
  const filters = COMPLIANCE_PARTS.map(({ key, item }) => ({ key, name: item[0].toUpperCase() + item.slice(1), options: placeOptions(fitting(key).map((e) => places.get(e.id)![key])) })).filter((f) => f.options.size > 0 || where[f.key]);
  const narrowed = !!q || !!only || Object.values(where).some((w) => w.trim());

  const undated = visible.filter((e) => !dayOf(e)).sort((a, b) => b.createdAt - a.createdAt);
  const byWeek = new Map<string, TrackerEntry[]>();
  for (const e of visible) if (dayOf(e)) byWeek.set(weekOf(dayOf(e)), [...(byWeek.get(weekOf(dayOf(e))) ?? []), e]);
  const weeks = [...byWeek]
    .map(([start, list]) => [start, list.toSorted((x, y) => dayOf(y).localeCompare(dayOf(x)) || y.createdAt - x.createdAt)] as const)
    .sort(([x], [y]) => y.localeCompare(x));
  const thisWeek = weekOf(todayPH());

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={kind === "wd" ? "Search by client, template, domain, notes, #tag…" : "Search by client, template, domain, notes…"} aria-label="Search jobs" className={`${inputClass} ui-clear min-w-0 flex-[1_1_18rem]`} />
          {filters.map((f) => (
            <SuggestInput
              key={f.key}
              type="search"
              value={where[f.key]}
              options={[...f.options.keys()]}
              keyOf={nameKey}
              noteOf={(name) => f.options.get(name)}
              onChange={(text) => setWhere((w) => ({ ...w, [f.key]: text }))}
              onFocus={(e) => e.target.select()} // typing starts a new pick
              placeholder={f.name}
              aria-label={`Filter by ${f.key === "mls" ? "MLS" : f.key}`}
              className={`${inputClass} ui-clear min-w-0 ${f.key === "state" ? "flex-[1_1_7rem] sm:max-w-40" : "flex-[1_1_9rem] sm:max-w-52"} ${where[f.key].trim() ? "border-[var(--accent)]!" : ""}`}
            />
          ))}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <div role="group" aria-label="Status" className="ui-group ui-quiet">
            <button type="button" aria-pressed={status === null} className={`ui-chip ${status === null ? "ui-chip-on" : ""}`} onClick={() => setStatus(null)}>
              All <span className="text-xs opacity-70">{mine.length}</span>
            </button>
            {STATUSES.map((s) => {
              const n = mine.filter((e) => e.status === s.key).length;
              if (!n && status !== s.key) return null;
              return (
                <button key={s.key} type="button" title={s.hint} aria-pressed={status === s.key} className={`ui-chip ${status === s.key ? "ui-chip-on" : ""}`} onClick={() => setStatus(s.key)}>
                  {s.label} <span className="text-xs opacity-70">{n}</span>
                </button>
              );
            })}
          </div>
          {marks.length > 0 && (
            <div role="group" aria-label="Only show" className="ui-group ui-quiet">
              {marks.map((m) => (
                <button key={m.key} type="button" aria-pressed={mark === m.key} className={`ui-chip ${mark === m.key ? "ui-chip-on" : ""}`} onClick={() => setMark(mark === m.key ? null : m.key)}>
                  {m.label} <span className="text-xs opacity-70">{m.n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {visible.length === 0 && <p className="rounded-md border border-dashed border-zinc-300 px-6 py-12 text-center text-sm text-zinc-500">{mine.length ? "No jobs match." : "Nothing here yet."}</p>}

      {undated.length > 0 && (
        <details className="group" open={narrowed || undated.length === visible.length || undefined}>
          <summary className="ui-week cursor-pointer">
            <h2>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 inline-block h-4 w-4 group-open:rotate-90" aria-hidden>
                <path d="m9 6 6 6-6 6" />
              </svg>
              No date
            </h2>
            <span>Not in any week until they have one</span>
            <span className="ml-auto">
              <b>{undated.length}</b> {undated.length === 1 ? "job" : "jobs"}
            </span>
          </summary>
          <EntryTable entries={undated} kind={kind} lookup={lookup} caption="Jobs without a date" onEdit={onEdit} />
        </details>
      )}

      {weeks.slice(0, narrowed ? undefined : shown).map(([start, list]) => {
        const main = totals(list.filter((e) => !isRestDay(dayOf(e))));
        const extra = totals(list.filter((e) => isRestDay(dayOf(e))));
        const counted = start >= COUNT_FROM;
        const jobs = counted ? main.jobs : list.length;
        return (
          <section key={start}>
            <div className="ui-week">
              <h2>{weekLabel(start)}</h2>
              {start === thisWeek && <span>This week</span>}
              {!counted && <span>Before counting started</span>}
              {counted && extra.jobs > 0 && <span>Plus {extra.jobs} on Sunday and Monday</span>}
              <span className="ml-auto">
                <b>{jobs}</b> {jobs === 1 ? "job" : "jobs"}
              </span>
              {counted && (
                <>
                  <span title="Effort units">
                    <b>{num(main.eu)}</b> EU
                  </span>
                  <span>
                    <b>{num(main.hours)}</b> h
                  </span>
                </>
              )}
            </div>
            <EntryTable entries={list} kind={kind} lookup={lookup} caption={`Week of ${weekLabel(start)}`} onEdit={onEdit} />
          </section>
        );
      })}
      {!narrowed && weeks.length > shown && (
        <button type="button" className={`${smallButtonClass} self-center`} onClick={() => setShown(shown + PAGE)}>
          Show older weeks ({weeks.length - shown})
        </button>
      )}
    </div>
  );
}
