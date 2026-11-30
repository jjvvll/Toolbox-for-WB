"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { askConfirm } from "@/components/ask-dialog";
import CopyButton from "@/components/copy-button";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import { db, deleteRecords, newId, syncKey, type Link } from "../notes/lib/db";
import { useSyncState } from "../notes/lib/sync";
import { SyncBanner } from "../notes/sync-status";

// Important links, saved in this browser first and then to the database, like notes
// (the sync in notes/lib/sync.ts copies the `links` table too).

const smallButtonClass = "border-2 border-zinc-900 bg-[var(--panel)] px-2.5 py-1 text-xs font-bold text-[var(--ink)] hover:bg-[var(--yellow)] disabled:opacity-45";
const chipClass = (active: boolean) =>
  `flex items-center gap-1.5 border-2 px-3 py-1 text-sm font-bold ${
    active ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-zinc-900 bg-[var(--panel)] text-[var(--ink)]"
  }`;

/** A web address from what was typed ("example.com" gets https://), or null. Only http(s), so a link can never run script. */
function cleanUrl(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost") return null;
    return url.href;
  } catch {
    return null;
  }
}

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

type Draft = { url: string; title: string; category: string; note: string };
const EMPTY_DRAFT: Draft = { url: "", title: "", category: "", note: "" };

/** Pinned first, then by title. */
const byPinnedThenTitle = (a: Link, b: Link) =>
  Number(b.pinned) - Number(a.pinned) || (a.title || a.url).localeCompare(b.title || b.url, undefined, { sensitivity: "base" });

export default function LinksApp() {
  const links = useLiveQuery(() => db.links.toArray(), []);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string | null>(null); // null = all, "" = no group
  const [editingId, setEditingId] = useState<string | null>(null);

  const groups = useMemo(() => {
    const names = new Map<string, string>(); // lower-case → as first written
    for (const l of links ?? []) if (l.category.trim()) names.set(l.category.trim().toLowerCase(), names.get(l.category.trim().toLowerCase()) ?? l.category.trim());
    return [...names.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }, [links]);

  if (!links) return <p className="mt-8 text-sm text-zinc-500">Loading links…</p>;

  const q = query.trim().toLowerCase();
  const visible = links
    .filter((l) => group === null || l.category.trim().toLowerCase() === group.toLowerCase())
    .filter((l) => !q || [l.title, l.url, l.category, l.note].some((s) => s.toLowerCase().includes(q)));

  // Shown under their group headings; links without a group come last.
  const sections = new Map<string, Link[]>();
  for (const l of visible) {
    const key = l.category.trim().toLowerCase();
    sections.set(key, [...(sections.get(key) ?? []), l]);
  }
  const ordered = [...sections.entries()].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
  const pinned = visible.filter((l) => l.pinned).sort(byPinnedThenTitle);
  const noGroupCount = links.filter((l) => !l.category.trim()).length;

  return (
    <div className="mt-6 flex flex-col gap-5">
      <SyncBanner />

      <AddLinkForm groups={groups} defaultGroup={group ?? ""} />

      {links.length > 0 && (
        <div className="flex flex-col gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search links…"
            aria-label="Search links"
            className={inputClass}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className={chipClass(group === null)} onClick={() => setGroup(null)}>
              All <span className="text-xs opacity-60">{links.length}</span>
            </button>
            {groups.map((g) => (
              <button key={g} type="button" className={chipClass(group?.toLowerCase() === g.toLowerCase())} onClick={() => setGroup(g)}>
                {g} <span className="text-xs opacity-60">{links.filter((l) => l.category.trim().toLowerCase() === g.toLowerCase()).length}</span>
              </button>
            ))}
            {groups.length > 0 && noGroupCount > 0 && (
              <button type="button" className={chipClass(group === "")} onClick={() => setGroup("")}>
                No group <span className="text-xs opacity-60">{noGroupCount}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="manga-tone border-[3px] border-dashed border-zinc-900 px-6 py-12 text-center text-sm text-zinc-500">
          {links.length === 0 ? "No links yet. Paste one above." : "No links match."}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {pinned.length > 0 && group === null && (
            <LinkSection title="Pinned" links={pinned} groups={groups} editingId={editingId} setEditingId={setEditingId} />
          )}
          {ordered.map(([key, items]) => {
            const rest = group === null ? items.filter((l) => !l.pinned) : items;
            if (!rest.length) return null;
            return (
              <LinkSection
                key={key || "(none)"}
                title={key ? items[0].category.trim() : groups.length ? "No group" : "Links"}
                links={rest.sort(byPinnedThenTitle)}
                groups={groups}
                editingId={editingId}
                setEditingId={setEditingId}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function LinkSection({
  title,
  links,
  groups,
  editingId,
  setEditingId,
}: {
  title: string;
  links: Link[];
  groups: string[];
  editingId: string | null;
  setEditingId: (id: string | null) => void;
}) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-[var(--ink-soft)]">
        {title} <span className="font-normal opacity-60">{links.length}</span>
      </h2>
      <ul className="flex flex-col gap-2">
        {links.map((l) => (
          <li key={l.id}>
            {editingId === l.id ? (
              <EditLinkForm link={l} groups={groups} onDone={() => setEditingId(null)} />
            ) : (
              <LinkRow link={l} onEdit={() => setEditingId(l.id)} />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function LinkRow({ link, onEdit }: { link: Link; onEdit: () => void }) {
  const sync = useSyncState();
  const waiting = sync.pending.has(syncKey("links", link.id));

  async function remove() {
    const name = link.title.trim() || hostOf(link.url);
    if (!(await askConfirm({ title: `Delete “${name}”?`, message: "It's deleted here and from the database.", confirmLabel: "Delete", danger: true }))) return;
    await deleteRecords("links", [link.id]);
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-2 border-zinc-900 bg-[var(--panel)] px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <a href={link.url} target="_blank" rel="noopener noreferrer" className="block truncate font-bold text-[var(--ink)] hover:text-[var(--red-deep)] hover:underline">
          {link.pinned && <span aria-label="Pinned" title="Pinned">★ </span>}
          {link.title.trim() || hostOf(link.url)}
        </a>
        <p className="truncate text-xs text-zinc-500" title={link.url}>
          {link.url}
        </p>
        {link.note.trim() && <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--ink-soft)]">{link.note}</p>}
        {waiting && (
          <p className="mt-1 text-[11px] text-amber-600" title="Saved in this browser; not in the database yet">
            ● not in database yet
          </p>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-1.5">
        <CopyButton text={link.url} className="rounded-none border-2 border-zinc-900 font-bold" />
        <button type="button" className={smallButtonClass} onClick={() => db.links.update(link.id, { pinned: !link.pinned })} aria-pressed={link.pinned}>
          {link.pinned ? "Unpin" : "Pin"}
        </button>
        <button type="button" className={smallButtonClass} onClick={onEdit}>
          Edit
        </button>
        <button type="button" onClick={remove} className="border-2 border-[var(--red-deep)] bg-[var(--panel)] px-2.5 py-1 text-xs font-bold text-[var(--red-deep)] hover:bg-[var(--yellow)]">
          Delete
        </button>
      </div>
    </div>
  );
}

/** The fields shared by adding and editing. */
function LinkFields({ draft, setDraft, groups, idPrefix }: { draft: Draft; setDraft: (d: Draft) => void; groups: string[]; idPrefix: string }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-xs font-bold">
          Link
          <input
            type="text"
            inputMode="url"
            autoComplete="off"
            value={draft.url}
            onChange={(e) => setDraft({ ...draft, url: e.target.value })}
            placeholder="https://…"
            className={inputClass}
            required
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold">
          Name <span className="sr-only">(optional)</span>
          <input
            type="text"
            value={draft.title}
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            placeholder="Optional: the site's address is used"
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold">
          Group
          <input
            type="text"
            list={`${idPrefix}-groups`}
            value={draft.category}
            onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            placeholder="Optional, e.g. Clients, Docs"
            className={inputClass}
          />
          <datalist id={`${idPrefix}-groups`}>
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1 text-xs font-bold">
          Note
          <input type="text" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Optional" className={inputClass} />
        </label>
      </div>
    </>
  );
}

function AddLinkForm({ groups, defaultGroup }: { groups: string[]; defaultGroup: string }) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [error, setError] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const url = cleanUrl(draft.url);
    if (!url) return setError("That doesn't look like a web address (http or https).");
    const existing = await db.links.filter((l) => l.url === url).first();
    if (existing) return setError(`Already saved as “${existing.title.trim() || hostOf(existing.url)}”.`);
    const now = Date.now();
    await db.links.add({
      id: newId(),
      url,
      title: draft.title.trim(),
      category: (draft.category.trim() || defaultGroup).trim(),
      note: draft.note.trim(),
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });
    setDraft({ ...EMPTY_DRAFT, category: draft.category });
    setError("");
  }

  return (
    <form onSubmit={add} className="flex flex-col gap-3 border-[3px] border-[var(--ink)] p-4 shadow-[var(--shadow-hard)]">
      <LinkFields draft={draft} setDraft={(d) => (setDraft(d), setError(""))} groups={groups} idPrefix="add" />
      {error && <p className={errorClass}>{error}</p>}
      <div>
        <button type="submit" className={primaryButtonClass} disabled={!draft.url.trim()}>
          Add link
        </button>
      </div>
    </form>
  );
}

function EditLinkForm({ link, groups, onDone }: { link: Link; groups: string[]; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>({ url: link.url, title: link.title, category: link.category, note: link.note });
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const url = cleanUrl(draft.url);
    if (!url) return setError("That doesn't look like a web address (http or https).");
    await db.links.update(link.id, { url, title: draft.title.trim(), category: draft.category.trim(), note: draft.note.trim() });
    onDone();
  }

  return (
    <form onSubmit={save} onKeyDown={(e) => e.key === "Escape" && onDone()} className="flex flex-col gap-3 border-[3px] border-[var(--red-deep)] bg-[var(--panel)] p-3">
      <LinkFields draft={draft} setDraft={(d) => (setDraft(d), setError(""))} groups={groups} idPrefix={`edit-${link.id}`} />
      {error && <p className={errorClass}>{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={primaryButtonClass}>
          Save
        </button>
        <button type="button" className={smallButtonClass} onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}
