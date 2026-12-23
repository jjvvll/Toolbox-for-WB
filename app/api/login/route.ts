import { NextResponse } from "next/server";
import { AUTH_COOKIE, SESSION_SECONDS, authConfig, createToken, fingerprint, safeEqual } from "@/lib/auth";
import { claimGuess, clearGuesses } from "@/lib/auth-store";

const FAILED_LOGIN_DELAY_MS = 1000;

/**
 * Where a try comes from. Only Vercel's own header is believed (it overwrites whatever the visitor sends);
 * anywhere else every try counts as one address. IPv6 visitors own a whole block, so its first half counts.
 */
function addressOf(request: Request): string {
  const ip = process.env.VERCEL ? request.headers.get("x-forwarded-for")?.split(",")[0].trim() : null;
  if (!ip) return "local";
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}

export async function POST(request: Request) {
  const config = authConfig();
  if (!config) {
    return Response.json(
      { error: "Login is not configured: set SITE_PASSWORD and AUTH_SECRET on the server." },
      { status: 500 },
    );
  }

  const body = await request.json().catch(() => null);
  const password = typeof body?.password === "string" ? body.password : "";

  const address = await fingerprint(addressOf(request), config.secret);
  const waitMs = await claimGuess(address);
  if (waitMs) {
    const minutes = Math.ceil(waitMs / 60_000);
    return Response.json(
      { error: `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` },
      { status: 429, headers: { "retry-after": String(Math.ceil(waitMs / 1000)) } },
    );
  }

  if (!(await safeEqual(password, config.password, config.secret))) {
    // Slow down guessing; the jitter hides any timing differences.
    await new Promise((r) => setTimeout(r, FAILED_LOGIN_DELAY_MS + Math.random() * 500));
    return Response.json({ error: "Incorrect password." }, { status: 401 });
  }
  await clearGuesses(address);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, await createToken(config), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return res;
}
