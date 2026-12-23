import "server-only";
import { supabaseServer } from "./supabase-server";
import { SESSION_SECONDS, type Session } from "./auth";

// What the login has to remember between requests: which logins were ended by logging out, and how many
// wrong passwords came in lately. Kept in the client_state table (ids starting "_auth:"), because Vercel runs
// several copies of the server and each forgets everything when it stops. /api/sync leaves these rows alone,
// so they never reach a browser. When the database can't be reached, this copy's own memory is used.

export const AUTH_ROW_PREFIX = "_auth:";

const SIGNED_OUT = "signed-out";
const GUESSES = "login-guesses";
const DB_TIMEOUT_MS = 3_000;

type Count = { count: number; until: number };
/**
 * This server copy's own memory. On globalThis because Next bundles the proxy and the routes apart, each with
 * its own copy of this file: a logout (a route) has to be seen by the proxy right away.
 */
const memory = ((globalThis as { __toolboxAuth?: { ended: Set<string>; guesses: Map<string, Count> } }).__toolboxAuth ??= { ended: new Set(), guesses: new Map() });

const row = (id: string, kind: string, value: unknown, at: number) => ({
  id,
  client: "",
  kind,
  data: { id, client: "", kind, value, updatedAt: at },
  updated_at: at,
  deleted: false,
  synced_at: new Date().toISOString(),
});

// ---------- logins ended by logging out ----------

const outId = (session: string) => `${AUTH_ROW_PREFIX}out:${session}`;
/** How long an ended login can still work on another copy of the server. */
const RECHECK_MS = 30_000;
let ended = new Set<string>();
let checkAgainAt = 0;
let checking: Promise<void> | null = null;
let failing = false;

async function loadEnded() {
  const db = supabaseServer();
  if (!db) return;
  try {
    const { data, error } = await db.from("client_state").select("id").eq("kind", SIGNED_OUT).limit(1000).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw new Error(error.message);
    ended = new Set((data as { id: string }[]).map((r) => r.id));
    failing = false;
  } catch (err) {
    failing = true;
    // The last known list stays in use: a database that's down mustn't lock the owner out of a tool that works offline.
    console.error("[auth] couldn't check which logins have ended:", err instanceof Error ? err.message : err);
  } finally {
    checkAgainAt = Date.now() + RECHECK_MS;
  }
}

/** Whether this login was ended by logging out. */
export async function isSignedOut(session: Session): Promise<boolean> {
  if (memory.ended.has(session.id)) return true;
  if (Date.now() >= checkAgainAt) {
    const wasFailing = failing;
    checking ??= loadEnded().finally(() => (checking = null));
    // While the database is down, look again in the background instead of holding every page up.
    if (!wasFailing) await checking;
  }
  return ended.has(outId(session.id));
}

/** Ends a login everywhere, so a copy of its cookie stops working too. */
export async function signOut(session: Session): Promise<void> {
  memory.ended.add(session.id);
  const db = supabaseServer();
  if (!db) return;
  const now = Date.now();
  try {
    const { error } = await db.from("client_state").upsert(row(outId(session.id), SIGNED_OUT, { expires: session.expires }, now), { onConflict: "id" }).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
    if (error) throw new Error(error.message);
    // Ended longer ago than any login lasts: it has expired by itself.
    await db.from("client_state").delete().eq("kind", SIGNED_OUT).lt("updated_at", now - SESSION_SECONDS * 1000).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
  } catch (err) {
    console.error("[auth] couldn't save the logout:", err instanceof Error ? err.message : err);
  }
}

// ---------- password guesses ----------

const WINDOW_MS = 15 * 60_000;
/** Tries allowed per window from one address, and from everywhere together (many addresses, one password). */
const MAX_PER_ADDRESS = 10;
const MAX_IN_ALL = 100;
/** How many times to try again when other guesses change the count at the same moment. */
const CLAIM_TRIES = 8;

/** After the database fails to answer, how long to count in memory before asking it again. */
const DB_PAUSE_MS = 10_000;
let dbPausedUntil = 0;

const guessId = (who: string) => `${AUTH_ROW_PREFIX}guess:${who}`;
const EVERYONE = "all";

const next = (was: Count | null, now: number): Count => (was && was.until > now ? { ...was, count: was.count + 1 } : { count: 1, until: now + WINDOW_MS });
const wait = (c: Count | null, max: number, now: number) => (c && c.until > now && c.count >= max ? c.until - now : 0);

function claimHere(who: string, max: number): number {
  const now = Date.now();
  const was = memory.guesses.get(who) ?? null;
  const blocked = wait(was, max, now);
  if (!blocked) memory.guesses.set(who, next(was, now));
  return blocked;
}

/**
 * Counts one try before the password is looked at. The count only changes if nobody else changed it since it
 * was read, so guesses sent all at once can't slip past it. Returns how long to wait, or 0 to go ahead.
 */
async function claim(who: string, max: number): Promise<number> {
  const db = supabaseServer();
  if (!db || Date.now() < dbPausedUntil) return claimHere(who, max);
  const id = guessId(who);
  try {
    for (let i = 0; i < CLAIM_TRIES; i++) {
      const signal = AbortSignal.timeout(DB_TIMEOUT_MS);
      const { data, error } = await db.from("client_state").select("data, updated_at").eq("id", id).abortSignal(signal).maybeSingle();
      if (error) throw new Error(error.message);
      const found = data as { data: { value: Count }; updated_at: number } | null;
      const now = Date.now();
      const blocked = wait(found?.data.value ?? null, max, now);
      if (blocked) return blocked;
      const value = next(found?.data.value ?? null, now);
      if (!found) {
        const added = await db.from("client_state").insert(row(id, GUESSES, value, now)).abortSignal(signal);
        if (!added.error) return 0;
        if (added.error.code !== "23505") throw new Error(added.error.message); // 23505: someone else added it first
      } else {
        const changed = await db.from("client_state").update(row(id, GUESSES, value, Math.max(now, found.updated_at + 1))).eq("id", id).eq("updated_at", found.updated_at).select("id").abortSignal(signal);
        if (changed.error) throw new Error(changed.error.message);
        if (changed.data.length) return 0;
      }
      await new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (i + 1)));
    }
    return 5_000; // a flood of guesses at the same moment
  } catch (err) {
    dbPausedUntil = Date.now() + DB_PAUSE_MS;
    console.error("[auth] counting password guesses in memory instead:", err instanceof Error ? err.message : err);
    return claimHere(who, max);
  }
}

/** Allows or refuses a try at the password. Returns the milliseconds to wait, or 0 to go ahead. */
export async function claimGuess(address: string): Promise<number> {
  // The address first, so one address that's already blocked doesn't use up everyone's tries.
  return (await claim(address, MAX_PER_ADDRESS)) || (await claim(EVERYONE, MAX_IN_ALL));
}

/** The password was right: forget the wrong tries. */
export async function clearGuesses(address: string): Promise<void> {
  memory.guesses.delete(address);
  memory.guesses.delete(EVERYONE);
  const db = supabaseServer();
  if (!db || Date.now() < dbPausedUntil) return;
  try {
    await Promise.all([
      db.from("client_state").delete().in("id", [guessId(address), guessId(EVERYONE)]).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS)),
      db.from("client_state").delete().eq("kind", GUESSES).lt("updated_at", Date.now() - WINDOW_MS).abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS)),
    ]);
  } catch {
    // They run out by themselves.
  }
}
