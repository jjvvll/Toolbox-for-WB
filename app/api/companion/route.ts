import type { NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase-server";
import { parseSavedRoot, savedRootColorNames } from "@/app/(tools)/color-palette/lib/saved-root";
import { siteTemplateOf } from "@/app/(tools)/sections/lib/template";

// What the Toolbox Companion extension reads and writes: which client is open, and that client's note,
// palette and timer, straight from the database. The browser extension never holds the database key:
// it asks here, signed in with the app's own login like every /api route.
// The open client is the client_state record "_app:active" (the app's sync keeps it up to date too).

const ACTIVE_ID = "_app:active";

type StateRow = { data: { value?: unknown; updatedAt?: number } | null; updated_at: number };
type DbError = { code?: string; message: string } | null;

const notConfigured = () =>
  Response.json({ error: "Supabase isn't configured (SUPABASE_URL / SUPABASE_SECRET_KEY in .env.local).", code: "not-set-up" }, { status: 503 });
function failure(error: NonNullable<DbError>) {
  if (error.code === "PGRST205" || error.code === "42P01") {
    return Response.json({ error: "The database tables don't exist yet: run supabase/schema.sql in the Supabase SQL editor.", code: "not-set-up" }, { status: 503 });
  }
  return Response.json({ error: `Database error: ${error.message}` }, { status: 502 });
}

const clientOf = (row: StateRow | null | undefined): string | null => {
  const v = row?.data?.value as { client?: unknown } | null | undefined;
  return typeof v?.client === "string" && v.client ? v.client : null;
};

/** The open client with their note, palette and timer; with ?list=1, every client (note) to choose from. */
export async function GET(request: NextRequest) {
  const db = supabaseServer();
  if (!db) return notConfigured();

  if (request.nextUrl.searchParams.get("list")) {
    const { data, error } = await db.from("notes").select("id, title, updated_at").eq("deleted", false).order("updated_at", { ascending: false }).limit(1000);
    if (error) return failure(error);
    return Response.json((data as { id: string; title: string }[]).map((n) => ({ id: n.id, title: n.title })), { headers: { "cache-control": "no-store" } });
  }

  const active = await db.from("client_state").select("data, updated_at").eq("id", ACTIVE_ID).maybeSingle();
  if (active.error) return failure(active.error);
  const client = clientOf(active.data as StateRow | null);
  const out: Record<string, unknown> = { client, activeAt: (active.data as StateRow | null)?.updated_at ?? 0, now: Date.now(), note: null, timer: null, colors: [], vars: null, templateLabel: null, siteTemplate: "producer" };

  if (client) {
    const [note, states] = await Promise.all([
      db.from("notes").select("data, deleted").eq("id", client).maybeSingle(),
      db.from("client_state").select("id, data, deleted").in("id", [`${client}:palette`, `${client}:timer`]),
    ]);
    if (note.error) return failure(note.error);
    if (states.error) return failure(states.error);
    const row = note.data as { data: Record<string, unknown>; deleted: boolean } | null;
    out.note = row && !row.deleted ? row.data : null;
    const valueOf = (id: string) => {
      const r = (states.data as { id: string; data: { value?: unknown } | null; deleted: boolean }[]).find((s) => s.id === id);
      return r && !r.deleted ? (r.data?.value ?? null) : null;
    };
    out.timer = valueOf(`${client}:timer`);
    const paletteRaw = JSON.stringify(valueOf(`${client}:palette`));
    const root = parseSavedRoot(paletteRaw);
    out.colors = savedRootColorNames(paletteRaw);
    out.vars = root?.vars ?? null;
    out.templateLabel = root?.templateLabel ?? null;
    out.siteTemplate = siteTemplateOf(root?.templateLabel ?? "");
  }
  return Response.json(out, { headers: { "cache-control": "no-store" } });
}

/** Opens another client (null: none). The client being left has its timer paused, as in the app. */
export async function POST(request: Request) {
  const db = supabaseServer();
  if (!db) return notConfigured();
  let client: string | null;
  try {
    const body = await request.json();
    client = typeof body.client === "string" && body.client ? body.client : null;
  } catch {
    return Response.json({ error: "Bad request." }, { status: 400 });
  }
  const now = Date.now();
  const stamp = new Date(now).toISOString();

  const current = await db.from("client_state").select("data, updated_at").eq("id", ACTIVE_ID).maybeSingle();
  if (current.error) return failure(current.error);
  const was = clientOf(current.data as StateRow | null);
  if (was === client && current.data) return Response.json({ ok: true, activeAt: (current.data as StateRow).updated_at });

  if (was) {
    const timer = await db.from("client_state").select("data").eq("id", `${was}:timer`).maybeSingle();
    if (timer.error) return failure(timer.error);
    const value = (timer.data as { data: { value?: { endsAt?: unknown; pausedMs?: number } } } | null)?.data?.value;
    if (value && typeof value.endsAt === "number") {
      const paused = { ...value, endsAt: null, pausedMs: Math.max(0, value.endsAt - now) };
      const record = { id: `${was}:timer`, client: was, kind: "timer", value: paused, updatedAt: now };
      const { error } = await db.from("client_state").upsert({ id: record.id, client: was, kind: "timer", data: record, updated_at: now, deleted: false, synced_at: stamp }, { onConflict: "id" });
      if (error) return failure(error);
    }
  }

  const record = { id: ACTIVE_ID, client: "", kind: "active", value: { client }, updatedAt: now };
  const { error } = await db.from("client_state").upsert({ id: ACTIVE_ID, client: "", kind: "active", data: record, updated_at: now, deleted: false, synced_at: stamp }, { onConflict: "id" });
  if (error) return failure(error);
  return Response.json({ ok: true, activeAt: now });
}
