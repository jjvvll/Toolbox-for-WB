import type { TrackerEntry } from "../notes/lib/db";
import { num, rateOf } from "./lib/model";

/** What a job is worth, in its shape: a square for a website, a circle for a revision. */
export default function Unit({ entry }: { entry: TrackerEntry }) {
  const rate = rateOf(entry);
  return (
    <span className="ui-unit" data-kind={entry.kind} title={rate ? `${num(rate.eu)} effort units, ${num(rate.hours)} hours` : `No ${entry.kind === "wd" ? "plan" : "type"} yet, so no effort units`}>
      {rate ? num(rate.eu).replace(/^0\./, ".") : "–"}
    </span>
  );
}
