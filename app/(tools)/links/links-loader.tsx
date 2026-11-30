"use client";

import dynamic from "next/dynamic";

// IndexedDB only exists in the browser, so skip server rendering.
const LinksApp = dynamic(() => import("./links-app"), {
  ssr: false,
  loading: () => <p className="mt-8 text-sm text-zinc-500">Loading links…</p>,
});

export default function LinksLoader() {
  return <LinksApp />;
}
