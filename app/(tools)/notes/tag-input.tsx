"use client";

import { useState } from "react";
import SuggestInput from "@/components/suggest-input";
import { normalizeTag } from "./lib/db";

export default function TagInput({
  tags,
  suggestions,
  onChange,
  autoFocus,
}: {
  tags: string[];
  suggestions: string[];
  onChange: (tags: string[]) => void;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const next = raw.split(",").map(normalizeTag).filter((t) => t && !tags.includes(t));
    if (next.length) onChange([...tags, ...new Set(next)]);
    setDraft("");
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full bg-zinc-100 py-0.5 pl-2.5 pr-1 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          #{tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            aria-label={`Remove tag ${tag}`}
            className="rounded-full px-1 text-zinc-500 hover:bg-zinc-200 hover:text-foreground dark:hover:bg-zinc-700"
          >
            ×
          </button>
        </span>
      ))}
      <SuggestInput
        autoFocus={autoFocus}
        value={draft}
        options={suggestions.filter((s) => !tags.includes(s))}
        onPick={add}
        onChange={(text) => {
          // A comma (or Enter / leaving the field) commits the tag.
          if (text.endsWith(",")) add(text);
          else setDraft(text);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            // Enter also confirms a word in Japanese/Chinese/Korean input: don't save a half-typed tag.
            // keyCode 229 covers Safari, where isComposing is already false by then.
            if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
            add(draft);
          } else if (e.key === "Backspace" && !draft && tags.length) {
            onChange(tags.slice(0, -1));
          }
        }}
        onBlur={() => draft && add(draft)}
        placeholder={tags.length ? "Add tag" : "Add tags…"}
        aria-label="Add tag"
        className="min-w-20 flex-1 bg-transparent py-0.5 text-xs outline-none placeholder:text-zinc-400"
      />
    </div>
  );
}
