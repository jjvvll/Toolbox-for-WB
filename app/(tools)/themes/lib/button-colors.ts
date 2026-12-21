// The colors of the Theme Sets heading and profile buttons. By default they use only --accent-button and
// --typography-light; the tool's "Button colors" control changes them. Pure functions, no React.

import {
  COLOR_PARTS,
  COLOR_STATES,
  colorValue,
  type ButtonColorSet,
  type DesignedStyles,
} from "../../sections/lib/button-style";
import { formatCss } from "../../sections/lib/shared";

export type ButtonPart = "heading" | "profile";

const ACCENT = "var(--accent-button)";
const LIGHT = "var(--typography-light)";
const CLEAR = "transparent";
const colors = (border: string, background: string, text: string) => ({ border, background, text });

const DEFAULTS: Record<ButtonPart, DesignedStyles[]> = {
  // Over the video: a see-through light button and a solid light one, which trade places on hover.
  heading: [
    { normal: colors(LIGHT, CLEAR, LIGHT), hover: colors(LIGHT, LIGHT, ACCENT) },
    { normal: colors(LIGHT, LIGHT, ACCENT), hover: colors(LIGHT, CLEAR, LIGHT) },
  ],
  // On the page: one filled button that turns light on hover.
  profile: [{ normal: colors(ACCENT, ACCENT, LIGHT), hover: colors(ACCENT, LIGHT, ACCENT) }],
};

export const designedButtonColors = (part: ButtonPart) => DEFAULTS[part];

const HOLDER: Record<ButtonPart, string> = { heading: ".buttons", profile: ".profile__actions" };

/** Where the color rules start in a design's CSS; everything before it is the design itself. */
const MARK = "/* Button colors */";

export const withoutButtonColors = (css: string) => css.split(MARK)[0].trimEnd();

/** The rules that color a part's buttons: the defaults, with the chosen colors in place of them. */
export function buttonColorCss(part: ButtonPart, set: ButtonColorSet = []): string {
  const rules = DEFAULTS[part].flatMap((designed, button) =>
    COLOR_STATES.map(({ id: state }) => {
      const declarations = COLOR_PARTS.map((p) => {
        const choice = set[button]?.[state]?.[p.id];
        return `${p.property}: ${choice ? colorValue(choice) : designed[state][p.id]} !important`;
      });
      // The two :not(#…) outrank any color a design's own rules give the button.
      const selector = `${HOLDER[part]} a.lp-btn:nth-of-type(${button + 1}):not(#_):not(#__)${state === "hover" ? ":hover" : ""}`;
      return `${selector} { ${declarations.join("; ")} }`;
    }),
  );
  return `${MARK}\n${formatCss(rules.join("\n"))}`;
}
