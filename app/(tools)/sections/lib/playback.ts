// How a design's videos start: with the design's own play button (the default), or
// playing by themselves when the page loads. Plain HTML only, as the site builder
// takes no scripts.
//
// The play button lives inside each video's iframe, in its srcdoc: a small page with
// the video's YouTube thumbnail and the button over it, linking to the player with
// autoplay on. One click swaps it for the player, playing with sound; the button goes
// with it. (A button laid over the iframe in the page itself can't tell when the video
// was clicked without a script.) The srcdoc is a page of its own, out of reach of the
// site's :root variables, so its colors are written in as fixed values taken from the
// saved palette.
//
// Autoplay starts each video muted and looping: browsers only autoplay muted video.
// Visitors can still turn the sound on with the player's controls.

import { resolveColor, type ButtonColors, type ColorPart, type ColorState } from "./button-style";
import { ACCENT, LIGHT, THUMBNAIL, type Snippet } from "./shared";

export type Playback = "button" | "autoplay";

export const PLAYBACKS: { id: Playback; label: string; detail: string }[] = [
  {
    id: "button",
    label: "Play button",
    detail: "Each video shows its thumbnail with your play button, and plays with sound when clicked.",
  },
  {
    id: "autoplay",
    label: "Autoplay",
    detail: "Each video plays muted and loops as soon as the page loads; visitors can turn the sound on.",
  },
];

/** The play button's own colors, before any are changed. "text" is the triangle. */
export const PLAY_DESIGNED: Record<ColorState, Record<ColorPart, string>> = {
  normal: { border: ACCENT, background: ACCENT, text: LIGHT },
  hover: { border: LIGHT, background: LIGHT, text: ACCENT },
};

const EMBED = `<iframe class="content-block__embed" `;
const SOURCE = `src="https://www.youtube.com/embed/VIDEO_ID"`;
const AUTOPLAY_SOURCE = `src="https://www.youtube.com/embed/VIDEO_ID?autoplay=1&amp;mute=1&amp;loop=1&amp;playlist=VIDEO_ID&amp;playsinline=1&amp;rel=0"`;

export const hasPlayback = (snippet: Snippet) => snippet.html.includes("content-block__embed");

/** Text made safe to sit inside a double-quoted attribute. */
const attribute = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type Colors = Record<ColorState, Record<ColorPart, string>>;

/** The thumbnail-and-button page each iframe shows until it's clicked. */
function facade(colors: Colors): string {
  const set = (state: ColorState) =>
    `border-color:${colors[state].border};background-color:${colors[state].background};color:${colors[state].text}`;
  return (
    `<style>*{margin:0;padding:0;box-sizing:border-box}html,body{height:100%;overflow:hidden;background:#000}` +
    `a{position:relative;display:block;height:100%}img{display:block;width:100%;height:100%;object-fit:cover}` +
    `span{position:absolute;left:50%;top:50%;width:clamp(56px,22%,96px);aspect-ratio:1;border:2px solid;border-radius:50%;${set("normal")};font-size:0;transform:translate(-50%,-50%);transition:border-color .3s,background-color .3s,color .3s}` +
    `span::before{content:'';position:absolute;inset:30% 26% 30% 38%;background:currentColor;clip-path:polygon(0 0,100% 50%,0 100%)}` +
    `a:hover span,a:focus-visible span{${set("hover")}}</style>` +
    `<a href='https://www.youtube.com/embed/VIDEO_ID?autoplay=1&rel=0&playsinline=1' aria-label='Play the video'>` +
    `<img src='${THUMBNAIL}' alt=''><span>Play</span></a>`
  );
}

/**
 * The design with its videos set to start as chosen. For a play button, the chosen
 * colors (or the button's own) are resolved against `vars`, the palette's values.
 */
export function withPlayback(
  snippet: Snippet,
  playback: Playback,
  chosen: ButtonColors,
  vars: Record<string, string>,
): Snippet {
  if (!hasPlayback(snippet)) return snippet;
  if (playback === "autoplay") return { ...snippet, html: snippet.html.replaceAll(SOURCE, AUTOPLAY_SOURCE) };
  const resolve = (state: ColorState, part: ColorPart) => {
    const choice = chosen[state]?.[part];
    const value = choice ? (choice === "transparent" ? choice : `var(${choice})`) : PLAY_DESIGNED[state][part];
    // A variable can be defined through another, so resolve until none are left.
    let resolved = value;
    for (let i = 0; i < 5 && resolved.includes("var("); i++) resolved = resolveColor(resolved, vars);
    return resolved;
  };
  const colors = Object.fromEntries(
    (["normal", "hover"] as const).map((state) => [
      state,
      Object.fromEntries((["border", "background", "text"] as const).map((part) => [part, resolve(state, part)])),
    ]),
  ) as Colors;
  return { ...snippet, html: snippet.html.replaceAll(EMBED, `${EMBED}srcdoc="${attribute(facade(colors))}" `) };
}
