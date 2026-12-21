// Small fixes on top of every heading and profile partner in the LP folder: names and headlines that broke into
// one word per line on phones, photo crops that cut off heads, solid fills over the video, and a few single-design faults.
//
//   node scripts/polish-partners.mjs [path to the LP folder, default ../LP]
//
// Safe to run again: it replaces what it wrote before. Run order, since each step rewrites what follows it:
//   make-partners.mjs → resequence-partners.mjs → polish-partners.mjs → import-lp.mjs

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2] ?? join(import.meta.dirname, "..", "..", "LP");

const MARK = "/* ===== Polish ===== */";
const FOLDERS = {
  heading: [["Homepage Opening", "Masterpiece"], ["Homepage Opening", "Producer"], ["Visionary Opening"]],
  profile: [["Boxed Text", "Masterpiece"], ["Boxed Text", "Producer"], ["Full Bleed CTA"]],
};

// One class more than the designs' own selectors, so these win without !important.
const H = ".hero-copy.hero-copy.hero-copy:not(#_)";
const P = ".profile.profile:not(#_)";

const ALL = {
  heading: `
${H} .hero-title { text-wrap: balance; }
@media (max-width: 600px) { ${H} .hero-title { letter-spacing: 0.04em; } }`,
  profile: `
${P} .profile__image { object-position: 50% 15%; }
${P} .profile__title { text-wrap: balance; }
@media (max-width: 600px) { ${P} .profile__title { letter-spacing: 0.03em; } }`,
};

// Solid fills block the video or photo behind: headline blocks become thin outlines, hero panels light tints.
const FILLED_HEADLINES = [
  "02-salon-hang", "03-address-plaque", "02-gallery-staircase", "03-window-pane", "01-curtain-unveil", "03-roofline",
  "03-slanted-reel", "03-yard-sign", "04-corner-flag", "02-billboard-center", "03-rider-band", "04-key-tag", "02-parallax-marquee",
  "02-floating-dock", "03-split-label-tiles", "02-center-block", "01-editorial-stagger", "02-matte-frame", "03-price-tag",
  "03-map-pin", "04-closing-folder",
  "06-ranch-plank", "06-ranch-fence", "07-land-contour", "08-farm-barn", "06-ranch-gate", "08-farm-rows",
];
const outlined = `
${P} .profile__title { background: none; color: var(--typography-dark); border: 1px solid var(--accent-button); box-shadow: none; clip-path: none; text-shadow: none; }`;

const OPEN = ":is(.opening-description, .opening-search__description)";
const O = `${OPEN} ${H}`;
const onVideo = "color: var(--typography-light); text-shadow: 0 1px 12px color-mix(in srgb, var(--primary-dark-bg) 75%, transparent);";
const tint = (name, amount) => `color-mix(in srgb, var(${name}) ${amount}%, transparent)`;
const lightText = `
${O} .hero-pretitle, ${O} .hero-title, ${O} p.hero-subtitle { ${onVideo} }`;
const lightOutline = `
${O} .opening-button--outline { background-color: transparent !important; color: var(--typography-light) !important; border-color: var(--typography-light) !important; }
${O} .opening-button--outline:hover { background-color: var(--typography-light) !important; color: var(--accent-button) !important; }`;
const lightFilled = `
${O} .opening-button--filled { background-color: var(--typography-light) !important; color: var(--accent-button) !important; border-color: var(--typography-light) !important; }
${O} .opening-button--filled:hover { background-color: transparent !important; color: var(--typography-light) !important; }`;
const panel = (rules) => `
${O} { ${rules} box-shadow: none; }`;

// Faults of one design: "part folder/file" to the extra rules; "template" limits it to that folder.
const ONE = [
  {
    // The short rule under the headline stayed left when the text is centered.
    part: "profile",
    file: "05-editorial-luxury.css",
    css: `
@media (max-width: 992px) { ${P} .profile__title::after { margin-inline: auto; } }`,
  },
  {
    // A large hole between the bio and the button: the text is now centered between the two rules.
    part: "profile",
    file: "09-swiss-grid.css",
    css: `
${P} .profile__title { margin-top: auto; }`,
  },
  {
    // An arrow tile floating alone above the heading, which looked like a button and did nothing.
    part: "heading",
    file: "01-bento-feature.css",
    template: "Visionary Opening",
    css: `
${H}::before { display: none; }
${H} { padding-top: 0; }`,
  },
  ...FILLED_HEADLINES.map((name) => ({ part: "profile", file: `${name}.css`, css: outlined })),
  // The room left for the fence and the roof of the old filled shape.
  ...["06-ranch-fence.css", "08-farm-barn.css"].map((file) => ({
    part: "profile",
    file,
    css: `
${P} .profile__title { padding: 24px 20px; }
${P} .profile__title::after { display: none; }`,
  })),
  {
    part: "heading",
    file: "06-functional-portal.css",
    css: panel(`background-color: ${tint("--primary-light", 12)}; border: 1px solid var(--border-light-inactive);`) + lightText + lightOutline + lightFilled,
  },
  { part: "heading", file: "07-dark-architectural.css", css: panel(`background-color: ${tint("--primary-dark", 22)};`) },
  {
    part: "heading",
    file: "08-warm-lifestyle.css",
    // The brokerage keeps its small solid tag.
    css: panel(`background-color: ${tint("--accent-card", 20)}; border: 1px solid var(--border-light-inactive);`) + `
${O} .hero-title, ${O} p.hero-subtitle { ${onVideo} }` + lightOutline,
  },
  {
    part: "heading",
    file: "09-swiss-grid.css",
    css: panel(`background-color: ${tint("--primary-dark", 18)}; border-color: var(--typography-light);`) + `
${O} > p:first-child, ${O} p.hero-subtitle { border-color: var(--typography-light); }
${O} > p:first-child::before { color: var(--typography-light); }` + lightText + lightOutline + lightFilled,
  },
  {
    part: "heading",
    file: "10-corporate-commercial.css",
    css: panel(`background-color: ${tint("--primary-dark", 18)}; border-color: var(--border-light-inactive); border-top-color: var(--accent-tag);`) + lightText + lightOutline + lightFilled,
  },
  {
    // The solid spine that carries the brokerage name.
    part: "heading",
    file: "03-unfolding-triptych.css",
    css: `
${O} > p:first-child { background-color: ${tint("--primary-dark", 22)}; }
${O} > p:first-child .hero-pretitle { ${onVideo} }`,
  },
];

let written = 0;
for (const part of ["heading", "profile"]) {
  for (const folder of FOLDERS[part]) {
    const root = join(source, "HTML Fragments", ...folder);
    for (const entry of readdirSync(root, { recursive: true })) {
      if (!entry.endsWith(".css")) continue;
      const path = join(root, entry);
      const text = readFileSync(path, "utf8");
      const eol = text.includes("\r\n") ? "\r\n" : "\n";
      const base = text.replace(/\r\n/g, "\n").split(MARK)[0].trimEnd();
      const extra = ONE.filter(
        (fix) => fix.part === part && entry.endsWith(fix.file) && (!fix.template || folder[0] === fix.template),
      );
      const css = ALL[part] + extra.map((fix) => fix.css).join("");
      writeFileSync(path, `${base}\n\n${MARK}${css}\n`.replace(/\n/g, eol));
      written++;
    }
  }
}
console.log(`Polished ${written} partner files.`);
