"use client";

import { KIND_COLOR, KIND_LABEL, num } from "./lib/model";

export type Column = {
  key: string;
  label: string;
  /** The full name, for the tooltip and the table. */
  title: string;
  wd: number;
  rr: number;
  /** Extra lines in the tooltip. */
  extra?: string[];
  /** Marked with * under the column (explained below the chart). */
  starred?: boolean;
  selected?: boolean;
};

/** A capsule, and the most its fill can take: the rest is for its number. */
const HEIGHT = 172;
const FILL = 134;

/**
 * Capsules that fill up with websites and revision rounds, each with its total, so there's no axis
 * to read them against. With `onSelect`, a capsule is a button.
 */
export default function ColumnChart({ title, unit, columns, onSelect, note, actions }: { title: string; unit: string; columns: Column[]; onSelect?: (key: string) => void; note?: React.ReactNode; actions?: React.ReactNode }) {
  const top = Math.max(...columns.map((c) => c.wd + c.rr), 1);
  const many = columns.length > 7;
  const px = (v: number) => (v / top) * FILL;

  return (
    <figure className="ui-box flex min-w-0 flex-col p-5">
      <figcaption className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="font-bold">
          {title} <span className="text-sm font-normal text-[var(--soft)]">in {unit}</span>
        </span>
        {actions}
        <span className={`flex gap-3 text-xs text-[var(--soft)] ${actions ? "basis-full" : ""}`}>
          {(["wd", "rr"] as const).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[k] }} />
              {k === "wd" ? "Websites (WD)" : "Revisions (RR)"}
            </span>
          ))}
        </span>
      </figcaption>

      <div className={`mt-auto grid justify-start pt-4 ${many ? "gap-x-[3px]" : "gap-x-2"}`} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, ${columns.length < 5 ? "5.5rem" : "1fr"}))` }}>
        {columns.map((c, i) => {
          const total = c.wd + c.rr;
          const summary = `${c.title}: ${num(total)} ${unit}, ${num(c.wd)} websites and ${num(c.rr)} revisions${c.extra?.length ? `. ${c.extra.join(". ")}` : ""}`;
          const side = i < columns.length / 3 ? "left-0" : i >= (columns.length * 2) / 3 ? "right-0" : "left-1/2 -translate-x-1/2";
          const inside = (
            <>
              <span className={`flex w-full flex-col items-stretch justify-end gap-[3px] bg-[var(--track)] ${many ? "rounded-[16px] p-[3px]" : "rounded-[22px] p-[5px]"}`} style={{ height: HEIGHT }}>
                {total > 0 && <span className={`shrink-0 pb-0.5 text-center font-bold tabular-nums text-[var(--ink)] ${many ? "text-[11px]" : "text-sm"}`}>{num(total)}</span>}
                {/* A gap between the two parts; the corners are small where they touch. Nothing shrinks. */}
                {c.rr > 0 && <span data-part="rr" className={`shrink-0 group-hover:brightness-110 ${c.wd > 0 ? `${many ? "rounded-t-[13px]" : "rounded-t-[17px]"} rounded-b-[5px]` : many ? "rounded-[13px]" : "rounded-[17px]"}`} style={{ height: Math.max(3, px(c.rr) - (c.wd > 0 ? 3 : 0)), background: KIND_COLOR.rr }} />}
                {c.wd > 0 && <span data-part="wd" className={`shrink-0 group-hover:brightness-110 ${c.rr > 0 ? `rounded-t-[5px] ${many ? "rounded-b-[13px]" : "rounded-b-[17px]"}` : many ? "rounded-[13px]" : "rounded-[17px]"}`} style={{ height: Math.max(3, px(c.wd)), background: KIND_COLOR.wd }} />}
              </span>
              <span className={`mt-2 whitespace-pre-line rounded-full px-2.5 py-0.5 text-center text-xs leading-tight ${c.selected ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]" : "text-[var(--soft)]"} ${c.label.includes("\n") ? "rounded-xl!" : ""}`}>
                {c.label}
                {c.starred && "*"}
              </span>
              <span aria-hidden className={`ui-menu pointer-events-none absolute bottom-[calc(100%-1.5rem)] z-20 hidden w-max max-w-56 px-3.5 py-2.5 text-left text-xs group-hover:block group-focus-visible:block ${side}`}>
                <span className="block text-[var(--soft)]">{c.title}</span>
                <span className="block text-sm font-bold">
                  {num(total)} {unit}
                </span>
                {(["wd", "rr"] as const).map((k) => (
                  <span key={k} className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: KIND_COLOR[k] }} />
                    <b className="tabular-nums">{num(c[k])}</b> <span className="text-[var(--soft)]">{KIND_LABEL[k]}</span>
                  </span>
                ))}
                {c.extra?.map((x) => (
                  <span key={x} className="mt-1 block text-[var(--soft)]">
                    {x}
                  </span>
                ))}
              </span>
            </>
          );
          const cls = "group relative flex min-w-0 flex-col items-center rounded-[22px]!";
          return onSelect ? (
            <button key={c.key} type="button" aria-pressed={!!c.selected} aria-label={summary} onClick={() => onSelect(c.key)} className={cls}>
              {inside}
            </button>
          ) : (
            <div key={c.key} role="img" tabIndex={0} aria-label={summary} className={cls}>
              {inside}
            </div>
          );
        })}
      </div>
      {note && <p className="mt-3 text-xs text-[var(--soft)]">{note}</p>}
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer text-[var(--soft)] hover:text-[var(--ink)]">Show as a table</summary>
        <table className="mt-2 w-full text-left tabular-nums [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1">
          <thead>
            <tr>
              <th scope="col">{title}</th>
              <th scope="col">WD</th>
              <th scope="col">RR</th>
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((c) => (
              <tr key={c.key}>
                <th scope="row" className="font-normal">
                  {c.title}
                  {c.starred && "*"}
                </th>
                <td>{num(c.wd)}</td>
                <td>{num(c.rr)}</td>
                <td>{num(c.wd + c.rr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
