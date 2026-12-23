"use client";

import { useEffect, useRef, useState } from "react";
import Modal from "./modal";
import RichEditor from "./rich-editor";
import type { Note } from "./lib/db";
import { cleanHtml, messageText, rfqaHtml, rfqaParts, type RfqaParts } from "./lib/rfqa";

type RfqaNote = Pick<Note, "id" | "links" | "rfqa">;

/** "RFQA" button: builds the hand-off message for a note, shows it to check or edit, and copies it. */
export default function RfqaButton({
  getNote,
  compact = false,
}: {
  /** Called when opened so the editor can hand over unsaved links and notes too. */
  getNote: () => RfqaNote | Promise<RfqaNote>;
  compact?: boolean;
}) {
  const [shown, setShown] = useState(false);
  const [parts, setParts] = useState<RfqaParts | null>(null);
  /** The message as it's edited here, or null while it's as generated. */
  const [edited, setEdited] = useState<string | null>(null);
  const [resets, setResets] = useState(0); // a new editor for each, with the generated message
  const [copied, setCopied] = useState("");

  const run = useRef(0);
  const open = async () => {
    const id = ++run.current;
    setShown(true);
    setParts(null);
    setCopied("");
    // Reads the Front End page for its side menu, so this can take a few seconds.
    const p = await rfqaParts(await getNote());
    if (id !== run.current) return;
    setParts(p);
    setEdited(null);
  };
  const close = () => {
    run.current++;
    setShown(false);
    setParts(null);
  };

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(""), 1500);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy(rich: boolean) {
    if (!parts) return;
    const html = edited ?? rfqaHtml(parts);
    const text = messageText(html);
    try {
      if (rich && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": new Blob([text], { type: "text/plain" }),
            "text/html": new Blob([cleanHtml(html)], { type: "text/html" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(text);
      }
      setCopied(rich ? "Copied with links" : "Copied as plain text");
    } catch {
      setCopied("Copy failed");
    }
  }

  const warnings = parts
    ? [
        !parts.frontEnd && "No Front End link in this note.",
        !parts.clientFolder && "No Client Folder link in this note.",
        !parts.colors.length && "No colors: nothing is saved in the Color Palette tool yet.",
        !parts.frontEnd ? "No pages: they're read from the Front End link's side menu." : parts.pagesError,
      ].filter((w): w is string => !!w)
    : [];

  return (
    // Clicks and keys inside (the dialog too, through the portal) mustn't open or close the note card.
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => void open()}
        title="Generate the RFQA hand-off notes"
        className={`rounded-md border border-zinc-300 bg-[var(--raised)] font-bold text-[var(--ink)] ${
          compact ? "px-2 py-1 text-xs" : "px-3 py-1.5 text-sm"
        }`}
      >
        RFQA
      </button>
      {shown && (
        <Modal onClose={close} label="RFQA notes" className="max-w-xl">
          <div className="ui-titlebar px-4 py-2.5">
            <h2 className="flex-1">RFQA notes</h2>
            <button type="button" onClick={close} aria-label="Close" className="ui-bar-button">
              ✕
            </button>
          </div>
          {!parts ? (
            <p className="p-6 text-center text-sm text-zinc-500">
              <span className="mr-2 inline-block animate-spin">↻</span>Reading the side menu on the Front End page…
            </p>
          ) : (
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
            {warnings.length > 0 && (
              <ul className="list-disc rounded-md border border-amber-200 bg-amber-50 py-2 pl-7 pr-3 text-xs font-medium text-amber-800">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            <RichEditor key={resets} simple fieldLabel="RFQA message" content={rfqaHtml(parts)} minHeight="min-h-40 max-h-[46vh] overflow-y-auto" onChange={({ html }) => setEdited(html)} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto text-xs text-zinc-500">{copied}</span>
              {edited !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setEdited(null);
                    setResets(resets + 1);
                  }}
                  className="rounded-md border border-zinc-300 bg-[var(--raised)] px-3 py-1.5 text-sm font-bold">
                  Reset
                </button>
              )}
              <button type="button" onClick={() => copy(false)} className="rounded-md border border-zinc-300 bg-[var(--raised)] px-3 py-1.5 text-sm font-bold">
                Copy plain text
              </button>
              <button
                type="button"
                onClick={() => copy(true)}
                title="Linked words paste as links"
                className="bg-blue-600 px-3 py-1.5 text-sm text-white hover:bg-blue-700"
              >
                Copy with links
              </button>
            </div>
          </div>
          )}
        </Modal>
      )}
    </div>
  );
}
