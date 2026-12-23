// Saves to the database after the app is closed.
//
// Everything is saved in the browser first (IndexedDB), and the open page sends it to the
// database (notes/lib/sync.ts). When the page closes with changes the database doesn't have
// yet, it asks the browser for a background sync ("toolbox-save"); the browser runs this
// worker even though no page is open, and runs it again later if it fails (offline, say).
// It sends the same thing the page would: records whose version the database doesn't have
// (the `synced` table), and deletes (`tombstones`). The error log lives in localStorage,
// which a worker can't read; it goes out the next time the app is opened.

const DB_NAME = "toolbox-notes";
const TABLES = ["notes", "folders", "templates", "links", "client_state", "tracker"];
const CHUNK = 40;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("sync", (event) => {
  if (event.tag === "toolbox-save") event.waitUntil(saveInBackground());
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const req = (r) => new Promise((resolve, reject) => ((r.onsuccess = () => resolve(r.result)), (r.onerror = () => reject(r.error))));

function openDb() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB_NAME);
    // The app hasn't made its database in this browser: nothing to send (and don't create it).
    r.onupgradeneeded = () => r.transaction.abort();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function post(body) {
  const res = await fetch("/api/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (res.status === 401) throw Object.assign(new Error("signed out"), { final: true });
  if (!res.ok) throw new Error(`The database answered ${res.status}.`);
}

async function saveInBackground() {
  // Let the closing page's last writes land first.
  await sleep(2000);
  // An open page of the app sends its own changes (and would send these again).
  const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  if (open.length) return;

  let db;
  try {
    db = await openDb();
  } catch {
    return;
  }
  try {
    const tables = TABLES.filter((t) => db.objectStoreNames.contains(t));
    const tx = db.transaction([...tables, "synced", "tombstones"], "readonly");
    const marks = new Map((await req(tx.objectStore("synced").getAll())).map((m) => [m.key, m.rev]));
    const tombstones = await req(tx.objectStore("tombstones").getAll());
    const puts = [];
    for (const table of tables) {
      for (const record of await req(tx.objectStore(table).getAll())) {
        const key = `${table}:${record.id}`;
        const updatedAt = record.updatedAt ?? 0;
        if (marks.get(key) !== updatedAt) puts.push({ table, key, record: { ...record, updatedAt } });
      }
    }
    if (!puts.length && !tombstones.length) return;

    if (tombstones.length) {
      await post({ deletes: tombstones.map((t) => ({ table: t.table, id: t.id, at: t.at })) });
      const w = db.transaction("tombstones", "readwrite");
      for (const t of tombstones) w.objectStore("tombstones").delete(t.key);
      await new Promise((r) => (w.oncomplete = w.onerror = r));
    }
    for (let i = 0; i < puts.length; i += CHUNK) {
      const batch = puts.slice(i, i + CHUNK);
      const body = { puts: {} };
      for (const c of batch) (body.puts[c.table] ??= []).push(c.record);
      await post(body);
      // Marked saved at the version that was sent, as the page does.
      const w = db.transaction("synced", "readwrite");
      for (const c of batch) w.objectStore("synced").put({ key: c.key, rev: c.record.updatedAt });
      await new Promise((r) => (w.oncomplete = w.onerror = r));
    }
  } catch (err) {
    // Signed out: retrying won't help; it's sent when the app is next opened after logging in.
    if (err && err.final) return;
    throw err; // the browser tries again later
  } finally {
    db.close();
  }
}
