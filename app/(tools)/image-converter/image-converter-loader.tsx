"use client";

import dynamic from "next/dynamic";

// Browser-only: which formats can be saved depends on the browser, and drawing needs a canvas.
const ImageConverterTool = dynamic(() => import("./image-converter-tool"), {
  ssr: false,
  loading: () => <p className="mt-6 text-sm text-zinc-500">Loading…</p>,
});

export default function ImageConverterLoader() {
  return <ImageConverterTool />;
}
