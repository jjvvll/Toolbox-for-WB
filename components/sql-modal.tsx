"use client";

import CopyButton from "@/components/copy-button";
import Modal from "@/app/(tools)/notes/modal";

/**
 * Shown whenever the database needs SQL run by hand (a new table or column): the query, ready to
 * copy into the Supabase SQL editor. The service key can't change the database's structure.
 * API routes answer with `{ code: "not-set-up", sql }` and the page opens this.
 */
export default function SqlModal({ sql, onClose, title = "Run this in Supabase first" }: { sql: string; onClose: () => void; title?: string }) {
  return (
    <Modal onClose={onClose} label={title} className="max-w-3xl">
      <div className="space-y-3 p-5">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-sm text-zinc-600">
          The database is missing something this needs. Open your project in Supabase, go to <b>SQL Editor</b>, paste this query and press <b>Run</b>. It&apos;s safe to run more than once. Then try again.
        </p>
        <textarea readOnly value={sql} spellCheck={false} className="h-72 w-full resize-y border border-zinc-300 bg-background p-2 font-mono text-xs" />
        <div className="flex justify-end gap-2">
          <CopyButton text={sql} label="Copy query" />
          <button type="button" onClick={onClose} className="rounded-md border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100">
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
