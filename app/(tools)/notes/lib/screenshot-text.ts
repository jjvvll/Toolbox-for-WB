// Reads the text in a screenshot, in the browser: the image is never uploaded. The reader
// (Tesseract, about 7 MB with its English data) is downloaded the first time and then cached.

import type { Block, Line, Word, Worker } from "tesseract.js";

export type ScreenshotText = {
  /** Paragraphs and lists, ready for the editor. Empty when no text was found. */
  html: string;
  /** How sure the reader is, 0–100. */
  confidence: number;
};

/** A message for the person, not a bug: the file can't be opened, or the reader didn't download. */
export class ScreenshotError extends Error {}

// ---------- the reader ----------

let worker: Promise<Worker> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let onProgress: ((share: number) => void) | null = null;
/** Screenshots are read one at a time: they share the reader and its progress. */
let queue: Promise<unknown> = Promise.resolve();

function getWorker() {
  worker ??= (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const reader = await createWorker("eng", OEM.LSTM_ONLY, {
      logger: (m) => {
        if (m.status === "recognizing text") onProgress?.(m.progress);
      },
    });
    // The most accurate mode on test screenshots: it finds white text on buttons and lone digits,
    // which the default misses. It reads straight across columns; readingOrder below undoes that.
    await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
    return reader;
  })().catch(() => {
    worker = null; // so the next try downloads again
    throw new ScreenshotError("The text reader couldn’t be downloaded. Check your connection and try again.");
  });
  return worker;
}

/** The reader holds a lot of memory, so it's closed once it hasn't been used for a while. */
function closeWhenIdle() {
  clearTimeout(idle);
  idle = setTimeout(() => {
    const open = worker;
    worker = null;
    open?.then((w) => w.terminate()).catch(() => {});
  }, 120_000);
}

export function readScreenshot(file: Blob, progress?: (share: number) => void): Promise<ScreenshotText> {
  const run = queue.then(async () => {
    clearTimeout(idle);
    try {
      const canvas = await prepare(file);
      const reader = await getWorker();
      onProgress = progress ?? null;
      const { data } = await reader.recognize(canvas, {}, { text: false, blocks: true });
      return { html: blocksToHtml(data.blocks ?? []), confidence: data.confidence };
    } finally {
      onProgress = null;
      closeWhenIdle();
    }
  });
  queue = run.catch(() => {});
  return run;
}

// ---------- getting the image ready ----------

const MAX_PIXELS = 16_000_000;

/**
 * Screen text is far smaller than the scanned pages the reader was trained on, and often light
 * on dark: the image is enlarged, turned grey, and flipped to dark on light.
 */
export async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const image = await createImageBitmap(file).catch(() => {
    throw new ScreenshotError("This image couldn’t be opened. Try a PNG or JPG.");
  });
  const { width, height } = image;
  const scale = Math.min(3, Math.sqrt(MAX_PIXELS / (width * height)));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#fff"; // behind see-through images
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();

  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = pixels;
  const counts = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) {
    const grey = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    data[i] = grey;
    counts[grey]++;
  }
  // The background is most of a screenshot, so the middle value tells light from dark.
  let middle = 0;
  for (let seen = 0; middle < 255 && (seen += counts[middle]) < data.length / 8; middle++);
  const flip = middle < 128;
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = flip ? 255 - data[i] : data[i];
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

// ---------- from lines on the screen to paragraphs and lists ----------

const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const withLinks = (s: string) =>
  escapeHtml(s).replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]]/g, (url) => `<a href="${url}">${url}</a>`);

// A round bullet is read as one of these, "e" and "+" included; an empty checkbox as "OJ" or "[J".
const BULLET = /^(?:[•●▪◦‣∙·*+»©®°¢«–—eo-]|O[JO0]?|[CL]J|\[[\sxXJ]?\]?|[☐☑✓✔])\s+(?=\S)/;
const NUMBER = /^(\d{1,2})[.)]\s+(?=\S)/;

/** Words that stand together on one line, up to the next wide gap. */
type Piece = { text: string; words: number; firstWord: number; block: number; x0: number; x1: number; y0: number; y1: number; size: number };

const newPiece = (words: Word[], block: number, size: number): Piece => ({
  text: words
    .map((w) => w.text)
    .join(" ")
    // "I" is read as a bar. Between menu items ("Home | About") a bar is really a bar.
    .replace(/(^|\s)\|(?=\s+[a-z])/g, "$1I"),
  words: words.length,
  firstWord: words[0].bbox.x1 - words[0].bbox.x0,
  block,
  x0: words[0].bbox.x0,
  x1: words[words.length - 1].bbox.x1,
  y0: Math.min(...words.map((w) => w.bbox.y0)),
  y1: Math.max(...words.map((w) => w.bbox.y1)),
  size,
});

function toPieces(line: Line, block: number): Piece[] {
  const words = line.words.filter((w) => w.text.trim());
  const size = line.rowAttributes?.rowHeight || line.bbox.y1 - line.bbox.y0;
  const pieces: Piece[] = [];
  let from = 0;
  for (let i = 1; i <= words.length; i++) {
    if (i < words.length && words[i].bbox.x0 - words[i - 1].bbox.x1 < size * 1.2) continue;
    const together = words.slice(from, i);
    // Icons and rules read as stray marks.
    if (together.some((w) => /[\p{L}\p{N}]/u.test(w.text))) pieces.push(newPiece(together, block, size));
    from = i;
  }
  return pieces;
}

/** Pieces at the same height, top to bottom, each row left to right. */
function toRows(pieces: Piece[]): Piece[][] {
  const middle = (p: Piece) => (p.y0 + p.y1) / 2;
  const rows: Piece[][] = [];
  for (const p of [...pieces].sort((a, b) => middle(a) - middle(b))) {
    const row = rows.at(-1);
    if (row && middle(p) - middle(row[0]) < Math.min(p.size, row[0].size) * 0.5) row.push(p);
    else rows.push([p]);
  }
  return rows.map((row) => row.sort((a, b) => a.x0 - b.x0));
}

const wordsPerPiece = (side: Piece[]) => side.reduce((n, p) => n + p.words, 0) / side.length;

/**
 * Text set side by side: the longest run of rows, from the first one, that leaves the same strip
 * empty. Both sides must read like text; short cells are a table, which is read across.
 */
function splitColumns(rows: Piece[][]): { left: Piece[]; right: Piece[]; count: number } | null {
  let best: { left: Piece[]; right: Piece[]; count: number } | null = null;
  for (let g = 1; g < rows[0].length; g++) {
    let from = rows[0][g - 1].x1;
    let to = rows[0][g].x0;
    const left: Piece[] = [];
    const right: Piece[] = [];
    let count = 0;
    for (const row of rows) {
      const previous = rows[count - 1];
      if (previous && Math.min(...row.map((p) => p.y0)) - Math.max(...previous.map((p) => p.y1)) > row[0].size * 4) break;
      const middle = (from + to) / 2;
      const a = row.filter((p) => (p.x0 + p.x1) / 2 < middle);
      const b = row.filter((p) => (p.x0 + p.x1) / 2 >= middle);
      const nextFrom = Math.max(from, ...a.map((p) => p.x1));
      const nextTo = Math.min(to, ...b.map((p) => p.x0));
      if (nextTo - nextFrom < row[0].size) break;
      [from, to] = [nextFrom, nextTo];
      left.push(...a);
      right.push(...b);
      count++;
    }
    if (left.length < 2 || right.length < 2 || wordsPerPiece(left) < 2.5 || wordsPerPiece(right) < 2.5) continue;
    if (!best || count > best.count) best = { left, right, count };
  }
  return best;
}

/** Every piece in the order a person reads them, in groups that share a right edge. */
function readingOrder(pieces: Piece[]): Piece[][] {
  const rows = toRows(pieces);
  const groups: Piece[][] = [];
  let plain: Piece[] = [];
  const close = () => {
    if (plain.length) groups.push(plain);
    plain = [];
  };
  for (let i = 0; i < rows.length; ) {
    const columns = splitColumns(rows.slice(i));
    if (columns) {
      close();
      groups.push(...readingOrder(columns.left), ...readingOrder(columns.right));
      i += columns.count;
      continue;
    }
    const row = rows[i++];
    plain.push({ ...row[0], text: row.map((p) => p.text).join(" "), x1: row[row.length - 1].x1 });
  }
  close();
  return groups;
}

export function blocksToHtml(blocks: Block[]): string {
  type Item = { kind: "p" | "ul" | "ol"; text: string };
  const items: Item[] = [];
  const pieces = blocks.flatMap((b, i) => b.paragraphs.flatMap((p) => p.lines).flatMap((l) => toPieces(l, i)));
  for (const group of readingOrder(pieces)) {
    let last: Piece | null = null;
    for (const row of group) {
      const right = Math.max(...group.filter((p) => p.block === row.block).map((p) => p.x1));
      const bullet = BULLET.exec(row.text);
      const number = NUMBER.exec(row.text);
      // A line carries on the one above when that one was full: this line's first word had no
      // room there. A shorter line, a gap or another text size starts something new.
      const wrapped =
        last !== null &&
        !bullet &&
        !number &&
        last.x1 + row.firstWord + row.size * 0.3 > right &&
        row.y0 - last.y1 < row.size * 0.9 &&
        Math.abs(row.size - last.size) < last.size * 0.25;
      if (wrapped) {
        items[items.length - 1].text += ` ${row.text}`;
      } else {
        const marker = bullet ?? number;
        items.push({ kind: bullet ? "ul" : number ? "ol" : "p", text: marker ? row.text.slice(marker[0].length) : row.text });
      }
      last = row;
    }
  }

  let html = "";
  for (let i = 0; i < items.length; i++) {
    const { kind, text } = items[i];
    if (kind === "p") {
      html += `<p>${withLinks(text)}</p>`;
      continue;
    }
    if (items[i - 1]?.kind !== kind) html += `<${kind}>`;
    html += `<li><p>${withLinks(text)}</p></li>`;
    if (items[i + 1]?.kind !== kind) html += `</${kind}>`;
  }
  return html;
}
