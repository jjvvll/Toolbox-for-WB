import type { NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";

// The saved copy of the Capture tool: each LP element's HTML and CSS, one row per distinct
// html + css. Behind the app's login like every /api route; only this server holds the secret key.

type Source = { site: string; pages: string[] };
type Row = { id: string; el_id: string; name: string; template: string; heading: string; sources: Source[]; captured_at: number };
export type SavedCapture = Row & { html?: string; css?: string; scripts?: string[]; bodies?: Record<string, string>; shell?: Shell };
type Shell = { html: string; body: string; wrappers: { tag: string; attrs: string }[] };
export type SaveItem = { hash: string; elId: string; name: string; template: string; heading: string; html: string; css: string; scripts: string[]; shell?: Shell; origin: string; pages: string[] };

const isStr = (v: unknown): v is string => typeof v === "string";
const LIST_COLUMNS = "id, el_id, name, template, heading, sources, captured_at";
const PAGE = 1000;
const MAX_ITEMS = 100;

// The same query as the captures part of supabase/schema.sql, shown to the user when the table is missing.
const CAPTURES_SQL = `-- Added 2026-12-18: captured LP elements (the Capture tool): each element's HTML and the CSS
-- that styles it, kept apart. One row per distinct html + css (id = SHA-256 of both), so an
-- element repeated on every page of a site, or the same on many sites, is stored once with
-- every place it was seen in \`sources\`. Safe to run again.
create table if not exists public.captures (
  id text primary key,
  el_id text not null default '',         -- the element's data-el-id
  name text not null default '',          -- the LP element name, e.g. "Gallery Menu"
  template text not null default '',      -- the LP template it belongs to
  heading text not null default '',       -- a short piece of its text, to tell apart same-named elements
  html text not null default '',
  css text not null default '',
  sources jsonb not null default '[]'::jsonb, -- [{ "site": "https://…", "pages": ["/", "/about"] }]
  captured_at bigint not null,            -- ms since 1970 of the latest capture
  synced_at timestamptz not null default now()
);

-- Right after the table, so it's never open: no policies, so the public key can't read or change it.
alter table public.captures enable row level security;

create index if not exists captures_name_idx on public.captures (name);
create index if not exists captures_el_id_idx on public.captures (el_id);

-- Added 2026-12-18 (later): the scripts each captured element needs to work in its preview,
-- like SingleFile's "keep scripts" mode. The code is stored once per script (id = SHA-256 of it)
-- and each capture lists its scripts in page order: "h:<id>" (code in capture_scripts) or
-- "m:<url>" (a module, loaded from its address). Safe to run again.
create table if not exists public.capture_scripts (
  id text primary key,
  code text not null,
  created_at timestamptz not null default now()
);

alter table public.capture_scripts enable row level security;

alter table public.captures add column if not exists scripts jsonb not null default '[]'::jsonb;

-- Added 2026-12-19: the page around each captured element (the <html> and <body> attributes and the
-- wrapper tags it sits in), so the preview can rebuild it. Safe to run again.
alter table public.captures add column if not exists shell jsonb not null default '{}'::jsonb;
`;

type DbError = { code?: string; message: string } | null;

function failure(error: NonNullable<DbError>) {
  // A missing table (PGRST205 / 42P01) or a missing column (PGRST204 / 42703): schema.sql has newer parts to run.
  if (error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST204" || error.code === "42703") {
    return Response.json({ error: "The database needs a small update before this can be saved.", code: "not-set-up", sql: CAPTURES_SQL }, { status: 503 });
  }
  return Response.json({ error: `Database error: ${error.message}` }, { status: 502 });
}

const notConfigured = () =>
  Response.json({ error: "Supabase isn't configured (SUPABASE_URL / SUPABASE_SECRET_KEY in .env.local).", code: "not-set-up" }, { status: 503 });

/** The saved captures without their HTML and CSS; with ?id=, that one in full. */
export async function GET(request: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const id = request.nextUrl.searchParams.get("id");
  if (id) {
    // Rows saved before scripts were kept have none (and the column may not exist yet): still open them.
    let { data, error } = await db.from("captures").select(`${LIST_COLUMNS}, html, css, scripts, shell`).eq("id", id).maybeSingle();
    if (error?.code === "42703" || error?.code === "PGRST204") ({ data, error } = await db.from("captures").select(`${LIST_COLUMNS}, html, css`).eq("id", id).maybeSingle());
    if (error) return failure(error);
    if (!data) return Response.json({ error: "Not found." }, { status: 404 });
    const scripts = ((data as { scripts?: string[] }).scripts ?? []).filter(isStr);
    const ids = scripts.filter((s) => s.startsWith("h:")).map((s) => s.slice(2));
    const bodies: Record<string, string> = {};
    if (ids.length) {
      const found = await db.from("capture_scripts").select("id, code").in("id", ids);
      if (found.error) return failure(found.error);
      for (const row of found.data as { id: string; code: string }[]) bodies[row.id] = row.code;
    }
    return Response.json({ ...data, scripts, bodies }, { headers: { "cache-control": "no-store" } });
  }
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db.from("captures").select(LIST_COLUMNS).order("name").order("id").range(from, from + PAGE - 1);
    if (error) return failure(error);
    rows.push(...(data as Row[]));
    if (data.length < PAGE) break;
  }
  return Response.json(rows, { headers: { "cache-control": "no-store" } });
}

function merge(existing: Source[], site: string, pages: string[]): Source[] {
  const out = existing.map((s) => ({ ...s, pages: [...s.pages] }));
  let hit = out.find((s) => s.site === site);
  if (!hit) out.push((hit = { site, pages: [] }));
  hit.pages = [...new Set([...hit.pages, ...pages])].sort();
  return out;
}

/** Saves captures. An element already saved keeps one row and gains the new site / pages. */
export async function POST(request: Request) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  let items: SaveItem[];
  let bodies: Record<string, string> = {};
  try {
    const json = await request.json();
    items = json.items;
    bodies = json.bodies && typeof json.bodies === "object" ? json.bodies : {};
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  // A request may carry only script code (items empty): the tool sends big scripts ahead of the elements that use them.
  if (!Array.isArray(items) || items.length > MAX_ITEMS || (!items.length && !Object.keys(bodies).length) || !items.every((i) => i && isStr(i.hash) && i.hash && isStr(i.html) && isStr(i.css) && isStr(i.origin) && Array.isArray(i.pages) && Array.isArray(i.scripts) && i.scripts.every(isStr))) {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  // Script code first (once per script; already-saved ones are left alone), so a capture never points at missing code.
  const scriptRows = Object.entries(bodies).filter(([id, code]) => id && isStr(code)).map(([id, code]) => ({ id, code }));
  if (scriptRows.length) {
    const { error: scriptError } = await db.from("capture_scripts").upsert(scriptRows, { onConflict: "id", ignoreDuplicates: true });
    if (scriptError) return failure(scriptError);
  }
  if (!items.length) return Response.json({ saved: 0, added: 0 });
  const ids = items.map((i) => i.hash);
  const { data: existing, error: readError } = await db.from("captures").select("id, sources").in("id", ids);
  if (readError) return failure(readError);
  const have = new Map((existing as { id: string; sources: Source[] }[]).map((r) => [r.id, r.sources ?? []]));
  const now = Date.now();
  const rows = items.map((i) => ({
    id: i.hash,
    el_id: String(i.elId ?? ""),
    name: String(i.name ?? ""),
    template: String(i.template ?? ""),
    heading: String(i.heading ?? ""),
    html: i.html,
    css: i.css,
    scripts: i.scripts,
    shell: i.shell && typeof i.shell === "object" ? i.shell : {},
    sources: merge(have.get(i.hash) ?? [], i.origin, i.pages.map(String)),
    captured_at: now,
  }));
  const { error } = await db.from("captures").upsert(rows, { onConflict: "id" });
  if (error) return failure(error);
  return Response.json({ saved: rows.length, added: rows.filter((r) => !have.has(r.id)).length });
}

export async function DELETE(request: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  const id = request.nextUrl.searchParams.get("id");
  if (!id) return Response.json({ error: "Bad request." }, { status: 400 });
  const { error } = await db.from("captures").delete().eq("id", id);
  if (error) return failure(error);
  return Response.json({ ok: true });
}
