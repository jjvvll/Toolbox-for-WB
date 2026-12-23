// Splits a logo into flat color layers with sub-pixel edges. No DOM, so it runs in a worker.
//
// The soft pixels along a shape's edge are a mix of the two colors that meet there, and the mix
// says exactly where the edge runs through the pixel. So instead of giving each pixel its nearest
// color (which turns soft edges into ghost outlines and jagged curves), every edge pixel is
// solved as "this much of A, the rest of B". Those shares are what gets traced.
//
// Colors are compared premultiplied by alpha, in four channels: a mix with transparency is then
// a straight line between two colors like any other mix, and white is not the same as see-through.

export type Label = { r: number; g: number; b: number; a: number };
type Image = { width: number; height: number; data: Uint8ClampedArray };

export type Split = {
  width: number;
  height: number;
  labels: Label[];
  /** Each pixel is `1 - mix` of label `first` and `mix` of label `second`. */
  first: Uint8Array;
  second: Uint8Array;
  mix: Float32Array;
  /** Pixels covered by each label. */
  area: number[];
  /** The label around the edge of the picture, or -1 when no single color fills most of it. */
  background: number;
  /** No soft edges at all (a screenshot of pixels, a GIF): positions between pixels are unknown. */
  hardEdges: boolean;
  /** 0-1: how much flat areas vary, as they do in a JPEG. */
  noise: number;
  /** Soft pixels per step along the edges: about 1 when crisp, 3 or more when blurry. */
  blur: number;
};

const TRANSPARENT_ALPHA = 13;
const MAX_AUTO_COLORS = 12;
/** Colors closer than this are taken as one color when the count is automatic. */
const AUTO_DISTANCE = 32;
const MANUAL_DISTANCE = 10;
/** The background has to fill at least this much of the picture's border. */
const BACKGROUND_SHARE = 0.6;

const premultiply = (l: Label): number[] => [(l.r * l.a) / 255, (l.g * l.a) / 255, (l.b * l.a) / 255, l.a];
const distance = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]);

/** How far color `p` is from the line between `a` and `b`, and where along it (0-1) it falls. */
function fitMix(px: Float32Array, o: number, a: number[], b: number[]): { off: number; t: number } {
  let dot = 0;
  let len = 0;
  for (let c = 0; c < 4; c++) {
    const d = b[c] - a[c];
    dot += (px[o + c] - a[c]) * d;
    len += d * d;
  }
  const t = len ? Math.min(1, Math.max(0, dot / len)) : 0;
  let off = 0;
  for (let c = 0; c < 4; c++) off += (px[o + c] - a[c] - t * (b[c] - a[c])) ** 2;
  return { off: Math.sqrt(off), t };
}

type Bin = { n: number; sum: number[]; exact: Map<number, number> };

/** The color a group of pixels stands for: its most common exact value, or the average if noisy. */
function binColor(bin: Bin): Label {
  let best = 0;
  let bestN = 0;
  for (const [key, n] of bin.exact) if (n > bestN) { best = key; bestN = n; }
  const a = Math.round(bin.sum[3] / bin.n);
  const label =
    bestN > bin.n * 0.3
      ? { r: (best >> 16) & 255, g: (best >> 8) & 255, b: best & 255, a }
      : { r: Math.round(bin.sum[0] / bin.n), g: Math.round(bin.sum[1] / bin.n), b: Math.round(bin.sum[2] / bin.n), a };
  if (a > 245) label.a = 255;
  // JPEG leaves white and black slightly off.
  if (Math.min(label.r, label.g, label.b) >= 250) label.r = label.g = label.b = 255;
  if (Math.max(label.r, label.g, label.b) <= 5) label.r = label.g = label.b = 0;
  return label;
}

function addToBin(bins: Map<number, Bin>, data: Uint8ClampedArray, p: number) {
  const r = data[p], g = data[p + 1], b = data[p + 2], a = data[p + 3];
  const key = ((a >> 6) << 15) | ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  let bin = bins.get(key);
  if (!bin) bins.set(key, (bin = { n: 0, sum: [0, 0, 0, 0], exact: new Map() }));
  bin.n++;
  bin.sum[0] += r; bin.sum[1] += g; bin.sum[2] += b; bin.sum[3] += a;
  const exact = (r << 16) | (g << 8) | b;
  bin.exact.set(exact, (bin.exact.get(exact) ?? 0) + 1);
}

/** `count` 0 finds the number of colors itself. */
export function splitColors(image: Image, count: number): Split {
  const { width: w, height: h, data } = image;
  const n = w * h;
  const px = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i += 4) {
    const a = data[i + 3];
    px[i] = (data[i] * a) / 255; px[i + 1] = (data[i + 1] * a) / 255; px[i + 2] = (data[i + 2] * a) / 255; px[i + 3] = a;
  }
  const diff = (i: number, j: number) => {
    const p = i * 4, q = j * 4;
    return Math.hypot(px[p] - px[q], px[p + 1] - px[q + 1], px[p + 2] - px[q + 2], px[p + 3] - px[q + 3]);
  };

  // 1. Flat pixels (same as all their neighbours) and edge pixels (between two others in color).
  const FLAT = 1, EDGE = 2;
  const kind = new Uint8Array(n);
  const around = [1, w - 1, w, w + 1];
  const reach = [[1, 0], [-1, 1], [0, 1], [1, 1]];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let flat = true;
      let edge = false;
      for (let d = 0; d < 4; d++) {
        const [dx, dy] = reach[d];
        const before = x - dx >= 0 && x - dx < w && y - dy >= 0;
        const after = x + dx >= 0 && x + dx < w && y + dy < h;
        const toBefore = before ? diff(i, i - around[d]) : 0;
        const toAfter = after ? diff(i, i + around[d]) : 0;
        if (toBefore > 16 || toAfter > 16) flat = false;
        if (toBefore > 12 && toAfter > 12) {
          const span = diff(i - around[d], i + around[d]);
          // On the way from one to the other, not a thin line with the same color on both sides.
          if (span > 32 && toBefore + toAfter < span * 1.12 + 6) edge = true;
        }
      }
      kind[i] = flat ? FLAT : edge ? EDGE : 0;
    }
  }

  // 2. The palette: from flat areas, so blends and JPEG noise near edges don't become colors.
  const bins = new Map<number, Bin>();
  let transparent = 0;
  let flatCount = 0;
  for (let i = 0; i < n; i++) {
    if (data[i * 4 + 3] < TRANSPARENT_ALPHA) transparent++;
    else if (kind[i] === FLAT) { flatCount++; addToBin(bins, data, i * 4); }
  }
  // JPEG leaves flat areas full of slightly different values; a clean image has a few exact ones.
  let exactPixels = 0;
  for (const bin of bins.values()) exactPixels += Math.max(...bin.exact.values());
  const noise = flatCount ? 1 - exactPixels / flatCount : 0;
  const labels: Label[] = transparent > n * 0.0005 ? [{ r: 0, g: 0, b: 0, a: 0 }] : [];
  const wanted = count ? count + labels.length : MAX_AUTO_COLORS + labels.length;
  const apart = count ? MANUAL_DISTANCE : AUTO_DISTANCE;
  const minFlat = Math.max(4, flatCount * 0.00015);
  let candidates = [...bins.values()].filter((b) => b.n >= minFlat).sort((a, b) => b.n - a.n);
  if (!candidates.length) {
    // Nothing flat (a tiny or blurry logo): every pixel that isn't clearly an edge may vote.
    for (let i = 0; i < n; i++) if (kind[i] !== EDGE && data[i * 4 + 3] >= TRANSPARENT_ALPHA) addToBin(bins, data, i * 4);
    candidates = [...bins.values()].sort((a, b) => b.n - a.n).slice(0, 200);
  }
  // Most common first, then whichever is most different from those already chosen.
  const options = candidates.map((b) => ({ label: binColor(b), n: b.n })).map((o) => ({ ...o, c: premultiply(o.label), far: Infinity, near: [0, 0, 0, 0] }));
  const choose = (o: (typeof options)[number]) => {
    labels.push(o.label);
    for (const other of options) {
      const d = distance(other.c, o.c);
      if (d < other.far) { other.far = d; other.near = o.c; }
    }
  };
  // JPEG noise and faint shading give a color several near-twins. A shade close to one already
  // chosen only counts as its own color when it covers a fair area next to it.
  const pixelsNear = (c: number[], reach: number) => options.reduce((sum, o) => sum + (distance(o.c, c) < reach ? o.n : 0), 0);
  const isTwin = (o: (typeof options)[number]) =>
    !count && o.far < 80 && pixelsNear(o.c, o.far / 2) < pixelsNear(o.near, o.far / 2) * (noise > 0.05 ? 0.2 : 0.02);
  if (labels.length) for (const o of options) o.far = distance(o.c, [0, 0, 0, 0]);
  if (options.length) choose(options[0]);
  while (labels.length < wanted) {
    let best: (typeof options)[number] | null = null;
    // Size counts a little, so a real color beats a stray one that is slightly further away.
    for (const o of options) if (o.far >= apart && (!best || o.far * Math.log2(o.n + 2) > best.far * Math.log2(best.n + 2))) best = o;
    if (!best) break;
    if (isTwin(best)) best.far = 0;
    else choose(best);
  }

  // 3. Colors that only appear in thin lines and small text are never flat. Look for pixels that
  //    no mix of the palette explains, and take the strongest version of that color.
  let palette = labels.map(premultiply);
  if (palette.length) {
    for (let round = 0; round < 3 && labels.length < wanted; round++) {
      const base = palette[0];
      const odd: { i: number; from: number }[] = [];
      for (let i = 0; i < n; i++) {
        if (kind[i] !== 0) continue;
        const p = i * 4;
        let off = Infinity;
        for (let a = 0; a < palette.length && off > 18; a++) {
          for (let b = a; b < palette.length && off > 18; b++) off = Math.min(off, fitMix(px, p, palette[a], palette[b]).off);
        }
        // JPEG darkens and lightens the pixels beside an edge; those shades aren't colors.
        const color = [px[p], px[p + 1], px[p + 2], px[p + 3]];
        if (off > 18 && noise > 0.05 && palette.some((c) => distance(c, color) < 70)) continue;
        if (off > 18) odd.push({ i, from: distance(color, base) });
      }
      if (odd.length < Math.max(12, n * 0.0002)) break;
      odd.sort((a, b) => b.from - a.from);
      const strongest = new Map<number, Bin>();
      for (const o of odd.slice(0, Math.max(6, Math.round(odd.length * 0.25)))) addToBin(strongest, data, o.i * 4);
      const label = binColor([...strongest.values()].sort((a, b) => b.n - a.n)[0]);
      if (palette.some((c) => distance(c, premultiply(label)) < apart / 2)) break;
      labels.push(label);
      palette = labels.map(premultiply);
    }
  }
  if (!labels.length) labels.push({ r: 0, g: 0, b: 0, a: 0 });
  palette = labels.map(premultiply);

  // 4. Every pixel: plainly one color, or a mix of two that are found next to it.
  const first = new Uint8Array(n);
  const second = new Uint8Array(n);
  const mix = new Float32Array(n);
  const pure = new Uint8Array(n);
  let unsolved = 0;
  for (let i = 0; i < n; i++) {
    let best = 0;
    let bestD = Infinity;
    for (let l = 0; l < palette.length; l++) {
      const p = i * 4, c = palette[l];
      const d = (px[p] - c[0]) ** 2 + (px[p + 1] - c[1]) ** 2 + (px[p + 2] - c[2]) ** 2 + (px[p + 3] - c[3]) ** 2;
      if (d < bestD) { bestD = d; best = l; }
    }
    first[i] = second[i] = best;
    if (kind[i] === FLAT || (kind[i] !== EDGE && bestD < 10 * 10)) pure[i] = 1;
    else unsolved++;
  }
  const near: number[] = [];
  const seen = new Uint8Array(palette.length);
  const collect = (x: number, y: number, r: number) => {
    near.length = 0;
    seen.fill(0);
    for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++) {
      for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
        const j = yy * w + xx;
        if (pure[j] && !seen[first[j]]) { seen[first[j]] = 1; near.push(first[j]); }
      }
    }
  };
  let soft = 0;
  if (unsolved) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (pure[i]) continue;
        collect(x, y, 2);
        if (near.length < 2) collect(x, y, 5);
        let score = Infinity;
        const consider = (a: number, b: number, penalty: number) => {
          const { off, t } = fitMix(px, i * 4, palette[a], palette[b]);
          if (off + penalty >= score) return;
          score = off + penalty;
          first[i] = a; second[i] = b; mix[i] = t;
        };
        for (let a = 0; a < near.length; a++) for (let b = a; b < near.length; b++) consider(near[a], near[b], 0);
        // Nothing nearby fits: a line too thin to have a plain pixel of its own.
        if (score > 12) {
          for (let l = 0; l < palette.length; l++) {
            consider(l, l, 12);
            for (const a of near) consider(a, l, 12);
          }
        }
        if (mix[i] > 0.1 && mix[i] < 0.9) soft++;
      }
    }
  }

  const area = new Array<number>(labels.length).fill(0);
  let borders = 0;
  for (let i = 0; i < n; i++) {
    area[first[i]] += 1 - mix[i];
    area[second[i]] += mix[i];
    const at = (j: number) => (mix[j] < 0.5 ? first[j] : second[j]);
    if (i % w && at(i) !== at(i - 1)) borders++;
    if (i >= w && at(i) !== at(i - w)) borders++;
  }

  // 5. The background is the color that fills most of the picture's border.
  const votes = new Array<number>(labels.length).fill(0);
  const vote = (i: number) => votes[mix[i] < 0.5 ? first[i] : second[i]]++;
  for (let x = 0; x < w; x++) { vote(x); vote((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { vote(y * w); vote(y * w + w - 1); }
  const top = votes.indexOf(Math.max(...votes));
  const background = votes[top] >= (w + h) * 2 * BACKGROUND_SHARE ? top : -1;

  return { width: w, height: h, labels, first, second, mix, area, background, hardEdges: soft < borders * 0.06, noise, blur: borders ? soft / borders : 0 };
}

/**
 * Gives background areas closed in by the logo (the white inside a badge) a label of their own,
 * so that only the outside is cleared. Returns that label, or -1 when there are none.
 */
export function separateEnclosed(s: Split): number {
  const { width: w, height: h, first, second, mix, background: bg } = s;
  if (bg < 0 || s.labels[bg].a < TRANSPARENT_ALPHA) return -1;
  const n = w * h;
  const share = (i: number) => (first[i] === bg ? 1 - mix[i] : 0) + (second[i] === bg ? mix[i] : 0);
  const outside = new Uint8Array(n);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (outside[i] || share(i) < 0.5) return;
    outside[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) { visit(x); visit((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { visit(y * w); visit(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % w;
    if (x) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < n - w) visit(i + w);
  }
  const label = s.labels.length;
  let found = 0;
  for (let i = 0; i < n; i++) {
    if (outside[i] || (first[i] !== bg && second[i] !== bg)) continue;
    const x = i % w;
    const touches = (x && outside[i - 1]) || (x < w - 1 && outside[i + 1]) || (i >= w && outside[i - w]) || (i < n - w && outside[i + w]);
    if (touches) continue;
    if (share(i) >= 0.5) found++;
    if (first[i] === bg) first[i] = label;
    if (second[i] === bg) second[i] = label;
  }
  s.labels.push({ ...s.labels[bg] });
  s.area.push(found);
  s.area[bg] -= found;
  return found ? label : -1;
}

export type Field = { x: number; y: number; width: number; height: number; values: Float32Array };

/**
 * How much of each pixel a layer covers, cropped to the layer. The layer also runs a pixel under
 * the layers `above` it, so no gap shows where two shapes meet, and carries on beneath shapes
 * that sit entirely inside it.
 */
export function layerField(s: Split, own: boolean[], above: boolean[]): Field | null {
  const { width: w, height: h, first, second, mix } = s;
  const n = w * h;
  const share = (set: boolean[], i: number) => (set[first[i]] ? 1 - mix[i] : 0) + (set[second[i]] ? mix[i] : 0);
  const full = new Float32Array(n);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0; i < n; i++) {
    const v = share(own, i);
    if (v <= 0) continue;
    full[i] = v;
    const x = i % w, y = (i - x) / w;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - 2); y0 = Math.max(0, y0 - 2); x1 = Math.min(w - 1, x1 + 2); y1 = Math.min(h - 1, y1 + 2);
  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const values = new Float32Array(cw * ch);
  const layered = above.some(Boolean);
  const under = layered ? reachUnder(full, w, x0, y0, cw, ch) : null;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const i = (y + y0) * w + x + x0;
      let v = full[i];
      if (under && v < 1) v += share(above, i) * under[y * cw + x];
      values[y * cw + x] = Math.min(1, v);
    }
  }
  if (layered) fillCovered(s, above, { x: x0, y: y0, width: cw, height: ch, values });
  return { x: x0, y: y0, width: cw, height: ch, values };
}

/** 1 on and beside the layer, falling smoothly to 0 about a pixel outside it. */
function reachUnder(full: Float32Array, w: number, x0: number, y0: number, cw: number, ch: number): Float32Array {
  const values = new Float32Array(cw * ch);
  for (let y = 0; y < ch; y++) values.set(full.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
  blurField({ x: x0, y: y0, width: cw, height: ch, values }, 1);
  // Blurred by one pixel, a straight edge reads 0.16 one pixel out, changing by 0.24 per pixel.
  for (let i = 0; i < values.length; i++) values[i] = Math.min(1, Math.max(0, 0.5 + (values[i] - 0.16) / 0.24));
  return values;
}

/** Fills holes that are completely covered by the layers above. */
function fillCovered(s: Split, above: boolean[], f: Field) {
  const { width: w, height: h, values } = f;
  const visited = new Uint8Array(w * h);
  for (let start = 0; start < w * h; start++) {
    if (visited[start] || values[start] >= 0.5) continue;
    visited[start] = 1;
    const hole = [start];
    let covered = true;
    for (let k = 0; k < hole.length; k++) {
      const i = hole[k];
      const x = i % w, y = (i - x) / w;
      if (!x || !y || x === w - 1 || y === h - 1) covered = false;
      const j = (y + f.y) * s.width + x + f.x;
      if (!above[s.mix[j] < 0.5 ? s.first[j] : s.second[j]]) covered = false;
      for (const q of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (q >= 0 && !visited[q] && values[q] < 0.5) { visited[q] = 1; hole.push(q); }
      }
    }
    if (covered) for (const i of hole) values[i] = 1;
  }
}

/** Softens a field by about `sigma` pixels, which irons out wobbles along the edges. */
export function blurField(f: Field, sigma: number) {
  if (sigma < 0.15) return;
  const r = Math.ceil(sigma * 2.5);
  const kernel = Array.from({ length: r * 2 + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const sum = kernel.reduce((a, b) => a + b, 0);
  const { width: w, height: h } = f;
  const tmp = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let k = -r; k <= r; k++) v += kernel[k + r] * f.values[y * w + Math.min(w - 1, Math.max(0, x + k))];
    tmp[y * w + x] = v / sum;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = 0;
    for (let k = -r; k <= r; k++) v += kernel[k + r] * tmp[Math.min(h - 1, Math.max(0, y + k)) * w + x];
    f.values[y * w + x] = v / sum;
  }
}

/** Catmull-Rom weights for each of the `scale` positions inside a pixel. */
function cubicSteps(scale: number) {
  return Array.from({ length: scale }, (_, k) => {
    const at = (k + 0.5) / scale - 0.5;
    const from = Math.floor(at);
    const t = at - from;
    return {
      from: from - 1,
      k: [
        ((-t + 2) * t - 1) * t * 0.5,
        ((3 * t - 5) * t * t + 2) * 0.5,
        ((-3 * t + 4) * t + 1) * t * 0.5,
        (t - 1) * t * t * 0.5,
      ],
    };
  });
}

/**
 * Adjusts a field until the shape cut from it covers as much of every edge pixel as the original
 * did. Without this, thin strokes come out too thin or too thick depending on where they fall.
 */
export function refineField(f: Field, rounds: number) {
  const { width: w, height: h, values } = f;
  const target = values.slice();
  const N = 4;
  const steps = cubicSteps(N);
  const edges: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = target[y * w + x];
    let lo = v, hi = v;
    for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++) {
      for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
        const q = target[yy * w + xx];
        if (q < lo) lo = q;
        if (q > hi) hi = q;
      }
    }
    if (hi - lo > 0.05) edges.push(y * w + x);
  }
  const change = new Float32Array(edges.length);
  for (let round = 0; round < rounds; round++) {
    for (let e = 0; e < edges.length; e++) {
      const i = edges[e];
      const x = i % w, y = (i - x) / w;
      let covered = 0;
      for (const sy of steps) for (const sx of steps) {
        let v = 0;
        for (let q = 0; q < 4; q++) {
          const row = Math.min(h - 1, Math.max(0, y + sy.from + q)) * w;
          let r = 0;
          for (let p = 0; p < 4; p++) r += sx.k[p] * values[row + Math.min(w - 1, Math.max(0, x + sx.from + p))];
          v += sy.k[q] * r;
        }
        covered += Math.min(1, Math.max(0, (v - 0.5) * N + 0.5));
      }
      change[e] = target[i] - covered / (N * N);
    }
    for (let e = 0; e < edges.length; e++) {
      const i = edges[e];
      values[i] = Math.min(1.6, Math.max(-0.6, values[i] + change[e] * 0.7));
    }
  }
}

/**
 * Enlarges a field `scale` times with smooth interpolation and returns it as black (covered) on
 * white, ready for Potrace. `level` is the share that counts as covered.
 */
export function rasterize(f: Field, scale: number, level: number): { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> } {
  const { width: w, height: h, values } = f;
  const W = w * scale, H = h * scale;
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  const steps = cubicSteps(scale);
  const wide = new Float32Array(W * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let s = 0; s < scale; s++) {
    const { from, k } = steps[s];
    let v = 0;
    for (let q = 0; q < 4; q++) v += k[q] * values[y * w + Math.min(w - 1, Math.max(0, x + from + q))];
    wide[y * W + x * scale + s] = v;
  }
  for (let y = 0; y < h; y++) for (let s = 0; s < scale; s++) {
    const { from, k } = steps[s];
    const rows = k.map((_, q) => Math.min(h - 1, Math.max(0, y + from + q)) * W);
    const out = (y * scale + s) * W;
    for (let X = 0; X < W; X++) {
      const v = k[0] * wide[rows[0] + X] + k[1] * wide[rows[1] + X] + k[2] * wide[rows[2] + X] + k[3] * wide[rows[3] + X];
      if (v >= level) {
        const p = (out + X) * 4;
        data[p] = data[p + 1] = data[p + 2] = 0;
      }
    }
  }
  return { width: W, height: H, data };
}
