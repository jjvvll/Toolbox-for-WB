// The client timer as it's saved (one per client, see lib/active-client), shared by the timer
// itself and the tracker, which starts it for a task.

import { dataKey } from "./active-client";

export type TimerState = {
  /** Who the time is for (optional). */
  label: string;
  /** The length that was set, for the progress bar. */
  totalMs: number;
  /** When it runs out; null while paused. */
  endsAt: number | null;
  /** Time left while paused. */
  pausedMs: number;
  /** The alarm has gone off for this run. */
  alerted: boolean;
  /** The tracker job being timed, when it was started from there. */
  task?: { id: string; label: string };
};

export const remainingOf = (s: TimerState, now: number) => (s.endsAt === null ? s.pausedMs : Math.max(0, s.endsAt - now));

/** A client's saved timer, or null. */
export function readTimer(client: string | null): TimerState | null {
  try {
    const s = JSON.parse(localStorage.getItem(dataKey("timer", client)) ?? "null");
    return s && typeof s === "object" && typeof s.totalMs === "number" ? s : null;
  } catch {
    return null;
  }
}
