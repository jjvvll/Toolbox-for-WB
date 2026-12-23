"use client";

import { useEffect } from "react";

/**
 * Answers the Toolbox Companion browser extension (see /extension) from this open tab, so the extension
 * is a shadow of what's open here: the extension's content script posts a request, and the answer
 * comes from this browser's own copy (localStorage and IndexedDB), which is what the tools use and
 * which is saved to the database afterwards. So a client chosen a second ago, or a note edited a second
 * ago, is there before either reaches the database. Only requests from this same page are answered.
 */

type Req = { toolbox: "req"; id: string; type: string; payload?: Record<string, unknown> };

async function handle(type: string, payload: Record<string, unknown> = {}) {
  if (type === "state") {
    const { dataKey, getActiveClient } = await import("@/lib/active-client");
    const { parseSavedRoot, savedRootColorNames } = await import("@/app/(tools)/color-palette/lib/saved-root");
    const { siteTemplateOf } = await import("@/app/(tools)/sections/lib/template");
    const client = getActiveClient();
    const { db } = await import("@/app/(tools)/notes/lib/db");
    const note = client ? ((await db.notes.get(client)) ?? null) : null;
    const read = (kind: "timer" | "palette") => {
      try {
        return localStorage.getItem(dataKey(kind));
      } catch {
        return null;
      }
    };
    let timer: unknown = null;
    try {
      timer = JSON.parse(read("timer") ?? "null");
    } catch {
      // unreadable timer: shown as none
    }
    // With no client open, the BD and page copy of the tracker job being timed (a revision whose client has no note).
    const { bdView, websiteOf } = await import("@/app/(tools)/tracker/lib/bd");
    const { copyId, copyOf, pageCopyView } = await import("@/app/(tools)/tracker/lib/page-copy");
    const taskId = client ? undefined : (timer as { task?: { id?: string } } | null)?.task?.id;
    const task = taskId ? await db.tracker.get(taskId) : undefined;
    const website = note || task ? websiteOf(await db.tracker.where("kind").equals("wd").toArray(), note, note?.title ?? task?.name) : null;
    const bd = bdView(website, note);
    const [seo, verbiage] = website ? await db.client_state.bulkGet([copyId(website.id, "seo"), copyId(website.id, "verbiage")]) : [];
    const pages = pageCopyView(website, note, { seo: copyOf(seo), verbiage: copyOf(verbiage) });
    const paletteRaw = read("palette");
    const root = parseSavedRoot(paletteRaw);
    return {
      client,
      note,
      bd,
      pages,
      timer,
      now: Date.now(),
      colors: savedRootColorNames(paletteRaw),
      vars: root?.vars ?? null,
      templateLabel: root?.templateLabel ?? null,
      siteTemplate: siteTemplateOf(root?.templateLabel ?? ""),
    };
  }

  if (type === "list") {
    const { db } = await import("@/app/(tools)/notes/lib/db");
    const all = await db.notes.orderBy("updatedAt").reverse().limit(1000).toArray();
    return all.map((n) => ({ id: n.id, title: n.title }));
  }

  if (type === "setClient") {
    // The same call as the app's own client switcher: pauses the old client's timer and saves the choice.
    const { setActiveClient } = await import("@/lib/active-client");
    setActiveClient(typeof payload.client === "string" && payload.client ? payload.client : null);
    return { ok: true };
  }

  if (type === "addToNote") {
    // Text picked on a website, for a field of the note (chosen in the extension).
    const { addToNote } = await import("@/app/(tools)/notes/lib/add-to-note");
    const text = (key: string) => (typeof payload[key] === "string" ? payload[key] : "");
    return { added: await addToNote(text("client"), text("target"), text("html"), text("link")) };
  }

  throw new Error(`Unknown request: ${type}`);
}

export default function ExtensionBridge() {
  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      if (event.source !== window || event.origin !== location.origin) return;
      const req = event.data as Req | null;
      if (!req || req.toolbox !== "req" || typeof req.id !== "string") return;
      try {
        const data = await handle(req.type, req.payload);
        window.postMessage({ toolbox: "res", id: req.id, ok: true, data }, location.origin);
      } catch (err) {
        window.postMessage({ toolbox: "res", id: req.id, ok: false, error: err instanceof Error ? err.message : String(err) }, location.origin);
      }
    };
    window.addEventListener("message", onMessage);
    document.documentElement.dataset.toolboxBridge = "1";
    return () => {
      window.removeEventListener("message", onMessage);
      delete document.documentElement.dataset.toolboxBridge;
    };
  }, []);
  return null;
}
