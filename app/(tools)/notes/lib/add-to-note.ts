// Adds text to a note from outside the note window (the browser extension's Rules tab).

import { noteSearchText } from "./convert";
import { COMPLIANCE_PARTS, NOTE_SECTIONS, complianceEntries, complianceOf, db, sectionsOf, type ComplianceKey, type Note, type SectionKey } from "./db";
import { flushEdits } from "./use-autosave";

const isEmpty = (html: string | undefined) => !html || !html.replace(/<[^>]*>/g, "").trim();
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const sameLink = (a: string, b: string) => a.trim().replace(/\/$/, "") === b.trim().replace(/\/$/, "");

/**
 * Puts `html` at the end of a field: `content` (Main ticket), `sections.<key>` or
 * `compliance.<key>`. A `link` joins the compliance part's links; elsewhere it's a line under the
 * text. Returns false when the field already has exactly this text.
 *
 * It doesn't go through `updateNote`: an open note window has to see this as a change made
 * elsewhere, so it reads the note again. Otherwise its next save would drop the added text.
 */
export async function addToNote(id: string, target: string, html: string, link = ""): Promise<boolean> {
  await flushEdits();
  return db.transaction("rw", db.notes, async () => {
    const note = await db.notes.get(id);
    if (!note) throw new Error("That client's note isn't in this Toolbox.");
    const [area, key] = target.split(".");

    if (area === "compliance" && COMPLIANCE_PARTS.some((p) => p.key === key)) {
      const compliance = complianceOf(note);
      const part = compliance[key as ComplianceKey];
      const entries = [...complianceEntries(part)];
      if (link && !entries.some((e) => sameLink(e.link, link))) {
        // One named without a link yet is most likely the one these rules belong to.
        const waiting = entries.filter((e) => !e.link.trim());
        if (waiting.length === 1) entries[entries.indexOf(waiting[0])] = { ...waiting[0], link };
        else entries.push({ title: "", link });
      }
      const had = !!part?.notes.includes(html);
      const notes = had ? part!.notes : isEmpty(part?.notes) ? html : part!.notes + html;
      await db.notes.update(id, { compliance: { ...compliance, [key]: { notes, entries } } });
      return !had;
    }

    const isSection = area === "sections" && NOTE_SECTIONS.some((s) => s.key === key);
    if (!isSection && target !== "content") throw new Error("That part of the note doesn't exist.");
    const sections = sectionsOf(note);
    const before = isSection ? sections[key as SectionKey] : note.content;
    if (before?.includes(html)) return false;
    const added = html + (link ? `<p>Source: <a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>` : "");
    const after = isEmpty(before) ? added : before + added;
    const patch: Partial<Note> = isSection ? { sections: { ...sections, [key]: after } } : { content: after };
    await db.notes.update(id, { ...patch, text: noteSearchText({ ...note, ...patch }) });
    return true;
  });
}
