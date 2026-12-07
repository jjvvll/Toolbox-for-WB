"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import ClientTimer from "@/components/client-timer";
import { dataKey, useActiveClient } from "@/lib/active-client";
import { useNoteIndex, useNoteSummary } from "@/app/(tools)/notes/lib/note-index";
import { openNote, setMinimized, switchClient, useNoteWindow } from "@/app/(tools)/notes/lib/note-window";
import { displayTitle, noteMatcher, relativeTime } from "@/app/(tools)/notes/lib/search";
import { GlobalSyncBadge } from "@/app/(tools)/notes/sync-status";

/** The most clients listed at once; searching finds the rest. */
const SHOWN = 60;

/** A client's saved timer, in short ("12:30 paused", "running", "time's up"), or "". */
function timerNote(client: string | null) {
  try {
    const s = JSON.parse(localStorage.getItem(dataKey("timer", client)) ?? "null");
    if (!s || typeof s !== "object") return "";
    const left = s.endsAt === null ? s.pausedMs : s.endsAt - Date.now();
    if (left <= 0) return "time's up";
    if (s.endsAt !== null) return "timer running";
    const min = Math.ceil(left / 60000);
    return `${min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`} left, paused`;
  } catch {
    return "";
  }
}

/**
 * The open client: their timer (bottom-left) and a switcher (bottom-right). The client is the
 * note opened last, or the one picked here; its palette and timer are saved under it (see
 * lib/active-client). The note window always shows the open client's note.
 */
export default function ActiveClient() {
  const pathname = usePathname();
  const client = useActiveClient();
  // Undefined while the note list loads; null for a note that's gone.
  const summary = useNoteSummary(client);
  const name = client && summary ? displayTitle(summary) : null;

  if (pathname === "/login") return null;
  return (
    <>
      {/* Keyed by client, so a switch starts the timer's form and alarm over for that client. */}
      <ClientTimer key={client ?? ""} client={name} />
      <ClientSwitcher client={client && summary !== null ? client : null} name={name} />
    </>
  );
}

function ClientSwitcher({ client, name }: { client: string | null; name: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const win = useNoteWindow();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  // Closes on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const showNote = () => {
    if (!client) return;
    setOpen(false);
    if (win.id === client && win.path === pathname) setMinimized(false);
    // The note window lives on the tool pages; from the dashboard it opens in Notes.
    else if (pathname === "/") {
      openNote(client, "/notes");
      router.push("/notes");
    } else openNote(client);
  };

  return (
    // Above the note window (z-40), so the list can be opened while a note is open.
    <div ref={box} className="fixed bottom-[4.25rem] right-4 z-50 flex flex-col items-end gap-2">
      {open ? <ClientMenu client={client} onPick={(id) => (switchClient(id), setOpen(false))} onOpenNote={showNote} /> : <GlobalSyncBadge />}
      <div className="flex max-w-[min(20rem,calc(100vw-2rem))] items-stretch border-[3px] border-[var(--ink)] bg-[var(--panel)] text-[var(--ink)] shadow-[4px_4px_0_var(--ink)]">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-haspopup="dialog"
          title="The client you're working on: their palette and timer are the ones showing. Click to switch."
          className="flex min-w-0 items-center gap-2 px-3 py-1.5 text-left hover:bg-[var(--yellow)]"
        >
          <span className="manga-label shrink-0">Client</span>
          {name ? (
            <span className="truncate font-[family-name:var(--font-display)] text-sm">{name}</span>
          ) : (
            <span className="truncate text-sm font-bold text-[var(--ink-soft)]">No client</span>
          )}
          <span aria-hidden className="shrink-0 text-xs">
            ▴
          </span>
        </button>
        {client && (
          <button
            type="button"
            onClick={() => (switchClient(null), setOpen(false))}
            title="Close this client: pauses their timer and closes their note"
            aria-label="Close this client"
            className="border-l-2 border-[var(--ink)] px-2 text-base font-bold leading-none hover:bg-[var(--yellow)]"
          >
            ×
          </button>
        )}
      </div>
    </div>
  );
}

/** Pick a client: every note, newest first, with a search. */
function ClientMenu({ client, onPick, onOpenNote }: { client: string | null; onPick: (id: string | null) => void; onOpenNote: () => void }) {
  const notes = useNoteIndex();
  const [query, setQuery] = useState("");
  const matches = useMemo(() => {
    const match = noteMatcher(query);
    return (notes ?? []).filter((n) => !match || match(n));
  }, [notes, query]);
  const shown = matches.slice(0, SHOWN);

  const row = "flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--yellow)]";
  return (
    <div role="dialog" aria-label="Switch client" className="manga-menu flex max-h-[min(30rem,calc(100vh-9rem))] w-[min(22rem,calc(100vw-2rem))] flex-col">
      <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--ink)] px-3 py-2">
        <span className="manga-label">Switch client</span>
        {client && (
          <button type="button" onClick={onOpenNote} className="text-xs font-bold underline hover:text-[var(--red-strong)]">
            Open their note
          </button>
        )}
      </div>
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search clients…"
        aria-label="Search clients"
        className="mx-3 my-2 border-2 border-[var(--ink)] bg-[var(--panel)] px-2 py-1 text-sm outline-none focus:bg-[var(--yellow)]/30"
      />
      <ul className="min-h-0 flex-1 overflow-y-auto border-t-2 border-dashed border-[var(--ink)]/30">
        {!query && (
          <li>
            <button type="button" onClick={() => onPick(null)} aria-current={!client} className={`${row} ${!client ? "bg-[var(--yellow)]/50" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">No client</span>
                <span className="block text-xs text-[var(--ink-soft)]">General palette and timer{timerNote(null) && ` · ${timerNote(null)}`}</span>
              </span>
              {!client && <span className="manga-sticker">Open</span>}
            </button>
          </li>
        )}
        {notes === undefined && <li className="px-3 py-2 text-sm text-[var(--ink-soft)]">Loading…</li>}
        {shown.map((n) => {
          const current = n.id === client;
          const timer = timerNote(n.id);
          return (
            <li key={n.id}>
              <button type="button" onClick={() => onPick(n.id)} aria-current={current} className={`${row} ${current ? "bg-[var(--yellow)]/50" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-[family-name:var(--font-display)]">{displayTitle(n)}</span>
                  <span className="block truncate text-xs text-[var(--ink-soft)]">
                    edited {relativeTime(n.updatedAt)}
                    {timer && ` · ${timer}`}
                  </span>
                </span>
                {current && <span className="manga-sticker">Open</span>}
              </button>
            </li>
          );
        })}
        {notes && !matches.length && <li className="px-3 py-2 text-sm text-[var(--ink-soft)]">No client matches “{query}”.</li>}
        {matches.length > SHOWN && <li className="px-3 py-2 text-xs text-[var(--ink-soft)]">{matches.length - SHOWN} more: search to find them.</li>}
      </ul>
    </div>
  );
}
