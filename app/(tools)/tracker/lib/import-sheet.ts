// Reads the WD and RR tabs of the personal tracker spreadsheet, in the browser. Other tabs in
// the file are never opened.

import type { TrackerEntry } from "../../notes/lib/db";
import { TEMPLATES, isDate, type Kind } from "./model";

type Row = Record<string, string>; // column letter → value

const parseXml = (xml: string) => new DOMParser().parseFromString(xml, "application/xml");
const all = (node: Document | Element, tag: string) => [...node.getElementsByTagName(tag)];

async function readTabs(file: File, names: string[]): Promise<Map<string, Row[]>> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file).catch(() => {
    throw new Error("That file isn't an Excel workbook (.xlsx).");
  });
  const read = async (path: string) => {
    const text = await zip.file(path)?.async("string");
    return text === undefined ? null : parseXml(text);
  };
  const workbook = await read("xl/workbook.xml");
  const rels = await read("xl/_rels/workbook.xml.rels");
  if (!workbook || !rels) throw new Error("That file isn't an Excel workbook (.xlsx).");
  const strings = await read("xl/sharedStrings.xml");
  const shared = strings
    ? all(strings, "si").map((si) =>
        all(si, "t")
          .map((t) => t.textContent ?? "")
          .join(""),
      )
    : [];
  const targets = new Map(all(rels, "Relationship").map((r) => [r.getAttribute("Id"), r.getAttribute("Target") ?? ""]));

  const out = new Map<string, Row[]>();
  for (const sheet of all(workbook, "sheet")) {
    const name = (sheet.getAttribute("name") ?? "").trim().toUpperCase();
    if (!names.includes(name)) continue;
    const target = targets.get(sheet.getAttribute("r:id")) ?? "";
    const doc = await read(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
    if (!doc) continue;
    out.set(
      name,
      all(doc, "row").map((row) => {
        const cells: Row = {};
        for (const c of all(row, "c")) {
          const raw = all(c, "v")[0]?.textContent ?? all(c, "t").map((t) => t.textContent ?? "").join("");
          const value = (c.getAttribute("t") === "s" ? (shared[Number(raw)] ?? "") : raw).trim();
          if (value) cells[(c.getAttribute("r") ?? "").replace(/\d+/g, "")] = value;
        }
        return cells;
      }),
    );
  }
  return out;
}

const tidy = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");

/** A spreadsheet day number (days since Dec 30, 1899) or a typed date. */
function toDate(value: string): string {
  if (/^\d+(\.\d+)?$/.test(value)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(value)) * 86_400_000).toISOString().slice(0, 10);
  if (isDate(value.slice(0, 10))) return value.slice(0, 10);
  const typed = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); // month first, as in the sheet
  const date = typed ? `${typed[3]}-${typed[1].padStart(2, "0")}-${typed[2].padStart(2, "0")}` : "";
  return isDate(date) ? date : "";
}

function toStatus(value: string): Pick<TrackerEntry, "status" | "pausedFor"> {
  const v = tidy(value);
  if (v === "waitingonhic") return { status: "paused", pausedFor: "hic" };
  return { status: v === "rfqa" || v === "sfa" || v === "done" || v === "paused" ? v : "", pausedFor: "" };
}

const TYPES: Record<Kind, Record<string, string>> = {
  wd: { launch: "launch", brand: "brand", scale: "scale", allin: "all-in" },
  rr: { short: "short", medium: "medium", long: "long", xpress: "xpress", reassign: "reassign", templatechange: "template-change" },
};

function toTemplate(value: string) {
  const v = tidy(value);
  if (v.includes("influ")) return "The Influencer"; // spelled a few ways in the sheet
  return TEMPLATES.find((t) => tidy(t) === v) ?? value;
}

type Named = Pick<TrackerEntry, "kind" | "name" | "salesforce">;
const nameKey = (e: Named) => [e.kind, e.name.toLowerCase().replace(/[^a-z0-9]+/g, "")].join("|");
const recordOf = (e: Named) => e.salesforce.match(/\/((?:a0|00T)[A-Za-z0-9]{13,16})(?=[/?#]|$)/)?.[1] ?? "";
/** What makes two rows the same job: the kind, the client and round, and the Salesforce record. */
export const jobKey = (e: Named) => [nameKey(e), recordOf(e)].join("|");

const FILLABLE = ["type", "date", "score", "template", "salesforce", "frontEnd", "domain", "notes", "brokerage", "mls", "state"] as const;
/** What the sheet has for a job that the tracker doesn't. Nothing already filled in is changed. */
function blanksFilled(have: TrackerEntry, found: TrackerEntry): Partial<TrackerEntry> {
  const changes: Partial<TrackerEntry> = Object.fromEntries(FILLABLE.filter((k) => !have[k] && found[k]).map((k) => [k, found[k]]));
  if (!have.status && found.status) Object.assign(changes, { status: found.status, pausedFor: found.pausedFor });
  return changes;
}

/** Sorts the sheet's jobs into new ones, and ones already here with blanks the sheet can fill. */
export function compareSheet(entries: TrackerEntry[], found: TrackerEntry[]) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const byKey = new Map(entries.map((e) => [jobKey(e), e]));
  const matches = new Map<TrackerEntry, TrackerEntry>(); // the sheet's job → the tracker's
  const taken = new Set<string>();
  const match = (f: TrackerEntry, e: TrackerEntry | undefined) => {
    if (!e || taken.has(e.id)) return;
    matches.set(f, e);
    taken.add(e.id);
  };
  for (const f of found) match(f, byKey.get(jobKey(f)) ?? byId.get(f.id));
  // The same name, where only one of the two has its Salesforce link so far.
  for (const f of found) {
    if (matches.has(f) || !f.name) continue;
    match(f, entries.find((e) => !taken.has(e.id) && nameKey(e) === nameKey(f) && (!recordOf(e) || !recordOf(f))));
  }
  const seen = new Set<string>();
  const fresh = found.filter((f) => !matches.has(f) && !byId.has(f.id) && !seen.has(f.id) && seen.add(f.id));
  const updates = [...matches].map(([f, e]) => ({ entry: e, changes: blanksFilled(e, f) })).filter((u) => Object.keys(u.changes).length > 0);
  return { fresh, updates };
}

/** A short, stable id from a job's key, so importing the file on two computers gives the same entries. */
function idFor(key: string) {
  const hash = (seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, "0");
  };
  return `sheet-${hash(0x811c9dc5)}${hash(0x2f6e4b1d)}`;
}

function toEntries(kind: Kind, rows: Row[], now: number): TrackerEntry[] {
  // Columns are found by their heading, so moving one in the sheet doesn't break this.
  const columns = Object.fromEntries(Object.entries(rows[0] ?? {}).map(([letter, heading]) => [tidy(heading), letter]));
  if (!columns.salesforce || !columns.status) throw new Error(`The ${kind.toUpperCase()} tab doesn't have the columns expected (Salesforce, Status…).`);
  const extra = [columns.compliance ?? "M", "N"]; // loose notes at the end of a row; mostly without a heading
  return rows.slice(1).flatMap((row, i) => {
    const get = (heading: string) => row[columns[heading]] ?? "";
    const name = row.A ?? "";
    const salesforce = get("salesforce");
    if (!name && !salesforce) return []; // the blank rows between weeks
    const score = get("score");
    const scoreType = TYPES.rr[tidy(score)]; // RR: "Xpress" or "Re-assign" in place of a score
    const status = toStatus(get("status"));
    const entry: TrackerEntry = {
      id: "",
      kind,
      name,
      type: TYPES[kind][tidy(get(kind === "wd" ? "plan" : "revisiontype"))] ?? (kind === "rr" ? (scoreType ?? "") : ""),
      ...status,
      // Older RR rows have no status, but one that was scored was finished.
      status: status.status || (score ? "done" : ""),
      pausedNote: "",
      date: toDate(get("date")),
      score: /^[1-5](\.0+)?$/.test(score) ? Number(score) : null,
      template: toTemplate(get("template")),
      salesforce,
      frontEnd: get("frontend"),
      domain: get("domain"),
      notes: extra
        .map((letter) => row[letter] ?? "")
        .filter((v) => v && Number.isNaN(Number(v))) // a stray number means nothing as a note
        .join("\n"),
      ...(get("brokerage") ? { brokerage: get("brokerage") } : {}),
      ...(get("mlsboard") ? { mls: get("mlsboard") } : {}),
      ...(get("state") ? { state: get("state") } : {}),
      createdAt: now + i, // keeps the sheet's order within a day
      updatedAt: now,
    };
    return [{ ...entry, id: idFor(jobKey(entry)) }];
  });
}

/** Every job in the WD and RR tabs. */
export async function readTrackerSheet(file: File): Promise<TrackerEntry[]> {
  const tabs = await readTabs(file, ["WD", "RR"]);
  const missing = ["WD", "RR"].filter((t) => !tabs.has(t));
  if (missing.length) throw new Error(`That workbook has no ${missing.join(" or ")} tab.`);
  const now = Date.now();
  return [...toEntries("wd", tabs.get("WD")!, now), ...toEntries("rr", tabs.get("RR")!, now)];
}
