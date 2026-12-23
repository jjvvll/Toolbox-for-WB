"use client";

import { useEffect, useState } from "react";
import { savableFormats, type Format } from "./convert";
import ImagesTab from "./images-tab";
import PdfTab from "./pdf-tab";

const TABS = [
  { id: "images", label: "Images" },
  { id: "pdf", label: "PDF pages" },
] as const;

export default function ImageConverterTool() {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("images");
  const [formats, setFormats] = useState<Format[]>(["image/jpeg", "image/png", "image/webp"]);
  useEffect(() => void savableFormats().then(setFormats), []);

  return (
    <div className="mt-6 flex flex-col gap-5">
      <div role="tablist" aria-label="What to convert" className="ui-tabs self-start text-sm">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className="!px-4 !py-1.5"
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* Both stay on the page so switching tabs keeps what was added. */}
      <div role="tabpanel" id="panel-images" aria-labelledby="tab-images" hidden={tab !== "images"}>
        <ImagesTab formats={formats} active={tab === "images"} />
      </div>
      <div role="tabpanel" id="panel-pdf" aria-labelledby="tab-pdf" hidden={tab !== "pdf"}>
        <PdfTab formats={formats} />
      </div>
    </div>
  );
}
