// The state, MLS and brokerage of a job, for the tracker's filters. The same one is written many
// ways ("ONE Sotheby's", "TX - Central Texas MLS (CTXMLS)"), so each gets the name it has in the
// Notion list when it's on it. No React or database here.

import type { ComplianceKey } from "../../notes/lib/db";
import { nameFinder, nameKey, type Guides } from "../../notes/lib/guides";

/** What a job can be filtered by: the names to pick from, and every way it's written, for typing part of one. */
export type Place = { labels: string[]; text: string };
export type Places = Record<ComplianceKey, Place>;

const STATES =
  "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC DC|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|PR Puerto Rico|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming"
    .split("|")
    .map((s) => ({ code: s.slice(0, 2), name: s.slice(3) }))
    // "West Virginia" is looked for before "Virginia".
    .sort((a, b) => b.name.length - a.name.length);

/** "Nevada/California" is two states; a place that isn't in the US stays as it's written. */
function states(value: string): { code: string; name: string }[] {
  let rest = value.replace(/washington,? d\.?c\b\.?|district of columbia/gi, "DC");
  const found = STATES.filter(({ code, name }) => {
    const here = new RegExp(`\\b${name}\\b`, "i");
    const has = here.test(rest) || new RegExp(`(?:^|[/,&])\\s*${code}\\s*(?=$|[/,&])`).test(rest);
    rest = rest.replace(here, " ");
    return has;
  });
  return found.length ? found : [{ code: "", name: value.trim() }];
}

/** The spreadsheet has several in one cell: "NV - Las Vegas REALTORS (LVR) / CA - California Regional… (CRMLS)". */
export function splitCell(key: ComplianceKey, cell: string | undefined): string[] {
  const parts = key === "mls" ? (cell ?? "").split(/\s*\/?\s+(?=(?:[A-Z]{2}\/)*[A-Z]{2} - )/) : key === "brokerage" ? (cell ?? "").split(/\s+\/\s+/) : [cell ?? ""];
  return parts.map((p) => p.replace(/\s*\/\s*$/, "").trim()).filter(Boolean);
}

/** Slips in the spreadsheet that would leave a job out of its filter. */
const spelled = (name: string) => name.replace(/\bgerogia\b/gi, "Georgia").replace(/\bvirgina\b/gi, "Virginia").replace(/\bwillams\b/gi, "Williams");

/** Reads the names written on a job. `guides` is the Notion list, if it's been imported. */
export function placeReader(guides: Guides | null): (key: ComplianceKey, names: string[]) => Place {
  const find = { mls: nameFinder("mls", guides?.mls ?? []), brokerage: nameFinder("brokerage", guides?.brokerage ?? []) };
  const seen = new Map<string, Place>();
  return (key, written) => {
    const names = written.map(spelled);
    const id = `${key}:${names.join("\n")}`;
    let place = seen.get(id);
    if (!place) {
      const at = key === "state" ? names.flatMap(states) : [];
      const labels = key === "state" ? at.map((s) => s.name) : names.map((n) => find[key](n) ?? n);
      place = { labels: [...new Map(labels.map((l) => [nameKey(l), l])).values()], text: [...names, ...labels, ...at.map((s) => s.code)].map(nameKey).join(" ") };
      seen.set(id, place);
    }
    return place;
  };
}

/** A name picked from the list is that one only; anything else typed is looked for word by word. */
export function placeMatcher(typed: string, all: Place[]): (place: Place) => boolean {
  const k = nameKey(typed);
  if (!k) return () => true;
  const is = (p: Place) => p.labels.some((l) => nameKey(l) === k);
  if (all.some(is)) return is;
  const wanted = k.split(" ");
  return (p) => {
    const words = p.text.split(" ");
    return wanted.every((w) => words.some((x) => x.startsWith(w)));
  };
}

/** The names to pick from, the most used first, with how many jobs each has. */
export function placeOptions(places: Place[]): Map<string, number> {
  const count = new Map<string, { label: string; n: number }>();
  for (const l of places.flatMap((p) => p.labels)) {
    const k = nameKey(l);
    count.set(k, { label: count.get(k)?.label ?? l, n: (count.get(k)?.n ?? 0) + 1 });
  }
  return new Map([...count.values()].sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)).map((c) => [c.label, c.n]));
}
