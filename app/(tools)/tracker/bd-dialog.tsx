"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import CopyButton from "@/components/copy-button";
import { inputClass } from "@/components/ui";
import { readPhone } from "@/lib/phone";
import { BD_LINKS, db, newId, type BdPhone, type BriefingDoc, type TrackerEntry } from "../notes/lib/db";
import { useAutosave } from "../notes/lib/use-autosave";
import Modal from "../notes/modal";
import { NoteSyncBadge } from "../notes/sync-status";
import { smallButtonClass } from "./fields";
import { brokerageOf, usesDots } from "./lib/bd";
import type { Lookup } from "./lib/lookup";
import { parseName, toUrl } from "./lib/model";

const labelClass = "text-xs font-bold";
const copyClass = "shrink-0 whitespace-nowrap";
/** For things that aren't prose, and aren't the user's own details. */
const exact = { autoComplete: "off", autoCorrect: "off", autoCapitalize: "none", spellCheck: false } as const;
const blankPhone = (): BdPhone => ({ id: newId(), label: "", number: "" });

/** The client's briefing document (BD). `entry` is the website that holds it. Saves as you type. */
export default function BdDialog({ entry, lookup, onClose }: { entry: TrackerEntry; lookup: Lookup; onClose: () => void }) {
  const { client } = parseName(entry.name);
  const [doc, setDoc] = useState<BriefingDoc>(() => ({
    name: client,
    email: "",
    address: "",
    links: {},
    linkNotes: "",
    ...entry.bd,
    phones: entry.bd?.phones.length ? entry.bd.phones : [blankPhone()],
  }));
  /** The phone being typed in: it's tidied when you leave the field, not under your cursor. */
  const [typing, setTyping] = useState("");
  const { queue } = useAutosave<TrackerEntry>((patch) => db.tracker.update(entry.id, patch));

  const set = (changes: Partial<BriefingDoc>) => {
    const next = { ...doc, ...changes };
    setDoc(next);
    queue({ bd: { ...next, phones: next.phones.filter((p) => p.label.trim() || p.number.trim()) } });
  };

  const { note } = lookup.resolve(entry);
  const full = useLiveQuery(() => (note ? db.notes.get(note.id) : undefined), [note?.id]);
  const brokerage = brokerageOf(entry, full);
  const dots = usesDots(brokerage);
  const document = toUrl(note?.links.briefing ?? "");

  const setPhone = (id: string, changes: Partial<BdPhone>) => set({ phones: doc.phones.map((p) => (p.id === id ? { ...p, ...changes } : p)) });
  /** Formats a finished number; a label that came with it fills an empty label. */
  const tidy = (p: BdPhone, text: string) => {
    const r = readPhone(text, dots);
    const label = p.label.trim() ? p.label : r.label;
    if (r.number !== p.number || label !== p.label) setPhone(p.id, { number: r.number, label });
  };
  const main = doc.phones.find((p) => p.id === doc.mainPhone) ?? doc.phones[0];

  const field = (key: "name" | "email", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div>
      <label htmlFor={`bd-${key}`} className={labelClass}>
        {label}
      </label>
      <div className="mt-1 flex items-center gap-1.5">
        <input id={`bd-${key}`} autoComplete="off" value={doc[key]} onChange={(e) => set({ [key]: e.target.value })} className={inputClass} {...props} />
        {doc[key].trim() && <CopyButton text={doc[key].trim()} name={label.toLowerCase()} className={copyClass} />}
      </div>
    </div>
  );

  return (
    <Modal onClose={onClose} label={`Briefing document of ${client}`} className="max-w-3xl">
      <div className="ui-titlebar flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
        <h2 className="mr-auto text-base">BD · {client || "(no name)"}</h2>
        <NoteSyncBadge noteId={entry.id} table="tracker" />
        {document && (
          <a href={document} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-[var(--accent)] hover:underline">
            Open the document
          </a>
        )}
      </div>
      <form onSubmit={(e) => e.preventDefault()} className="flex min-h-0 flex-col gap-5 overflow-y-auto p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          {field("name", "Name")}
          {field("email", "Email", { ...exact, type: "email" })}
        </div>

        <fieldset>
          <legend className={labelClass}>Phones</legend>
          <p id="bd-phone-hint" className="mt-0.5 text-xs text-[var(--soft)]">
            {brokerage ? `Written like ${dots ? "512.555.0100" : "(512) 555-0100"} for ${brokerage}.` : "Written like (512) 555-0100. The client's note has no brokerage yet; Sotheby's numbers get dots."}
          </p>
          <ul className="mt-2 flex flex-col gap-2">
            {doc.phones.map((p, i) => {
              const r = readPhone(p.number, dots);
              const label = p.label.trim();
              const n = doc.phones.length > 1 ? ` ${i + 1}` : "";
              return (
                <li key={p.id}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="flex items-center gap-1.5 text-xs">
                      <input type="radio" name="bd-main" checked={main?.id === p.id} onChange={() => set({ mainPhone: p.id })} className="accent-[var(--accent)]" />
                      Main
                    </label>
                    <input type="text" autoComplete="off" aria-label={`Label of phone${n}`} placeholder="Label" value={p.label} onChange={(e) => setPhone(p.id, { label: e.target.value })} className={`${inputClass} w-32!`} />
                    <input
                      {...exact}
                      type="tel"
                      aria-label={`Phone number${n}`}
                      aria-describedby="bd-phone-hint"
                      placeholder="Paste a number"
                      value={typing === p.id ? p.number : r.number}
                      onFocus={() => setTyping(p.id)}
                      onChange={(e) => {
                        if ((e.nativeEvent as InputEvent).inputType === "insertFromPaste") tidy(p, e.target.value);
                        else setPhone(p.id, { number: e.target.value });
                      }}
                      onBlur={() => {
                        setTyping("");
                        tidy(p, p.number);
                      }}
                      className={`${inputClass} min-w-44 flex-1 tabular-nums`}
                    />
                    {r.number && <CopyButton text={label ? `${label}: ${r.number}` : r.number} name={`phone${n}`} className={copyClass} />}
                    {doc.phones.length > 1 && (
                      <button type="button" onClick={() => set({ phones: doc.phones.filter((x) => x.id !== p.id) })} aria-label={`Remove phone${n}`} title="Remove" className={smallButtonClass}>
                        ×
                      </button>
                    )}
                  </div>
                  {r.number && !r.ok && typing !== p.id && <p className="mt-1 text-xs text-[var(--soft)]">Not one 10-digit US number, so it&apos;s kept as typed.</p>}
                </li>
              );
            })}
          </ul>
          <button type="button" onClick={() => set({ phones: [...doc.phones, blankPhone()] })} className={`${smallButtonClass} mt-2`}>
            + Phone
          </button>
        </fieldset>

        <div>
          <label htmlFor="bd-address" className={labelClass}>
            Address
          </label>
          <div className="mt-1 flex items-start gap-1.5">
            <textarea id="bd-address" rows={2} autoComplete="off" value={doc.address} onChange={(e) => set({ address: e.target.value })} className={inputClass} />
            {doc.address.trim() && <CopyButton text={doc.address.trim()} name="address" className={copyClass} />}
          </div>
        </div>

        <fieldset>
          <legend className={labelClass}>Links</legend>
          <div className="mt-2 grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {BD_LINKS.map((l) => {
              const value = doc.links[l.key] ?? "";
              const url = toUrl(value);
              return (
                <div key={l.key} className="min-w-0">
                  <span className="flex items-baseline justify-between gap-2 text-xs">
                    <label htmlFor={`bd-${l.key}`}>{l.label}</label>
                    {url && (
                      <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${l.label}`} className="font-medium text-[var(--accent)] hover:underline">
                        Open
                      </a>
                    )}
                  </span>
                  <div className="mt-1 flex items-center gap-1.5">
                    <input {...exact} id={`bd-${l.key}`} type="text" inputMode="url" value={value} onChange={(e) => set({ links: { ...doc.links, [l.key]: e.target.value } })} className={inputClass} />
                    {value.trim() && <CopyButton text={value.trim()} name={l.label} className={copyClass} />}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label htmlFor="bd-link-notes" className={labelClass}>
            Additional notes for links
          </label>
          <textarea id="bd-link-notes" rows={3} value={doc.linkNotes} onChange={(e) => set({ linkNotes: e.target.value })} className={`${inputClass} mt-1`} />
        </div>
      </form>
      <div className="flex border-t border-[var(--line)] px-5 py-3">
        <button type="button" className={smallButtonClass} onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
