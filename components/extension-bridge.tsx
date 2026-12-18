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
    let note: unknown = null;
    if (client) {
      const { db } = await import("@/app/(tools)/notes/lib/db");
      note = (await db.notes.get(client)) ?? null;
    }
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
    const paletteRaw = read("palette");
    const root = parseSavedRoot(paletteRaw);
    return {
      client,
      note,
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
