// Paste or drop a screenshot into a field and its text is added there. While it's being read, a
// small label holds the place; the field can be typed in meanwhile.

import { Extension, type Editor } from "@tiptap/react";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ScreenshotError, readScreenshot } from "./screenshot-text";

/** Below this the reader was guessing a lot (blurry, tiny or handwritten text). */
const UNSURE = 70;

type Meta = { add?: { id: string; pos: number; dom: HTMLElement }; remove?: string };
const labels = new PluginKey<DecorationSet>("screenshotLabels");

export const imagesIn = (data: DataTransfer | null | undefined) => [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/"));

// The note window closes its editors when it's minimized or closed. Text that arrives after that
// goes to the field's next editor, when the note is opened again.
const openFields = new Map<string, Editor>();
const waiting = new Map<string, string[]>();

export const ScreenshotText = Extension.create<{ fieldId: string | undefined }>({
  name: "screenshotText",
  addOptions: () => ({ fieldId: undefined }),
  onCreate() {
    const { fieldId } = this.options;
    if (!fieldId) return;
    openFields.set(fieldId, this.editor);
    for (const html of waiting.get(fieldId) ?? []) insertUnder(this.editor, endOf(this.editor), html);
    waiting.delete(fieldId);
  },
  onDestroy() {
    const { fieldId } = this.options;
    if (fieldId && openFields.get(fieldId) === this.editor) openFields.delete(fieldId);
  },
  addProseMirrorPlugins() {
    const { editor, options } = this;
    return [
      new Plugin<DecorationSet>({
        key: labels,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const meta = tr.getMeta(labels) as Meta | undefined;
            const next = set.map(tr.mapping, tr.doc);
            if (meta?.add) return next.add(tr.doc, [Decoration.widget(meta.add.pos, meta.add.dom, { id: meta.add.id, side: 1, ignoreSelection: true, stopEvent: () => true })]);
            if (meta?.remove) return next.remove(find(next, meta.remove));
            return next;
          },
        },
        props: {
          decorations: (state) => labels.getState(state),
          handlePaste(view, event) {
            const images = imagesIn(event.clipboardData);
            // Copied from Word or a sheet, the text comes with a picture of itself: keep the text.
            if (!images.length || event.clipboardData?.getData("text/plain").trim()) return false;
            void addScreenshots(editor, images, view.state.selection.to, options.fieldId);
            return true;
          },
          handleDrop(view, event) {
            const images = imagesIn(event.dataTransfer);
            if (!images.length) return false;
            event.preventDefault();
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            void addScreenshots(editor, images, at?.pos ?? view.state.selection.to, options.fieldId);
            return true;
          },
        },
      }),
    ];
  },
});

const find = (set: DecorationSet | undefined, id: string) => set?.find(undefined, undefined, (spec) => spec.id === id) ?? [];
const endOf = (editor: Editor) => TextSelection.atEnd(editor.state.doc).to;

/** Adds screenshots picked with the format bar's button, at the field's cursor (its end if it never had one). */
export function addPickedScreenshots(editor: Editor, files: File[], atCursor: boolean) {
  const fieldId = [...openFields].find(([, e]) => e === editor)?.[0];
  void addScreenshots(editor, files, atCursor ? editor.state.selection.to : endOf(editor), fieldId);
  editor.view.dom.scrollIntoView({ block: "nearest" });
}

/** Reads the screenshots in order and puts their text under the line at `pos`. */
async function addScreenshots(editor: Editor, files: File[], pos: number, fieldId: string | undefined) {
  let stopped = false;
  const label = showLabel(editor, pos, () => (stopped = true));
  let html = "";
  let unsure = false;
  let problem = "";
  for (const [i, file] of files.entries()) {
    const name = files.length > 1 ? `screenshot ${i + 1} of ${files.length}` : "screenshot";
    label.say(`Reading ${name}…`);
    try {
      const read = await readScreenshot(file, (share) => label.progress(share));
      html += read.html;
      unsure ||= !!read.html && read.confidence < UNSURE;
      if (!read.html) problem = `No text found in ${files.length > 1 ? name : "this screenshot"}.`;
    } catch (err) {
      if (!(err instanceof ScreenshotError)) console.error(err);
      problem = err instanceof ScreenshotError ? err.message : "This screenshot couldn’t be read. Try again.";
    }
    if (stopped) return;
  }

  const target = editor.isDestroyed ? fieldId && openFields.get(fieldId) : editor;
  if (!target) {
    if (html && fieldId) waiting.set(fieldId, [...(waiting.get(fieldId) ?? []), html]);
    return;
  }
  const at = target === editor ? label.position() : null;
  label.remove();
  const end = html ? insertUnder(target, at ?? endOf(target), html) : (at ?? endOf(target));
  if (!problem && unsure) problem = "This was hard to read. Check the text against the screenshot.";
  if (problem) showLabel(target, end).say(problem);
}

/**
 * Adds the text under the line at `pos`, or in its place if that line is empty. A line is never
 * split. The cursor only moves if it was on that line. Returns where the new text ends.
 */
function insertUnder(editor: Editor, pos: number, html: string): number {
  const { doc, selection } = editor.state;
  const $pos = doc.resolve(Math.min(pos, doc.content.size));
  if (!$pos.parent.isTextblock) {
    editor.commands.insertContentAt($pos.pos, html, { updateSelection: false });
    return endOf(editor);
  }
  const [before, after] = [$pos.before(), $pos.after()];
  const updateSelection = selection.empty && selection.from > before && selection.from < after;
  // A list item has to start with a line of text, so a list can't take the place of its first line.
  const replace = $pos.parent.content.size === 0 && (html.startsWith("<p>") || $pos.node(-1).type.name !== "listItem");
  const size = doc.content.size;
  editor.commands.insertContentAt(replace ? { from: before, to: after } : after, html, { updateSelection });
  const end = after + editor.state.doc.content.size - size;
  return TextSelection.near(editor.state.doc.resolve(Math.min(end, editor.state.doc.content.size)), -1).to;
}

/** The label in the text: what's happening, and a button to stop or dismiss it. */
function showLabel(editor: Editor, pos: number, onDismiss?: () => void) {
  const id = crypto.randomUUID();
  const dom = document.createElement("span");
  dom.className = "note-reading";
  dom.contentEditable = "false";
  const text = document.createElement("span");
  text.setAttribute("role", "status");
  // Beside the message, so a screen reader isn't told every percent.
  const share = document.createElement("span");
  share.setAttribute("aria-hidden", "true");
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "✕";
  close.title = onDismiss ? "Stop" : "Dismiss";
  close.setAttribute("aria-label", close.title);
  dom.append(text, share, close);

  const send = (meta: Meta) => !editor.isDestroyed && editor.view.dispatch(editor.state.tr.setMeta(labels, meta).setMeta("addToHistory", false));
  const remove = () => send({ remove: id });
  close.onclick = () => {
    onDismiss?.();
    remove();
  };
  send({ add: { id, pos, dom } });
  return {
    say(message: string) {
      text.textContent = message;
      share.textContent = "";
    },
    progress(value: number) {
      share.textContent = `${Math.round(value * 100)}%`;
    },
    /** Where the label is now, after any typing; null if its line was deleted. */
    position: () => (editor.isDestroyed ? null : (find(labels.getState(editor.state), id)[0]?.from ?? null)),
    remove,
  };
}
