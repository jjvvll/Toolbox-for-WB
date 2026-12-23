import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authConfig, verifyToken } from "@/lib/auth";
import { signOut } from "@/lib/auth-store";

// Submitted by a plain <form method="post">, so it works without JavaScript.
export async function POST(request: NextRequest) {
  // Removing the cookie only signs out this browser; ending the login stops any copy of it too.
  const config = authConfig();
  const session = config && (await verifyToken(request.cookies.get(AUTH_COOKIE)?.value, config));
  if (session) await signOut(session);

  const res = NextResponse.redirect(new URL("/login", request.url), 303);
  res.cookies.set(AUTH_COOKIE, "", {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
