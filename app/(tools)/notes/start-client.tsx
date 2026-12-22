"use client";

import { setActiveClient, useActiveClient } from "@/lib/active-client";

/**
 * Starts work on a note's client: their palette and timer become the ones showing, and the
 * client you were on has their timer paused. Opening a note doesn't do this on its own, so
 * looking at another client's note changes nothing. On the client you're on, it says so.
 */
export default function StartClient({ noteId, compact = false }: { noteId: string; compact?: boolean }) {
  const working = useActiveClient() === noteId;
  const size = compact ? "px-1.5 py-0.5 text-[11px]" : "px-2 py-0.5 text-xs";
  if (working) {
    return (
      <span
        title="You're working on this client: their palette and timer are the ones showing"
        className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--accent)]/50 bg-[var(--tint)] font-bold text-[var(--accent)] ${size}`}
      >
        <span aria-hidden>●</span> Working on this
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation(); // on a card: don't open the note
        setActiveClient(noteId);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      title="Start on this client: their palette and timer show, and the current client's timer pauses"
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--raised)] font-bold text-[var(--ink)] hover:bg-[var(--tint)] ${size}`}
    >
      <span aria-hidden>▶</span> Start on this client
    </button>
  );
}
