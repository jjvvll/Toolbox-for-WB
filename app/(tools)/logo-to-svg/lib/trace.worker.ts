/// <reference lib="webworker" />
// Runs the tracing off the main thread so the page stays responsive while sliders move.

import { blurField, layerField, rasterize, refineField, separateEnclosed, splitColors, type Label } from "./layers";
import { buildSvg, potraceToPaths, toHex, type Group } from "./svg-build";

export type TraceOptions = {
  mode: "single" | "multi";
  /** One color: the color everything is drawn in. */
  fill: string;
  /** One color: -50 (thinner) to 50 (thicker). */
  weight: number;
  /** How many colors to look for, the background included. 0 = work it out. */
  colors: number;
  /** 0 (follow every edge) - 100 (very smooth). */
  smooth: number;
  /** Drop shapes smaller than this many pixels of the original. */
  specks: number;
  /** "outside" keeps background-colored areas inside the logo. */
  background: "remove" | "outside" | "keep";
  /** Colors (as found in the image) to leave out; null = decide automatically. */
  skip: string[] | null;
  /** Found color -> the color to use instead. */
  recolor: Record<string, string>;
  /** Width of the finished SVG. It doesn't affect how precisely the logo is traced. */
  width: number;
};

export type FoundColor = { hex: string; share: number; used: boolean };
export type TraceRequest = { id: number; image: ImageData; options: TraceOptions };
export type TraceResponse =
  | { id: number; ok: true; svg: string; paths: number; found: FoundColor[]; background: string | null }
  | { id: number; ok: false; error: string };

const luminance = (l: Label) => 0.2126 * l.r + 0.7152 * l.g + 0.0722 * l.b;
/** Most pixels traced per layer; more is slower without being visibly better. */
const MAX_PIXELS = 7_000_000;

let potraceReady: Promise<typeof import("esm-potrace-wasm")> | null = null;
function loadPotrace() {
  potraceReady ??= import("esm-potrace-wasm").then(async (mod) => {
    await mod.init();
    return mod;
  });
  return potraceReady;
}

async function trace(image: ImageData, o: TraceOptions) {
  const { potrace } = await loadPotrace();
  const split = splitColors(image, o.colors);
  const bg = split.background;
  if (o.background === "outside" && o.mode === "multi") separateEnclosed(split);
  const { labels, area } = split;
  const hexes = labels.map((l) => toHex(l.r, l.g, l.b));
  const visible = (l: number) => labels[l].a > 0 && area[l] >= 1;
  const clear = (l: number) => l === bg || !visible(l);

  // White inside a dark logo on a transparent background is a cut-out when drawn in one color.
  const inks = labels.map((_, l) => l).filter((l) => !clear(l));
  const autoSkip =
    o.mode === "single" && inks.some((l) => luminance(labels[l]) < 170)
      ? inks.filter((l) => luminance(labels[l]) > 235).map((l) => hexes[l])
      : [];
  const skip = o.skip ?? autoSkip;
  const used = inks.filter((l) => !skip.includes(hexes[l])).sort((a, b) => area[b] - area[a]);

  const outWidth = o.width;
  const outHeight = Math.round((o.width * image.height) / image.width * 100) / 100;
  const ratio = outWidth / image.width;
  const decimals = Math.max(outWidth, outHeight) < 1000 ? 2 : 1;

  async function tracePaths(own: number[], above: number[], level: number) {
    const has = (set: number[]) => labels.map((_, l) => set.includes(l));
    const field = layerField(split, has(own), has(above));
    if (!field) return [];
    // Pixel art says nothing about where edges run between pixels, so it is traced as it is.
    const pixels = field.width * field.height;
    const finest = pixels < 60_000 ? 6 : 4;
    const scale = split.hardEdges && o.smooth < 40 ? 1 : Math.min(finest, Math.max(1, Math.floor(Math.sqrt(MAX_PIXELS / pixels))));
    // Blurry and JPEG images carry wobbles that aren't part of the logo, so they get smoothed
    // more. Crisp ones are matched to their own pixels instead.
    const blurry = split.blur > 1.4;
    const noisy = split.noise > 0.05;
    blurField(field, (o.smooth / 100) * 1.6 + (blurry ? 0.4 : noisy ? 0.3 : 0));
    if (!blurry && !noisy && scale > 1) refineField(field, 4);
    const { width, height, data } = rasterize(field, scale, level);
    const raw = await potrace(new ImageData(data, width, height), {
      turdsize: Math.round(o.specks * scale * scale),
      turnpolicy: 4,
      alphamax: 1,
      opticurve: 1,
      opttolerance: 0.4,
      extractcolors: false,
      pathonly: false,
    });
    return potraceToPaths(raw, decimals, ratio / scale, field.x * ratio, field.y * ratio);
  }

  const groups: Group[] = [];
  if (o.mode === "single") {
    const paths = used.length ? await tracePaths(used, [], 0.5 - (o.weight / 50) * 0.35) : [];
    if (paths.length) groups.push({ color: o.fill, paths });
  } else {
    // Largest color at the bottom, details on top.
    for (const [k, l] of used.entries()) {
      const above = used.slice(k + 1).filter((u) => labels[u].a > 250);
      const paths = await tracePaths([l], above, 0.5);
      if (paths.length) groups.push({ color: o.recolor[hexes[l]] ?? hexes[l], opacity: labels[l].a / 255, paths });
    }
  }

  const solidBg = bg >= 0 && labels[bg].a > 0 ? hexes[bg] : null;
  const total = inks.reduce((sum, l) => sum + area[l], 0) || 1;
  // Enclosed background areas share the background's color, so list each color once.
  const found = new Map<string, FoundColor>();
  for (const l of [...inks].sort((a, b) => area[b] - area[a])) {
    const entry = found.get(hexes[l]);
    if (entry) entry.share += area[l] / total;
    else found.set(hexes[l], { hex: hexes[l], share: area[l] / total, used: !skip.includes(hexes[l]) });
  }
  return {
    svg: buildSvg(outWidth, outHeight, groups, o.background === "keep" && solidBg ? (o.recolor[solidBg] ?? solidBg) : undefined),
    paths: groups.reduce((n, g) => n + g.paths.length, 0),
    found: [...found.values()],
    background: solidBg,
  };
}

self.onmessage = async (e: MessageEvent<TraceRequest>) => {
  const { id, image, options } = e.data;
  try {
    self.postMessage({ id, ok: true, ...(await trace(image, options)) } satisfies TraceResponse);
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) } satisfies TraceResponse);
  }
};
