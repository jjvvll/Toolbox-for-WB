"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useRef, useState } from "react";
import { askConfirm } from "@/components/ask-dialog";
import CopyButton from "@/components/copy-button";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { decodeCsv } from "@/lib/csv";
import { db, type ClientState, type TrackerEntry } from "../notes/lib/db";
import { flushEdits, useAutosave } from "../notes/lib/use-autosave";
import Modal from "../notes/modal";
import { NoteSyncBadge } from "../notes/sync-status";
import { smallButtonClass } from "./fields";
import type { Lookup } from "./lib/lookup";
import { parseName } from "./lib/model";
import { COLUMNS, COPY_KINDS, arrange, copyId, copyOf, fits, lengthOf, nameOf, promptClient, promptFor, rangeText, rangesFor, readCopyCsv, type CopyKind, type CopyRow, type PageCopy } from "./lib/page-copy";

const when = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** A client's bio, SEO and site verbiage: the prompts that make them, importing the CSVs, and the copy itself. */
export default function PageCopyDialog({ entry, lookup, onClose }: { entry: TrackerEntry; lookup: Lookup; onClose: () => void }) {
  const { client } = parseName(entry.name);
  const [kind, setKind] = useState<CopyKind>("seo");
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pasted, setPasted] = useState("");
  const [bio, setBio] = useState(entry.bio ?? "");
  const { queue } = useAutosave<TrackerEntry>((patch) => db.tracker.update(entry.id, patch));
  const fileRef = useRef<HTMLInputElement>(null);

  const { note } = lookup.resolve(entry);
  const full = useLiveQuery(() => (note ? db.notes.get(note.id) : undefined), [note?.id]);
  const records = useLiveQuery(() => db.client_state.bulkGet(COPY_KINDS.map((k) => copyId(entry.id, k.key))), [entry.id]);
  const saved = Object.fromEntries(COPY_KINDS.map((k, i) => [k.key, copyOf(records?.[i])])) as Record<CopyKind, PageCopy | null>;
  const copy = saved[kind];
  const prompt = promptFor(kind, promptClient({ ...entry, bio }, full));

  /** Reads everything first, so a bad file changes nothing. The new rows replace the old ones. */
  async function importAll(sources: { name: string; text: string }[]) {
    setMessage(null);
    try {
      const found = sources.map((s) => {
        try {
          return { ...readCopyCsv(s.text), file: s.name };
        } catch (err) {
          throw new Error(`${s.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      });
      if (new Set(found.map((f) => f.kind)).size < found.length) throw new Error("Those files are the same kind. Import one SEO file and one verbiage file at most.");
      await flushEdits(); // or a change still waiting would be saved over the new rows
      const now = await db.client_state.bulkGet(found.map((f) => copyId(entry.id, f.kind)));
      const label = (k: CopyKind) => COPY_KINDS.find((x) => x.key === k)!.label;
      const edited = found.filter((_, i) => copyOf(now[i])?.edited).map((f) => label(f.kind));
      if (edited.length && !(await askConfirm({ title: `Replace the ${edited.join(" and ")}?`, message: "You changed it here since the last import. The new file replaces those changes too.", confirmLabel: "Replace it" }))) return;
      const importedAt = Date.now();
      await db.client_state.bulkPut(
        found.map((f): ClientState => ({ id: copyId(entry.id, f.kind), client: entry.id, kind: f.kind, value: { rows: f.rows, importedAt, file: f.file } satisfies PageCopy, updatedAt: importedAt })),
      );
      // From now on this website holds the client's page copy, even if they get another one.
      if ((await db.tracker.get(entry.id))?.bio === undefined) await db.tracker.update(entry.id, { bio: "" });
      setKind(found[0].kind);
      setPasted("");
      setMessage({ text: found.map((f, i) => `${label(f.kind)}: ${f.rows.length} rows imported${copyOf(now[i]) ? ", replacing the old ones" : ""}.`).join(" ") });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : String(err), bad: true });
    }
  }
  const importFiles = async (files: File[]) => files.length > 0 && importAll(await Promise.all(files.map(async (f) => ({ name: f.name, text: decodeCsv(await f.arrayBuffer()) }))));

  return (
    <Modal onClose={onClose} label={`Page copy of ${client}`} className="max-w-4xl">
      <div className="ui-titlebar flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
        <h2 className="mr-auto text-base">Page copy · {client || "(no name)"}</h2>
        {copy && <NoteSyncBadge noteId={copyId(entry.id, kind)} table="client_state" />}
      </div>
      <div
        className="flex min-h-0 flex-col gap-4 overflow-y-auto p-5"
        onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
        onDrop={(e) => {
          if (!e.dataTransfer.files.length) return;
          e.preventDefault();
          void importFiles([...e.dataTransfer.files]);
        }}
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="copy-bio" className="text-sm font-medium">
              Agent bio
            </label>
            {bio.trim() && <NoteSyncBadge noteId={entry.id} table="tracker" />}
          </div>
          <textarea
            id="copy-bio"
            rows={3}
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              queue({ bio: e.target.value });
            }}
            placeholder="Paste the agent's or team's bio. Both prompts include it."
            className={`${inputClass} field-sizing-content mt-1 max-h-48 min-h-20 resize-none`}
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <div role="group" aria-label="Show" className="mr-auto flex gap-1.5">
            {COPY_KINDS.map((k) => (
              <button key={k.key} type="button" aria-pressed={kind === k.key} className={`ui-chip ${kind === k.key ? "ui-chip-on" : ""}`} onClick={() => setKind(k.key)}>
                {k.label}
                {saved[k.key] && <span className="ml-1.5 text-xs opacity-70">{saved[k.key]!.rows.length}</span>}
              </button>
            ))}
          </div>
          <CopyButton key={kind} text={prompt} label={kind === "seo" ? "Copy SEO prompt" : "Copy verbiage prompt"} />
          <button type="button" className={copy ? smallButtonClass : primaryButtonClass} onClick={() => fileRef.current?.click()}>
            Import CSV
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv"
            multiple
            hidden
            aria-label="Page copy CSV"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = ""; // so the same file can be picked again
              void importFiles(files);
            }}
          />
        </div>
        {message && (
          <p role={message.bad ? "alert" : "status"} className={message.bad ? errorClass : "ui-box px-3 py-2 text-sm"}>
            {message.text}
          </p>
        )}
        <div className="flex flex-col gap-2 text-xs">
          <details>
            <summary className="cursor-pointer text-[var(--soft)] hover:text-[var(--ink)]">See the prompt</summary>
            <pre className="ui-box mt-2 max-h-80 overflow-auto whitespace-pre-wrap p-3 font-sans text-xs">{prompt}</pre>
          </details>
          <details>
            <summary className="cursor-pointer text-[var(--soft)] hover:text-[var(--ink)]">Paste the CSV text instead of a file</summary>
            <textarea rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} aria-label="CSV text" spellCheck={false} className={`${inputClass} mt-2 font-mono text-xs`} />
            <button type="button" className={`${smallButtonClass} mt-1`} disabled={!pasted.trim()} onClick={() => void importAll([{ name: "Pasted text", text: pasted }])}>
              Import the text
            </button>
          </details>
        </div>

        {records && !copy && (
          <p className="rounded-md border border-dashed border-zinc-300 px-6 py-10 text-center text-sm text-zinc-500">
            Nothing here yet. Paste the bio above and copy the prompt into your AI. Add what the internal tool gave you at the end, then import the CSV you get back (or drop it here). It can be both files at once.
          </p>
        )}
        {copy && <Rows key={`${kind}:${copy.importedAt}`} id={copyId(entry.id, kind)} kind={kind} copy={copy} />}
      </div>
      <div className="flex border-t border-[var(--line)] px-5 py-3">
        <button type="button" className={smallButtonClass} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}

/** The imported rows, to copy from or correct. Saves as you type. */
function Rows({ id, kind, copy }: { id: string; kind: CopyKind; copy: PageCopy }) {
  const [rows, setRows] = useState(copy.rows);
  const [find, setFind] = useState("");
  const { queue } = useAutosave<ClientState>((patch) => db.client_state.update(id, patch));
  const change = (index: number, key: string, value: string) => {
    const next = rows.map((r, i) => (i === index ? { ...r, [key]: value } : r));
    setRows(next);
    queue({ value: { ...copy, rows: next, edited: true } satisfies PageCopy });
  };
  const columns = COLUMNS[kind].slice(1);
  const off = (row: CopyRow) => columns.filter((c) => ((r) => r && !fits(row[c.key] ?? "", r))(rangesFor(kind, c, row))).length;
  const wrong = rows.reduce((n, r) => n + off(r), 0);
  const q = find.trim().toLowerCase();
  const groups = arrange(kind, rows)
    .map((g) => ({ ...g, rows: g.rows.filter(({ row }) => !q || nameOf(kind, row).toLowerCase().includes(q)) }))
    .filter((g) => g.rows.length);

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a page…" aria-label="Find a page" className={`${inputClass} max-w-64`} />
        <p className="text-xs text-[var(--soft)]">
          {copy.file}, imported {when.format(copy.importedAt)}
          {wrong > 0 && <span className="font-semibold text-[var(--danger)]"> · {wrong} outside the length limits</span>}
        </p>
      </div>
      {groups.length === 0 && <p className="text-sm text-[var(--soft)]">No page with that name.</p>}
      {groups.map((g) => (
        <section key={g.group} className="flex flex-col gap-3">
          {g.group && <h3 className="text-sm text-[var(--accent)]">{g.group}</h3>}
          {g.rows.map(({ row, index }) => (
            <div key={index} className="ui-box p-3">
              <h4 className="text-sm font-semibold">{nameOf(kind, row)}</h4>
              {columns.map((c) => {
                const value = row[c.key] ?? "";
                const ranges = rangesFor(kind, c, row);
                const field = `copy-${index}-${c.key}`;
                return (
                  <div key={c.key} className="mt-2">
                    <span className="flex items-baseline justify-between gap-2 text-xs text-[var(--soft)]">
                      <label htmlFor={field}>{c.heading}</label>
                      {ranges && (
                        <span className={`tabular-nums ${fits(value, ranges) ? "" : "font-semibold text-[var(--danger)]"}`}>
                          {lengthOf(value)} characters{!fits(value, ranges) && `, should be ${rangeText(ranges)}`}
                        </span>
                      )}
                    </span>
                    <div className="mt-1 flex items-start gap-1.5">
                      <textarea id={field} rows={1} value={value} onChange={(e) => change(index, c.key, e.target.value)} className={`${inputClass} field-sizing-content min-h-0 resize-none`} />
                      {value.trim() && <CopyButton text={value.trim()} name={`${c.heading} of ${nameOf(kind, row)}`} className="shrink-0 whitespace-nowrap" />}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      ))}
    </>
  );
}
