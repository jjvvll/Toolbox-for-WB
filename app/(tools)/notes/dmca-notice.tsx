import CopyButton from "@/components/copy-button";
import { DMCA_FOOTER, dmcaFor } from "./lib/dmca";

/** "Add DMCA notice", with the footer HTML to copy, when one of these MLSs needs it. Otherwise nothing. */
export default function DmcaNotice({ mls }: { mls: string }) {
  const names = dmcaFor(mls);
  if (!names.length) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-600">
      <span>
        <span aria-hidden="true">⚠ </span>Add DMCA notice: {names.join(", ")}
      </span>
      <CopyButton text={DMCA_FOOTER} label="Copy footer HTML" className="px-2! py-0.5! text-[var(--ink)]" />
    </span>
  );
}
