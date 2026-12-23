"use client";

import { useEffect, useState } from "react";
import { logError } from "@/lib/error-log";
import { remainingOf } from "@/lib/timer-state";
import type { TrackerEntry } from "../notes/lib/db";
import { captionClass } from "./fields";
import type { Lookup } from "./lib/lookup";
import { num, rateOf } from "./lib/model";
import { pauseTask, startTask, type TaskTimer } from "./lib/task-timer";

function leftText(ms: number) {
  const min = Math.ceil(ms / 60_000);
  return `${min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`} left`;
}

/** Starts, pauses or resumes a job's timer. Nothing for a job that's done. */
export default function TimerButton({ entry, timer, lookup, label }: { entry: TrackerEntry; timer: TaskTimer | undefined; lookup: Lookup; label: string }) {
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const running = !!timer && timer.state.endsAt !== null;
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  if (entry.status === "done") return null;
  const rate = rateOf(entry);
  const left = timer ? Math.min(remainingOf(timer.state, now), timer.state.totalMs) : (entry.timer?.pausedMs ?? null);
  const over = left === 0;
  const counting = running && !over;
  const word = counting ? "Pause" : over ? "Start again" : left !== null ? "Resume" : "Start";

  async function click() {
    if (counting) return pauseTask(entry.id);
    setBusy(true);
    try {
      await startTask(entry.id, lookup);
    } catch (err) {
      logError("Tracker", "Couldn't start the timer", String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="flex flex-col items-center">
      <button
        type="button"
        onClick={click}
        disabled={busy || !lookup.ready || (!rate && !counting)}
        aria-label={`${word} ${label}`}
        title={!rate ? `Pick a ${entry.kind === "wd" ? "plan" : "type"} first: it sets the time` : counting ? "Pause the timer" : `${word}: ${num(rate.hours)} hours for ${rate.label}`}
        className={`ui-round ${counting ? "ui-round-on" : ""}`}
      >
        <svg viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
          {counting ? <path d="M9 6.5v11M15 6.5v11" strokeWidth={3} /> : <path d="M8.5 6v12l10-6z" fill="currentColor" strokeWidth={1.75} />}
        </svg>
      </button>
      {left !== null && <span className={`${captionClass} ${over ? "font-semibold text-[var(--danger)]!" : counting ? "text-[var(--accent)]!" : ""}`}>{over ? "Time's up" : leftText(left)}</span>}
    </span>
  );
}
