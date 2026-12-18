import type { NextRequest } from "next/server";
import { loadThemeData } from "@/app/(tools)/themes/lib/data";
import { withDefaultButtons } from "@/app/(tools)/themes/lib/customize";
import { siteFixesCss } from "@/app/(tools)/sections/lib/template";

// The Theme Sets designs for the Toolbox Companion extension, with the site fixes the heading and profile need.
// The extension keeps what it gets; the data only changes when the LP folder is re-imported.
export async function GET(request: NextRequest) {
  const asked = request.nextUrl.searchParams.get("template");
  const template = asked === "visionary" || asked === "masterpiece" ? asked : "producer";
  const { original: _original, ...data } = withDefaultButtons(await loadThemeData(template), template);
  void _original;
  return Response.json(
    { ...data, fixes: { heading: siteFixesCss(template, "opening"), profile: siteFixesCss(template, "profile") } },
    { headers: { "cache-control": "private, max-age=3600" } },
  );
}
