// Copies each client's palette and timer between localStorage (where the tools read and write
// them, see lib/active-client) and the client_state table, which sync.ts sends to the database
// like the notes. Whichever copy was written last wins, per client and per kind, so a palette
// changed on one computer and a timer started on another both survive.

import {
  ACTIVE_LOCAL_EVENT,
  CLIENT_DATA_EVENT,
  CLIENT_DATA_KINDS,
  activeClientAt,
  applyActiveClient,
  applyClientData,
  dataKey,
  forgetClient,
  getActiveClient,
  listClientData,
  localWriteTime,
  type ClientDataChange,
  type ClientDataKind,
} from "@/lib/active-client";
import { db, deleteRecords, onRecordsChanged, type ClientState } from "./db";

/** The record id for "no client open". (Note ids are UUIDs, so this can't clash.) */
const GENERAL = "_general";
const recordId = (kind: ClientDataKind, client: string | null) => `${client ?? GENERAL}:${kind}`;

/** Which client is open: one record for everyone. */
const ACTIVE_ID = "_app:active";
const activeOf = (r: ClientState) => {
  const v = r.value as { client?: unknown } | null;
  return typeof v?.client === "string" && v.client ? v.client : null;
};

/** Stores the open client in the table (which sync.ts then sends to the database). */
async function saveActive() {
  const updatedAt = Math.max(Date.now(), activeClientAt());
  await db.client_state.put({ id: ACTIVE_ID, client: "", kind: "active", value: { client: getActiveClient() }, updatedAt });
}

function parseRecord(r: Pick<ClientState, "client" | "kind">): { kind: ClientDataKind; client: string | null } | null {
  if (!CLIENT_DATA_KINDS.includes(r.kind as ClientDataKind)) return null;
  return { kind: r.kind as ClientDataKind, client: r.client || null };
}
function parseId(id: string) {
  const at = id.lastIndexOf(":");
  const client = id.slice(0, at);
  return parseRecord({ client: client === GENERAL ? "" : client, kind: id.slice(at + 1) as ClientDataKind });
}

/** Stores this browser's copy in the table (which sync.ts then sends to the database). */
async function save(kind: ClientDataKind, client: string | null) {
  let value: unknown = null;
  try {
    value = JSON.parse(localStorage.getItem(dataKey(kind, client)) ?? "null");
  } catch {
    // unreadable: saved as removed
  }
  // Never older than the local write, so the two copies agree on which is newer.
  const updatedAt = Math.max(Date.now(), localWriteTime(dataKey(kind, client)));
  await db.client_state.put({ id: recordId(kind, client), client: client ?? "", kind, value, updatedAt });
}

// Edits are stored shortly after they're made (a palette changes a lot while it's worked on).
const waiting = new Map<string, { kind: ClientDataKind; client: string | null; timer: ReturnType<typeof setTimeout> }>();
function saveSoon(kind: ClientDataKind, client: string | null) {
  const id = recordId(kind, client);
  clearTimeout(waiting.get(id)?.timer);
  const timer = setTimeout(() => {
    waiting.delete(id);
    void save(kind, client).catch(() => {});
  }, 800);
  waiting.set(id, { kind, client, timer });
}
function saveWaitingNow() {
  for (const [id, w] of waiting) {
    clearTimeout(w.timer);
    waiting.delete(id);
    void save(w.kind, w.client).catch(() => {});
  }
}

/** On start: sends what's newer here, takes what's newer in the table (from the database). */
async function reconcile() {
  const records = new Map((await db.client_state.toArray()).map((r) => [r.id, r]));
  // Which client is open: the newer of this browser's choice and the database's.
  const remote = records.get(ACTIVE_ID);
  records.delete(ACTIVE_ID);
  const chosenAt = activeClientAt();
  if (!remote) {
    if (getActiveClient()) await saveActive();
  } else if (remote.updatedAt > chosenAt) applyActiveClient(activeOf(remote), remote.updatedAt);
  else if (chosenAt > remote.updatedAt) await saveActive();
  for (const { kind, client } of listClientData()) {
    const id = recordId(kind, client);
    const record = records.get(id);
    records.delete(id);
    const localAt = localWriteTime(dataKey(kind, client));
    // Saved here before it reached the table (or before this existed): send it.
    if (!record || localAt > record.updatedAt) await save(kind, client);
    else if (record.updatedAt > localAt) applyClientData(kind, client, record.value, record.updatedAt);
  }
  // Clients this browser has nothing for yet (a new computer).
  for (const record of records.values()) {
    const parsed = parseRecord(record);
    if (parsed && record.value !== null) applyClientData(parsed.kind, parsed.client, record.value, record.updatedAt);
  }
}

let started = false;
/** Starts copying (once per page load); called with the database sync. */
export function startClientSync() {
  if (started || typeof window === "undefined") return;
  started = true;

  window.addEventListener(CLIENT_DATA_EVENT, (e) => {
    const c = (e as CustomEvent<ClientDataChange>).detail;
    if (c.local) saveSoon(c.kind, c.client);
  });
  window.addEventListener(ACTIVE_LOCAL_EVENT, () => void saveActive().catch(() => {}));
  window.addEventListener("pagehide", saveWaitingNow);

  onRecordsChanged((c) => {
    // Another tab of this browser updates its own localStorage, which this tab shares.
    if (c.remote) return;
    if (c.table === "client_state") {
      for (const [, r] of c.puts) {
        const record = r as ClientState | null;
        if (record?.id === ACTIVE_ID) {
          if (record.updatedAt > activeClientAt()) applyActiveClient(activeOf(record), record.updatedAt);
          continue;
        }
        const parsed = record && parseRecord(record);
        if (!record || !parsed) continue;
        // Newer than this browser's copy: it came from the database (another computer). Its own
        // saves land here too, but never newer than what's been typed since.
        if (record.updatedAt > localWriteTime(dataKey(parsed.kind, parsed.client))) {
          applyClientData(parsed.kind, parsed.client, record.value, record.updatedAt);
        }
      }
      for (const id of c.deletes) {
        const parsed = parseId(id);
        if (parsed?.client) forgetClient(parsed.client);
      }
    }
    // A deleted note takes its palette and timer with it, here and in the database.
    if (c.table === "notes" && c.deletes.size) {
      const ids = [...c.deletes];
      ids.forEach(forgetClient);
      void db.client_state
        .where("client")
        .anyOf(ids)
        .primaryKeys()
        .then((keys) => (keys.length ? deleteRecords("client_state", keys.map(String)) : undefined))
        .catch(() => {});
    }
  });

  void reconcile().catch(() => {});
}
