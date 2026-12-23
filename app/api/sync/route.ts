import { supabaseServer } from "@/lib/supabase-server";
import { AUTH_ROW_PREFIX } from "@/lib/auth-store";

// The database copy of the notes (with their folders and templates), saved links, each client's
// palette and timer, and the error log.
// The browser saves everything locally first and sends changes here until they're stored.
// Behind the app's login like every /api route; only this server holds the secret key.

const TABLES = ["notes", "folders", "templates", "links", "client_state", "tracker"] as const;
type Table = (typeof TABLES)[number];
/** The name copied out of `data` for browsing in the Table Editor (client_state has none). */
const LABEL_COLUMN: Partial<Record<Table, "title" | "name">> = { notes: "title", folders: "name", templates: "name", links: "title", tracker: "name" };
/** Tables added to schema.sql later: until that part is run, the rest still syncs. */
const LATER_TABLES: Table[] = ["links", "client_state", "tracker"];
/** The login's own rows in client_state: never sent to a browser, nor changed by one. */
const isAuthRow = (table: Table, id: string) => table === "client_state" && id.startsWith(AUTH_ROW_PREFIX);
const PAGE = 1000;

/** The tracker table, the same as in supabase/schema.sql: the app shows it when the table is missing. */
const TRACKER_SQL = `create table if not exists public.tracker (
  id text primary key,
  kind text not null default '',          -- wd (website from scratch) or rr (revision round)
  name text not null default '',
  type text not null default '',          -- the plan (wd) or revision type (rr)
  status text not null default '',        -- rfqa, sfa, done or paused; empty for none yet
  work_date text not null default '',     -- the work day in the Philippines, YYYY-MM-DD
  data jsonb not null,
  updated_at bigint not null,             -- the app's edit time (ms since 1970)
  deleted boolean not null default false, -- deleted in the app; kept so other browsers learn about it
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.tracker enable row level security;

create index if not exists tracker_work_date_idx on public.tracker (work_date);`;

export type RemoteRow = { id: string; data: Record<string, unknown>; updated_at: number; deleted: boolean };
export type PullResponse = Record<Table, RemoteRow[]>;
export type LogRow = { key: string; tool: string; kind: string; message: string; detail: string; count: number; first: number; last: number };
export type PushBody = {
  puts?: Partial<Record<Table, (Record<string, unknown> & { id: string; updatedAt: number })[]>>;
  deletes?: { table: Table; id: string; at: number }[];
  log?: LogRow[];
  /** Delete database log entries last seen at or before this time (the log was cleared). */
  clearLogBefore?: number;
};

type DbError = { code?: string; message: string } | null;

/** A readable answer for a database error; a missing table means schema.sql hasn't been run. */
const isMissingTable = (error: NonNullable<DbError>) => error.code === "PGRST205" || error.code === "42P01";

function failure(error: NonNullable<DbError>, table?: Table) {
  if (isMissingTable(error) && table === "tracker") {
    return Response.json({ error: "The tracker's database table doesn't exist yet: run its query in the Supabase SQL editor.", code: "not-set-up", sql: TRACKER_SQL }, { status: 503 });
  }
  if (isMissingTable(error)) {
    return Response.json({ error: "The database tables don't exist yet: run supabase/schema.sql in the Supabase SQL editor.", code: "not-set-up" }, { status: 503 });
  }
  return Response.json({ error: `Database error: ${error.message}` }, { status: 502 });
}

const notConfigured = () =>
  Response.json({ error: "Supabase isn't configured (SUPABASE_URL / SUPABASE_SECRET_KEY in .env.local).", code: "not-set-up" }, { status: 503 });

/** Everything in the database, deleted records included (so other browsers learn about deletes). */
export async function GET() {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const out = {} as PullResponse;
  for (const table of TABLES) {
    out[table] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await db.from(table).select("id, data, updated_at, deleted").order("id").range(from, from + PAGE - 1);
      // The links and client_state tables come from later additions to schema.sql; until
      // those are run, the notes still sync and there's simply nothing of theirs to bring in.
      if (error && LATER_TABLES.includes(table) && isMissingTable(error)) break;
      if (error) return failure(error);
      out[table].push(...(data as RemoteRow[]).filter((r) => !isAuthRow(table, r.id)));
      if (data.length < PAGE) break;
    }
  }
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The compliance column: the note's compliance parts, or null. Text from the first version (one text area) counts as State compliance. */
function complianceColumn(value: unknown) {
  if (isObj(value)) return value;
  if (typeof value === "string" && value) return { state: { link: "", notes: value } };
  return null;
}
const isTable = (v: unknown): v is Table => TABLES.includes(v as Table);

/** Saves changed records, deletes, and error log entries. */
export async function POST(request: Request) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  let body: PushBody;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const now = new Date().toISOString();

  for (const table of TABLES) {
    const records = (body.puts?.[table] ?? []).filter((r) => isObj(r) && typeof r.id === "string" && typeof r.updatedAt === "number" && !isAuthRow(table, r.id));
    if (!records.length) continue;
    const label = LABEL_COLUMN[table];
    const rows: Record<string, unknown>[] = records.map((r) => ({
      id: r.id,
      ...(label ? { [label]: String(r[label] ?? "") } : {}),
      data: r,
      updated_at: r.updatedAt,
      deleted: false,
      synced_at: now,
      // Notes: a copy of the compliance page in its own column, for browsing in Supabase.
      ...(table === "notes" ? { compliance: complianceColumn(r.compliance) } : {}),
      // Links: the address and group in their own columns, for browsing in Supabase.
      ...(table === "links" ? { url: String(r.url ?? ""), category: String(r.category ?? "") } : {}),
      // Client state: whose it is and what it is (palette or timer), for browsing in Supabase.
      ...(table === "client_state" ? { client: String(r.client ?? ""), kind: String(r.kind ?? "") } : {}),
      // Tracker: what it is, where it stands and its day, for browsing in Supabase.
      ...(table === "tracker" ? { kind: String(r.kind ?? ""), type: String(r.type ?? ""), status: String(r.status ?? ""), work_date: String(r.date ?? "") } : {}),
    }));
    let { error } = await db.from(table).upsert(rows, { onConflict: "id" });
    // The compliance column comes from a later addition to schema.sql; until that's run,
    // save without it (the compliance page is in `data` either way).
    if (error?.code === "PGRST204" && /compliance/.test(error.message)) {
      const withoutColumn = rows.map((row) => {
        const copy = { ...row };
        delete copy.compliance;
        return copy;
      });
      ({ error } = await db.from(table).upsert(withoutColumn, { onConflict: "id" }));
    }
    if (error) return failure(error, table);
  }

  const deletes = (body.deletes ?? []).filter((d) => isObj(d) && isTable(d.table) && typeof d.id === "string" && !isAuthRow(d.table, d.id));
  for (const table of TABLES) {
    const mine = deletes.filter((d) => d.table === table);
    if (!mine.length) continue;
    // Kept as a deleted marker rather than removed, so another browser deletes its copy too.
    const label = LABEL_COLUMN[table];
    const rows = mine.map((d) => ({ id: d.id, ...(label ? { [label]: "" } : {}), data: {}, updated_at: Number(d.at) || Date.now(), deleted: true, synced_at: now }));
    let { error } = await db.from(table).upsert(table === "notes" ? rows.map((r) => ({ ...r, compliance: null })) : rows, { onConflict: "id" });
    // Without the compliance column (see above) there's nothing in it to clear.
    if (error?.code === "PGRST204" && /compliance/.test(error.message)) ({ error } = await db.from(table).upsert(rows, { onConflict: "id" }));
    // A table that was never made has nothing to delete.
    if (error && LATER_TABLES.includes(table) && isMissingTable(error)) continue;
    if (error) return failure(error);
  }

  if (typeof body.clearLogBefore === "number") {
    const { error } = await db.from("error_log").delete().lte("last_at", new Date(body.clearLogBefore).toISOString());
    if (error) return failure(error);
  }
  const log = (body.log ?? []).filter((e) => isObj(e) && typeof e.key === "string");
  if (log.length) {
    const rows = log.map((e) => ({
      key: e.key,
      tool: String(e.tool),
      kind: String(e.kind),
      message: String(e.message),
      detail: String(e.detail ?? ""),
      count: Number(e.count) || 1,
      first_at: new Date(Number(e.first) || Date.now()).toISOString(),
      last_at: new Date(Number(e.last) || Date.now()).toISOString(),
      synced_at: now,
    }));
    const { error } = await db.from("error_log").upsert(rows, { onConflict: "key" });
    if (error) return failure(error);
  }

  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
