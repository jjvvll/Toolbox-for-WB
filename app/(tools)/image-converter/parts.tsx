"use client";

import { useId, useRef, useState } from "react";
import { FORMATS, type Format } from "./convert";

export const labelClass = "flex flex-col gap-1 text-xs font-medium text-zinc-600";
export const fieldClass = "rounded-md border border-zinc-300 bg-background px-2 py-1.5 text-sm text-foreground";
export const buttonClass = "border border-zinc-300 px-3 py-1.5 text-sm font-medium hover:bg-zinc-100 disabled:opacity-50";

export function DropZone({
  accept,
  multiple = false,
  text,
  button,
  compact,
  onFiles,
}: {
  accept: string;
  multiple?: boolean;
  text: string;
  button: string;
  compact: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
      }}
      className={`flex flex-wrap items-center justify-center gap-3 rounded-xl border-2 border-dashed px-4 text-center text-sm transition-colors ${
        compact ? "py-3" : "py-10"
      } ${dragging ? "border-blue-500 bg-blue-50" : "border-zinc-300"}`}
    >
      <span className="min-w-0 break-words text-zinc-600">{text}</span>
      <button type="button" onClick={() => input.current?.click()} className="bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700">
        {button}
      </button>
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </div>
  );
}

/** Format choices plus the quality slider for the formats that have one. */
export function FormatPicker({
  formats,
  format,
  quality,
  onFormat,
  onQuality,
}: {
  formats: Format[];
  format: Format;
  quality: number;
  onFormat: (f: Format) => void;
  onQuality: (q: number) => void;
}) {
  const id = useId();
  return (
    <>
      <fieldset className={labelClass}>
        <legend className="mb-1">Convert to</legend>
        <span className="flex flex-wrap gap-1.5">
          {FORMATS.filter((f) => formats.includes(f.type)).map((f) => (
            <label
              key={f.type}
              className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[var(--accent)] ${
                format === f.type ? "border-blue-600 bg-blue-600 text-white" : "border-zinc-300 bg-[var(--raised)] text-foreground hover:border-zinc-400"
              }`}
            >
              <input type="radio" name={id} checked={format === f.type} onChange={() => onFormat(f.type)} className="sr-only" />
              {f.label}
            </label>
          ))}
        </span>
        <span className="font-normal text-zinc-500">{FORMATS.find((f) => f.type === format)!.note}</span>
      </fieldset>
      {format !== "image/png" && (
        <label className={labelClass}>
          Quality: {quality}
          <input type="range" min={30} max={100} value={quality} onChange={(e) => onQuality(Number(e.target.value))} />
          <span className="font-normal text-zinc-500">Lower makes smaller files.</span>
        </label>
      )}
    </>
  );
}
