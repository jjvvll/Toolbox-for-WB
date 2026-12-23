"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { errorClass, primaryButtonClass } from "@/components/ui";
import { formatBytes } from "../folder-thumbnails/lib/scan";
import { baseName, download, downloadAll, extOf, toBlob, uniqueName, type Format } from "./convert";
import { DropZone, FormatPicker, buttonClass, fieldClass, labelClass } from "./parts";

type Result = { blob: Blob; name: string; key: string };
type Item = {
  id: string;
  file: File;
  url: string;
  img?: HTMLImageElement;
  width: number;
  height: number;
  error?: string;
  result?: Result;
};

type Resize = "none" | "width" | "height" | "percent";

const MAX_SIDE = 16_000;
/** An SVG has no pixels of its own, so it is drawn at least this wide. */
const SVG_WIDTH = 1200;

const isImage = (f: File) => f.type.startsWith("image/") || /\.(hei[cf]|avif|svg|ico|bmp)$/i.test(f.name);
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

async function readImage(file: File, url: string): Promise<Partial<Item>> {
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    return {
      error: /\.hei[cf]$/i.test(file.name)
        ? "This browser can't open HEIC photos. Export it as JPG from the phone first."
        : "The browser can't open this file as an image.",
    };
  }
  let { naturalWidth: width, naturalHeight: height } = img;
  if (file.type === "image/svg+xml" && width < SVG_WIDTH) {
    height = Math.round((SVG_WIDTH * (height || 1)) / (width || 1));
    width = SVG_WIDTH;
  }
  return { img, width, height };
}

export default function ImagesTab({ formats, active }: { formats: Format[]; active: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [format, setFormat] = useState<Format>("image/jpeg");
  const [quality, setQuality] = useState(85);
  const [resize, setResize] = useState<Resize>("none");
  const [size, setSize] = useState(1600);
  const [backdrop, setBackdrop] = useState("#ffffff");
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const urls = useRef(new Set<string>());

  useEffect(() => {
    const live = urls.current;
    return () => live.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const add = useCallback((files: File[]) => {
    const images = files.filter(isImage);
    const others = files.filter((f) => !isImage(f));
    setError(
      !others.length
        ? null
        : others.some((f) => /\.pdf$/i.test(f.name))
          ? "PDFs go in the PDF pages tab."
          : `Skipped, not an image: ${others.map((f) => f.name).join(", ")}`,
    );
    for (const file of images) {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      const id = crypto.randomUUID();
      setItems((prev) => [...prev, { id, file, url, width: 0, height: 0 }]);
      void readImage(file, url).then((read) => setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...read } : it))));
    }
  }, []);

  // Paste an image from the clipboard anywhere on the page.
  useEffect(() => {
    if (!active) return;
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest("textarea, input, [contenteditable]")) return;
      const files = [...(e.clipboardData?.files ?? [])].filter(isImage);
      if (!files.length) return;
      e.preventDefault();
      add(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [add, active]);

  const outputSize = (it: Item) => {
    // The limits never enlarge an image (it would only get blurry); a percentage may.
    const wanted =
      resize === "width" ? Math.min(1, size / it.width) : resize === "height" ? Math.min(1, size / it.height) : resize === "percent" ? size / 100 : 1;
    const scale = Math.min(wanted, MAX_SIDE / Math.max(it.width, it.height));
    return { width: Math.max(1, Math.round(it.width * scale)), height: Math.max(1, Math.round(it.height * scale)) };
  };
  // Results made with other settings no longer count.
  const key = [format, format === "image/png" || quality, resize, resize === "none" || size, format !== "image/jpeg" || backdrop].join("|");
  const ready = items.filter((it) => it.img);
  const done = ready.flatMap((it) => (it.result?.key === key ? [{ it, result: it.result }] : []));
  const left = ready.length - done.length;

  async function convertAll() {
    setError(null);
    const failures: string[] = [];
    const used = new Set(done.map((d) => d.result.name.toLowerCase()));
    const todo = ready.filter((it) => it.result?.key !== key);
    for (const [n, it] of todo.entries()) {
      setProgress(`Converting ${n + 1} of ${todo.length}…`);
      try {
        const { width, height } = outputSize(it);
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("The image is too large for the browser to draw. Try a smaller size.");
        if (format === "image/jpeg") {
          ctx.fillStyle = backdrop;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(it.img!, 0, 0, width, height);
        const blob = await toBlob(canvas, format, quality);
        const result = { blob, name: uniqueName(baseName(it.file.name), extOf(format), used), key };
        setItems((prev) => prev.map((p) => (p.id === it.id ? { ...p, result } : p)));
      } catch (err) {
        failures.push(`${it.file.name}: ${message(err)}`);
      }
    }
    if (failures.length) setError(failures.join(" "));
    setProgress(null);
  }

  function remove(gone: Item[]) {
    for (const it of gone) {
      URL.revokeObjectURL(it.url);
      urls.current.delete(it.url);
    }
    setItems((prev) => prev.filter((it) => !gone.some((g) => g.id === it.id)));
  }

  const saved = done.reduce((n, d) => n + d.it.file.size - d.result.blob.size, 0);

  return (
    <div className="flex flex-col gap-5">
      <DropZone
        accept="image/*,.heic,.heif"
        multiple
        compact={items.length > 0}
        text={items.length ? "Drop more images here, paste with Ctrl+V, or" : "Drop images here, paste with Ctrl+V, or"}
        button="Choose images"
        onFiles={add}
      />

      <section className="ui-box grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <FormatPicker formats={formats} format={format} quality={quality} onFormat={setFormat} onQuality={setQuality} />
        <div className={labelClass}>
          <label htmlFor="resize">Size</label>
          <div className="flex gap-2">
            <select
              id="resize"
              value={resize}
              onChange={(e) => {
                const next = e.target.value as Resize;
                setResize(next);
                if (next === "percent") setSize(50);
                else if (resize === "percent") setSize(1600);
              }}
              className={`${fieldClass} min-w-0 flex-1`}
            >
              <option value="none">Same as original</option>
              <option value="width">Limit width</option>
              <option value="height">Limit height</option>
              <option value="percent">Percent</option>
            </select>
            {resize !== "none" && (
              <span className="flex items-center gap-1">
                <input
                  key={`${resize}${size}`}
                  type="number"
                  min={1}
                  max={resize === "percent" ? 400 : MAX_SIDE}
                  defaultValue={size}
                  onBlur={(e) => setSize(Math.min(resize === "percent" ? 400 : MAX_SIDE, Math.max(1, Math.round(Number(e.target.value)) || size)))}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                  aria-label={resize === "percent" ? "Percent" : "Pixels"}
                  className={`${fieldClass} w-20`}
                />
                {resize === "percent" ? "%" : "px"}
              </span>
            )}
          </div>
        </div>
        {format === "image/jpeg" && (
          <label className={labelClass}>
            Color behind transparent areas
            <input
              type="color"
              value={backdrop}
              onChange={(e) => setBackdrop(e.target.value)}
              className="h-8 w-12 cursor-pointer rounded border border-zinc-300 bg-transparent"
            />
          </label>
        )}
      </section>

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}

      {items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {left > 0 || !ready.length ? (
              <button type="button" onClick={convertAll} disabled={!!progress || !ready.length} className={primaryButtonClass}>
                {progress ?? `Convert ${left} image${left === 1 ? "" : "s"}`}
              </button>
            ) : (
              <button
                type="button"
                disabled={!!progress}
                onClick={() =>
                  void downloadAll(
                    done.map((d) => d.result),
                    "converted-images.zip",
                  ).catch((err) => setError(`Download failed: ${message(err)}`))
                }
                className={primaryButtonClass}
              >
                {done.length === 1 ? "Download" : `Download all ${done.length} as ZIP`}
              </button>
            )}
            <button type="button" onClick={() => remove(items)} disabled={!!progress} className={buttonClass}>
              Clear
            </button>
            <span role="status" className="text-sm text-zinc-600">
              {done.length > 0 && !progress && saved !== 0 && `${formatBytes(Math.abs(saved))} ${saved > 0 ? "smaller" : "larger"} in total`}
            </span>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((it) => {
              const result = it.result?.key === key ? it.result : undefined;
              const target = it.img ? outputSize(it) : null;
              return (
                <li key={it.id} className="ui-box flex items-center gap-3 p-2.5">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-md border border-zinc-200 bg-[var(--well)]">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local blob: preview */}
                    {it.img && <img src={it.url} alt="" className="max-h-full max-w-full object-contain" />}
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <p className="truncate text-sm font-medium" title={it.file.name}>
                      {result?.name ?? it.file.name}
                    </p>
                    {it.error && <p className="text-red-600">{it.error}</p>}
                    {target && (
                      <>
                        <p className="text-zinc-500">
                          {it.width}×{it.height}
                          {(target.width !== it.width || target.height !== it.height) && ` to ${target.width}×${target.height}`}
                        </p>
                        <p className="text-zinc-500">
                          {formatBytes(it.file.size)}
                          {result && <span className="font-medium text-foreground"> to {formatBytes(result.blob.size)}</span>}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button
                      type="button"
                      onClick={() => remove([it])}
                      disabled={!!progress}
                      aria-label={`Remove ${it.file.name}`}
                      className="px-1.5 py-0.5 text-xs text-zinc-500 hover:bg-zinc-100"
                    >
                      ✕
                    </button>
                    {result && (
                      <button type="button" onClick={() => download(result.blob, result.name)} aria-label={`Download ${result.name}`} className={`${buttonClass} !px-2 !py-1 !text-xs`}>
                        ⬇ Save
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
