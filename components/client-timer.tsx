"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dataKey, getActiveClient, subscribeClientData, writeClientData } from "@/lib/active-client";

/*
 * A countdown for client work that stays pinned to the bottom-left of every page.
 * It stores the moment it ends (not the time left), so it keeps counting through page
 * changes, reloads and other tabs, and every open tab shows the same time.
 *
 * Each client (note) has its own timer: the one shown is the open client's. Opening another
 * note pauses the timer being left (see setActiveClient), and coming back shows it paused.
 */


type TimerState = {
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
};

// The parsed state is cached by its raw string, so useSyncExternalStore sees a stable value.
let cachedKey: string | null = null;
let cachedRaw: string | null = null;
let cachedState: TimerState | null = null;
function readState(): TimerState | null {
  const key = dataKey("timer");
  const raw = localStorage.getItem(key);
  if (raw !== cachedRaw || key !== cachedKey) {
    cachedKey = key;
    cachedRaw = raw;
    try {
      cachedState = raw ? (JSON.parse(raw) as TimerState) : null;
    } catch {
      cachedState = null;
    }
  }
  return cachedState;
}
/** Saves the open client's timer here, and from there to the database (other computers). */
const writeState = (next: TimerState | null) => writeClientData("timer", getActiveClient(), next);
// Another client, another tab, or a newer timer from the database (another computer).
const subscribe = subscribeClientData;

const remainingOf = (s: TimerState, now: number) =>
  s.endsAt === null ? s.pausedMs : Math.max(0, s.endsAt - now);

function format(ms: number) {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/** Three short beeps, made in the browser (no sound file needed). */
function beep() {
  try {
    const ctx = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.25, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.3);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch {
    // No audio available; the flashing timer still shows it's done.
  }
}

const PRESETS: { label: string; minutes: number }[] = [
  { label: "15m", minutes: 15 },
  { label: "30m", minutes: 30 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
  { label: "3h", minutes: 180 },
  { label: "5h", minutes: 300 },
  { label: "8h", minutes: 480 },
];

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-4 w-4 shrink-0" aria-hidden>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2M9 2h6" />
    </svg>
  );
}

const smallButton =
  "border-2 border-[var(--ink)] bg-[var(--panel)] px-2.5 py-1 text-xs font-bold text-[var(--ink)] hover:bg-[var(--yellow)] active:translate-x-[1px] active:translate-y-[1px]";
const numberInput =
  "w-16 border-2 border-[var(--ink)] bg-[var(--panel)] px-2 py-1 text-center font-[family-name:var(--font-display)] text-lg outline-none focus:bg-[var(--yellow)]/30";

/** `client`: the open client's name, which the timer is for (null: no client open). */
export default function ClientTimer({ client }: { client: string | null }) {
  const pathname = usePathname();
  const state = useSyncExternalStore(subscribe, readState, () => null);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState(false);

  // Form for a new timer.
  const [hours, setHours] = useState("1");
  const [minutes, setMinutes] = useState("0");

  const running = state !== null && state.endsAt !== null;
  const left = state ? remainingOf(state, now) : 0;
  const done = state !== null && left === 0;

  // Tick while running (four times a second so the seconds never skip).
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  // Alarm once when it reaches zero. Marking it first stops other open tabs beeping too.
  const alarmed = useRef(false);
  useEffect(() => {
    if (!state || !done || state.alerted || alarmed.current) return;
    alarmed.current = true;
    writeState({ ...state, alerted: true });
    beep();
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Time's up", { body: state.label ? `${state.label}: time's up` : "Your client timer has finished." });
    }
  }, [state, done]);

  if (pathname === "/login") return null;

  const start = (totalMinutes: number) => {
    if (totalMinutes <= 0) return;
    const totalMs = totalMinutes * 60_000;
    alarmed.current = false;
    setNow(Date.now());
    writeState({ label: client ?? "", totalMs, endsAt: Date.now() + totalMs, pausedMs: 0, alerted: false });
    setOpen(false);
    // Ask once, so the alarm can also show when this tab is in the background.
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
  };
  const startFromForm = () => start((Number(hours) || 0) * 60 + (Number(minutes) || 0));

  const pause = () => state && writeState({ ...state, endsAt: null, pausedMs: remainingOf(state, Date.now()) });
  const resume = () => {
    if (!state) return;
    setNow(Date.now());
    writeState({ ...state, endsAt: Date.now() + state.pausedMs });
  };
  const addTime = (mins: number) => {
    if (!state) return;
    const add = mins * 60_000;
    alarmed.current = false;
    setNow(Date.now());
    if (state.endsAt === null) writeState({ ...state, pausedMs: state.pausedMs + add, totalMs: state.totalMs + add, alerted: false });
    // If it already ran out, the extra time counts from now.
    else writeState({ ...state, endsAt: Math.max(state.endsAt, Date.now()) + add, totalMs: state.totalMs + add, alerted: false });
  };
  const clear = () => {
    alarmed.current = false;
    writeState(null);
  };

  // Always says whose timer this is: the client's current name (they may have been renamed
  // since it started), or No client.
  const whose = client ? (
    <span className="max-w-36 truncate text-xs font-bold">{client}</span>
  ) : (
    <span className="text-xs font-bold text-[var(--ink-soft)]">No client</span>
  );
  const progress = state && state.totalMs ? Math.min(1, left / state.totalMs) : 0;

  return (
    <div className="fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] flex-col items-start gap-2">
      {open && (
        <div
          role="dialog"
          aria-label="Client timer"
          className="w-72 max-w-full border-[3px] border-[var(--ink)] bg-[var(--panel)] p-3 shadow-[4px_4px_0_var(--ink)]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-2">
              <span className="manga-label shrink-0">Timer</span>
              {client ? <span className="truncate font-[family-name:var(--font-display)] text-sm">{client}</span> : <span className="text-sm font-bold text-[var(--ink-soft)]">No client</span>}
            </span>
            <button type="button" onClick={() => setOpen(false)} className="px-1 text-lg font-bold leading-none" aria-label="Close">
              ×
            </button>
          </div>

          {state && (
            <div className="mb-3 flex flex-wrap gap-1.5 border-b-2 border-dashed border-[var(--ink)]/30 pb-3">
              {done ? null : running ? (
                <button type="button" className={smallButton} onClick={pause}>
                  Pause
                </button>
              ) : (
                <button type="button" className={smallButton} onClick={resume}>
                  Resume
                </button>
              )}
              <button type="button" className={smallButton} onClick={() => addTime(15)}>
                +15m
              </button>
              <button type="button" className={smallButton} onClick={() => addTime(60)}>
                +1h
              </button>
              <button type="button" className={`${smallButton} ml-auto`} onClick={clear}>
                Stop
              </button>
            </div>
          )}

          <p className="mb-3 text-xs text-[var(--ink-soft)]">
            {client ? "This client's own timer." : "The general timer, for when no client is open."} Switch client at the bottom right.
          </p>

          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              startFromForm();
            }}
          >
            <label className="text-xs font-bold">
              Hours
              <input type="number" min={0} max={99} value={hours} onChange={(e) => setHours(e.target.value)} className={`${numberInput} mt-1 block`} />
            </label>
            <label className="text-xs font-bold">
              Minutes
              <input type="number" min={0} max={59} value={minutes} onChange={(e) => setMinutes(e.target.value)} className={`${numberInput} mt-1 block`} />
            </label>
            <button type="submit" className="ml-auto bg-[var(--red-strong)] px-3 py-1.5 text-sm font-bold text-white hover:bg-[var(--red-deep)]">
              {state ? "Restart" : "Start"}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-1">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" className={smallButton} onClick={() => start(p.minutes)} title={`Start ${p.label}`}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title={state ? "Timer: click for pause, add time or stop" : "Set a countdown timer"}
        className={`relative flex items-center gap-2 overflow-hidden border-[3px] border-[var(--ink)] px-3 py-2 text-[var(--ink)] shadow-[4px_4px_0_var(--ink)] transition-[transform,box-shadow] duration-[120ms] hover:-translate-x-[2px] hover:-translate-y-[2px] hover:shadow-[6px_6px_0_var(--red)] ${
          done ? "animate-pulse bg-[var(--red-strong)] text-white" : "bg-[var(--panel)]"
        }`}
      >
        <ClockIcon />
        {state ? (
          <>
            <span className="font-[family-name:var(--font-display)] text-base tabular-nums" aria-live="off">
              {done ? "Time's up" : format(left)}
            </span>
            {whose}
            {!running && !done && <span className="manga-sticker">Paused</span>}
            {/* How much of the set time is left. */}
            {!done && (
              <span aria-hidden className="absolute bottom-0 left-0 h-[3px] bg-[var(--red)]" style={{ width: `${progress * 100}%` }} />
            )}
          </>
        ) : (
          <>
            <span className="font-[family-name:var(--font-display)] text-sm">Timer</span>
            {whose}
          </>
        )}
      </button>
    </div>
  );
}
