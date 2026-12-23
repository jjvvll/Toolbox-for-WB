import type * as PdfJs from "pdfjs-dist";

export type CoverFormat = "image/png" | "image/jpeg" | "image/webp";

let pdfjsPromise: Promise<{ pdfjs: typeof PdfJs; worker: PdfJs.PDFWorker }> | null = null;

// Loads pdfjs-dist lazily so it only ever runs in the browser. One worker is
// created and passed to every document explicitly: pdf.js then never tears it
// down when a document is destroyed, so several PDFs can render at once.
function loadPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
      const port = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url), {
        type: "module",
      });
      return { pdfjs, worker: pdfjs.PDFWorker.create({ port }) };
    });
  }
  return pdfjsPromise;
}

export function canvasToBlob(canvas: HTMLCanvasElement, format: CoverFormat, quality = 0.92): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Canvas export failed"))),
      format,
      quality,
    ),
  );
}

/**
 * Renders page 1 of a PDF to a canvas. The scale is at least `minScale`, and high
 * enough for the result to be `minWidth` pixels wide when that's given.
 */
export async function renderPdfFirstPage(
  file: File,
  { minScale = 1, minWidth = 0 }: { minScale?: number; minWidth?: number } = {},
): Promise<{ canvas: HTMLCanvasElement; pageCount: number }> {
  const { pdfjs, worker } = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, worker });
  const pdf = await task.promise;

  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.max(minScale, minWidth / base.width) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);

    // JPEG has no alpha channel, so paint white instead of transparent black.
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    page.cleanup();
    return { canvas, pageCount: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

export async function renderPdfCover(
  file: File,
  { scale = 2, format = "image/png" as CoverFormat, quality = 0.92 } = {},
): Promise<{ blob: Blob; width: number; height: number; pageCount: number }> {
  const { canvas, pageCount } = await renderPdfFirstPage(file, { minScale: scale });
  const blob = await canvasToBlob(canvas, format, quality);
  return { blob, width: canvas.width, height: canvas.height, pageCount };
}

/** Browsers fail to draw canvases much larger than this. */
const MAX_PIXELS = 100_000_000;

/** An open PDF whose pages can be drawn one by one. Call `close` when done with it. */
export type OpenPdf = {
  pageCount: number;
  /**
   * Draws page `number` (from 1) at `scale` (1 = 72 dpi), or `width` pixels wide. A page too big
   * for the browser is drawn as large as it can be, and `reduced` is true.
   */
  renderPage(number: number, size: { scale: number } | { width: number }): Promise<{ canvas: HTMLCanvasElement; reduced: boolean }>;
  close(): Promise<void>;
};

export async function openPdf(file: File): Promise<OpenPdf> {
  const { pdfjs, worker } = await loadPdfJs();
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), worker });
  let pdf: PdfJs.PDFDocumentProxy;
  try {
    pdf = await task.promise;
  } catch (err) {
    await task.destroy();
    const name = err instanceof Error ? err.name : "";
    if (name === "PasswordException") throw new Error("This PDF is locked with a password. Save an unlocked copy first.");
    if (name === "InvalidPDFException") throw new Error("This isn't a PDF, or the file is damaged.");
    throw err;
  }
  return {
    pageCount: pdf.numPages,
    async renderPage(number, size) {
      const page = await pdf.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const wanted = "scale" in size ? size.scale : size.width / base.width;
      const largest = Math.sqrt(MAX_PIXELS / (base.width * base.height));
      const viewport = page.getViewport({ scale: Math.min(wanted, largest) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      await page.render({ canvas, viewport, background: "#ffffff" }).promise;
      page.cleanup();
      return { canvas, reduced: wanted > largest };
    },
    async close() {
      await task.destroy();
    },
  };
}
