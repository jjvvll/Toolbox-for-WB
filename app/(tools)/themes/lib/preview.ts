// The page a gallery preview shows: the original site's gallery style menu, with an injection added.

import type { PreviewTheme } from "../../sections/lib/preview";
import type { ThemeData } from "./data";

/** The screen a preview stands for: viewport-height units are measured against it. */
export const SCREEN_HEIGHT = 800;

// A frame that grows with its content would grow forever around viewport-height units.
const fixViewportHeights = (css: string) =>
  css.replace(/(\d*\.?\d+)[dsl]?vh\b/g, (_, n: string) => `${(Number(n) / 100) * SCREEN_HEIGHT}px`);

/** `scrolls` is for a fixed-height frame, with room to scroll the menu in and out of view. */
export function buildGalleryDoc(original: ThemeData["original"], css: string, theme: PreviewTheme, scrolls: boolean): string {
  // The palette's colors, and its fonts once one is saved; sizes stay the original site's.
  const root = Object.entries(theme.vars)
    .filter(([name]) => !name.startsWith("--global-") || (theme.fromPalette && name.includes("font-family")))
    .map(([name, value]) => `${name}:${value};`)
    .join("");
  const injected = scrolls ? css : fixViewportHeights(css);
  return (
    `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
    // The sandbox blocks new windows, so links in a preview go nowhere instead of replacing it.
    `<base target="_blank">` +
    `<link rel="stylesheet" href="${theme.fontsUrl.replace(/&/g, "&amp;")}">` +
    // White behind the menu: some originals have a see-through background.
    `<style>*{box-sizing:border-box}html{background:#fff}body{margin:0}</style>` +
    // Its own element: an @import only counts at the start of a stylesheet.
    `<style>${original.css}</style>` +
    `<style>:root,.pagerip-scope{${root}}body{margin:0!important;padding:${scrolls ? `${SCREEN_HEIGHT / 8}px 0 ${SCREEN_HEIGHT}px` : "0"}!important}</style>` +
    `<style>${injected}</style></head><body>${original.html}</body></html>`
  );
}
