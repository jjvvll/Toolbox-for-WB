"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { memo, useMemo, useRef, useState } from "react";
import SuggestInput from "@/components/suggest-input";
import DmcaNotice from "./dmca-notice";
import { CopyButton, Section, href, isUrl, smallIcon } from "./note-form";
import RichEditor from "./rich-editor";
import {
  COMPLIANCE_PARTS,
  EMPTY_COMPLIANCE_PART,
  complianceEntries,
  complianceOf,
  db,
  updateNote,
  type Compliance,
  type ComplianceEntry,
  type ComplianceKey,
  type Note,
} from "./lib/db";
import { GUIDES_ID, indexGuides, nameKey, pageCount, readGuides, samePage, shortTitle, type GuideIndex, type GuidePage, type Guides } from "./lib/guides";
import { noteEdited } from "./lib/sync";
import { useAutosave } from "./lib/use-autosave";

/**
 * Page 2 of the note window: compliance guidelines in three parts (state, MLS, brokerage).
 * Each part lists its states / MLSs / brokerages (usually one), each with a name and its own
 * link, then a big editor to paste the guidelines into. Picking a name fills in its link, once the
 * Notion exports have been imported. Highlight the parts that matter and they show up in the
 * checklist beside the window, grouped by part.
 */
const CompliancePage = memo(function CompliancePage({ note }: { note: Note }) {
  // The editors read their text once, when they mount.
  const [initial] = useState(() => complianceOf(note));
  // Names and links, shown in inputs (the guidelines live in the editors).
  const [parts, setParts] = useState(initial);
  // Latest values, including edits not saved yet: each save sends all three parts.
  const latest = useRef<Compliance>(initial);
  const { queue } = useAutosave<Note>((patch) => updateNote(note.id, patch));
  // Undefined while loading, null when they haven't been imported.
  const guides = useLiveQuery(() => db.client_state.get(GUIDES_ID).then((r) => (r?.value as Guides | null | undefined) ?? null), []);
  const index = useMemo(() => Object.fromEntries(COMPLIANCE_PARTS.map((p) => [p.key, guides?.[p.key] && indexGuides(p.key, guides[p.key]!)])) as Partial<Record<ComplianceKey, GuideIndex>>, [guides]);

  const save = (next: Compliance) => {
    latest.current = next;
    noteEdited(note.id);
    queue({ compliance: next });
  };
  // Saving entries drops the older one-link / titles fields: entries replace them.
  const setEntries = (key: ComplianceKey, entries: ComplianceEntry[]) => {
    const next = { ...latest.current, [key]: { notes: latest.current[key]?.notes ?? "", entries } };
    save(next);
    setParts(next);
  };
  const setNotes = (key: ComplianceKey, notes: string) =>
    save({ ...latest.current, [key]: { ...EMPTY_COMPLIANCE_PART, ...latest.current[key], notes } });

  return (
    <div className="flex flex-col gap-4">
      {guides !== undefined && <GuideImport guides={guides} />}
      {COMPLIANCE_PARTS.map((p) => (
        <Section key={p.key} title={p.label}>
          <EntryRows part={p.key} item={p.item} guides={index[p.key]} entries={complianceEntries(parts[p.key])} onChange={(entries) => setEntries(p.key, entries)} />
          <RichEditor
            key={`${note.id}-compliance-${p.key}`}
            fieldId={`${note.id}-compliance-${p.key}`}
            fieldLabel={p.label}
            content={initial[p.key]?.notes ?? ""}
            minHeight="min-h-28"
            placeholder={`Paste the ${p.label.toLowerCase()} guidelines here, then highlight what you need to implement…`}
            onChange={({ html }) => setNotes(p.key, html)}
          />
        </Section>
      ))}
    </div>
  );
});
export default CompliancePage;

/** Brings in the guideline links, from Notion's export files. Importing again replaces the parts that are in them. */
function GuideImport({ guides }: { guides: Guides | null }) {
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const counts = (g: Guides) => COMPLIANCE_PARTS.filter((p) => g[p.key]).map((p) => `${pageCount(g[p.key])} ${p.item}`).join(", ");

  async function importFiles(files: File[]) {
    if (!files.length) return;
    try {
      const found = await readGuides(files);
      if (!counts(found)) throw new Error("No guideline links in there. Pick the files Notion exported for State, MLS and Brokerages.");
      await db.transaction("rw", db.client_state, async () => {
        const now = (await db.client_state.get(GUIDES_ID))?.value as Guides | null | undefined;
        await db.client_state.put({ id: GUIDES_ID, client: "", kind: "guides", value: { ...now, ...found } satisfies Guides, updatedAt: Date.now() });
      });
      setMessage({ text: `Saved ${counts(found)} links.` });
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Those files couldn't be read.", bad: true });
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--soft)]">
      <p role="status" className={message?.bad ? "font-bold text-[var(--danger)]" : undefined}>
        {message?.text ?? (guides ? "Pick a name and its link fills in." : "Import your Notion exports, then picking a name fills in its link.")}
      </p>
      <button type="button" onClick={() => fileRef.current?.click()} className="note-add" title={guides ? `Now: ${counts(guides)} links` : undefined}>
        {guides ? "Update links" : "Import links"}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept=".zip,.csv,.md"
        multiple
        hidden
        aria-label="Notion exports"
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // so the same files can be picked again
          void importFiles(files);
        }}
      />
    </div>
  );
}

const BLANK: ComplianceEntry = { title: "", link: "" };
const pageLink = "rounded border border-[var(--line)] px-2 py-0.5 font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:bg-[var(--tint)]";

/**
 * A part's states / MLSs / brokerages: one row to start with (the usual case), and
 * "+ Add …" for more. Extra rows can be removed; the first one always stays.
 */
function EntryRows({
  part,
  item,
  guides,
  entries,
  onChange,
}: {
  part: ComplianceKey;
  item: string;
  /** The names and pages from Notion, once imported. */
  guides?: GuideIndex;
  entries: ComplianceEntry[];
  onChange: (entries: ComplianceEntry[]) => void;
}) {
  const rows = entries.length ? entries : [BLANK];
  // The row just added gets the cursor.
  const [added, setAdded] = useState<number | null>(null);
  const setRow = (i: number, patch: Partial<ComplianceEntry>) => onChange(rows.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  return (
    <div className="flex flex-col gap-2">
      {rows.map((entry, i) => (
        <EntryRow
          key={i}
          part={part}
          item={item}
          guides={guides}
          entry={entry}
          number={rows.length > 1 ? i + 1 : null}
          focus={i === added}
          onChange={(patch) => setRow(i, patch)}
          onRemove={
            rows.length > 1
              ? () => {
                  setAdded(null);
                  onChange(rows.filter((_, j) => j !== i));
                }
              : undefined
          }
        />
      ))}
      <button
        type="button"
        onClick={() => {
          setAdded(rows.length);
          onChange([...rows, BLANK]);
        }}
        className="note-add self-start"
      >
        + Add {item}
      </button>
    </div>
  );
}

/**
 * One state / MLS / brokerage: its name, its link, and buttons to open or copy the link. The link
 * follows the name as long as it's one of that name's pages; a link put in by hand is left alone.
 */
function EntryRow({
  part,
  item,
  guides,
  entry,
  number,
  focus,
  onChange,
  onRemove,
}: {
  part: ComplianceKey;
  item: string;
  guides?: GuideIndex;
  entry: ComplianceEntry;
  /** Shown in the labels when there's more than one. */
  number: number | null;
  focus: boolean;
  onChange: (patch: Partial<ComplianceEntry>) => void;
  onRemove?: () => void;
}) {
  const name = number ? `${item} ${number}` : item;
  const link = entry.link;
  const found = guides?.find(entry.title);
  const pageOf = (pages: GuidePage[] | undefined) => pages?.find((p) => samePage(p.link, link));

  function rename(title: string) {
    const auto = !link.trim() || !!pageOf(found?.pages);
    if (!guides || !auto || nameKey(title) === nameKey(entry.title)) return onChange({ title });
    const next = guides.find(title);
    onChange({ title, link: next.main?.link ?? pageOf(next.pages)?.link ?? "" });
  }

  // All its pages, as links: beside a link of your own too, and for a name that only looks like one on the list.
  const others = found && found.pages.length > (pageOf(found.pages) ? 1 : 0) ? found.pages : [];
  const also = found?.also ?? [];
  const titleOf = (p: GuidePage) => {
    // Notion can have a page twice, with the same title.
    const same = others.filter((x) => x.title === p.title);
    const title = part === "brokerage" && found?.main ? shortTitle(p.title, entry.title) : p.title;
    return same.length > 1 ? `${title} (${same.indexOf(p) + 1} of ${same.length})` : title;
  };
  const pageButton = (p: GuidePage) => (
    <a
      key={p.link}
      href={p.link}
      target="_blank"
      rel="noopener noreferrer"
      title={link.trim() ? `Open ${p.title}` : `Open ${p.title}, and keep it as the link`}
      onClick={() => !link.trim() && onChange({ link: p.link })}
      className={pageLink}
    >
      {titleOf(p)} <span aria-hidden>↗</span>
    </a>
  );
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <SuggestInput
          className="note-input basis-full font-bold sm:basis-48 sm:flex-none"
          value={entry.title}
          options={guides?.names ?? []}
          keyOf={nameKey}
          above // the links under it stay in view
          onChange={rename}
          placeholder={`${item[0].toUpperCase()}${item.slice(1)} name`}
          aria-label={`${name} name`}
          autoFocus={focus}
        />
        <input
          className="note-input"
          value={link}
          onChange={(e) => onChange({ link: e.target.value })}
          placeholder="Link to its guidelines"
          spellCheck={false}
          aria-label={`${name} link`}
        />
        {isUrl(link) && (
          <a href={href(link)} target="_blank" rel="noopener noreferrer" title={`Open the ${name} link`} aria-label={`Open the ${name} link`} className={smallIcon}>
            ↗
          </a>
        )}
        {link.trim() && <CopyButton text={link} title={`Copy the ${name} link`} />}
        {onRemove && (
          <button type="button" onClick={onRemove} className={smallIcon} title={`Remove ${name}`} aria-label={`Remove ${name}`}>
            ✕
          </button>
        )}
      </div>
      {others.length + also.length > 0 && (
        <div role="group" aria-label={`${name} pages`} className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--soft)]">
          {others.length > 0 && <span>{found?.main ? "Notion pages" : "Similar in Notion"}</span>}
          {others.map(pageButton)}
          {also.length > 0 && <span>Similar in Notion</span>}
          {also.map(pageButton)}
        </div>
      )}
      {part === "mls" && <DmcaNotice mls={entry.title} />}
    </div>
  );
}
