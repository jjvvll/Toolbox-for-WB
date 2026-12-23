"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "list" | "ref"> & {
  value: string;
  /** What to suggest. Anything else can be typed too. */
  options: string[];
  onChange: (value: string) => void;
  /** For when picking does something else than filling in the field. */
  onPick?: (value: string) => void;
  /** Two spellings of the same name give the same key. */
  keyOf?: (text: string) => string;
  /** A small note at the end of a name's line, such as how many there are. */
  noteOf?: (name: string) => ReactNode;
  /** Opens over the field, for when what's under it matters while typing. */
  above?: boolean;
};

/** Opens it in the top layer, so no window or scroll box can cut it off. */
const open = (el: HTMLDivElement | null) => {
  if (el?.showPopover && !el.matches(":popover-open")) el.showPopover();
};
const lower = (s: string) => s.trim().toLowerCase();

/**
 * A text field that suggests names while you type, in the app's own style (a <datalist> can't be
 * styled). Click one, or use the arrow keys and Enter; Esc closes the list and nothing else.
 */
export default function SuggestInput({ value, options, onChange, onPick, keyOf = lower, noteOf, above, onKeyDown, onBlur, onClick, ...input }: Props) {
  const id = useId();
  const anchor = `--suggest-${id.replace(/\W/g, "")}`;
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(-1);

  const typed = keyOf(value);
  const starts = (o: string) => Number(keyOf(o).startsWith(typed));
  const names = wanted
    ? options
        .filter((o) => o !== value && keyOf(o).includes(typed))
        .sort((a, b) => starts(b) - starts(a))
        .slice(0, 200)
    : [];
  const shown = names.length > 0;
  const current = active < names.length ? active : -1;

  function pick(name: string) {
    setWanted(false);
    (onPick ?? onChange)(name);
  }
  function move(to: number) {
    setActive(to);
    document.getElementById(`${id}-${to}`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <input
        type="text"
        autoComplete="off"
        {...input}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={shown ? id : undefined}
        aria-activedescendant={current >= 0 ? `${id}-${current}` : undefined}
        style={{ anchorName: anchor }}
        onChange={(e) => {
          setWanted(true);
          setActive(-1);
          onChange(e.target.value);
        }}
        onClick={(e) => {
          // An empty field: everything there is to pick from.
          if (!value) setWanted(true);
          onClick?.(e);
        }}
        onBlur={(e) => {
          setWanted(false);
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (!e.nativeEvent.isComposing) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              if (!shown) {
                setActive(-1);
                setWanted(true);
              } else if (e.key === "ArrowDown") move((current + 1) % names.length);
              else move(current > 0 ? current - 1 : names.length - 1);
              return;
            }
            if (e.key === "Escape" && shown) {
              // Only the list: not the window or form behind it, which close on Esc too.
              e.preventDefault();
              e.stopPropagation();
              e.nativeEvent.stopImmediatePropagation();
              setWanted(false);
              return;
            }
            if (e.key === "Enter") {
              if (current >= 0) {
                e.preventDefault();
                pick(names[current]);
                return;
              }
              setWanted(false);
            }
          }
          onKeyDown?.(e);
        }}
      />
      {shown && (
        <div
          ref={open}
          id={id}
          popover="manual"
          role="listbox"
          aria-label="Suggestions"
          className={`ui-menu ui-suggest ${above ? "ui-suggest-above" : ""}`}
          style={{ positionAnchor: anchor }}
          onPointerDown={(e) => e.preventDefault()} // the field keeps the cursor
        >
          {names.map((name, i) => (
            <div
              key={name}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === current}
              onClick={(e) => {
                e.preventDefault(); // inside a <label>, a click would also click the field
                pick(name);
              }}
            >
              {name}
              {noteOf && <span className="text-xs font-normal text-[var(--soft)] tabular-nums"> {noteOf(name)}</span>}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
