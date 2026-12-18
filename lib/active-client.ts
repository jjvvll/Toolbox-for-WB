// The client being worked on (each client has one note). It changes only on purpose: Start on
// this client (on a note), the client switcher, or the browser extension. Opening a note doesn't change it.
//
// Which client is open is the same everywhere (every computer, tab and the extension): it's saved
// in the database as the client_state record "_app:active" (see notes/lib/client-sync.ts). It's
// read from localStorage here, so the tools can read it synchronously; the newer of this copy and
// the database's wins.
// The color palette and the client timer are saved per client, under keys that end in the
// note's id, so switching notes brings back that client's colors and time.
//
// Each client's palette and timer are saved to the database too, so they follow you to other
// computers: they're written to localStorage first (read synchronously by the tools), and
// notes/lib/client-sync.ts copies them to and from the database.

import { useSyncExternalStore } from "react";
import { CLIENT_DATA_BASES, CLIENT_DATA_KINDS, clientKey, dataKey, getActiveClient, type ClientDataKind } from "./client-keys";

export { CLIENT_DATA_BASES, CLIENT_DATA_KINDS, clientKey, dataKey, getActiveClient };
export type { ClientDataKind };

const KEY = "client:active";

/** When the open client was last chosen (ms), so this copy and the database's can tell which is newer. */
const KEY_AT = "client:active:at";
/** Fired in this tab when the client was chosen here (not brought in from the database): the sync saves it. */
export const ACTIVE_LOCAL_EVENT = "client:active-local";
/** Fired in this tab when the client changes, however (other tabs get a "storage" event). */
export const CLIENT_EVENT = "client:active-change";

// ---------- each client's saved data ----------

/** Fired in this tab when a client's palette or timer changes. `local`: changed here (not brought in from the database). */
export const CLIENT_DATA_EVENT = "client-data-change";
export type ClientDataChange = { kind: ClientDataKind; client: string | null; local: boolean };

// When each key was last written here, so the database copy and this one can tell which is newer.
const AT_KEY = "client-data:at";
function readAt(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(AT_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}
function setAt(key: string, at: number | null) {
  const all = readAt();
  if (at === null) delete all[key];
  else all[key] = at;
  try {
    localStorage.setItem(AT_KEY, JSON.stringify(all));
  } catch {
    // storage blocked
  }
}
/** When this browser's copy was last written (0: never, or before this was tracked). */
export const localWriteTime = (key: string) => readAt()[key] ?? 0;

function store(key: string, raw: string | null) {
  try {
    if (raw === null) localStorage.removeItem(key);
    else localStorage.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}
function current(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
const emit = (detail: ClientDataChange) => window.dispatchEvent(new CustomEvent<ClientDataChange>(CLIENT_DATA_EVENT, { detail }));

/** Saves a client's palette or timer here (null removes it); it's then copied to the database. */
export function writeClientData(kind: ClientDataKind, client: string | null, value: unknown) {
  const key = dataKey(kind, client);
  const raw = value === null || value === undefined ? null : JSON.stringify(value);
  if (raw === current(key)) return; // unchanged: nothing to send
  if (!store(key, raw)) return;
  setAt(key, Date.now());
  emit({ kind, client, local: true });
}

/** Puts a newer copy from the database (or another computer) in place here. */
export function applyClientData(kind: ClientDataKind, client: string | null, value: unknown, at: number) {
  const key = dataKey(kind, client);
  const raw = value === null || value === undefined ? null : JSON.stringify(value);
  const changed = raw !== current(key);
  if (changed && !store(key, raw)) return;
  setAt(key, at);
  if (changed) emit({ kind, client, local: false });
}

/** Every palette and timer saved in this browser, by client (null: no client). */
export function listClientData(): { kind: ClientDataKind; client: string | null }[] {
  const out: { kind: ClientDataKind; client: string | null }[] = [];
  let keys: string[] = [];
  try {
    keys = Object.keys(localStorage);
  } catch {
    return out;
  }
  for (const kind of CLIENT_DATA_KINDS) {
    const base = CLIENT_DATA_BASES[kind];
    for (const key of keys) {
      if (key === base) out.push({ kind, client: null });
      else if (key.startsWith(`${base}:client:`)) out.push({ kind, client: key.slice(base.length + 8) });
    }
  }
  return out;
}

/** Removes a deleted note's palette and timer from this browser, and stops it being the open client. */
export function forgetClient(id: string) {
  for (const kind of CLIENT_DATA_KINDS) {
    const key = dataKey(kind, id);
    if (current(key) !== null && store(key, null)) emit({ kind, client: id, local: false });
    setAt(key, null);
  }
  if (getActiveClient() === id) {
    store(KEY, null);
    store(KEY_AT, String(Date.now()));
    window.dispatchEvent(new Event(CLIENT_EVENT));
    window.dispatchEvent(new Event(ACTIVE_LOCAL_EVENT));
  }
}

/** Pauses a running timer saved for a client (the format is ClientTimer's). */
function pauseTimer(client: string | null) {
  try {
    const s = JSON.parse(current(dataKey("timer", client)) ?? "null");
    if (!s || typeof s.endsAt !== "number") return;
    writeClientData("timer", client, { ...s, endsAt: null, pausedMs: Math.max(0, s.endsAt - Date.now()) });
  } catch {
    // unreadable: leave it
  }
}

// ---------- switching client ----------

/**
 * Switches to another client (null: no client). The one being left has its timer paused, so
 * its time stops while another client is worked on; Resume picks it up again.
 */
export function setActiveClient(id: string | null) {
  const was = getActiveClient();
  if (was === id) return;
  pauseTimer(was);
  if (!store(KEY, id)) return; // storage blocked: nothing per client can be saved anyway
  store(KEY_AT, String(Date.now()));
  window.dispatchEvent(new Event(CLIENT_EVENT));
  window.dispatchEvent(new Event(ACTIVE_LOCAL_EVENT));
}

/** When the open client was last chosen (0: never, or before this was tracked). */
export function activeClientAt(): number {
  try {
    return Number(localStorage.getItem(KEY_AT)) || 0;
  } catch {
    return 0;
  }
}

/**
 * Takes the database's choice of client (chosen on another computer or in the extension). Unlike
 * setActiveClient it doesn't pause the old client's timer: whoever chose paused it, and that
 * reached the database too.
 */
export function applyActiveClient(id: string | null, at: number) {
  const same = getActiveClient() === id;
  if (!same && !store(KEY, id)) return;
  store(KEY_AT, String(at));
  if (!same) window.dispatchEvent(new Event(CLIENT_EVENT));
}

/** Calls `fn` when the client changes, in this tab or another. */
export function subscribeActiveClient(fn: () => void) {
  window.addEventListener(CLIENT_EVENT, fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener(CLIENT_EVENT, fn);
    window.removeEventListener("storage", fn);
  };
}

/** Calls `fn` when the open client's data may have changed: another client, another tab, or the database. */
export function subscribeClientData(fn: () => void) {
  window.addEventListener(CLIENT_DATA_EVENT, fn);
  const stop = subscribeActiveClient(fn);
  return () => {
    window.removeEventListener(CLIENT_DATA_EVENT, fn);
    stop();
  };
}

export const useActiveClient = () => useSyncExternalStore(subscribeActiveClient, getActiveClient, () => null);
