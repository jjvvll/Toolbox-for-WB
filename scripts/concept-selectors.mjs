// The parts of the heading, profile and gallery menu that a concept styles, and what every heading and
// profile starts from. Shared by make-concepts.mjs and photo-layouts.mjs.

const O = ":is(.opening-description, .opening-search__description)";
/** The heading block and its parts. */
export const H = `${O} .hero-copy.hero-copy.hero-copy:not(#_)`;
export const brand = `${H} > p:first-child`;
export const name = `${H} > .hero-title`;
export const tagline = `${H} > p.hero-subtitle`;
export const buttons = `${H} > .buttons`;
/** The profile block. */
export const P = ".profile.profile.profile:not(#_)";

export const serif = "font-family: var(--global-primary-font-family);";
export const caps = "text-transform: uppercase; font-size: 12px; letter-spacing: 0.3em;";
export const shadow = "text-shadow: 0 1px 14px color-mix(in srgb, var(--primary-dark-bg) 70%, transparent);";

// Moves the heading to the top or bottom of the video and lets it use the full width.
export const place = (template, where) =>
  template === "Visionary"
    ? `.opening-search__content { display: flex !important; flex-direction: column; justify-content: ${where} !important; }
.opening-search__text-slider { width: 100%; }`
    : `.opening-with-search .center-block { justify-content: ${where} !important; }
.opening-with-search .lp-title-group { width: 100%; max-width: 100% !important; margin-bottom: 0; }`;

// Shared by every heading: full width, no template lines beside the brokerage.
export const headingStart = `
${H} { box-sizing: border-box; width: 100%; max-width: 1130px; margin: 0 auto; padding: 0 30px; }
${brand} { margin: 0; padding: 0; }
${brand} .hero-pretitle { display: block; margin: 0; ${caps} ${shadow} }
${brand} .hero-pretitle::before, ${brand} .hero-pretitle::after { display: none; }
${name} { margin: 0; text-wrap: balance; ${shadow} }
${tagline} { margin: 0; ${serif} font-style: italic; font-size: 22px; line-height: 1.45; letter-spacing: 0.02em; ${shadow} }
${buttons} { margin: 0; gap: 10px; }
${buttons} a { margin: 0 !important; }`;

export const leftButtons = `
@media (min-width: 769px) { ${buttons} { justify-content: flex-start !important; } }`;

export const profileStart = `
${P} .profile__title { margin: 0; text-wrap: balance; }
${P} p.profile__pretitle { margin: 0; }
${P} p.profile__bio { margin: 0; max-width: 56ch; line-height: 1.9; }
${P} p.profile__actions { margin: 0; }
${P} .profile__image { object-position: 50% 15%; }`;
