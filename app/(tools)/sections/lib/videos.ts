// The Videos choice: designs built around a list of videos (a `content-block__videos`
// element whose children each hold one video) can show any number of them, from one
// to MAX_VIDEOS. Their CSS is written to lay out every count, so only the HTML changes.

import type { Snippet } from "./shared";

export const MAX_VIDEOS = 6;
const LIST = `class="content-block__videos"`;

/** The list's lines: where it opens and closes, and where each item starts. */
function list(lines: string[]) {
  const open = lines.findIndex((line) => line.includes(LIST));
  if (open < 0) return null;
  const indent = lines[open].match(/^\s*/)![0];
  const close = lines.findIndex((line, i) => i > open && line === `${indent}</div>`);
  const child = `${indent}  <`;
  const starts = lines
    .map((line, i) => ({ line, i }))
    .filter(({ line, i }) => i > open && i < close && line.startsWith(child) && !line.startsWith(`${child}/`))
    .map(({ i }) => i);
  return { open, close, starts };
}

/**
 * The design's video choices, as totals (videos outside the list, such as a featured
 * one, are counted too), and how many it was built with. Null for designs without a list.
 */
export function videoChoices(snippet: Snippet): { choices: number[]; built: number } | null {
  const lines = snippet.html.split("\n");
  const at = list(lines);
  if (!at) return null;
  const total = (snippet.html.match(/class="content-block__video /g) ?? []).length;
  const outside = total - at.starts.length;
  return {
    choices: Array.from({ length: MAX_VIDEOS }, (_, i) => outside + i + 1),
    built: total,
  };
}

/** The design with `total` videos, or as built when `total` is null. */
export function withVideos(snippet: Snippet, total: number | null): Snippet {
  const choice = videoChoices(snippet);
  if (total === null || !choice || total === choice.built) return snippet;
  const lines = snippet.html.split("\n");
  const { close, starts } = list(lines)!;
  const items = starts.map((start, k) => lines.slice(start, starts[k + 1] ?? close));
  const count = total - (choice.built - items.length);
  // Extra items repeat the built ones in turn, so neighbors keep differing where they did.
  const next = Array.from({ length: count }, (_, k) => items[k % items.length]).flat();
  lines.splice(starts[0], close - starts[0], ...next);
  return { ...snippet, html: lines.join("\n") };
}
