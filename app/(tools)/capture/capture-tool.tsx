"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import CopyButton from "@/components/copy-button";
import Modal from "../notes/modal";
import { useElementWidth } from "@/components/preview-frame";
import SqlModal from "@/components/sql-modal";
import { errorClass, inputClass, primaryButtonClass } from "@/components/ui";
import type { ElementMap } from "@/app/api/audit/elements/route";
import type { SavedCapture, SaveItem } from "@/app/api/captures/route";
import { buildList, fetchPage, parseHtml, pool, readStartPage } from "../audit/lib/audit";
import { Tag, selectClass, smallButton } from "../audit/ui";
import { STARTS_HIDDEN, capturePage, newSiteCaches, previewDocument, scriptTags, type Capture, type Shell } from "./lib/extract";

/** One element, from a capture or from the database (whose html/css load when opened). */
type Item = {
  id: string;
  elId: string;
  name: string;
  template: string;
  heading: string;
  /** Where it was seen: site → pages. */
  sources: { site: string; pages: string[] }[];
  html?: string;
  css?: string;
  scripts?: string[];
  bodies?: Record<string, string>;
  shell?: Shell;
};

const fromCapture = (c: Capture): Item => ({ id: c.hash, elId: c.elId, name: c.name, template: c.template, heading: c.heading, sources: [{ site: c.origin, pages: c.pages }], html: c.html, css: c.css, scripts: c.scripts, bodies: c.bodies, shell: c.shell });
const fromSaved = (s: SavedCapture): Item => ({ id: s.id, elId: s.el_id, name: s.name, template: s.template, heading: s.heading, sources: s.sources ?? [] });

const kb = (text: string | undefined) => `${((text?.length ?? 0) / 1024).toFixed(1)} KB`;
/** The first page an element was found on ("/" sorts first), with its site. */
const firstPage = (item: Item) => item.sources.flatMap((s) => s.pages.map((p) => `${new URL(s.site).hostname.replace(/^www\./, "")}${p}`)).sort()[0] ?? "";
const pageCount = (item: Item) => item.sources.reduce((n, s) => n + s.pages.length, 0);

function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

/** A database answer saying a table is missing, with the query that creates it. */
class SqlNeeded extends Error {
  constructor(message: string, public sql: string) {
    super(message);
  }
}
const checkDb = (res: Response, body: { error?: string; sql?: string } | null) => {
  if (res.ok) return;
  if (body?.sql) throw new SqlNeeded(body.error ?? "The database needs setting up.", body.sql);
  throw new Error(body?.error ?? `Request failed (${res.status}).`);
};

/** Script code already in the database this session, so a bundle shared by every element is sent once. */
const sentScripts = new Set<string>();

async function post(payload: { items: SaveItem[]; bodies?: Record<string, string> }) {
  const res = await fetch("/api/captures", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const body = await res.json().catch(() => null);
  checkDb(res, body);
  return body as { saved: number; added: number };
}

/** Posts captures to the database in batches that stay under the host's request size limit. Script code goes first. */
async function saveToDatabase(items: Capture[], onProgress: (done: number) => void): Promise<{ added: number }> {
  const MAX_BYTES = 3_000_000;
  const fresh = new Map<string, string>();
  for (const c of items) for (const [id, code] of Object.entries(c.bodies)) if (!sentScripts.has(id)) fresh.set(id, code);
  let chunk: Record<string, string> = {};
  let chunkBytes = 0;
  const sendScripts = async () => {
    if (!Object.keys(chunk).length) return;
    await post({ items: [], bodies: chunk });
    Object.keys(chunk).forEach((id) => sentScripts.add(id));
    chunk = {};
    chunkBytes = 0;
  };
  for (const [id, code] of fresh) {
    if (chunkBytes && chunkBytes + code.length > MAX_BYTES) await sendScripts();
    chunk[id] = code;
    chunkBytes += code.length;
  }
  await sendScripts();

  let batch: SaveItem[] = [];
  let bytes = 0;
  let done = 0;
  let added = 0;
  const flush = async () => {
    if (!batch.length) return;
    const body = await post({ items: batch });
    added += body.added ?? 0;
    done += batch.length;
    onProgress(done);
    batch = [];
    bytes = 0;
  };
  for (const c of items) {
    const size = c.html.length + c.css.length;
    if (batch.length && (bytes + size > MAX_BYTES || batch.length >= 100)) await flush();
    batch.push({ hash: c.hash, elId: c.elId, name: c.name, template: c.template, heading: c.heading, html: c.html, css: c.css, scripts: c.scripts, shell: c.shell, origin: c.origin, pages: c.pages });
    bytes += size;
  }
  await flush();
  return { added };
}

export default function CaptureTool() {
  const [tab, setTab] = useState<"capture" | "saved">("capture");
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [captures, setCaptures] = useState<Capture[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [pagesRead, setPagesRead] = useState(0);
  const runId = useRef(0);

  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<{ done: number; total: number } | null>(null);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");

  const [saved, setSaved] = useState<Item[] | null>(null);
  const [savedError, setSavedError] = useState("");
  const [sql, setSql] = useState("");

  const loadSaved = useCallback(async () => {
    setSavedError("");
    try {
      const res = await fetch("/api/captures", { cache: "no-store" });
      const body = await res.json().catch(() => null);
      checkDb(res, body);
      const rows = body as SavedCapture[];
      setSaved(rows.map(fromSaved));
      setSavedIds(new Set(rows.map((r) => r.id)));
    } catch (err) {
      if (err instanceof SqlNeeded) setSql(err.sql);
      setSavedError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  async function capture() {
    const url = normalizeUrl(input);
    if (!url) return setError("Enter a full link, like https://example.com.");
    const id = ++runId.current;
    setError("");
    setBusy(true);
    setCaptures([]);
    setFailed([]);
    setPagesRead(0);
    setSaveMessage("");
    setSaveError("");
    try {
      const elMap = await fetch("/api/audit/elements").then((r) => (r.ok ? (r.json() as Promise<ElementMap>) : null));
      if (!elMap) throw new Error("Couldn't load the LP element list.");
      const first = await fetchPage(url);
      const read = readStartPage(parseHtml(first.body), first.url);
      if ("error" in read) throw new Error(read.error);
      const links = buildList(read);
      setProgress({ done: 0, total: links.length });
      const caches = newSiteCaches();
      const found = new Map<string, Capture>();
      const misses: string[] = [];
      let read_ = 0;
      await pool(
        links,
        async (link) => {
          try {
            const page = await fetchPage(link.href, "html", undefined, true);
            if (page.status >= 400) {
              misses.push(`${new URL(link.href).pathname} (HTTP ${page.status})`);
              return;
            }
            const items = await capturePage(parseHtml(page.body), page.url, elMap, caches);
            for (const c of items) {
              const have = found.get(c.hash);
              if (have) have.pages = [...new Set([...have.pages, ...c.pages])].sort();
              else found.set(c.hash, c);
            }
            read_++;
          } catch (err) {
            misses.push(`${new URL(link.href).pathname} (${err instanceof Error ? err.message : "failed"})`);
          }
          if (id === runId.current) setCaptures([...found.values()]);
        },
        (done) => id === runId.current && setProgress({ done, total: links.length }),
        () => id !== runId.current,
      );
      if (id !== runId.current) return;
      setPagesRead(read_);
      setFailed(misses);
    } catch (err) {
      if (id === runId.current) setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (id === runId.current) {
        setBusy(false);
        setProgress(null);
      }
    }
  }

  async function save(list: Capture[]) {
    if (!list.length || saving) return;
    setSaving({ done: 0, total: list.length });
    setSaveMessage("");
    setSaveError("");
    try {
      const { added } = await saveToDatabase(list, (done) => setSaving({ done, total: list.length }));
      setSavedIds((ids) => new Set([...ids, ...list.map((c) => c.hash)]));
      setSaveMessage(`Saved ${list.length} element${list.length === 1 ? "" : "s"} (${added} new).`);
    } catch (err) {
      if (err instanceof SqlNeeded) setSql(err.sql);
      setSaveError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(null);
    }
  }

  const items = useMemo(() => captures.map(fromCapture), [captures]);
  const byId = useMemo(() => new Map(captures.map((c) => [c.hash, c])), [captures]);

  return (
    <div className="mt-6 space-y-5">
      {sql && <SqlModal sql={sql} onClose={() => setSql("")} />}
      <div className="ui-group">
        {(["capture", "saved"] as const).map((t) => (
          <button key={t} type="button" onClick={() => (setTab(t), t === "saved" && void loadSaved())} aria-pressed={tab === t} className={`ui-chip${tab === t ? " ui-chip-on" : ""}`}>
            {t === "capture" ? "Capture a site" : "Saved in database"}
          </button>
        ))}
      </div>

      {tab === "capture" ? (
        <>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy) void capture();
            }}
          >
            <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="https://example.com (any page of the site)" aria-label="Site link" className={`${inputClass} min-w-64 flex-1`} />
            <button type="submit" disabled={busy || !input.trim()} className={primaryButtonClass}>
              {busy ? "Capturing…" : "Capture"}
            </button>
            {busy && (
              <button type="button" onClick={() => (runId.current++, setBusy(false), setProgress(null))} className={smallButton}>
                Stop
              </button>
            )}
          </form>
          {error && <p className={errorClass}>{error}</p>}
          {progress && (
            <p className="text-sm text-zinc-600">
              Reading page {Math.min(progress.done + 1, progress.total)} of {progress.total}… {captures.length} element{captures.length === 1 ? "" : "s"} so far
            </p>
          )}
          {!busy && pagesRead > 0 && (
            <div className="space-y-1 text-sm text-zinc-600">
              <p>
                Read {pagesRead} page{pagesRead === 1 ? "" : "s"}: {captures.length} distinct element{captures.length === 1 ? "" : "s"}. Identical ones (a header repeated on every page) count once.
              </p>
              {failed.length > 0 && (
                <details>
                  <summary className="cursor-pointer">{failed.length} page{failed.length === 1 ? "" : "s"} couldn&apos;t be read</summary>
                  <ul className="ml-5 list-disc">
                    {failed.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          {captures.length > 0 && !busy && (
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={!!saving} onClick={() => void save(captures)} className={primaryButtonClass}>
                {saving ? `Saving ${saving.done}/${saving.total}…` : `Save all ${captures.length} to database`}
              </button>
              <button
                type="button"
                className={smallButton}
                onClick={() => {
                  const blob = new Blob([JSON.stringify(captures, null, 2)], { type: "application/json" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `captures-${new URL(captures[0].origin).hostname}.json`;
                  a.click();
                  URL.revokeObjectURL(a.href);
                }}
              >
                Download JSON
              </button>
              {saveMessage && <span className="text-sm font-bold text-emerald-700">{saveMessage}</span>}
            </div>
          )}
          {saveError && <p className={errorClass}>{saveError}</p>}
          <ItemList items={items} savedIds={savedIds} saving={!!saving} onSave={(item) => byId.get(item.id) && void save([byId.get(item.id)!])} />
        </>
      ) : (
        <>
          {savedError && <p className={errorClass}>{savedError}</p>}
          {!saved && !savedError && <p className="text-sm text-zinc-600">Loading…</p>}
          {saved && <ItemList items={saved} savedIds={savedIds} onDelete={(item) => setSaved((list) => list?.filter((i) => i.id !== item.id) ?? null)} />}
        </>
      )}
    </div>
  );
}

// ---------- the list ----------

function ItemList({ items, savedIds, saving, onSave, onDelete }: { items: Item[]; savedIds: Set<string>; saving?: boolean; onSave?: (item: Item) => void; onDelete?: (item: Item) => void }) {
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [template, setTemplate] = useState("");
  const [sort, setSort] = useState<"name" | "page">("name");

  const names = useMemo(() => [...new Set(items.map((i) => i.name))].sort(), [items]);
  const templates = useMemo(() => [...new Set(items.map((i) => i.template).filter(Boolean))].sort(), [items]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => (!name || i.name === name) && (!template || i.template === template) && (!q || `${i.name} ${i.template} ${i.heading} ${i.elId}`.toLowerCase().includes(q)))
      .sort((a, b) =>
        sort === "page"
          ? firstPage(a).localeCompare(firstPage(b)) || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name) || a.template.localeCompare(b.template),
      );
  }, [items, query, name, template, sort]);

  if (!items.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, template, heading, id" aria-label="Search elements" className={`${inputClass} max-w-xs`} />
        <select value={name} onChange={(e) => setName(e.target.value)} aria-label="Element" className={selectClass}>
          <option value="">All elements ({names.length})</option>
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
        <select value={template} onChange={(e) => setTemplate(e.target.value)} aria-label="Template" className={selectClass}>
          <option value="">All templates</option>
          {templates.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as "name" | "page")} aria-label="Sort by" className={selectClass}>
          <option value="name">Sort: element name</option>
          <option value="page">Sort: page found on</option>
        </select>
        <span className="text-sm text-zinc-500">
          {shown.length} of {items.length}
        </span>
      </div>
      <ul className="space-y-3">
        {shown.map((item, i) => (
          <Fragment key={item.id}>
            {sort === "page" && firstPage(item) !== (i ? firstPage(shown[i - 1]) : null) && (
              <li className="ui-tag pt-2" aria-hidden>
                {firstPage(item) || "Unknown page"}
              </li>
            )}
            <ItemCard item={item} isSaved={savedIds.has(item.id)} saving={saving} onSave={onSave} onDelete={onDelete} />
          </Fragment>
        ))}
      </ul>
    </div>
  );
}

function ItemCard({ item, isSaved, saving, onSave, onDelete }: { item: Item; isSaved: boolean; saving?: boolean; onSave?: (item: Item) => void; onDelete?: (item: Item) => void }) {
  const [open, setOpen] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [full, setFull] = useState<{ html: string; css: string; scripts: string[]; bodies: Record<string, string>; shell?: Shell } | null>(item.html !== undefined ? { html: item.html, css: item.css ?? "", scripts: item.scripts ?? [], bodies: item.bodies ?? {}, shell: item.shell } : null);
  const [loadError, setLoadError] = useState("");

  async function ensure() {
    if (full) return full;
    setLoadError("");
    try {
      const res = await fetch(`/api/captures?id=${encodeURIComponent(item.id)}`, { cache: "no-store" });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.error ?? `Request failed (${res.status}).`);
      const got = { html: body.html as string, css: body.css as string, scripts: (body.scripts as string[]) ?? [], bodies: (body.bodies as Record<string, string>) ?? {}, shell: (body.shell as Shell | undefined)?.wrappers ? (body.shell as Shell) : undefined };
      setFull(got);
      return got;
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
      return null;
    }
  }

  async function remove() {
    if (!confirm(`Delete "${item.name}" from the database?`)) return;
    const res = await fetch(`/api/captures?id=${encodeURIComponent(item.id)}`, { method: "DELETE" });
    if (res.ok) onDelete?.(item);
    else setLoadError("Couldn't delete it.");
  }

  const sites = item.sources.map((s) => new URL(s.site).hostname.replace(/^www\./, ""));
  return (
    <li className="rounded-md border border-zinc-300 bg-[var(--panel)] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-bold">{item.name}</span>
        {item.template && <Tag>{item.template}</Tag>}
        {item.heading && <span className="text-sm italic text-zinc-500">“{item.heading}”</span>}
        {isSaved && <Tag className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">Saved</Tag>}
        <span className="ml-auto text-xs text-zinc-500" title={item.sources.flatMap((s) => s.pages.map((p) => s.site + p)).join("\n")}>
          {sites.join(", ")} · {pageCount(item)} page{pageCount(item) === 1 ? "" : "s"}
          {full && ` · HTML ${kb(full.html)} · CSS ${kb(full.css)}`}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={smallButton}
          onClick={async () => {
            if (!open && !(await ensure())) return;
            setOpen((o) => !o);
          }}
        >
          {open ? "Hide code" : "Code"}
        </button>
        <button
          type="button"
          className={smallButton}
          onClick={async () => {
            if (await ensure()) setPreviewing(true);
          }}
        >
          Preview
        </button>
        <CopyAsync label="Copy HTML" get={async () => (await ensure())?.html} />
        <CopyAsync label="Copy CSS" get={async () => (await ensure())?.css} />
        {onSave && !isSaved && (
          <button type="button" disabled={saving} className={smallButton} onClick={() => onSave(item)}>
            Save to database
          </button>
        )}
        {onDelete && (
          <button type="button" className={`${smallButton} text-red-700`} onClick={() => void remove()}>
            Delete
          </button>
        )}
        {loadError && <span className="text-sm font-bold text-[var(--danger)]">{loadError}</span>}
      </div>
      {open && full && (
        <div className="mt-3">
          <div className="grid gap-3 lg:grid-cols-2">
            <CodeBox label="HTML" code={full.html} />
            <CodeBox label="CSS" code={full.css} />
          </div>
        </div>
      )}
      {previewing && full && <PreviewModal title={`${item.name}${item.heading ? ` — ${item.heading}` : ""}`} html={full.html} css={full.css} js={scriptTags(full.scripts, full.bodies)} hasScripts={full.scripts.length > 0} shell={full.shell} pageUrl={item.sources[0] ? `${item.sources[0].site}${item.sources[0].pages[0] ?? "/"}` : undefined} onClose={() => setPreviewing(false)} />}
    </li>
  );
}

/**
 * The preview page with scripts running. It has allow-scripts, so it must never get allow-same-origin:
 * the site's code would then reach this app. Scaled down to fit when the window is narrow.
 */
function LiveFrame({ doc, frameWindowRef, viewport, width, title, height }: { doc: string; frameWindowRef: React.MutableRefObject<Window | null>; viewport: number; width: number; title: string; height: number }) {
  const scale = Math.min(1, width / viewport);
  return (
    <div className="mx-auto overflow-hidden" style={{ width: viewport * scale, height }}>
      <iframe
        title={title}
        sandbox="allow-scripts allow-forms allow-popups"
        srcDoc={doc}
        ref={(el) => {
          frameWindowRef.current = el?.contentWindow ?? null;
        }}
        className="block origin-top-left border-0 bg-white"
        style={{ width: viewport, height: height / scale, transform: `scale(${scale})` }}
      />
    </div>
  );
}

const DEVICES = { Desktop: 1280, Tablet: 820, Mobile: 390 } as const;

/** The element rendered from its captured HTML and CSS alone, at a chosen screen width. */
function PreviewModal({ title, html, css, js, hasScripts, shell, pageUrl, onClose }: { title: string; html: string; css: string; js: string; hasScripts: boolean; shell?: Shell; pageUrl?: string; onClose: () => void }) {
  const [errors, setErrors] = useState<string[]>([]);
  const frameWindow = useRef<Window | null>(null);
  const [run, setRun] = useState(true);
  // Side menus and popups start hidden, so those open right away; any other element can be forced open too.
  const [force, setForce] = useState(() => STARTS_HIDDEN.test(title));
  const [device, setDevice] = useState<keyof typeof DEVICES>("Desktop");
  const [frameRef, width] = useElementWidth<HTMLDivElement>();
  const doc = useMemo(() => previewDocument({ html, css, scripts: run ? js : "", shell, pageUrl, forceShow: force }), [html, css, js, run, shell, pageUrl, force]);
  // The frame reports script errors by message; only messages from this preview's own frame count.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source && e.source === frameWindow.current && e.data?.capturePreview) setErrors((list) => (list.length < 30 && !list.includes(e.data.msg) ? [...list, String(e.data.msg)] : list));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  return (
    <Modal onClose={onClose} label={`${title} preview`} className="max-w-6xl">
      <div className="space-y-3 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-lg font-bold">{title}</h2>
          <div className="ui-group ui-quiet">
          {(Object.keys(DEVICES) as (keyof typeof DEVICES)[]).map((d) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} className={`ui-chip${device === d ? " ui-chip-on" : ""}`}>
              {d}
            </button>
          ))}
          </div>
          <button type="button" onClick={onClose} className={smallButton}>
            Close
          </button>
        </div>
        <div ref={frameRef} className="rounded-md border border-zinc-300">
          {width > 0 && <LiveFrame doc={doc} frameWindowRef={frameWindow} viewport={DEVICES[device]} width={width} title={`${title} preview`} height={560} />}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />
          Show it open (side menus and popups start hidden; this only changes the preview, not the saved HTML)
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={run} onChange={(e) => setRun(e.target.checked)} />
          Run the site&apos;s scripts (menus, sliders and popups work)
        </label>
        {errors.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer font-bold text-[var(--danger)]">{errors.length} script error{errors.length === 1 ? "" : "s"} in the preview</summary>
            <ul className="ml-5 list-disc break-all">
              {errors.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </details>
        )}
        <p className="text-xs text-zinc-500">
          {hasScripts ? "The site's own scripts run in an isolated frame, with analytics and consent scripts left out. They expect the whole page, so some parts may not respond." : "No scripts were saved for this one (captured before scripts were kept): capture the site again to make it interactive."}
        </p>
      </div>
    </Modal>
  );
}

function CodeBox({ label, code }: { label: string; code: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="ui-tag">{label}</span>
        <CopyButton text={code} />
      </div>
      <textarea readOnly value={code} spellCheck={false} className="h-64 w-full resize-y rounded-md border border-zinc-300 bg-background p-2 font-mono text-xs" />
    </div>
  );
}

/** A copy button whose text may need fetching first (saved items load their code on demand). */
function CopyAsync({ label, get }: { label: string; get: () => Promise<string | undefined> }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button
      type="button"
      className={smallButton}
      onClick={async () => {
        const text = await get();
        if (text === undefined) return setState("failed");
        navigator.clipboard.writeText(text).then(
          () => setState("copied"),
          () => setState("failed"),
        );
      }}
    >
      {state === "copied" ? "Copied!" : state === "failed" ? "Copy failed" : label}
    </button>
  );
}
