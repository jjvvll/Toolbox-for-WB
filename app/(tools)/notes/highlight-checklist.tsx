"use client";

import type { Editor } from "@tiptap/react";
import { memo, useCallback, useContext, useDeferredValue, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { EditorRegistryContext } from "./editor-registry";
import { scanHighlights, spotHighlight, type HighlightItem } from "./lib/highlight";

type Item = HighlightItem & { key: string; editor: Editor };

/**
 * Results per document. Editor documents never change in place (each edit makes a new one),
 * so an editor that wasn't touched keeps its document and isn't scanned again: typing in one
 * field re-scans that field, not all fifteen.
 */
const scanned = new WeakMap<object, Item[]>();
function highlightsIn(editor: Editor, fieldId: string): Item[] {
  const doc = editor.state.doc;
  const cached = scanned.get(doc);
  if (cached) return cached;
  // Keyed by order in the field, not position, so typing before a highlight doesn't
  // make every row after it look new.
  const items = scanHighlights(doc).map((h, i) => ({ ...h, key: `${fieldId}:${i}`, editor }));
  scanned.set(doc, items);
  return items;
}

/** Crosses out (or restores) a whole highlight in its editor; saved with the note like any edit. */
function setDone(item: Item, done: boolean) {
  const { state, view } = item.editor;
  const strike = state.schema.marks.strike;
  if (!strike) return;
  const tr = state.tr;
  for (const { from, to } of item.ranges) {
    if (done) tr.addMark(from, to, strike.create());
    else tr.removeMark(from, to, strike);
  }
  view.dispatch(tr);
}

/** Marks the highlight in its editor and brings it to the middle of the note, unfolding its section if needed. */
function jumpTo(item: Item) {
  const { editor, ranges } = item;
  const section = editor.view.dom.closest("details");
  if (section) section.open = true;
  const from = ranges[0].from;
  const to = ranges[ranges.length - 1].to;
  // The cursor goes there, but the text isn't selected: that would cover the highlight's color.
  // Without the editor's own scrolling, which stops as soon as the text is just inside the edge.
  editor.chain().focus(null, { scrollIntoView: false }).setTextSelection(from).run();
  spotHighlight(editor, ranges);
  // Measured once the editor has the focus: the link strip under the note can appear with it.
  requestAnimationFrame(() => requestAnimationFrame(() => !editor.isDestroyed && centerInNote(editor, from, to)));
}

/** Scrolls the note so this text is in the middle; text too tall to fit starts at the top instead. */
function centerInNote(editor: Editor, from: number, to: number) {
  let box = editor.view.dom.parentElement;
  while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
  if (!box) return;
  const top = editor.view.coordsAtPos(from).top;
  const height = editor.view.coordsAtPos(to, -1).bottom - top;
  const space = Math.max(16, (box.clientHeight - height) / 2);
  box.scrollBy({
    top: top - box.getBoundingClientRect().top - space,
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

/**
 * The checklist beside the note window: every highlight in the note with a checkbox, one
 * row each however long it is. Checking it crosses the text out in the note.
 */
export default function HighlightChecklist({ className = "" }: { className?: string }) {
  const registry = useContext(EditorRegistryContext);
  const version = useSyncExternalStore(registry?.subscribe ?? (() => () => {}), registry?.getVersion ?? (() => 0), () => 0);
  // Deferred: typing comes first, and the list catches up when the browser has a moment
  // (scanning every editor on each keystroke made typing in long notes choppy).
  const deferredVersion = useDeferredValue(version);
  const groups = useMemo(() => {
    if (!registry) return [];
    return registry
      .list()
      .map((e) => ({ id: e.id, label: e.label, items: highlightsIn(e.editor, e.id) }))
      .filter((g) => g.items.length);
    // `deferredVersion` changes whenever an editor's text changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry, deferredVersion]);

  const items = groups.flatMap((g) => g.items);
  // Rows find their item here when clicked, so a row only redraws when what it shows changes
  // (not when typing earlier in the field moves its text along).
  const byKey = useRef(new Map<string, Item>());
  useLayoutEffect(() => {
    byKey.current = new Map(items.map((i) => [i.key, i]));
  });
  const toggle = useCallback((key: string, done: boolean) => {
    const item = byKey.current.get(key);
    if (item) setDone(item, done);
  }, []);
  const jump = useCallback((key: string) => {
    const item = byKey.current.get(key);
    if (item) jumpTo(item);
  }, []);
  if (!items.length) return null;
  const done = items.filter((i) => i.done).length;

  return (
    <aside aria-label="Highlights checklist" className={`ui-window flex flex-col overflow-hidden text-foreground ${className}`}>
      <header className="ui-titlebar shrink-0 px-3 py-2">
        <span className="ui-title text-sm">Highlights</span>
        <span className="ml-auto text-xs font-bold text-white/80">
          {done} of {items.length} done
        </span>
      </header>
      <div className="h-1 shrink-0 bg-[var(--line)]">
        <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {groups.map((g) => (
          // Groups off screen skip layout and painting until scrolled to.
          <div key={g.id} className="mb-2 last:mb-0 [content-visibility:auto] [contain-intrinsic-size:auto_200px]">
            <p className="px-1.5 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map((item) => (
                <Row key={item.key} id={item.key} text={item.text} color={item.color} done={item.done} onToggle={toggle} onJump={jump} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </aside>
  );
}

/** One checklist row; redraws only when its text, color or tick changes. */
const Row = memo(function Row({
  id,
  text,
  color,
  done,
  onToggle,
  onJump,
}: {
  id: string;
  text: string;
  color: string;
  done: boolean;
  onToggle: (key: string, done: boolean) => void;
  onJump: (key: string) => void;
}) {
  return (
    <li className="flex items-start gap-2 rounded-lg px-1.5 py-1 hover:bg-zinc-100 dark:hover:bg-zinc-900">
      <input type="checkbox" checked={done} onChange={(e) => onToggle(id, e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-emerald-600" aria-label={`Done: ${text}`} />
      <button type="button" onClick={() => onJump(id)} title="Show it in the note" className={`min-w-0 flex-1 text-left text-sm leading-snug ${done ? "text-zinc-400 line-through" : ""}`}>
        {/* Its lines are kept, cut short after a few: clicking the row shows the full text in the note. */}
        <span className="line-clamp-4 whitespace-pre-line break-words">
          <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm align-middle ring-1 ring-[var(--ink)]/40" style={{ background: color }} />
          {text}
        </span>
      </button>
    </li>
  );
});
