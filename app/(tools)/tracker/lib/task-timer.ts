// Timing a tracker job. It runs on the client's own timer (bottom-left, see
// components/client-timer), set to the hours of the job's plan or type. A client has one timer, so
// when another job of the same client is started, the time left on the first is kept on its
// tracker entry until it's picked up again.
// Revisions don't need a note (their checklist is in another tool): one whose client has no note
// runs on the general timer, the one for when no client is open.

import { useSyncExternalStore } from "react";
import { listClientData, subscribeClientData, writeClientData } from "@/lib/active-client";
import { readTimer, remainingOf, type TimerState } from "@/lib/timer-state";
import { db, type TrackerEntry } from "../../notes/lib/db";
import { switchClient } from "../../notes/lib/note-window";
import { ensureNote } from "./client-note";
import type { Lookup } from "./lookup";
import { KIND_LABEL, clientOf, rateOf, roundOf, statusChange } from "./model";

const HOUR = 3_600_000;

/** "WD · Brand", "Client RR 2 · Medium". */
const taskLabel = (e: TrackerEntry) => [roundOf(e) || KIND_LABEL[e.kind], rateOf(e)?.label].filter(Boolean).join(" · ");

export type TaskTimer = { client: string | null; state: TimerState };

function readTaskTimers() {
  const map = new Map<string, TaskTimer>();
  for (const { kind, client } of listClientData()) {
    if (kind !== "timer") continue;
    const state = readTimer(client);
    if (state?.task) map.set(state.task.id, { client, state });
  }
  return map;
}

// Read once per change, however many rows are showing.
let cache: Map<string, TaskTimer> | null = null;
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();
function subscribe(fn: () => void) {
  if (!stop) {
    cache = null;
    stop = subscribeClientData(() => {
      cache = null;
      listeners.forEach((l) => l());
    });
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
    if (!listeners.size) {
      stop?.();
      stop = null;
    }
  };
}
const NONE = new Map<string, TaskTimer>();
/** The timers now on a job, by the job's id. */
export const useTaskTimers = () => useSyncExternalStore(subscribe, () => (cache ??= readTaskTimers()), () => NONE);

/** Starts or resumes a job's timer, and makes its client the one being worked on. */
export async function startTask(entryId: string, lookup: Lookup) {
  // Asked first, while the browser still counts this as part of the click.
  if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();

  const entry = await db.tracker.get(entryId);
  const rate = entry && rateOf(entry);
  if (!entry || !rate) return;

  // A client is a note. A website gets one when it has none; a revision never does.
  const { note } = lookup.resolve(entry);
  const client = note?.id ?? (entry.kind === "wd" ? ((await ensureNote(entry.id))?.id ?? null) : null);

  const now = Date.now();
  const mine = readTaskTimers().get(entry.id);
  const kept = mine ? { totalMs: mine.state.totalMs, pausedMs: remainingOf(mine.state, now) } : entry.timer;
  const { totalMs, pausedMs } = kept && kept.pausedMs > 0 ? kept : { totalMs: rate.hours * HOUR, pausedMs: rate.hours * HOUR };

  const other = readTimer(client);
  if (other?.task && other.task.id !== entry.id && remainingOf(other, now) > 0) {
    await db.tracker.update(other.task.id, { timer: { totalMs: other.totalMs, pausedMs: remainingOf(other, now) } });
  }
  // Its note was changed since: the timer moves along.
  if (mine && mine.client !== client) writeClientData("timer", mine.client, null);
  if (entry.timer || entry.status === "paused") {
    await db.tracker.update(entry.id, { timer: undefined, ...(entry.status === "paused" ? statusChange("", entry) : {}) });
  }

  switchClient(client); // pauses the timer of the client being left
  const state: TimerState = {
    label: note?.title.trim() || clientOf(entry),
    totalMs,
    endsAt: Date.now() + pausedMs,
    pausedMs: 0,
    alerted: false,
    task: { id: entry.id, label: taskLabel(entry) },
  };
  writeClientData("timer", client, state);
}

export function pauseTask(entryId: string) {
  const t = readTaskTimers().get(entryId);
  if (t && t.state.endsAt !== null) writeClientData("timer", t.client, { ...t.state, endsAt: null, pausedMs: remainingOf(t.state, Date.now()) });
}

export function stopTask(entryId: string) {
  const t = readTaskTimers().get(entryId);
  if (t) writeClientData("timer", t.client, null);
}

/**
 * Keeps the timer in step with an edited job. A new plan or type changes the length and keeps the
 * time already used; Done ends the timer; RFQA, SFA and Paused pause it.
 */
export function taskChanged(before: TrackerEntry, after: TrackerEntry) {
  if (before.status !== after.status && after.status === "done") {
    stopTask(after.id);
    if (after.timer) void db.tracker.update(after.id, { timer: undefined });
    return;
  }
  const [was, is] = [rateOf(before), rateOf(after)];
  const delta = was && is ? (is.hours - was.hours) * HOUR : 0;
  const adjust = (t: { totalMs: number; pausedMs: number }) => ({ totalMs: Math.max(0, t.totalMs + delta), pausedMs: Math.max(0, t.pausedMs + delta) });
  if (delta && after.timer) void db.tracker.update(after.id, { timer: adjust(after.timer) });

  const t = readTaskTimers().get(after.id);
  if (!t) return;
  const now = Date.now();
  const running = t.state.endsAt !== null && (before.status === after.status || !after.status);
  // Past its end, a longer type counts from when it ran out.
  const left = t.state.endsAt === null ? t.state.pausedMs : t.state.endsAt - now;
  const next = adjust({ totalMs: t.state.totalMs, pausedMs: left });
  // Handed over with nothing left: no need to keep flashing "Time's up".
  if (!running && t.state.endsAt !== null && !next.pausedMs) return stopTask(after.id);
  writeClientData("timer", t.client, {
    ...t.state,
    label: t.client ? t.state.label : clientOf(after),
    totalMs: next.totalMs,
    endsAt: running ? (delta ? now + next.pausedMs : t.state.endsAt) : null,
    pausedMs: running ? 0 : next.pausedMs,
    alerted: t.state.alerted && !next.pausedMs,
    task: { id: after.id, label: taskLabel(after) },
  });
}
