// Photo treatments for profiles: frames, accent lines, a color block behind, and
// fades. Each one styles the photo's wrapper (`.profile__media`) and the photo
// (`.profile__image`), and shrinks itself on phones so nothing reaches past the
// screen's edge. Use one per design, added to its css and responsive.

export type PhotoCss = { css: string; responsive: string };
type Css = PhotoCss;
type Side = "left" | "right";

/** A solid color block set behind one lower corner of the photo. */
export function blockBehind(color: string, side: Side = "right", offset = 28): Css {
  const at = (n: number) => (side === "right" ? `${n}px -${n}px -${n}px ${n}px` : `${n}px ${n}px -${n}px -${n}px`);
  const room = (n: number) => (side === "right" ? `0 ${n}px ${n}px 0` : `0 0 ${n}px ${n}px`);
  return {
    css: `/* Color block behind the photo */
      .profile__media { position: relative; margin: ${room(offset)} }
      .profile__media::before { content: ""; position: absolute; z-index: 0; inset: ${at(offset)}; background: ${color} }
      .profile__image { position: relative; z-index: 1 }`,
    responsive: `@media (max-width: 992px) { .profile__media { width: calc(100% - ${offset}px) } }
      @media (max-width: 768px) { .profile__media { width: calc(100% - 14px); margin: ${room(14)} } .profile__media::before { inset: ${at(14)} } }`,
  };
}

/** A thin line drawn inside the photo, a little in from its edges. */
export function innerLine(color: string, inset = 16): Css {
  return {
    css: `/* Line inside the photo */
      .profile__media { position: relative }
      .profile__media::after { content: ""; position: absolute; inset: ${inset}px; border: 1px solid ${color}; pointer-events: none }`,
    responsive: `@media (max-width: 768px) { .profile__media::after { inset: 10px } }`,
  };
}

/** A frame around the photo with a band of space (a mat) between them. */
export function mat(line: string, gap = 14): Css {
  return {
    css: `/* Frame with a mat */
      .profile__media { padding: ${gap}px; border: 1px solid ${line} }`,
    responsive: `@media (max-width: 768px) { .profile__media { padding: 8px } }`,
  };
}

/** A thick accent bar along one side of the photo. */
export function sideBar(color: string, side: Side = "left", width = 8): Css {
  return {
    css: `/* Accent bar beside the photo */
      .profile__media { border-${side}: ${width}px solid ${color} }`,
    responsive: `@media (max-width: 768px) { .profile__media { border-${side}-width: ${Math.ceil(width / 2)}px } }`,
  };
}

/** Two corner brackets, top left and bottom right, just outside the photo. */
export function corners(color: string, size = 56, gap = 12): Css {
  return {
    css: `/* Corner lines */
      .profile__media { position: relative; margin: ${gap}px }
      .profile__media::before, .profile__media::after { content: ""; position: absolute; width: ${size}px; height: ${size}px; pointer-events: none }
      .profile__media::before { top: -${gap}px; left: -${gap}px; border-top: 2px solid ${color}; border-left: 2px solid ${color} }
      .profile__media::after { right: -${gap}px; bottom: -${gap}px; border-right: 2px solid ${color}; border-bottom: 2px solid ${color} }`,
    responsive: `@media (max-width: 992px) { .profile__media { width: calc(100% - ${gap * 2}px) } }
      @media (max-width: 768px) { .profile__media::before, .profile__media::after { width: 36px; height: 36px } }`,
  };
}

/**
 * The photo fades out toward one side, into the section's background. Photos that
 * sit beside the copy fade toward it; once the layout stacks (photo on top), they
 * fade toward the bottom instead.
 */
export function fade(toward: Side | "bottom", { from = "55%", stacked = true } = {}): Css {
  const mask = (dir: string, start: string) =>
    `-webkit-mask-image: linear-gradient(to ${dir}, black ${start}, transparent); mask-image: linear-gradient(to ${dir}, black ${start}, transparent)`;
  return {
    css: `/* Photo fading into the background */
      .profile__image { ${mask(toward, from)} }`,
    responsive: stacked && toward !== "bottom" ? `@media (max-width: 992px) { .profile__image { ${mask("bottom", "60%")} } }` : "",
  };
}

