// Shared by both tabs: output formats, naming, page ranges and downloads.

export type Format = "image/png" | "image/jpeg" | "image/webp" | "image/avif";

export const FORMATS: { type: Format; label: string; ext: string; note: string }[] = [
  { type: "image/jpeg", label: "JPG", ext: "jpg", note: "Best for photos. No transparency." },
  { type: "image/png", label: "PNG", ext: "png", note: "Exact copy, keeps transparency. Large for photos." },
  { type: "image/webp", label: "WebP", ext: "webp", note: "Small files for websites, keeps transparency." },
  { type: "image/avif", label: "AVIF", ext: "avif", note: "Smaller still, but older apps can't open it." },
];
export const extOf = (type: Format) => FORMATS.find((f) => f.type === type)!.ext;

/** The formats this browser can save (it silently makes a PNG when it can't). */
export async function savableFormats(): Promise<Format[]> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const works = await Promise.all(
    FORMATS.map((f) => new Promise<boolean>((resolve) => canvas.toBlob((b) => resolve(b?.type === f.type), f.type))),
  );
  return FORMATS.filter((_, i) => works[i]).map((f) => f.type);
}

export function toBlob(canvas: HTMLCanvasElement, type: Format, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("The image is too large for the browser to save. Try a smaller size."))),
      type,
      quality / 100,
    ),
  );
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, "") || name;

/** Makes a name unique among those already used: "logo.png", "logo-2.png"… */
export function uniqueName(base: string, ext: string, used: Set<string>): string {
  let name = `${base}.${ext}`;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}.${ext}`;
  used.add(name.toLowerCase());
  return name;
}

/** "1-3, 5" -> pages 1, 2, 3, 5. Returns null when the text isn't a list of pages of this PDF. */
export function parsePages(text: string, count: number): number[] | null {
  const pages = new Set<number>();
  const parts = text.replace(/\s*[-–]\s*/g, "-").split(/[,;\s]+/).filter(Boolean);
  for (const part of parts) {
    // "5-" runs to the last page and "-3" starts from the first.
    const m = part.match(/^(\d*)(-?)(\d*)$/);
    if (!m || (!m[1] && !m[3])) return null;
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[3] ? Number(m[3]) : m[2] ? count : from;
    if (from < 1 || to > count || from > to) return null;
    for (let p = from; p <= to; p++) pages.add(p);
  }
  return [...pages].sort((a, b) => a - b);
}

/** Pages 1, 2, 3, 5 -> "1-3, 5". Expects them in order. */
export function formatPages(pages: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    let j = i;
    while (pages[j + 1] === pages[j] + 1) j++;
    parts.push(i === j ? `${pages[i]}` : `${pages[i]}-${pages[j]}`);
    i = j;
  }
  return parts.join(", ");
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One file is downloaded as it is, several as a ZIP. */
export async function downloadAll(files: { name: string; blob: Blob }[], zipName: string) {
  if (files.length === 1) return download(files[0].blob, files[0].name);
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.blob);
  // Images are already compressed, so just store them.
  download(await zip.generateAsync({ type: "blob", compression: "STORE" }), zipName);
}
