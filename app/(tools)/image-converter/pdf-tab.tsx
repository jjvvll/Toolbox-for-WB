"use client";

import { useEffect, useRef, useState } from "react";
import { errorClass, primaryButtonClass } from "@/components/ui";
import { openPdf, type OpenPdf } from "@/lib/render-pdf-cover";
import { baseName, downloadAll, extOf, formatPages, parsePages, toBlob, type Format } from "./convert";
import { DropZone, FormatPicker, buttonClass, fieldClass, labelClass } from "./parts";

const THUMB_WIDTH = 220;
const SIZES = [
  { dpi: 96, label: "Screen (96 dpi)" },
  { dpi: 150, label: "Website (150 dpi)" },
  { dpi: 200, label: "Sharp (200 dpi)" },
  { dpi: 300, label: "Print (300 dpi)" },
];

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A page preview, drawn once it scrolls near the screen. */
function PageThumb({ pdf, page, selected, onToggle }: { pdf: OpenPdf; page: number; selected: boolean; onToggle: (range: boolean) => void }) {
  const box = useRef<HTMLButtonElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let gone = false;
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        seen.disconnect();
        pdf
          .renderPage(page, { width: THUMB_WIDTH })
          .then(({ canvas }) => !gone && setSrc(canvas.toDataURL("image/jpeg", 0.8)))
          .catch(() => !gone && setFailed(true));
      },
      { rootMargin: "300px" },
    );
    seen.observe(box.current!);
    return () => {
      gone = true;
      seen.disconnect();
    };
  }, [pdf, page]);

  return (
    <button
      ref={box}
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-label={`Page ${page}`}
      onClick={(e) => onToggle(e.shiftKey)}
      className={`flex w-full flex-col gap-1.5 border p-2 text-xs font-medium ${
        selected ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-zinc-300 bg-[var(--box)] hover:border-zinc-400"
      }`}
    >
      <span className="flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded bg-[var(--well)]">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- drawn in the browser
          <img src={src} alt="" className="max-h-full max-w-full object-contain" />
        ) : (
          <span className="text-zinc-500">{failed ? "No preview" : "…"}</span>
        )}
      </span>
      <span className="flex w-full items-center justify-center gap-1.5">
        <span
          aria-hidden
          className={`flex h-4 w-4 items-center justify-center rounded border text-[11px] leading-none ${
            selected ? "border-blue-600 bg-blue-600 text-white" : "border-[var(--control)]"
          }`}
        >
          {selected && "✓"}
        </span>
        Page {page}
      </span>
    </button>
  );
}

export default function PdfTab({ formats }: { formats: Format[] }) {
  const [doc, setDoc] = useState<{ pdf: OpenPdf; name: string } | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [text, setText] = useState("");
  const [format, setFormat] = useState<Format>("image/jpeg");
  const [quality, setQuality] = useState(90);
  const [dpi, setDpi] = useState(150);
  const [progress, setProgress] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastClicked = useRef<number | null>(null);

  useEffect(() => () => void doc?.pdf.close(), [doc]);

  /** Pages picked on the previews or with the buttons: the text field follows. */
  function select(pages: number[]) {
    setSelected(pages);
    setText(formatPages(pages));
    setNotice(null);
  }

  async function open(file: File) {
    if (progress) return;
    if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
      setError("Please choose a PDF. Images go in the Images tab.");
      return;
    }
    setError(null);
    setProgress("Opening…");
    try {
      const pdf = await openPdf(file);
      setDoc({ pdf, name: baseName(file.name) });
      lastClicked.current = null;
      select(pdf.pageCount === 1 ? [1] : []);
    } catch (err) {
      setError(`${file.name}: ${message(err)}`);
    }
    setProgress(null);
  }

  function toggle(page: number, range: boolean) {
    const next = new Set(selected);
    const from = lastClicked.current;
    if (range && from !== null) for (let p = Math.min(from, page); p <= Math.max(from, page); p++) next.add(p);
    else if (next.has(page)) next.delete(page);
    else next.add(page);
    lastClicked.current = page;
    select([...next].sort((a, b) => a - b));
  }

  async function convert() {
    if (!doc) return;
    setError(null);
    setNotice(null);
    const files: { name: string; blob: Blob }[] = [];
    const failures: string[] = [];
    const digits = String(doc.pdf.pageCount).length;
    let reduced = 0;
    for (const [n, page] of selected.entries()) {
      setProgress(`Converting ${n + 1} of ${selected.length}…`);
      try {
        const drawn = await doc.pdf.renderPage(page, { scale: dpi / 72 });
        if (drawn.reduced) reduced++;
        const blob = await toBlob(drawn.canvas, format, quality);
        files.push({ name: `${doc.name}-page-${String(page).padStart(digits, "0")}.${extOf(format)}`, blob });
      } catch (err) {
        failures.push(`Page ${page}: ${message(err)}`);
      }
    }
    if (files.length) {
      setProgress("Saving…");
      try {
        await downloadAll(files, `${doc.name}-pages.zip`);
        setNotice(
          `Downloaded ${plural(files.length, "page")}${files.length > 1 ? " in a ZIP" : ""}.` +
            (reduced ? ` ${plural(reduced, "very large page")} saved at a lower dpi so the browser could draw it.` : ""),
        );
      } catch (err) {
        failures.push(`Download failed: ${message(err)}`);
      }
    }
    if (failures.length) setError(failures.join(" "));
    setProgress(null);
  }

  const count = doc?.pdf.pageCount ?? 0;
  const invalid = !!text.trim() && !parsePages(text, count);

  return (
    <div className="flex flex-col gap-5">
      <DropZone
        accept="application/pdf,.pdf"
        compact={!!doc}
        text={doc ? `${doc.name}.pdf, ${plural(count, "page")}` : "Drop a PDF here, or"}
        button={doc ? "Choose another" : "Choose PDF"}
        onFiles={(files) => void open(files[0])}
      />

      {error && (
        <p role="alert" className={errorClass}>
          {error}
        </p>
      )}
      {!doc && progress && (
        <p role="status" className="text-sm text-zinc-600">
          {progress}
        </p>
      )}

      {doc && (
        <>
          <section className="ui-box grid gap-x-6 gap-y-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className={labelClass}>
              <label htmlFor="pages">Pages</label>
              <span className="flex gap-2">
                <input
                  id="pages"
                  value={text}
                  placeholder="e.g. 1-3, 5"
                  aria-invalid={invalid}
                  aria-describedby="pages-help"
                  onChange={(e) => {
                    setText(e.target.value);
                    setNotice(null);
                    const pages = parsePages(e.target.value, count);
                    if (pages) setSelected(pages);
                  }}
                  className={`${fieldClass} min-w-0 flex-1`}
                />
                <button type="button" onClick={() => select(Array.from({ length: count }, (_, i) => i + 1))} className={`${buttonClass} !px-2 !text-xs`}>
                  All
                </button>
                <button type="button" onClick={() => select([])} className={`${buttonClass} !px-2 !text-xs`}>
                  None
                </button>
              </span>
              <span id="pages-help" className={`font-normal ${invalid ? "text-red-600" : "text-zinc-500"}`}>
                {invalid ? `Use page numbers from 1 to ${count}, like 1-3, 5.` : "Type them, or click the pages below. Shift+click picks a run."}
              </span>
            </div>
            <FormatPicker formats={formats} format={format} quality={quality} onFormat={setFormat} onQuality={setQuality} />
            <label className={labelClass}>
              Size
              <select value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className={fieldClass}>
                {SIZES.map((s) => (
                  <option key={s.dpi} value={s.dpi}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={convert} disabled={!!progress || !selected.length || invalid} className={primaryButtonClass}>
              {progress ?? (selected.length ? `Convert and download ${plural(selected.length, "page")}` : "Pick pages to convert")}
            </button>
            <span role="status" className="text-sm text-zinc-600">
              {notice}
            </span>
          </div>

          <div role="group" aria-label="Pages" className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: count }, (_, i) => i + 1).map((page) => (
              <PageThumb key={page} pdf={doc.pdf} page={page} selected={selected.includes(page)} onToggle={(range) => toggle(page, range)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
