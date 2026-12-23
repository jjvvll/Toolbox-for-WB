"use client";

import dynamic from "next/dynamic";
import ToolHeader from "@/components/tool-header";

// IndexedDB only exists in the browser, so skip server rendering.
const TrackerApp = dynamic(() => import("./tracker-app"), {
  ssr: false,
  loading: () => (
    <>
      <ToolHeader title="Tracker" />
      <p className="px-3 text-sm text-zinc-500">Loading the tracker…</p>
    </>
  ),
});

export default function TrackerLoader() {
  return <TrackerApp />;
}
