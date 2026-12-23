"use client";

import { useState } from "react";
import { db, type TrackerEntry } from "../notes/lib/db";
import { COUNT_FROM, KIND_LABEL, addDays, clientOf, dayInWeek, dayOf, isCounted, isRestDay, num, rateOf, roundOf, shortDate, todayPH, totals, weekLabel, weekOf, type Kind } from "./lib/model";
import Unit from "./unit";

const chip = (on: boolean) => `ui-chip ${on ? "ui-chip-on" : ""}`;

/** All of a list, or only its websites or its revisions; clicking the one that's on shows all again. */
export function KindFilter({ jobs, kind, onChange }: { jobs: TrackerEntry[]; kind: Kind | null; onChange: (kind: Kind | null) => void }) {
  return (
    <span role="group" aria-label="Only show" className="ui-group ui-quiet">
      <button type="button" aria-pressed={!kind} className={chip(!kind)} onClick={() => onChange(null)}>
        All <span className="opacity-70">{jobs.length}</span>
      </button>
      {(["wd", "rr"] as const).map((k) => (
        <button key={k} type="button" aria-pressed={kind === k} title={k === "wd" ? "Only websites" : "Only revisions"} className={chip(kind === k)} onClick={() => onChange(kind === k ? null : k)}>
          {KIND_LABEL[k]} <span className="opacity-70">{jobs.filter((e) => e.kind === k).length}</span>
        </button>
      ))}
    </span>
  );
}

const NO_DATE = "none";
type Was = { day: string; countedOn?: string };

/** The jobs behind a week's effort units, and the two weeks before it. Each can be put in the week it was really RFQA. */
export default function CountedJobs({ entries, week, kind, onKind, onEdit }: { entries: TrackerEntry[]; week: string; kind: Kind | null; onKind: (kind: Kind | null) => void; onEdit: (e: TrackerEntry) => void }) {
  const [view, setView] = useState(week);
  /** The jobs moved from this list, as they were: they stay in it until another week is opened, to change your mind. */
  const [moved, setMoved] = useState(new Map<string, Was>());

  const thisWeek = weekOf(todayPH());
  const weeks = [week, addDays(week, -7), addDays(week, -14)];
  const names = new Map([thisWeek, addDays(thisWeek, -7), addDays(thisWeek, -14)].map((w, i) => [w, ["This week", "Last week", "Week before"][i]]));
  const nameOf = (w: string) => names.get(w) ?? weekLabel(w);

  // Finished ones without a date are from before counting started, unless they were finished here.
  const both = entries.filter((e) => isCounted(e) && (dayOf(e) || e.status !== "done" || e.times));
  const counted = both.filter((e) => !kind || e.kind === kind);
  const weekOfDay = (day: string) => (day ? weekOf(day) : NO_DATE);
  const inWeek = (w: string) => counted.filter((e) => weekOfDay(dayOf(e)) === w);
  const listedOn = (e: TrackerEntry) => moved.get(e.id)?.day ?? dayOf(e);
  const list = counted.filter((e) => weekOfDay(listedOn(e)) === view).sort((a, b) => listedOn(b).localeCompare(listedOn(a)) || b.createdAt - a.createdAt);

  const views = [...weeks.map((w) => ({ key: w, label: nameOf(w), n: inWeek(w).length })), { key: NO_DATE, label: "No date", n: inWeek(NO_DATE).length }].filter((v) => v.key !== NO_DATE || v.n > 0 || view === NO_DATE);
  const here = inWeek(view);
  const sum = totals(here.filter((e) => !isRestDay(dayOf(e))));
  const extra = totals(here.filter((e) => isRestDay(dayOf(e))));

  const move = (e: TrackerEntry, to: string) => {
    const was = moved.get(e.id) ?? { day: dayOf(e), countedOn: e.countedOn };
    setMoved(new Map(moved).set(e.id, was));
    void db.tracker.update(e.id, { countedOn: weekOfDay(was.day) === to ? was.countedOn : dayInWeek(was.day, to) });
  };

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3">
        <h2 className="ui-heading">Counted jobs</h2>
        <span role="status" className="text-sm text-[var(--soft)] tabular-nums">
          <b className="text-base text-[var(--ink)]">{num(sum.eu)}</b> EU{kind && ` from ${KIND_LABEL[kind]}`}{extra.jobs > 0 && `, plus ${num(extra.eu)} on Sunday and Monday`}
        </span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Show the jobs of" className="ui-group ui-quiet">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              aria-pressed={view === v.key}
              title={v.key === NO_DATE ? "RFQA or SFA, but on no day" : weekLabel(v.key)}
              className={chip(view === v.key)}
              onClick={() => {
                setView(v.key);
                setMoved(new Map());
              }}
            >
              {v.label} <span className="opacity-70">{v.n}</span>
            </button>
          ))}
        </div>
        <KindFilter jobs={both.filter((e) => weekOfDay(dayOf(e)) === view)} kind={kind} onChange={onKind} />
      </div>
      <p className="px-3 text-[0.8125rem] text-[var(--soft)]">
        {view === NO_DATE
          ? "These count nowhere until you pick their week."
          : view < COUNT_FROM
            ? `Counting started ${shortDate(COUNT_FROM)}, so these add no effort units. If you RFQA'd one later, pick its week.`
            : "If one was RFQA in another week, pick that week and its effort units move there."}
      </p>
      {list.length === 0 && <p className="ui-box px-5 py-4 text-sm text-[var(--soft)]">{kind ? `No ${KIND_LABEL[kind]}` : "Nothing"} {view === NO_DATE ? "without a date" : "is RFQA in this week"}.</p>}
      <ul className="ui-rows">
        {list.map((e) => {
          const day = dayOf(e);
          const label = [clientOf(e), roundOf(e)].filter(Boolean).join(", ");
          const rate = rateOf(e);
          const away = weekOfDay(day) !== view;
          return (
            <li key={e.id} className="flex flex-wrap items-center justify-end gap-x-3 gap-y-2 p-3 pr-3.5">
              <span className={`flex min-w-0 flex-1 basis-56 items-center gap-3 ${away ? "opacity-60" : ""}`}>
                <Unit entry={e} />
                <span className="min-w-0 flex-1">
                  <button type="button" onClick={() => onEdit(e)} className="block max-w-full rounded-sm! text-left leading-5 font-semibold break-words hover:text-[var(--accent)] hover:underline">
                    {clientOf(e)}
                  </button>
                  <span className="mt-0.5 block text-[0.8125rem] leading-snug text-[var(--soft)]">
                    {[roundOf(e), rate?.label ?? (e.kind === "wd" ? "No plan" : "No type"), !day ? "no date" : e.countedOn ? `RFQA ${shortDate(day)}` : `${shortDate(day)} in the sheet`].filter(Boolean).join(", ")}
                  </span>
                </span>
              </span>
              <span role="group" aria-label={`Week of ${label}`} className="ui-group ui-quiet">
                {weeks.map((w) => {
                  const on = weekOfDay(day) === w;
                  return (
                    <button key={w} type="button" aria-pressed={on} title={weekLabel(w)} className={`${chip(on)} px-2.5! text-xs!`} onClick={() => !on && move(e, w)}>
                      {nameOf(w)}
                    </button>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
