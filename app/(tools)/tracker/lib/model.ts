// What the tracker knows: what each plan and revision type is worth, how a Salesforce name is
// read, and the work week. No React or database here.

import type { TrackerEntry } from "../../notes/lib/db";

export type Kind = TrackerEntry["kind"];
export type Status = TrackerEntry["status"];

export const KIND_LABEL: Record<Kind, string> = { wd: "WD", rr: "RR" };
/** Chart colors, checked for color blindness and contrast on --box. */
export const KIND_COLOR: Record<Kind, string> = { wd: "#b89a2e", rr: "#6f8fd6" };

// ---------- plans and revision types ----------

export type Rate = { key: string; kind: Kind; label: string; hours: number; eu: number };

/** Hours and effort units of each plan and revision type. One effort unit is 4 hours all the way down. */
export const RATES: Rate[] = [
  { key: "launch", kind: "wd", label: "Launch", hours: 5, eu: 1.25 },
  { key: "brand", kind: "wd", label: "Brand", hours: 6, eu: 1.5 },
  { key: "scale", kind: "wd", label: "Scale", hours: 7, eu: 1.75 },
  { key: "all-in", kind: "wd", label: "All In", hours: 7, eu: 1.75 },
  { key: "xpress", kind: "rr", label: "Xpress", hours: 0.5, eu: 0.125 },
  { key: "short", kind: "rr", label: "Short", hours: 1.5, eu: 0.375 },
  { key: "medium", kind: "rr", label: "Medium", hours: 3, eu: 0.75 },
  { key: "long", kind: "rr", label: "Long", hours: 5, eu: 1.25 },
  { key: "template-change", kind: "rr", label: "Template change", hours: 5, eu: 1.25 },
  { key: "reassign", kind: "rr", label: "Re-assign", hours: 0.5, eu: 0.125 },
];
const byKey = new Map(RATES.map((r) => [`${r.kind}:${r.key}`, r]));
export const rateOf = (e: Pick<TrackerEntry, "kind" | "type">): Rate | undefined => byKey.get(`${e.kind}:${e.type}`);
export const ratesFor = (kind: Kind) => RATES.filter((r) => r.kind === kind);

/** Xpress rounds and re-assigns don't get a score. */
export const isScored = (e: Pick<TrackerEntry, "type">) => e.type !== "xpress" && e.type !== "reassign";

/** Up to 3 decimals, without trailing zeros. */
export const num = (n: number) => String(Math.round(n * 1000) / 1000);

export const TEMPLATES = ["Producer", "Masterpiece", "Visionary", "The Influencer", "Innovator", "Compass"];

// ---------- status ----------

export const STATUSES: { key: Status; label: string; hint: string }[] = [
  { key: "", label: "No status", hint: "Not sent anywhere yet" },
  { key: "rfqa", label: "RFQA", hint: "Ready for QA" },
  { key: "sfa", label: "SFA", hint: "Sent for approval" },
  { key: "done", label: "Done", hint: "Completed" },
  { key: "paused", label: "Paused", hint: "Waiting on someone" },
];
export const PAUSE_REASONS: { key: Exclude<TrackerEntry["pausedFor"], "">; label: string }[] = [
  { key: "hic", label: "Waiting for HIC" },
  { key: "ds", label: "Waiting for DS" },
  { key: "other", label: "Other" },
];
export const statusLabel = (s: Status) => STATUSES.find((x) => x.key === s)!.label;
export function pauseLabel(e: Pick<TrackerEntry, "pausedFor" | "pausedNote">) {
  if (e.pausedFor === "other" && e.pausedNote.trim()) return e.pausedNote.trim();
  return PAUSE_REASONS.find((r) => r.key === e.pausedFor)?.label ?? "";
}

const STAGES = ["rfqa", "sfa", "done"] as const;
/** The time of each stage up to this one. Going back a stage drops the later ones and keeps the first time. */
function timesFor(status: Status, times: TrackerEntry["times"]): TrackerEntry["times"] {
  const at = STAGES.findIndex((s) => s === status);
  if (at < 0) return undefined;
  const kept: NonNullable<TrackerEntry["times"]> = {};
  for (const s of STAGES.slice(0, at + 1)) if (times?.[s]) kept[s] = times[s];
  kept[STAGES[at]] ??= Date.now();
  return kept;
}
const stamp = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
/** Each recorded stage with its time in the Philippines: "Dec 23, 3:12 PM". */
export const stagesOf = (e: Pick<TrackerEntry, "times">) => STAGES.flatMap((s) => (e.times?.[s] ? [{ key: s, label: statusLabel(s), time: stamp.format(e.times[s]) }] : []));

/** The changes for a new status: a reason only stays while it's paused. */
export function statusChange(status: Status, was: Pick<TrackerEntry, "status" | "date" | "countedOn" | "times">): Partial<TrackerEntry> {
  const change = { status, ...(status === "paused" ? {} : { pausedFor: "" as const, pausedNote: "" }) };
  // It counts in the week it was first marked RFQA, whatever QA does with it later: SFA and Done keep that day…
  if (isReady(status)) return { ...change, countedOn: isCounted(was) ? was.countedOn : todayPH(), times: timesFor(status, was.times) };
  // …and so do Paused and No status, unless RFQA was a wrong click: back to No status on the same day.
  const undone = status === "" && isReady(was.status) && dayOf(was) >= todayPH();
  const kept = isCounted(was) && !undone;
  return { ...change, countedOn: kept ? dayOf(was) || undefined : undefined, times: kept ? was.times : undefined };
}

// ---------- names ----------

export type ParsedName = { client: string; by: "Client" | "Internal" | null; round: number | null };

/** "Jane Doe - Client Revision - RR - 2" → Jane Doe, Client, 2. "Jane Doe - T-14 Onboarding" → Jane Doe. */
export function parseName(name: string): ParsedName {
  const rr = name.match(/^(.*?)[\s-]*-\s*(client|internal)\s+revision\b(?:.*?\bRR\b\s*-?\s*(\d+))?/i);
  if (rr) return { client: rr[1].trim(), by: rr[2].toLowerCase() === "client" ? "Client" : "Internal", round: rr[3] ? Number(rr[3]) : null };
  return { client: name.replace(/[\s-]*-\s*T-?14\s+Onboard.*$/i, "").trim(), by: null, round: null };
}

/** What to call a job in a row: the client, or whatever there is. */
export const clientOf = (e: Pick<TrackerEntry, "name">) => parseName(e.name).client || "(no name)";
/** "Client RR 2" for a revision; empty for a website. */
export function roundOf(e: Pick<TrackerEntry, "name">) {
  const { by, round } = parseName(e.name);
  return by ? `${by} RR${round ? ` ${round}` : ""}` : "";
}

/** For matching a client across websites, revisions and notes, however it's spaced or capitalized. */
export const clientKey = (name: string) =>
  parseName(name)
    .client.toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");

// ---------- links ----------

/** A web address from what was typed ("example.com" gets https://), or null. Only http(s), so a link can never run script. */
export function toUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.hostname.includes(".") && !url.username ? url.href : null;
  } catch {
    return null;
  }
}

// ---------- days and weeks ----------
// A work day is a plain date in the Philippines ("2026-12-23"), never a moment in time, so it
// reads the same on any computer. The arithmetic counts whole days in UTC, which has no clock changes.

const DAY = 86_400_000;
const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY);
const fromDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
export const addDays = (date: string, n: number) => fromDay(toDay(date) + n);
/** 0 is Sunday. */
const weekday = (date: string) => new Date(toDay(date) * DAY).getUTCDay();
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** Today in the Philippines, whatever the computer's own time zone is. */
export const todayPH = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

/** The Tuesday that starts a day's week. Sunday and Monday belong to the week that just ended. */
export const weekOf = (date: string) => addDays(date, -((weekday(date) + 5) % 7));
/** Sunday or Monday: outside the Tuesday to Saturday week. */
export const isRestDay = (date: string) => weekday(date) < 2;

/** The day a job counts on when its week is picked by hand: the same weekday, but Tuesday to Saturday and not after today. */
export function dayInWeek(day: string, start: string) {
  const today = todayPH();
  const same = addDays(start, Math.min((weekday(day || today) + 5) % 7, 4));
  return same > today && start <= today ? today : same;
}

const format = (date: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(new Date(toDay(date) * DAY));
export const dayName = (date: string) => format(date, { weekday: "short" });
export const shortDate = (date: string) => format(date, { month: "short", day: "numeric" });
export const longDate = (date: string) => format(date, { weekday: "short", month: "short", day: "numeric" });
/** "Dec 22 – 26": Tuesday to Saturday. */
export function weekLabel(start: string) {
  const end = addDays(start, 4);
  return `${shortDate(start)} – ${start.slice(0, 7) === end.slice(0, 7) ? format(end, { day: "numeric" }) : shortDate(end)}`;
}

// ---------- totals ----------

export type Totals = { jobs: number; wd: number; rr: number; hours: number; eu: number; /** Jobs with no plan or type, so no hours or effort units. */ unrated: number };

/** Ready for QA, or past it. */
export const isReady = (status: Status) => status === "rfqa" || status === "sfa" || status === "done";
/** A job counts once it's ready for QA, and from then on, even if it's paused after that. */
export const isCounted = (e: Pick<TrackerEntry, "status" | "countedOn">) => isReady(e.status) || !!e.countedOn;

/** The day a job belongs to: the day it was marked RFQA, or its own date until then. */
export const dayOf = (e: Pick<TrackerEntry, "status" | "date" | "countedOn">) => (isCounted(e) && e.countedOn) || e.date;

/** The first week that counts, when this tracker was made. What the spreadsheet has before it isn't accurate. */
export const COUNT_FROM = "2026-12-22";

/** Adds up the jobs that count. */
export function totals(entries: TrackerEntry[]): Totals {
  const t: Totals = { jobs: 0, wd: 0, rr: 0, hours: 0, eu: 0, unrated: 0 };
  for (const e of entries) {
    if (!isCounted(e) || dayOf(e) < COUNT_FROM) continue;
    const rate = rateOf(e);
    t.jobs++;
    t[e.kind]++;
    if (rate) {
      t.hours += rate.hours;
      t.eu += rate.eu;
    } else t.unrated++;
  }
  return t;
}
