"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import ButtonColorsPanel from "@/components/button-colors";
import CopyButton from "@/components/copy-button";
import PreviewFrame, { useElementWidth } from "@/components/preview-frame";
import { subscribeClientData } from "@/lib/active-client";
import { paletteKey } from "../color-palette/lib/saved-root";
import Modal from "../notes/modal";
import { buildPreviewDoc, readTheme, type PreviewTheme } from "../sections/lib/preview";
import { colorVariables, type ButtonColorSet } from "../sections/lib/button-style";
import { SITE_TEMPLATES, siteTemplateOf, type SiteTemplate } from "../sections/lib/template";
import { GROUP_LABELS, loadThemeData, type Design, type GroupId, type ThemeData } from "./lib/data";
import { buttonColorCss, designedButtonColors, withoutButtonColors, type ButtonPart } from "./lib/button-colors";
import { SCREEN_HEIGHT, buildGalleryDoc } from "./lib/preview";
import { PLACE_COLUMNS, PLACE_ROWS, colorAt, colorVarsUsed, headingPlaceCss, paletteColors, placeLabel, type Place, splitColor, toHex, withColors, withDefaultButtons } from "./lib/customize";

type Part = "gallery" | "heading" | "profile";
const PARTS: { id: Part; label: string }[] = [
  { id: "gallery", label: "Gallery menu" },
  { id: "heading", label: "Heading" },
  { id: "profile", label: "Profile" },
];

/** Widths the previews are laid out at. Cards always show the desktop layout, scaled down. */
const VIEWPORTS = { desktop: 1280, tablet: 820, mobile: 390 } as const;
type Device = keyof typeof VIEWPORTS;

/** The untouched gallery menu, shown first so there's something to compare against. */
const ORIGINAL: Design = { id: "original", name: "Original", gallery: "" };

function readSavedPalette() {
  try {
    return localStorage.getItem(paletteKey());
  } catch {
    return null;
  }
}

const chip = (active: boolean) => `ui-chip${active ? " ui-chip-on" : ""}`;

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="ui-tag w-24 shrink-0">{label}</span>
      <div className="ui-group min-w-0 flex-1 basis-72">{children}</div>
    </div>
  );
}

/** The HTML a part is pasted with; the gallery menu already exists on the site. */
const htmlOf = (data: ThemeData, part: Part) =>
  part === "heading" ? data.headingHtml : part === "profile" ? data.profileHtml : null;

function buildDoc(
  data: ThemeData,
  design: Design,
  part: Part,
  theme: PreviewTheme,
  template: SiteTemplate,
  scrolls = false,
) {
  if (part === "gallery") return buildGalleryDoc(data.original, design.gallery, theme, scrolls);
  const kind = part === "heading" ? "opening" : "profile";
  return buildPreviewDoc(kind, htmlOf(data, part)!, design[part] ?? "", theme, template);
}

export default function ThemesTool() {
  // Until a template is picked, it follows the one saved in the palette tool.
  const [templatePick, setTemplatePick] = useState<SiteTemplate | null>(null);
  const [part, setPart] = useState<Part>("gallery");
  const [groupId, setGroupId] = useState<GroupId>("photo");
  const [openId, setOpenId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ template: SiteTemplate; data: ThemeData } | null>(null);
  const [failed, setFailed] = useState(false);

  const savedPalette = useSyncExternalStore(subscribeClientData, readSavedPalette, () => null);
  const theme = useMemo(() => readTheme(savedPalette), [savedPalette]);
  const template = templatePick ?? siteTemplateOf(theme.templateLabel);

  useEffect(() => {
    let current = true;
    loadThemeData(template).then(
      (data) => {
        if (!current) return;
        // Heading and profile buttons follow the Section Library's default button design for the template.
        setLoaded({ template, data: withDefaultButtons(data, template) });
        setFailed(false);
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [template]);

  const data = loaded?.template === template ? loaded.data : null;
  // Logo designs only change the gallery menu, so they're left out for headings and profiles.
  const groups = data?.groups.filter((g) => part === "gallery" || g.designs.some((d) => d[part])) ?? [];
  const group = groups.find((g) => g.id === groupId) ?? groups[0];
  const designs = group ? (part === "gallery" ? [ORIGINAL, ...group.designs] : group.designs.filter((d) => d[part])) : [];
  const open = designs.find((d) => d.id === openId) ?? null;

  return (
    <div className="mt-8 flex flex-col gap-5">
      <div className="ui-box flex flex-col gap-3 p-4">
        <FilterRow label="Template">
          {SITE_TEMPLATES.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={template === t.id}
              onClick={() => {
                setTemplatePick(t.id);
                setOpenId(null);
              }}
              className={chip(template === t.id)}
            >
              {t.label}
            </button>
          ))}
        </FilterRow>
        <FilterRow label="Show">
          {PARTS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={part === p.id}
              onClick={() => setPart(p.id)}
              className={chip(part === p.id)}
            >
              {p.label}
            </button>
          ))}
        </FilterRow>
        <FilterRow label="Set">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={group?.id === g.id}
              onClick={() => setGroupId(g.id)}
              className={chip(group?.id === g.id)}
            >
              {GROUP_LABELS[g.id]} <span className="font-normal opacity-70">{g.designs.length}</span>
            </button>
          ))}
        </FilterRow>
      </div>

      {!theme.fromPalette && (
        <p className="text-sm text-zinc-500">
          Showing sample colors. Save a palette in the Color Palette tool to see yours.
        </p>
      )}
      {!data ? (
        <p className="text-sm text-zinc-500">
          {failed ? "Couldn't load the designs. Reload the page to try again." : "Loading designs…"}
        </p>
      ) : (
        <ul className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
          {designs.map((design) => (
            <Card
              key={`${template}-${part}-${group!.id}-${design.id}`}
              data={data}
              design={design}
              part={part}
              theme={theme}
              template={template}
              onOpen={() => setOpenId(design.id)}
            />
          ))}
        </ul>
      )}

      {data && open && (
        <Detail
          key={open.id}
          data={data}
          design={open}
          first={part}
          theme={theme}
          template={template}
          onClose={() => setOpenId(null)}
        />
      )}
    </div>
  );
}

type PreviewProps = {
  data: ThemeData;
  design: Design;
  theme: PreviewTheme;
  template: SiteTemplate;
};

function Card({ data, design, part, theme, template, onOpen }: PreviewProps & { part: Part; onOpen: () => void }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const [near, setNear] = useState(false);

  // Previews are only built once their card is close to the screen.
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setNear(true),
      { rootMargin: "600px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near, ref]);

  const doc = useMemo(
    () => (near ? buildDoc(data, design, part, theme, template) : null),
    [near, data, design, part, theme, template],
  );
  const html = htmlOf(data, part);
  const css = design[part];

  return (
    <li className="ui-tile flex flex-col overflow-hidden">
      <div ref={ref} className="relative bg-[var(--ground)]">
        {doc && width > 0 ? (
          <PreviewFrame doc={doc} viewport={VIEWPORTS.desktop} width={width} title={design.name} />
        ) : (
          <div className="h-60" />
        )}
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${design.name}`}
          className="absolute inset-0 cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500"
        />
      </div>
      <div className="flex items-center gap-2 border-t border-[var(--line)] p-3">
        <p className="mr-auto min-w-0 truncate text-sm font-bold">{design.name}</p>
        {html && <CopyButton text={html} label="Copy HTML" />}
        {css && <CopyButton text={css} label="Copy CSS" />}
      </div>
    </li>
  );
}

/** One design with its whole set: the gallery menu, and the heading and profile that match it. */
function Detail({ data, design, first, theme, template, onClose }: PreviewProps & { first: Part; onClose: () => void }) {
  const [part, setPart] = useState<Part>(first);
  const [device, setDevice] = useState<Device>("desktop");
  const [scrolls, setScrolls] = useState(false);
  const [stageRef, stageWidth] = useElementWidth<HTMLDivElement>();
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [place, setPlace] = useState<Place | null>(null);
  const [buttonColors, setButtonColors] = useState<Record<ButtonPart, ButtonColorSet>>({ heading: [], profile: [] });
  const isGallery = part === "gallery";
  // The design with the colors you changed: what's previewed and what the code boxes and Copy buttons give.
  const custom = useMemo<Design>(() => {
    // The button colors have their own control, so changing the design's colors leaves them alone.
    const colored = (p: ButtonPart) =>
      design[p] && `${withColors(withoutButtonColors(design[p]), changes)}\n\n${buttonColorCss(p, buttonColors[p])}`;
    const heading = colored("heading");
    return {
      ...design,
      gallery: withColors(design.gallery, changes),
      heading: heading && heading + (place ? `\n\n${headingPlaceCss(place, template)}` : ""),
      profile: colored("profile"),
    };
  }, [design, changes, buttonColors, place, template]);
  const colorNames = useMemo(() => colorVariables(theme.vars), [theme]);
  const allowed = useMemo(() => paletteColors(theme.vars), [theme]);
  const used = useMemo(() => colorVarsUsed(withoutButtonColors(design[part] ?? ""), colorNames), [design, part, colorNames]);
  const scrolling = isGallery && scrolls;
  const doc = useMemo(
    () => buildDoc(data, custom, part, theme, template, scrolling),
    [data, custom, part, theme, template, scrolling],
  );
  const parts = PARTS.filter((p) => design[p.id]);

  return (
    <Modal onClose={onClose} label={design.name} className="max-w-7xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--band-line)] bg-[var(--band)] px-4 py-3">
        <h2 className="mr-auto">{design.name}</h2>
        {parts.length > 1 &&
          parts.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={part === p.id}
              onClick={() => setPart(p.id)}
              className={chip(part === p.id)}
            >
              {p.label}
            </button>
          ))}
        {isGallery && (
          <button type="button" aria-pressed={scrolls} onClick={() => setScrolls(!scrolls)} className={chip(scrolls)}>
            Scroll effects
          </button>
        )}
        {(Object.keys(VIEWPORTS) as Device[]).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={device === d}
            onClick={() => setDevice(d)}
            className={`${chip(device === d)} capitalize`}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="ml-1 rounded-md border border-[var(--line)] px-2 py-0.5 font-bold hover:bg-[var(--tint)]"
        >
          ✕
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="min-w-0 lg:flex-1 lg:overflow-y-auto">
        {part === "heading" && (
          <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 px-4 py-3">
            <span className="text-xs font-medium tracking-wide text-zinc-500">Position over the photo</span>
            <div role="group" aria-label="Position over the photo" className="grid grid-cols-3 gap-0.5">
              {PLACE_ROWS.flatMap((y) =>
                PLACE_COLUMNS.map((x) => {
                  const on = place?.x === x && place?.y === y;
                  return (
                    <button
                      key={`${x}-${y}`}
                      type="button"
                      aria-pressed={on}
                      aria-label={placeLabel({ x, y })}
                      title={placeLabel({ x, y })}
                      onClick={() => setPlace(on ? null : { x, y })}
                      className={`h-5 w-7 border border-zinc-400 rounded-xs ${on ? "bg-[var(--accent)]" : "bg-[var(--well)] hover:bg-zinc-200"}`}
                    />
                  );
                }),
              )}
            </div>
            <span className="text-xs text-zinc-500">{place ? placeLabel(place) : "As designed"} (click again to undo)</span>
          </div>
        )}
        {used.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-zinc-200 px-4 py-3">
            <span className="text-xs font-medium tracking-wide text-zinc-500">Colors this design uses (palette colors only, any opacity)</span>
            {used.map((name) => {
              const base = toHex(theme.vars[name]) ?? "#000000";
              const change = changes[name] ? splitColor(changes[name]) : null;
              return (
                <div key={name} className="flex items-center gap-1.5 text-xs" title={`var(${name})`}>
                  <span className="h-4 w-4 rounded-md border border-zinc-400" style={{ background: change ? changes[name] : base }} />
                  <span className={change ? "font-bold" : ""}>{name.replace(/^--/, "")}</span>
                  <select
                    value={change?.hex ?? ""}
                    onChange={(e) => {
                      const hex = e.target.value;
                      setChanges((c) => {
                        const { [name]: _gone, ...rest } = c;
                        void _gone;
                        return hex ? { ...rest, [name]: colorAt(hex, change?.opacity ?? 1) } : rest;
                      });
                    }}
                    className="rounded-md border border-zinc-300 bg-background px-1 py-0.5"
                  >
                    <option value="">As designed</option>
                    {allowed.map((c) => (
                      <option key={c.hex} value={c.hex}>
                        {c.hex.toUpperCase()} · {c.names[0]}
                      </option>
                    ))}
                  </select>
                  {change && (
                    <label className="flex items-center gap-1">
                      <input
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={Math.round(change.opacity * 100)}
                        onChange={(e) => setChanges((c) => ({ ...c, [name]: colorAt(change.hex, Number(e.target.value) / 100) }))}
                      />
                      {Math.round(change.opacity * 100)}%
                    </label>
                  )}
                </div>
              );
            })}
            {Object.keys(changes).length > 0 && (
              <button type="button" onClick={() => setChanges({})} className={chip(false)}>
                Reset colors
              </button>
            )}
          </div>
        )}
        <div ref={stageRef} className="bg-zinc-100">
          {stageWidth > 0 && (
            <PreviewFrame
              // A fresh frame when it changes between growing and scrolling.
              key={String(scrolling)}
              doc={doc}
              viewport={VIEWPORTS[device]}
              width={stageWidth}
              screenHeight={scrolling ? SCREEN_HEIGHT : undefined}
              title={`${design.name} preview`}
              interactive
            />
          )}
        </div>
        <div className="grid grid-cols-1 gap-4 p-4 xl:grid-cols-2">
          {parts.map((p) => {
            const html = htmlOf(data, p.id);
            return (
              <div key={p.id} className="flex min-w-0 flex-col gap-3">
                {html && <CodeBlock label={`${p.label} HTML`} code={html} />}
                <CodeBlock label={`${p.label} CSS`} code={custom[p.id]!} />
              </div>
            );
          })}
        </div>
        </div>
        {part !== "gallery" && (
          <aside
            aria-label="Button styles"
            className="flex flex-col gap-4 border-t border-zinc-200 p-4 lg:w-96 lg:shrink-0 lg:overflow-y-auto lg:border-t-0 lg:border-l"
          >
            <ButtonColorsPanel
              count={designedButtonColors(part).length}
              colors={buttonColors[part]}
              designed={designedButtonColors(part)}
              onChange={(next) => setButtonColors((all) => ({ ...all, [part]: next }))}
              colorVars={colorNames}
              vars={theme.vars}
            />
          </aside>
        )}
      </div>
    </Modal>
  );
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-zinc-200">
      <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-2">
        <span className="text-xs font-medium tracking-wide text-zinc-500">{label}</span>
        <CopyButton text={code} label={`Copy ${label}`} />
      </div>
      <pre className="max-h-72 overflow-auto p-3 text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
