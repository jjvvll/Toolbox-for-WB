// What the Theme Sets designs get on top of the CSS written in the LP folder:
//  - the button design of the Section Library (padding, borders, corners, text size and weight of the site
//    template) for the heading's and profile's buttons, so they look like the template's own buttons: the
//    buttons start in the accent and light colors;
//  - colors you can change: each root variable the CSS uses can be given another color.
// Pure functions, no React, so the extension's server route and the app's tool share them.

import { FONT_PRESETS } from "../../sections/lib/button-style";
import { templateButtonDeclarations } from "../../sections/lib/button-design";
import type { SiteTemplate } from "../../sections/lib/template";
import { formatCss } from "../../sections/lib/shared";
import { buttonColorCss, withoutButtonColors } from "./button-colors";
import type { ThemeData } from "./data";

const HOLDER = { heading: ".buttons", profile: ".profile__actions" } as const;

/** The CSS rule that gives a part's buttons the template's default button design (no colors). */
export function defaultButtonCss(part: "heading" | "profile", template: SiteTemplate): string {
  const font = FONT_PRESETS.find((p) => p.id === template)!;
  const body = [templateButtonDeclarations(template), `font-size: ${font.size}`, `font-weight: ${font.weight}`]
    .join(";")
    .split(";")
    .map((d) => d.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .map((d) => `${d} !important`)
    .join("; ");
  const label = template[0].toUpperCase() + template.slice(1);
  return formatCss(`/* Button design: ${label} (Section Library default) */ ${HOLDER[part]} a.lp-btn { ${body} }`);
}

/** The CSS with the default button design added, unless it already has one (some LP files do). */
const addButtons = (css: string, part: "heading" | "profile", template: SiteTemplate) =>
  /\/\* Button design:/.test(css) ? css : `${css.trimEnd()}\n\n${defaultButtonCss(part, template)}`;

/** A design's CSS with the button design and the default button colors added. */
const dress = (css: string, part: "heading" | "profile", template: SiteTemplate) =>
  `${addButtons(withoutButtonColors(css), part, template)}\n\n${buttonColorCss(part)}`;

/** The theme data with the default button design and colors added to every heading's and profile's CSS. */
export function withDefaultButtons(data: ThemeData, template: SiteTemplate): ThemeData {
  return {
    ...data,
    groups: data.groups.map((g) => ({
      ...g,
      designs: g.designs.map((d) => ({
        ...d,
        heading: d.heading ? dress(d.heading, "heading", template) : d.heading,
        profile: d.profile ? dress(d.profile, "profile", template) : d.profile,
      })),
    })),
  };
}

const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g;

/** The root variables the CSS uses, in order, that are colors of the palette (the names in `colors`). */
export function colorVarsUsed(css: string, colors: Iterable<string>): string[] {
  const allowed = new Set(colors);
  const found: string[] = [];
  for (const m of css.matchAll(VAR)) if (allowed.has(m[1]) && !found.includes(m[1])) found.push(m[1]);
  return found;
}

/** The CSS with each var() of a changed variable replaced by its new color (a hex). Others are left alone. */
export function withColors(css: string, changes: Record<string, string>): string {
  if (!Object.keys(changes).length) return css;
  return css.replace(VAR, (all, name: string) => (changes[name] && /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(changes[name]) ? changes[name] : all));
}

// A color is only ever one of the palette's own (the brokerage's, and the client's own); only its opacity may change.
// A change is that color as #rrggbb, or #rrggbbaa when it's see-through.

/** A palette color at an opacity (0 to 1), as a CSS hex. */
export function colorAt(hex: string, opacity: number): string {
  const base = hex.slice(0, 7).toLowerCase();
  return opacity >= 1 ? base : base + Math.round(Math.max(0, opacity) * 255).toString(16).padStart(2, "0");
}

/** The palette color and opacity (0 to 1) of a change. */
export function splitColor(value: string): { hex: string; opacity: number } {
  return { hex: value.slice(0, 7).toLowerCase(), opacity: value.length === 9 ? Math.round((parseInt(value.slice(7), 16) / 255) * 100) / 100 : 1 };
}

/** The distinct colors of a palette's :root variables, as #rrggbb with the variables that use each. */
export function paletteColors(vars: Record<string, string>): { hex: string; names: string[] }[] {
  const byHex = new Map<string, string[]>();
  for (const name of Object.keys(vars)) {
    if (!name.startsWith("--") || /^--(global-|text-case)/.test(name)) continue;
    const hex = toHex(vars[name]);
    if (hex) byHex.set(hex, [...(byHex.get(hex) ?? []), name.slice(2)]);
  }
  return [...byHex].map(([hex, names]) => ({ hex, names }));
}

/** A palette value as #rrggbb for a color input (opacity dropped); null when it isn't a plain color. */
export function toHex(value: string | undefined): string | null {
  if (!value) return null;
  const v = value.trim();
  let m = v.match(/^#([0-9a-f]{3})$/i);
  if (m) return "#" + m[1].split("").map((c) => c + c).join("").toLowerCase();
  m = v.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i);
  if (m) return "#" + m[1].toLowerCase();
  m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i);
  if (m) return "#" + [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("");
  return null;
}

// ---------- where the heading sits over the photo ----------

export const PLACE_COLUMNS = ["left", "center", "right"] as const;
export const PLACE_ROWS = ["top", "middle", "bottom"] as const;
export type Place = { x: (typeof PLACE_COLUMNS)[number]; y: (typeof PLACE_ROWS)[number] };

export const placeLabel = ({ x, y }: Place) => (x === "center" && y === "middle" ? "Center" : `${y[0].toUpperCase()}${y.slice(1)} ${x}`);

const VERTICAL = { top: "flex-start", middle: "center", bottom: "flex-end" };
const HORIZONTAL = {
  left: "margin-left: 0 !important; margin-right: auto !important",
  center: "margin-left: auto !important; margin-right: auto !important",
  right: "margin-left: auto !important; margin-right: 0 !important",
};

/**
 * The rules that move a heading design over the photo (same rules as the Sections tool's position picker). Sideways
 * the block shrinks to its content and moves as one piece, on desktop only; tablets and phones keep it centered.
 * Producer / Masterpiece: `.opening-with-search .center-block` is a flex column. Visionary: `.opening-search__content`.
 */
export function headingPlaceCss(place: Place, template: SiteTemplate): string {
  const producer = template !== "visionary";
  const hero = ":is(.opening-description, .opening-search__description) .hero-copy.hero-copy:not(#_)";
  const column = producer
    ? `.opening-with-search .center-block { justify-content: ${VERTICAL[place.y]} !important; }`
    : `.opening-search__content { display: flex !important; flex-direction: column; justify-content: ${VERTICAL[place.y]} !important; }`;
  const stretch = producer ? ".opening-with-search .lp-title-group { width: 100%; max-width: 100% !important; }" : ".opening-search__text-slider { width: 100%; }";
  return formatCss(
    `/* Position: ${placeLabel(place).toLowerCase()} */\n${column}\n@media (min-width: 993px) { ${stretch} ${hero} { width: fit-content; ${HORIZONTAL[place.x]}; } }`,
  );
}
