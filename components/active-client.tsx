"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import ClientTimer from "@/components/client-timer";
import { dataKey, subscribeClientData, useActiveClient } from "@/lib/active-client";
import { savedRootColorNames } from "@/app/(tools)/color-palette/lib/saved-root";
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
 * one started on purpose (Start on this client, on a note) or picked here; its palette and timer are saved under it (see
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
  // Which list is open above the bar: clients, or the client's colors.
  const [panel, setPanel] = useState<"clients" | "colors" | null>(null);
  const open = panel !== null;
  const setOpen = (o: boolean) => setPanel(o ? "clients" : null);
  const noteShowing = !!client && win.id === client && win.path === pathname && !win.minimized;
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
    if (win.id === client && win.path === pathname) setMinimized(noteShowing);
    // The note window lives on the tool pages; from the dashboard it opens in Notes.
    else if (pathname === "/") {
      openNote(client, "/notes");
      router.push("/notes");
    } else openNote(client);
  };

  return (
    // Above the note window (z-40), so the list can be opened while a note is open.
    <div ref={box} className="fixed bottom-[4.25rem] right-4 z-50 flex flex-col items-end gap-2">
      {panel === "clients" ? (
        <ClientMenu client={client} onPick={(id) => (switchClient(id), setOpen(false))} onOpenNote={showNote} />
      ) : panel === "colors" ? (
        <PaletteColors client={client} name={name} />
      ) : (
        <GlobalSyncBadge />
      )}
      <div className="flex max-w-[min(20rem,calc(100vw-2rem))] items-stretch border-[3px] border-[var(--ink)] bg-[var(--panel)] text-[var(--ink)] shadow-[4px_4px_0_var(--ink)]">
        <button
          type="button"
          onClick={() => setPanel((p) => (p === "clients" ? null : "clients"))}
          aria-expanded={panel === "clients"}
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
        <button
          type="button"
          onClick={() => setPanel((p) => (p === "colors" ? null : "colors"))}
          aria-expanded={panel === "colors"}
          title="Copy a color from this client's :root"
          aria-label="Root colors"
          className={`${barButton} ${panel === "colors" ? "bg-[var(--yellow)]" : ""}`}
        >
          {paletteIcon}
        </button>
        {client && (
          <button
            type="button"
            onClick={showNote}
            title={noteShowing ? "Hide their note" : "Open their note"}
            aria-label={noteShowing ? "Hide their note" : "Open their note"}
            className={`${barButton} ${noteShowing ? "bg-[var(--yellow)]" : ""}`}
          >
            {noteIcon}
          </button>
        )}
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

const barButton = "flex items-center border-l-2 border-[var(--ink)] px-2 hover:bg-[var(--yellow)]";

const noteIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-4 w-4 shrink-0" aria-hidden>
    <path d="M13.4 2H4v20h16v-9.4" />
    <path d="M21.4 5.6a2 2 0 0 0-2.8-2.8L13 8.4V11h2.6Z" />
  </svg>
);

const paletteIcon = (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-4 w-4 shrink-0" aria-hidden>
    <path d="M12 2a10 10 0 0 0 0 20c1.4 0 2-1 2-2 0-1.5-1.5-2-1.5-3.5S14 14 16 14h2a4 4 0 0 0 4-4c0-4.4-4.5-8-10-8Z" />
    <circle cx="7.5" cy="10.5" r="1.2" fill="currentColor" />
    <circle cx="11" cy="6.5" r="1.2" fill="currentColor" />
    <circle cx="16" cy="7.5" r="1.2" fill="currentColor" />
  </svg>
);

/** The colors in the client's :root, each once, labelled with the variables that use it: click one to copy its hex. */
function PaletteColors({ client, name }: { client: string | null; name: string | null }) {
  const raw = useSyncExternalStore(
    subscribeClientData,
    () => {
      try {
        return localStorage.getItem(dataKey("palette", client));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const colors = useMemo(() => savedRootColorNames(raw), [raw]);
  const all = colors.map((c) => c.hex).join(" ");
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1200);
    return () => clearTimeout(t);
  }, [copied]);
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => setCopied(text), () => setCopied("failed"));

  return (
    <div role="dialog" aria-label="Root colors" className="manga-menu flex w-[min(22rem,calc(100vw-2rem))] flex-col">
      <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--ink)] px-3 py-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="manga-label shrink-0">:root</span>
          <span className="truncate text-xs font-bold text-[var(--ink-soft)]">{name ?? "No client"}</span>
        </span>
        {colors.length > 1 && (
          <button type="button" onClick={() => copy(all)} className="shrink-0 text-xs font-bold underline hover:text-[var(--red-strong)]">
            {copied === all ? "Copied all!" : "Copy all"}
          </button>
        )}
      </div>
      {colors.length ? (
        <ul className="flex max-h-[min(26rem,calc(100vh-12rem))] flex-col gap-1.5 overflow-y-auto p-2">
          {colors.map(({ hex, names }) => (
            <li key={hex}>
              <button
                type="button"
                onClick={() => copy(hex)}
                title={`Copy ${hex}`}
                className="flex w-full items-center gap-2 border-2 border-[var(--ink)] px-2 py-1 text-left hover:bg-[var(--yellow)]"
              >
                <span aria-hidden className="h-6 w-6 shrink-0 border-2 border-[var(--ink)]" style={{ background: hex }} />
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-sm font-bold">{copied === hex ? "Copied!" : hex}</span>
                  <span className="block text-xs text-[var(--ink-soft)]">{names.join(", ")}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-3 py-2 text-sm text-[var(--ink-soft)]">No colors yet: add some in the Color Palette tool.</p>
      )}
      {copied === "failed" && <p className="px-3 pb-2 text-xs font-bold text-[var(--red-strong)]">Couldn’t copy.</p>}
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
              {!client && <span className="manga-sticker">Working on</span>}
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
                {current && <span className="manga-sticker">Working on</span>}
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
