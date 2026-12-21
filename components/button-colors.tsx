// The "Button colors" control of the Section Library, shared with Theme Sets: each button's border,
// background and text, normal and on hover, from the palette's :root variables or transparent.

import {
  COLOR_PARTS,
  COLOR_STATES,
  TRANSPARENT,
  colorValue,
  describeColor,
  hasColors,
  resolveColor,
  type ButtonColorSet,
  type ColorPart,
  type ColorState,
  type DesignedStyles,
} from "@/app/(tools)/sections/lib/button-style";

const CHECKERBOARD = "repeating-conic-gradient(#d4d4d8 0 25%, #fff 0 50%) 0 0 / 8px 8px";

/** The background of a color's little square. */
export function colorSwatch(value: string | undefined, vars: Record<string, string>) {
  if (!value) return undefined;
  if (value === TRANSPARENT) return CHECKERBOARD;
  const resolved = resolveColor(value, vars);
  // See-through colors are drawn over the checkerboard, so their opacity shows.
  return /gradient|url\(/.test(resolved)
    ? resolved
    : `linear-gradient(${resolved}, ${resolved}), ${CHECKERBOARD}`;
}

export default function ButtonColorsPanel({
  count,
  colors,
  designed,
  onChange,
  colorVars,
  vars,
}: {
  /** How many buttons there are. */
  count: number;
  colors: ButtonColorSet;
  /** What each button's colors are before any are changed. */
  designed: DesignedStyles[];
  onChange: (colors: ButtonColorSet) => void;
  colorVars: string[];
  /** The palette's variables, for the swatches. */
  vars: Record<string, string>;
}) {
  const set = (button: number, state: ColorState, part: ColorPart, choice: string) => {
    const next = [...colors];
    const states = { ...next[button] };
    const parts = { ...states[state] };
    if (choice) parts[part] = choice;
    else delete parts[part];
    states[state] = parts;
    next[button] = states;
    onChange(next);
  };
  /** The CSS value a cell ends up with: the choice, or the design's own color. */
  const valueOf = (button: number, state: ColorState, part: ColorPart): string | undefined => {
    const choice = colors[button]?.[state]?.[part];
    if (choice) return colorValue(choice);
    const own = designed[button]?.[state][part];
    // A border that follows the text takes the text color.
    return own === "currentColor" ? valueOf(button, state, "text") : own;
  };
  const designedLabel = (button: number, state: ColorState, part: ColorPart) => {
    const own = designed[button]?.[state][part];
    return own ? `As designed (${own === "currentColor" ? "text color" : describeColor(own)})` : "As designed";
  };
  const buttonLabel = (button: number) =>
    count > 1 ? (button === 0 ? "First button" : "Second button") : "Button";

  return (
    <>
      <div>
        <h3 className="text-sm font-medium">Button colors</h3>
        <p className="mt-0.5 text-xs text-zinc-500">
          From the palette&apos;s :root variables, or transparent. Written into the design&apos;s CSS.
        </p>
      </div>

      {Array.from({ length: count }, (_, button) => (
        <section
          key={button}
          aria-label={buttonLabel(button)}
          className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide uppercase">{buttonLabel(button)}</span>
            {hasColors([colors[button] ?? {}]) && (
              <button
                type="button"
                onClick={() => {
                  const next = [...colors];
                  next[button] = {};
                  onChange(next);
                }}
                className="text-xs text-blue-600 hover:underline dark:text-blue-400"
              >
                Reset
              </button>
            )}
          </div>

          {COLOR_STATES.map((s) => (
            <fieldset key={s.id} className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
                {s.label}
              </legend>
              {COLOR_PARTS.map((p) => {
                const choice = colors[button]?.[s.id]?.[p.id];
                return (
                  <label key={p.id} className="grid grid-cols-[5rem_1fr] items-center gap-2">
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">{p.label}</span>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span
                        aria-hidden
                        className="size-5 shrink-0 rounded border border-zinc-300 dark:border-zinc-700"
                        style={{ background: colorSwatch(valueOf(button, s.id, p.id), vars) }}
                      />
                      <select
                        title={choice ? colorValue(choice) : designedLabel(button, s.id, p.id)}
                        value={choice ?? ""}
                        onChange={(e) => set(button, s.id, p.id, e.target.value)}
                        className={`h-7 min-w-0 flex-1 rounded-md border border-zinc-300 bg-background px-1.5 text-xs dark:border-zinc-700 ${
                          choice ? "" : "text-zinc-500"
                        }`}
                      >
                        <option value="">{designedLabel(button, s.id, p.id)}</option>
                        <option value={TRANSPARENT}>transparent</option>
                        {colorVars.map((name) => (
                          <option key={name} value={name}>
                            {name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          ))}
        </section>
      ))}
    </>
  );
}
