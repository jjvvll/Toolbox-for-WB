// New theme ideas, kept apart from the Theme Sets tool: a heading and a profile for each, for every template,
// written to the LP folder's "Concepts" folder. import-lp.mjs does not read it.
//
//   node scripts/make-concepts.mjs [path to the LP folder, default ../LP]
//
// The HTML is the same hero.html and profile.html the theme sets use; only the CSS differs. The base and button
// rules are copied from each template's first partner, so a concept behaves like a theme set.

import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2] ?? join(import.meta.dirname, "..", "..", "LP");
const target = join(source, "Concepts");

const TEMPLATES = {
  Masterpiece: { heading: ["Homepage Opening", "Masterpiece"], profile: ["Boxed Text", "Masterpiece"], html: ["Homepage Opening", "Boxed Text"] },
  Producer: { heading: ["Homepage Opening", "Producer"], profile: ["Boxed Text", "Producer"], html: ["Homepage Opening", "Boxed Text"] },
  Visionary: { heading: ["Visionary Opening"], profile: ["Full Bleed CTA"], html: ["Visionary Opening", "Full Bleed CTA"] },
};

const O = ":is(.opening-description, .opening-search__description)";
const H = `${O} .hero-copy.hero-copy.hero-copy:not(#_)`;
const P = ".profile.profile.profile:not(#_)";
const brand = `${H} > p:first-child`;
const name = `${H} > .hero-title`;
const tagline = `${H} > p.hero-subtitle`;
const buttons = `${H} > .buttons`;
const serif = "font-family: var(--global-primary-font-family);";
const caps = "text-transform: uppercase; font-size: 12px; letter-spacing: 0.3em;";
const shadow = "text-shadow: 0 1px 14px color-mix(in srgb, var(--primary-dark-bg) 70%, transparent);";

// Moves the heading to the top or bottom of the video and lets it use the full width.
const place = (template, where) =>
  template === "Visionary"
    ? `.opening-search__content { display: flex !important; flex-direction: column; justify-content: ${where} !important; }
.opening-search__text-slider { width: 100%; }`
    : `.opening-with-search .center-block { justify-content: ${where} !important; }
.opening-with-search .lp-title-group { width: 100%; max-width: 100% !important; margin-bottom: 0; }`;

// Shared by every heading: full width, no template lines beside the brokerage.
const headingStart = `
${H} { box-sizing: border-box; width: 100%; max-width: 1130px; margin: 0 auto; padding: 0 30px; }
${brand} { margin: 0; padding: 0; }
${brand} .hero-pretitle { display: block; margin: 0; ${caps} ${shadow} }
${brand} .hero-pretitle::before, ${brand} .hero-pretitle::after { display: none; }
${name} { margin: 0; text-wrap: balance; ${shadow} }
${tagline} { margin: 0; ${serif} font-style: italic; font-size: 22px; line-height: 1.45; letter-spacing: 0.02em; ${shadow} }
${buttons} { margin: 0; gap: 10px; }
${buttons} a { margin: 0 !important; }`;

const leftButtons = `
@media (min-width: 769px) { ${buttons} { justify-content: flex-start !important; } }`;

const profileStart = `
${P} .profile__title { margin: 0; text-wrap: balance; }
${P} p.profile__pretitle { margin: 0; }
${P} p.profile__bio { margin: 0; max-width: 56ch; line-height: 1.9; }
${P} p.profile__actions { margin: 0; }
${P} .profile__image { object-position: 50% 15%; }`;

const CONCEPTS = {
  waterline: {
    title: "Waterline",
    about: "Name low on the left, tagline and buttons low on the right, under one fine line. The middle of the video stays clear.",
    summary: "Tall photos, names low over a fine line. Heading along the bottom keeps the video clear. Suits waterfront and view-led luxury homes.",
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: "name tagline" "brand buttons"; column-gap: 48px; row-gap: 18px; align-items: end; text-align: left; padding-bottom: 24px; }
${H}::before { content: ""; position: absolute; left: 30px; right: 30px; top: -28px; border-top: 1px solid var(--border-light-inactive); }
${H} { position: relative; }
${name} { grid-area: name; font-size: 72px; font-weight: 400; line-height: 1; letter-spacing: 0.01em; }
${brand} { grid-area: brand; align-self: center; }
${tagline} { grid-area: tagline; }
${buttons} { grid-area: buttons; }${leftButtons}
@media (max-width: 768px) {
  ${H} { grid-template-columns: minmax(0, 1fr); grid-template-areas: "brand" "name" "tagline" "buttons"; row-gap: 14px; text-align: center; padding: 0 20px 8px; }
  ${H}::before { display: none; }
  ${name} { font-size: 40px; }
}`,
    profile: `
${profileStart}
${P} .profile__inner { align-items: stretch; gap: 64px; }
${P} .profile__content { display: grid; align-content: center; text-align: left; }
${P} p.profile__pretitle { grid-row: 1; ${caps} padding-bottom: 20px; border-bottom: 1px solid var(--border-dark-inactive); }
${P} .profile__title { grid-row: 3; font-size: 52px; font-weight: 400; line-height: 1.08; padding: 28px 0; }
${P} p.profile__bio { grid-row: 4; max-width: none; padding: 28px 0; border-top: 1px solid var(--border-dark-inactive); }
${P} p.profile__actions { grid-row: 5; }
@media (max-width: 992px) {
  ${P} .profile__inner { gap: 32px; }
  ${P} .profile__content { text-align: center; }
  ${P} .profile__title { font-size: 34px; }
  ${P} p.profile__bio { margin-inline: auto; }
}`,
  },

  masthead: {
    title: "Masthead",
    about: "The name set wide across the top like a property magazine cover, the tagline and buttons at the foot.",
    summary: "Magazine cover look: wide serif names over a fine line, headline across the profile. Suits estates, new developments and established names.",
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { display: flex; flex-direction: column; align-items: center; min-height: 500px; text-align: center; }
${name} { order: 1; width: 100%; padding-bottom: 22px; border-bottom: 1px solid var(--border-light-inactive); ${serif} font-size: 92px; font-weight: 400; line-height: 1; letter-spacing: 0.06em; }
${brand} { order: 2; margin-top: 18px; }
${tagline} { order: 3; margin-top: auto; margin-bottom: 22px; }
${buttons} { order: 4; }
@media (max-width: 768px) {
  ${H} { min-height: 430px; padding: 0 20px; }
  ${name} { font-size: 40px; letter-spacing: 0.04em; }
  ${tagline} { font-size: 19px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} .profile__inner { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 56px; row-gap: 0; align-items: start; text-align: left; }
${P} .profile__content { display: contents; }
${P} p.profile__pretitle { grid-column: 1 / -1; grid-row: 1; ${caps} text-align: center; }
${P} .profile__title { grid-column: 1 / -1; grid-row: 2; justify-self: stretch; margin: 14px 0 44px; padding-bottom: 32px; border-bottom: 1px solid var(--border-dark-inactive); text-align: center; ${serif} font-size: 64px; font-weight: 400; line-height: 1.06; }
${P} .profile__media { grid-column: 1; grid-row: 3 / span 2; width: 100%; max-width: none; }
${P} .profile__image { width: 100%; aspect-ratio: 4/5; }
${P} p.profile__bio { grid-column: 2; grid-row: 3; align-self: end; ${serif} font-size: 24px; line-height: 1.6; }
${P} p.profile__actions { grid-column: 2; grid-row: 4; align-self: start; margin-top: 32px; }
@media (max-width: 992px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr); text-align: center; }
  ${P} .profile__title { font-size: 36px; margin-bottom: 28px; }
  ${P} .profile__media, ${P} p.profile__bio, ${P} p.profile__actions { grid-column: 1; grid-row: auto; }
  ${P} p.profile__bio { margin: 28px auto 0; font-size: 19px; }
}`,
  },

  "private-letter": {
    title: "Private Letter",
    about: "An italic name low on the left like a signature; the profile reads as a personal note beside a tall photo.",
    summary: "Italic captions and a signed profile letter. Warm, personal, quiet luxury. Suits solo agents who sell on trust and story.",
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { display: flex; flex-direction: column; align-items: flex-start; text-align: left; padding-bottom: 16px; }
${brand} { order: 1; }
${name} { order: 2; margin: 14px 0 0; ${serif} font-style: italic; font-size: 88px; font-weight: 400; line-height: 1.02; letter-spacing: 0; text-transform: none !important; }
${tagline} { order: 3; margin: 14px 0 28px; max-width: 34ch; font-style: normal; font-size: 19px; }
${buttons} { order: 4; }${leftButtons}
@media (max-width: 768px) {
  ${H} { align-items: center; text-align: center; padding: 0 20px 8px; }
  ${name} { font-size: 46px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} .profile__inner { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 80px; align-items: center; }
${P} .profile__media { order: 2; }
${P} .profile__image { aspect-ratio: 3/4; }
${P} .profile__content { order: 1; display: flex; flex-direction: column; align-items: flex-start; text-align: left; }
${P} .profile__title { order: 1; ${serif} font-size: 46px; font-weight: 400; line-height: 1.15; text-transform: none !important; }
${P} p.profile__bio { order: 2; margin-top: 30px; ${serif} font-size: 21px; line-height: 1.8; }
${P} p.profile__pretitle { order: 3; margin-top: 34px; ${serif} font-style: italic; font-size: 30px; letter-spacing: 0; text-transform: none; }
${P} p.profile__actions { order: 4; margin-top: 30px; }
@media (max-width: 992px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr); gap: 36px; }
  ${P} .profile__media { order: 0; }
  ${P} .profile__content { align-items: center; text-align: center; }
  ${P} .profile__title { font-size: 32px; }
}`,
  },

  "side-column": {
    title: "Side Column",
    about: "Everything in a narrow column on the left beside a fine vertical line, leaving two thirds of the video open.",
    summary: "Narrow column beside a fine vertical line, most of the video open. Modern, architectural. Suits city, condo and design-led brands.",
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: flex; flex-direction: column; align-items: flex-start; padding-left: 62px; text-align: left; }
${H}::before { content: ""; position: absolute; left: 30px; top: 0; bottom: 0; border-left: 1px solid var(--border-light-inactive); }
${brand} { order: 1; }
${name} { order: 2; margin-top: 20px; max-width: 6.5em; font-size: 62px; font-weight: 300; line-height: 1.08; letter-spacing: 0.06em; }
${tagline} { order: 3; margin-top: 20px; max-width: 24ch; }
${buttons} { order: 4; margin-top: 32px; }
${buttons}.buttons { flex-direction: column !important; align-items: flex-start !important; }
@media (max-width: 768px) {
  ${H} { align-items: center; text-align: center; padding: 0 20px; }
  ${H}::before { display: none; }
  ${name} { font-size: 40px; }
  ${buttons}.buttons { align-self: stretch; align-items: stretch !important; }
}`,
    profile: `
${profileStart}
${P} .profile__inner { grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 0; align-items: stretch; }
${P} .profile__media { max-width: none; }
${P} .profile__image { width: 100%; height: 100%; aspect-ratio: 1/1; }
${P} .profile__content { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; margin-left: 56px; padding: 24px 0 24px 40px; border-left: 1px solid var(--border-dark-inactive); text-align: left; }
${P} p.profile__pretitle { ${caps} }
${P} .profile__title { margin-top: 20px; font-size: 42px; font-weight: 300; line-height: 1.16; letter-spacing: 0.05em; }
${P} p.profile__bio { margin-top: 24px; }
${P} p.profile__actions { margin-top: 36px; }
@media (max-width: 992px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr); }
  ${P} .profile__content { align-items: center; margin: 0; padding: 32px 0 0; border-left: 0; text-align: center; }
  ${P} .profile__title { font-size: 32px; }
}`,
  },
};

// ---------- the gallery menus ----------
// Producer and Masterpiece share one gallery markup, Visionary has its own.
const MARKUP = {
  component: { root: ".gallery-component.redesign:not(#_)", row: ".gallery-component__row", col: ".gallery-component__row > .gallery-component__col", card: ".gallery-card.gallery-card", photo: ".gallery-card__preview", title: ".gallery-card__title.gallery-card__title" },
  menu: { root: ".gallery-style-menu:not(#_)", row: ".gallery-style-menu-grid", col: "", card: ".gallery-style-menu-grid__item.gallery-style-menu-grid__item", photo: ".gallery-style-menu-grid__image.gallery-style-menu-grid__image", title: ".gallery-style-menu-grid__title.gallery-style-menu-grid__title" },
};

function gallery(look, template) {
  const m = MARKUP[template === "Visionary" ? "menu" : "component"];
  const r = m.root;
  const card = `${r} ${m.card}`;
  const photo = `${r} ${m.photo}`;
  const title = `${r} ${m.title}`;
  const columns = m.col
    ? `${r} ${m.row} { display: grid; gap: 24px; margin: 0; }
${r} ${m.col} { width: auto; max-width: none; margin: 0; padding: 0; }
@media (min-width: 768px) { ${r} ${m.row} { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); } }`
    : `${r} ${m.row} { gap: 24px; }`;
  return `${columns}
${card} { position: relative; display: block; aspect-ratio: 4/5; height: auto; padding: 0; overflow: hidden; background: none; }
${card}::before, ${card}::after, ${title}::after { display: none; }
${photo} { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
${m.col ? `${photo} img { width: 100%; height: 100%; object-fit: cover; }` : ""}
${title} { position: absolute; z-index: 2; inset: auto 0 0; width: auto; height: auto; margin: 0; transform: none; background: none; border: 0; line-height: 1.2; text-transform: var(--text-case); font-family: var(--global-primary-font-family); }
${card}:focus-visible { outline: 3px solid var(--primary-dark); outline-offset: 4px; }
${look({ card, photo, title })}`;
}

// A see-through shade so light words stay readable on any photo.
const shade = (card, to) => `${card}::before { content: ""; display: block; position: absolute; inset: 0; z-index: 1; pointer-events: none; background-image: linear-gradient(to ${to}, color-mix(in srgb, var(--primary-dark) 70%, transparent), transparent 48%); }`;
// A caption under the photo, on the page's light colour.
const caption = (card, photo, title, height) => `${card} { background-color: var(--primary-light); }
${photo} { bottom: ${height}px; height: calc(100% - ${height}px); }
${title} { height: ${height}px; display: flex; align-items: center; color: var(--typography-dark); }`;

const GALLERIES = {
  waterline: ({ card, title }) => `${shade(card, "top")}
${title} { inset: auto 24px 0; padding: 18px 0 22px; border-top: 1px solid var(--border-light-inactive); text-align: left; color: var(--typography-light); font-size: clamp(20px, 2vw, 30px); font-weight: 400; }`,
  masthead: ({ card, title }) => `${shade(card, "bottom")}
${title} { inset: 0 24px auto; padding: 26px 0 18px; border-bottom: 1px solid var(--border-light-inactive); text-align: center; color: var(--typography-light); font-size: clamp(22px, 2.2vw, 34px); font-weight: 400; letter-spacing: 0.08em; }`,
  "private-letter": ({ card, photo, title }) => `${caption(card, photo, title, 76)}
${title} { justify-content: flex-start; padding: 0 18px; font-style: italic; font-size: clamp(22px, 2vw, 30px); font-weight: 400; text-transform: none !important; }`,
  "side-column": ({ card, photo, title }) => `${caption(card, photo, title, 92)}
${title} { inset: auto 0 16px; height: 60px; justify-content: flex-start; padding-left: 20px; border-left: 1px solid var(--border-dark-active); text-align: left; font-size: clamp(18px, 1.6vw, 24px); font-weight: 300; letter-spacing: 0.1em; }`,
};

const read = (...p) => readFileSync(join(source, ...p), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();

/** The template's first partner without its look: the header comment is replaced, base and buttons are kept. */
function skeleton(part, folder) {
  const dir = ["HTML Fragments", ...folder, "gsm-styles"];
  const first = readdirSync(join(source, ...dir)).filter((f) => f.endsWith(".css")).sort()[0];
  const text = read(...dir, first);
  const lookAt = text.indexOf("/* ===== Partner look");
  const buttonsAt = text.indexOf(part === "heading" ? "/* ===== Buttons" : "/* ===== Button:");
  if (lookAt < 0 || buttonsAt < lookAt) throw new Error(`${folder.join("/")}: the first partner doesn't have the usual sections.`);
  // Anything a later script appended to the partner is not part of the buttons.
  const buttonRules = text.slice(buttonsAt).split(/\/\* ===== (?:Sequence|Polish)/)[0].trim();
  return { base: text.slice(text.indexOf("*/") + 2, lookAt).trim(), buttons: buttonRules };
}

let written = 0;
for (const [slug, concept] of Object.entries(CONCEPTS)) {
  for (const [template, spec] of Object.entries(TEMPLATES)) {
    const dir = join(target, concept.title, template);
    mkdirSync(dir, { recursive: true });
    for (const part of ["heading", "profile"]) {
      const { base, buttons: buttonRules } = skeleton(part, spec[part]);
      const look = part === "heading" ? concept.heading(template) : `\n${concept.profile}`;
      const header = `/* ${concept.title} - ${template} - ${part} (concept)\n   ${concept.about}\n   Use with ${part === "heading" ? "hero.html" : "profile.html"}. Colors: root variables only. Square corners. No animations. */`;
      writeFileSync(join(dir, `${part}.css`), `${header}\n\n${base}\n\n${buttonRules}\n\n/* ===== Look: ${concept.title} ===== */\n${look.trim()}\n`);
      written++;
    }
    const note = `/* ${template} GSM - New layouts - ${concept.title}
   ${concept.summary}
   Colors: root variables only. Square corners. */`;
    writeFileSync(join(dir, "gallery.css"), `${note}\n\n${gallery(GALLERIES[slug], template)}\n`);
    written++;
    copyFileSync(join(source, "HTML Fragments", spec.html[0], "hero.html"), join(dir, "hero.html"));
    copyFileSync(join(source, "HTML Fragments", spec.html[1], "profile.html"), join(dir, "profile.html"));
  }
}
console.log(`Wrote ${written} concept files to ${target}`);
