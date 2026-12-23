"use client";

import { useMemo, useState } from "react";
import type { TrackerEntry } from "../notes/lib/db";
import ColumnChart, { type Column } from "./column-chart";
import CountedJobs, { KindFilter } from "./counted-jobs";
import { EntryLinks } from "./entry-table";
import { ShowcaseButton, StatusField } from "./fields";
import type { Lookup } from "./lib/lookup";
import { COUNT_FROM, KIND_LABEL, RATES, STATUSES, addDays, clientOf, dayName, dayOf, isCounted, isRestDay, isScored, longDate, num, rateOf, roundOf, shortDate, todayPH, totals, weekLabel, weekOf, type Kind, type Totals } from "./lib/model";
import { useTaskTimers } from "./lib/task-timer";
import TimerButton from "./timer-button";
import Unit from "./unit";

const METRICS = [
  { key: "eu", label: "Effort units", unit: "effort units" },
  { key: "hours", label: "Hours", unit: "hours" },
  { key: "jobs", label: "Jobs", unit: "jobs" },
] as const;
type Metric = (typeof METRICS)[number]["key"];

const WEEKS = 12;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function Dashboard({ entries, lookup, onEdit }: { entries: TrackerEntry[]; lookup: Lookup; onEdit: (e: TrackerEntry) => void }) {
  const timers = useTaskTimers();
  const today = todayPH();
  const thisWeek = weekOf(today);
  const [week, setWeek] = useState(thisWeek);
  const [metric, setMetric] = useState<Metric>("eu");
  /** WD or RR only, in the counted jobs and in the ones not done yet. */
  const [countedKind, setCountedKind] = useState<Kind | null>(null);
  const [openKind, setOpenKind] = useState<Kind | null>(null);
  const { unit } = METRICS.find((m) => m.key === metric)!;

  const byDay = useMemo(() => {
    const map = new Map<string, TrackerEntry[]>();
    for (const e of entries) if (dayOf(e)) map.set(dayOf(e), [...(map.get(dayOf(e)) ?? []), e]);
    return map;
  }, [entries]);
  /** A week's jobs: Tuesday to Saturday, and the Sunday and Monday after it. */
  const jobsOf = (start: string, rest = false) => Array.from({ length: 7 }, (_, i) => addDays(start, i)).flatMap((d) => (isRestDay(d) === rest ? (byDay.get(d) ?? []) : []));
  const value = (list: TrackerEntry[]) => totals(list)[metric];
  const split = (list: TrackerEntry[]) => ({ wd: value(list.filter((e) => e.kind === "wd")), rr: value(list.filter((e) => e.kind === "rr")) });

  const jobs = jobsOf(week);
  const rest = jobsOf(week, true);
  const t = totals(jobs);
  const before = totals(jobsOf(addDays(week, -7)));
  const extra = totals(rest);
  const first = week <= COUNT_FROM; // no earlier week to compare with
  const notYet = jobs.filter((e) => !isCounted(e));
  const notYetEu = notYet.reduce((sum, e) => sum + (rateOf(e)?.eu ?? 0), 0);
  const scores = [...jobs, ...rest].flatMap((e) => (e.score === null || !isScored(e) ? [] : [e.score]));

  const days: Column[] = Array.from({ length: 7 }, (_, i) => addDays(week, i))
    .filter((d) => !isRestDay(d) || byDay.has(d))
    .map((d) => {
      const list = byDay.get(d) ?? [];
      return { key: d, label: `${dayName(d)} ${Number(d.slice(8))}`, title: longDate(d), ...split(list), extra: missing(totals(list)), selected: d === today };
    });

  // From the first week that counts: the last 12 weeks, or the 12 ending at the chosen week when it's older than that.
  const lastShown = week < addDays(thisWeek, -7 * (WEEKS - 1)) || week > thisWeek ? week : thisWeek;
  const weeks: Column[] = Array.from({ length: WEEKS }, (_, i) => addDays(lastShown, -7 * (WEEKS - 1 - i))).filter((w) => w >= COUNT_FROM).map((w) => {
    const list = jobsOf(w);
    const more = value(jobsOf(w, true));
    const sum = totals(list);
    return {
      key: w,
      label: shortDate(w).replace(" ", "\n"),
      title: weekLabel(w),
      ...split(list),
      selected: w === week,
      starred: metric !== "jobs" && sum.unrated > 0,
      extra: [...(more ? [`Plus ${num(more)} on Sunday and Monday`] : []), ...missing(sum)],
    };
  });

  const showcase = entries.filter((e) => e.showcase).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
  const open = entries.filter((e) => e.status !== "done");
  const waiting = STATUSES.filter((s) => s.key !== "done")
    .map((s) => ({ ...s, list: open.filter((e) => e.status === s.key && (!openKind || e.kind === openKind)).sort((a, b) => a.date.localeCompare(b.date)) }))
    .filter((s) => s.list.length)
    .sort((a, b) => Number(a.key === "") - Number(b.key === "")); // no status last

  const then = (n: number) => (first ? "" : `${num(n)} the week before`);
  const stats = [
    { label: "Hours", value: num(t.hours), detail: then(before.hours) },
    { label: "Websites", value: num(t.wd), detail: then(before.wd) },
    { label: "Revisions", value: num(t.rr), detail: then(before.rr) },
    { label: "Average score", value: scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : "–", detail: scores.length ? `${plural(scores.length, "job")} scored` : "None scored yet" },
  ];

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <section aria-labelledby="week-shown" className="flex flex-col justify-between gap-4 rounded-3xl bg-[var(--tint)] p-5 pl-6">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="week-shown" className="mr-auto text-lg" aria-live="polite">
                {weekLabel(week)}
              </h2>
              {week !== thisWeek && (
                <button type="button" className="bg-[var(--band-line)] px-4 py-2 text-sm font-semibold hover:bg-[var(--raised)]" onClick={() => setWeek(thisWeek)}>
                  This week
                </button>
              )}
              <span className="flex gap-1">
                <WeekButton label="Previous week" d="m14.5 6-6 6 6 6" onClick={() => setWeek(addDays(week, -7))} disabled={first} />
                <WeekButton label="Next week" d="m9.5 6 6 6-6 6" onClick={() => setWeek(addDays(week, 7))} disabled={week >= thisWeek} />
              </span>
            </div>
            <div>
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span data-total className="text-[clamp(4.75rem,3.5rem+4vw,7.25rem)] leading-[0.95] font-bold tracking-[-0.045em] text-[var(--accent)]">
                  {num(t.eu)}
                </span>{" "}
                <span className="text-lg font-medium">effort units</span>
              </p>
              <p className="mt-1.5 text-sm">
                {first ? "The first week counted." : `${num(before.eu)} the week before.`}
                {extra.jobs > 0 && ` Plus ${num(extra.eu)} on Sunday and Monday.`}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="flex flex-col">
                  <dt className="order-2 text-[0.8125rem] leading-snug">{s.label}</dt>
                  <dd className="text-2xl leading-tight font-bold tabular-nums">{s.value}</dd>
                  {s.detail && <dd className="order-3 text-xs text-[var(--soft)]">{s.detail}</dd>}
                </div>
              ))}
            </dl>
          </section>
          <ColumnChart
            title="Each day"
            unit={unit}
            columns={days}
            actions={
              <span role="group" aria-label="Charts show" className="ui-group ui-quiet">
                {METRICS.map((m) => (
                  <button key={m.key} type="button" aria-pressed={metric === m.key} className={`ui-chip ${metric === m.key ? "ui-chip-on" : ""}`} onClick={() => setMetric(m.key)}>
                    {m.label}
                  </button>
                ))}
              </span>
            }
          />
        </div>
        {(t.unrated > 0 || notYet.length > 0) && (
          <p className="px-3 text-sm text-[var(--soft)]">
            {[
              t.unrated > 0 && `${plural(t.unrated, "job has", "jobs have")} no plan or type, so ${t.unrated === 1 ? "it adds" : "they add"} no effort units or hours.`,
              notYet.length > 0 && `${plural(notYet.length, "job isn't", "jobs aren't")} counted yet (${num(notYetEu)} effort units): a job counts once it's RFQA.`,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
      </div>

      <div className="grid items-start gap-x-3 gap-y-7 lg:grid-cols-2">
        <section className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pl-3">
            <h2 className="ui-heading">Not done yet</h2>
            <KindFilter jobs={open} kind={openKind} onChange={setOpenKind} />
          </div>
          {waiting.length === 0 && <p className="ui-box px-5 py-4 text-sm text-[var(--soft)]">{openKind ? `Every ${KIND_LABEL[openKind]}` : "Everything"} is done.</p>}
          {waiting.map((s) => (
            <div key={s.key || "none"} className="flex flex-col gap-1.5">
              <h3 className="px-3 text-sm font-bold">
                {s.label} {s.list.length} <span className="font-normal text-[var(--soft)]">{s.hint}</span>
              </h3>
              <ul className="ui-rows">
                {s.list.map((e) => (
                  <JobRow key={e.id} entry={e} working={!!timers.get(e.id)?.state.endsAt} lookup={lookup} onEdit={onEdit} detail={[roundOf(e), rateOf(e)?.label ?? (e.kind === "wd" ? "No plan" : "No type"), e.date ? longDate(e.date) : "no date"]}>
                    <StatusField entry={e} label={clientOf(e)} />
                    <TimerButton entry={e} timer={timers.get(e.id)} lookup={lookup} label={clientOf(e)} />
                  </JobRow>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <div className="flex min-w-0 flex-col gap-7">
          <CountedJobs key={week} entries={entries} week={week} kind={countedKind} onKind={setCountedKind} onEdit={onEdit} />
          {showcase.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="ui-heading pl-3">
                For the TL&apos;s weekly call <span className="text-base font-normal text-[var(--soft)]">{showcase.length}</span>
              </h2>
              <ul className="ui-rows">
                {showcase.map((e) => (
                  <JobRow key={e.id} entry={e} lookup={lookup} onEdit={onEdit} detail={[rateOf(e)?.label, lookup.resolve(e).template, ...(e.tags ?? []).map((t) => `#${t}`)]}>
                    <ShowcaseButton entry={e} label={clientOf(e)} />
                  </JobRow>
                ))}
              </ul>
            </section>
          )}
          <div className="flex flex-col gap-3">
            <ColumnChart
              title="Each week"
              unit={unit}
              columns={weeks}
              onSelect={setWeek}
              note={weeks.some((w) => w.starred) ? "* Too low: some jobs that week have no plan or type yet." : undefined}
            />
            <RateTable jobs={jobs} />
          </div>
        </div>
      </div>
    </div>
  );
}

function WeekButton({ label, d, onClick, disabled }: { label: string; d: string; onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" className="ui-round bg-[var(--band-line)]! hover:bg-[var(--raised)]!" onClick={onClick} aria-label={label} title={label} disabled={disabled}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
        <path d={d} />
      </svg>
    </button>
  );
}

/** One job in a joined list: what it's worth, whose it is and its links; its buttons are at the end of the line. */
function JobRow({ entry, working, detail, lookup, onEdit, children }: { entry: TrackerEntry; working?: boolean; detail: (string | undefined)[]; lookup: Lookup; onEdit: (e: TrackerEntry) => void; children: React.ReactNode }) {
  return (
    <li aria-current={working || undefined} className="flex gap-3 p-3 pr-3.5">
      <Unit entry={entry} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
          <span className="min-w-0 flex-1 basis-32">
            <button type="button" onClick={() => onEdit(entry)} className="block max-w-full rounded-sm! text-left leading-5 font-semibold break-words hover:text-[var(--accent)] hover:underline">
              {clientOf(entry)}
            </button>
            <span className="mt-0.5 block text-[0.8125rem] leading-snug text-[var(--soft)]">{detail.filter(Boolean).join(", ")}</span>
          </span>
          <span className="flex items-start gap-2">{children}</span>
        </div>
        <EntryLinks entry={entry} lookup={lookup} />
      </div>
    </li>
  );
}

const missing = (t: Totals) => (t.unrated ? [`${plural(t.unrated, "job")} without a plan or type`] : []);

/** What each plan and type is worth, and how many of each the week had. */
function RateTable({ jobs }: { jobs: TrackerEntry[] }) {
  const counted = jobs.filter(isCounted);
  return (
    <section className="ui-box overflow-hidden pb-2">
      <h2 className="px-5 pt-5 pb-3 text-base">By plan and type</h2>
      <table className="w-full text-left text-sm tabular-nums [&_td]:px-2 [&_td]:py-2 [&_th]:px-2 [&_th]:py-2 [&_th:first-child]:pl-5">
        <thead className="[&_th]:bg-transparent!">
          <tr className="text-xs">
            <th scope="col">Plan or type</th>
            <th scope="col">Hours</th>
            <th scope="col">EU</th>
            <th scope="col">Jobs</th>
            <th scope="col">Total EU</th>
          </tr>
        </thead>
        <tbody>
          {RATES.map((r) => {
            const n = counted.filter((e) => e.kind === r.kind && e.type === r.key).length;
            return (
              <tr key={r.key} className={`last:border-b-0 ${n ? "" : "text-[var(--soft)]"}`}>
                <th scope="row" className={n ? "font-semibold" : "font-normal"}>
                  <span className="mr-1.5 text-xs font-normal text-[var(--soft)]">{KIND_LABEL[r.kind]}</span>
                  {r.label}
                </th>
                <td>{num(r.hours)}</td>
                <td>{num(r.eu)}</td>
                <td>{n || "–"}</td>
                <td>{n ? num(n * r.eu) : "–"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
