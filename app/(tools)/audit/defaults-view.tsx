"use client";

import { useMemo } from "react";
import type { Row } from "./lib/audit";
import { defaultPattern, findDefaults, type DefaultHit } from "./lib/defaults";
import { compText } from "./lib/labeler";
import { GROUP_KEYS, type AuditState } from "./lib/store";
import { CompLabel, Code, ReportButton, ResultCard, Snippet, Summary, Tag, badBadge, pagePath, plural } from "./ui";

type Shown = DefaultHit & { pages?: string[] };

function DefaultLine({ d }: { d: Shown }) {
  const re = defaultPattern(d.kind);
  return (
    <div>
      <Tag className={`${badBadge} mr-1`}>default {d.kind.toLowerCase()}</Tag>
      <CompLabel comp={d.comp} />
      {d.kind === "Social link" ? (
        <>
          <b>{d.text || "(no text)"}</b>
          {" → "}
          <a href={d.found} target="_blank" rel="noreferrer" className="break-all text-blue-600 hover:underline dark:text-blue-400">
            {d.found}
          </a>
          <span className="ml-1 text-xs text-zinc-500">{d.where}</span>
        </>
      ) : (
        <>
          <span>{re ? <Snippet text={d.text} re={re} /> : d.text}</span>
          <span className="ml-1 text-xs text-zinc-500">({d.where})</span>
        </>
      )}
      {d.pages && (
        <span className="ml-1 text-xs text-zinc-500" title={d.pages.join("\n")}>
          on {plural(d.pages.length, "page")}
        </span>
      )}
      {d.path && (
        <div className="mt-0.5">
          <Code>{d.path}</Code>
        </div>
      )}
    </div>
  );
}

/** Template defaults on every audited page, for the count in the summary bar. */
export function defaultsCount(rows: Row[]): number {
  const keys = new Set<string>();
  for (const r of rows) {
    for (const d of findDefaults(r)) keys.add(d.comp?.global ? [d.kind, d.found, d.comp.name].join("\u0001") : [r.url, d.kind, d.found, d.path].join("\u0001"));
  }
  return keys.size;
}

export function DefaultsView({ state, onJump }: { state: AuditState; onJump: (url: string) => void }) {
  const result = useMemo(() => {
    const line = (d: Shown) => `  - [DEFAULT ${d.kind.toUpperCase()}] ${compText(d.comp)}${d.kind === "Social link" ? `"${d.text || "(no text)"}" → ${d.found}` : `"${d.found}" (${d.where})`}`;
    const groups: [string, Row[]][] = [["", state.rows.filter((r) => !r.probe)], ...GROUP_KEYS.filter((k) => state.groups[k].on).map((k) => [k, state.groups[k].rows] as [string, Row[]])];
    // Header, side menu, footer and popups: the same on every page, listed once.
    const shared = new Map<string, Shown & { pages: string[] }>();
    const pages: { group: string; row: Row; items: Shown[] }[] = [];
    const report: string[] = [];
    for (const [group, list] of groups) {
      for (const r of list) {
        const mine: Shown[] = [];
        for (const d of findDefaults(r)) {
          if (d.comp?.global) {
            const k = [d.kind, d.found.toLowerCase(), d.comp.name, d.path].join("\u0001");
            const e = shared.get(k) ?? { ...d, pages: [] };
            e.pages.push(pagePath(r.url));
            shared.set(k, e);
          } else mine.push(d);
        }
        if (!mine.length) continue;
        pages.push({ group, row: r, items: mine });
        report.push(`\n${r.label} (${r.url})`, ...mine.map(line));
      }
    }
    const sharedItems = [...shared.values()];
    if (sharedItems.length) report.unshift("Site-wide (header, side menu, footer, popups)", ...sharedItems.map(line));
    const total = sharedItems.length + pages.reduce((n, p) => n + p.items.length, 0);
    return { sharedItems, pages, total, report: total ? `Template defaults left in — ${total} found\n${report.join("\n")}` : "" };
  }, [state.rows, state.groups]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs text-zinc-500">
          Placeholders the template ships with that were never replaced: the Santa Monica address (1808 Stanford Street), contact@luxurypresence.com,
          agentone@mail.com, (310) 555-4444, (232) 323-123 (in text or tel: links) and default social links.
        </p>
        <span className="ml-auto">
          <ReportButton text={result.report} />
        </span>
      </div>
      <Summary>
        {result.total ? (
          <>
            <b>{result.total}</b> template {result.total === 1 ? "default" : "defaults"} left in: {plural(result.pages.length, "page")}
            {result.sharedItems.length ? ` + ${result.sharedItems.length} site-wide` : ""}
          </>
        ) : (
          "✓ No template defaults found"
        )}
      </Summary>
      {result.sharedItems.length > 0 && (
        <ResultCard
          title="Site-wide"
          sub="header · side menu · footer · popups"
          tone="bad"
          limit={12}
          noun="defaults"
          tags={<Tag className={badBadge}>{plural(result.sharedItems.length, "default")}</Tag>}
          items={result.sharedItems.map((d, i) => <DefaultLine key={i} d={d} />)}
        />
      )}
      {result.pages.map((p, i) => (
        <div key={p.row.url} className="flex flex-col gap-2">
          {p.group && p.group !== result.pages[i - 1]?.group && <h3 className="mt-2 text-sm font-semibold">{p.group} pages</h3>}
          <ResultCard
            title={p.row.label}
            sub={pagePath(p.row.url)}
            url={p.row.url}
            onJump={onJump}
            tone="bad"
            limit={12}
            noun="defaults"
            tags={<Tag className={badBadge}>{plural(p.items.length, "default")}</Tag>}
            items={p.items.map((d, k) => <DefaultLine key={k} d={d} />)}
          />
        </div>
      ))}
    </div>
  );
}
