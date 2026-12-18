// Writes the heading and profile partners of the six gallery styles that had none (05 Editorial Luxury to
// 10 Corporate Commercial), for every site template, into the LP folder next to the partners that exist.
//
//   node scripts/make-partners.mjs [path to the LP folder, default ../LP]
//   node scripts/import-lp.mjs     (then, to bring them into the Theme Sets tool)
//
// Each file is the template's own first partner (site fixes, base, buttons) with its "Partner look" replaced by
// the look of the style, so a new file reads like the hand-written ones. Run it again to rewrite them.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2] ?? join(import.meta.dirname, "..", "..", "LP");
const read = (...p) => readFileSync(join(source, ...p), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();
const title = (file) => file.replace(/\.css$/, "").replace(/^\d+-/, "").split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

// Where each template's partners are (same as import-lp.mjs).
const TEMPLATES = {
  masterpiece: { folder: "Masterpiece", heading: ["Homepage Opening", "Masterpiece"], profile: ["Boxed Text", "Masterpiece"], headingName: "Homepage Opening", profileName: "Boxed Text" },
  producer: { folder: "Producer", heading: ["Homepage Opening", "Producer"], profile: ["Boxed Text", "Producer"], headingName: "Homepage Opening", profileName: "Boxed Text" },
  visionary: { folder: "Visionary", heading: ["Visionary Opening"], profile: ["Full Bleed CTA"], headingName: "Visionary Opening", profileName: "Full Bleed CTA" },
};

// ---------- the looks ----------
// H is the heading's block, P the profile's. Both are written to win over the base in every template.
const H = ".hero-copy.hero-copy:not(#_)";
const OPEN = ":is(.opening-description, .opening-search__description)";
const P = ".profile:not(#_)";

const headingOnLight = `
/* Buttons on a light panel */
${OPEN} ${H} .opening-button--outline { background-color: transparent !important; color: var(--typography-dark) !important; border-color: var(--typography-dark) !important; }
${OPEN} ${H} .opening-button--outline:hover { background-color: var(--typography-dark) !important; color: var(--typography-light) !important; border-color: var(--typography-dark) !important; }
${OPEN} ${H} .opening-button--filled { background-color: var(--typography-dark) !important; color: var(--typography-light) !important; border-color: var(--typography-dark) !important; }
${OPEN} ${H} .opening-button--filled:hover { background-color: transparent !important; color: var(--typography-dark) !important; border-color: var(--typography-dark) !important; }`;

const LOOKS = {
  "editorial-luxury": {
    heading: `
${OPEN} ${H} { position: relative; isolation: isolate; max-width: 760px; padding: 0 20px; }
${OPEN} ${H}::before { content: ""; position: absolute; inset: -56px -80px; z-index: -1; background: radial-gradient(closest-side, color-mix(in srgb, var(--primary-dark) 58%, transparent), transparent); }
${OPEN} ${H} .hero-pretitle { letter-spacing: 0.32em; font-size: 12px; opacity: 0.85; }
${OPEN} ${H} .hero-title { font-weight: 400; letter-spacing: 0.16em; line-height: 1.15; }
${OPEN} ${H} .hero-title::after { content: ""; display: block; width: 96px; height: 1px; margin: 22px auto 0; background-color: var(--typography-light); }
${OPEN} ${H} .hero-subtitle { letter-spacing: 0.12em; }
${OPEN} ${H} .hero-pretitle, ${OPEN} ${H} .hero-title, ${OPEN} ${H} .hero-subtitle { text-shadow: 0 1px 12px color-mix(in srgb, var(--primary-dark-bg) 70%, transparent); }`,
    profile: `
${P} { background: var(--primary-dark-bg); color: var(--typography-light); }
${P} .profile__inner { gap: 64px; }
${P} .profile__image { aspect-ratio: 3/4; }
${P} .profile__media::before { content: ""; position: absolute; inset: 0; z-index: 2; background-image: linear-gradient(to top, color-mix(in srgb, var(--primary-dark) 72%, transparent) 0%, transparent 58%); }
${P} p.profile__pretitle { color: var(--typography-light); letter-spacing: 0.32em; opacity: 0.75; }
${P} .profile__title { color: var(--typography-light); font-weight: 400; letter-spacing: 0.16em; }
${P} .profile__title::after { content: ""; display: block; width: 96px; height: 1px; margin-top: 20px; background-color: var(--typography-light); }
${P} p.profile__bio { color: var(--typography-light); }
${P} .profile__btn { border-color: var(--typography-light) !important; color: var(--typography-light) !important; }
${P} .profile__btn:hover { background: var(--typography-light) !important; color: var(--primary-dark-bg) !important; }`,
  },

  "functional-portal": {
    heading: `
${OPEN} ${H} { position: relative; max-width: 760px; padding: 48px 40px; border-radius: 14px; background-color: color-mix(in srgb, var(--primary-light) 84%, transparent); box-shadow: 0 18px 32px -10px color-mix(in srgb, var(--primary-dark) 55%, transparent); }
${OPEN} ${H} .hero-pretitle { color: var(--accent-button); text-shadow: none; }
${OPEN} ${H} .hero-title { color: var(--typography-dark); letter-spacing: 0.03em; text-shadow: none; }
${OPEN} ${H} .hero-subtitle { color: var(--typography-dark); text-shadow: none; }
${headingOnLight}`,
    profile: `
${P} { background: color-mix(in srgb, var(--primary-dark) 7%, var(--primary-light)); padding-block: 48px; }
${P} .profile__inner { gap: 56px; padding: 36px; border-radius: 14px; background-color: var(--primary-light); box-shadow: 0 18px 32px -10px color-mix(in srgb, var(--primary-dark) 45%, transparent); }
${P} .profile__image { border-radius: 14px; }
${P} .profile__title { letter-spacing: 0.03em; }
@media (max-width: 768px) { ${P} .profile__inner { padding: 22px; } }`,
  },

  "dark-architectural": {
    heading: `
${OPEN} ${H} { position: relative; max-width: 820px; padding: 56px 44px; border: 1px solid var(--border-light-inactive); background-color: color-mix(in srgb, var(--primary-dark) 62%, transparent); }
${OPEN} ${H} .hero-pretitle { color: var(--accent-tag); letter-spacing: 0.3em; }
${OPEN} ${H} .hero-title { font-weight: 400; letter-spacing: 0.2em; }
${OPEN} ${H} .hero-title::after { content: ""; display: block; width: 100%; max-width: 220px; margin: 22px auto 0; border-top: 1px solid var(--accent-tag); }
${OPEN} ${H} .opening-button--filled { background-color: var(--accent-tag) !important; border-color: var(--accent-tag) !important; color: var(--typography-tag) !important; }
${OPEN} ${H} .opening-button--filled:hover { background-color: transparent !important; color: var(--accent-tag) !important; }
${OPEN} ${H} .opening-button--outline:hover { background-color: var(--typography-light) !important; color: var(--primary-dark-bg) !important; }`,
    profile: `
${P} { background: var(--primary-dark-bg); color: var(--typography-light); }
${P} .profile__inner { gap: 56px; padding: 48px; border: 1px solid var(--border-light-inactive); }
${P} p.profile__pretitle { color: var(--accent-tag); letter-spacing: 0.3em; }
${P} .profile__title { color: var(--typography-light); font-weight: 400; letter-spacing: 0.2em; }
${P} .profile__title::after { content: ""; display: block; max-width: 220px; margin-top: 22px; border-top: 1px solid var(--accent-tag); }
${P} p.profile__bio { color: var(--typography-light); }
${P} .profile__btn { border-color: var(--accent-tag) !important; color: var(--accent-tag) !important; }
${P} .profile__btn:hover { background: var(--accent-tag) !important; color: var(--typography-tag) !important; }
@media (max-width: 768px) { ${P} .profile__inner { padding: 28px 20px; } }`,
  },

  "warm-lifestyle": {
    heading: `
${OPEN} ${H} { position: relative; max-width: 780px; padding: 48px 40px; border-radius: 24px; background-color: color-mix(in srgb, var(--accent-card) 88%, transparent); box-shadow: 0 22px 34px -16px color-mix(in srgb, var(--primary-dark) 50%, transparent); }
${OPEN} ${H} .hero-pretitle { display: inline-block; padding: 8px 18px; border-radius: 999px; background-color: var(--accent-tag); color: var(--typography-tag); font-size: 12px; letter-spacing: 0.12em; text-shadow: none; text-transform: none; }
${OPEN} ${H} .hero-title { color: var(--typography-card); text-shadow: none; }
${OPEN} ${H} .hero-subtitle { color: var(--typography-card); text-shadow: none; }
${OPEN} ${H} .opening-button--outline { background-color: transparent !important; color: var(--typography-card) !important; border-color: var(--typography-card) !important; }
${OPEN} ${H} .opening-button--outline:hover { background-color: var(--typography-card) !important; color: var(--accent-card) !important; }
${OPEN} ${H} .opening-button--filled { background-color: var(--accent-tag) !important; border-color: var(--accent-tag) !important; color: var(--typography-tag) !important; }
${OPEN} ${H} .opening-button--filled:hover { background-color: var(--primary-dark) !important; border-color: var(--primary-dark) !important; color: var(--typography-light) !important; }`,
    profile: `
${P} .profile__inner { gap: 48px; padding: 14px; border-radius: 24px; background-color: var(--accent-card); box-shadow: 0 22px 34px -16px color-mix(in srgb, var(--primary-dark) 50%, transparent); }
${P} .profile__image { border-radius: 16px; }
${P} .profile__content { padding: 14px 24px 14px 0; }
${P} p.profile__pretitle { display: inline-block; padding: 8px 18px; border-radius: 999px; background-color: var(--accent-tag); color: var(--typography-tag); font-size: 12px; letter-spacing: 0.12em; text-transform: none; }
${P} .profile__title { color: var(--typography-card); }
${P} p.profile__bio { color: var(--typography-card); }
${P} .profile__btn { background: var(--accent-tag) !important; border-color: var(--accent-tag) !important; color: var(--typography-tag) !important; }
${P} .profile__btn:hover { background: var(--primary-dark) !important; border-color: var(--primary-dark) !important; color: var(--typography-light) !important; }
@media (max-width: 992px) { ${P} .profile__content { padding: 4px 18px 22px; } }`,
  },

  "swiss-grid": {
    heading: `
${OPEN} ${H} { max-width: 960px; padding: 0; border: 1px solid var(--border-dark-active); background-color: color-mix(in srgb, var(--primary-light) 92%, transparent); text-align: left; }
${OPEN} ${H} > p:first-child { margin: 0; padding: 14px 24px; border-bottom: 1px solid var(--border-dark-active); }
${OPEN} ${H} > p:first-child::before { content: "01"; margin-right: 16px; color: var(--typography-dark); font-size: 11px; letter-spacing: 0.2em; }
${OPEN} ${H} .hero-pretitle { display: inline; margin: 0; color: var(--typography-dark); letter-spacing: 0.2em; text-shadow: none; }
${OPEN} ${H} .hero-title { margin: 0; padding: 36px 24px 8px; color: var(--typography-dark); letter-spacing: 0.12em; text-shadow: none; }
${OPEN} ${H} p.hero-subtitle { margin: 0; padding: 0 24px 28px; border-bottom: 1px solid var(--border-dark-active); color: var(--typography-dark); text-shadow: none; }
${OPEN} ${H} .buttons { justify-content: flex-start !important; padding: 20px 24px; }
${headingOnLight}
@media (max-width: 768px) { ${OPEN} ${H} .buttons { justify-content: center !important; } }`,
    profile: `
${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: stretch; gap: 0; border: 1px solid var(--border-dark-active); }
${P} .profile__media { border-right: 1px solid var(--border-dark-active); }
${P} .profile__image { height: 100%; aspect-ratio: 1/1.1; }
${P} .profile__content { display: flex; flex-direction: column; text-align: left; }
${P} p.profile__pretitle { margin: 0; padding: 14px 28px; border-bottom: 1px solid var(--border-dark-active); color: var(--typography-dark); letter-spacing: 0.2em; }
${P} .profile__title { margin: 0; padding: 32px 28px 8px; letter-spacing: 0.12em; }
${P} p.profile__bio { margin: 0; padding: 0 28px 28px; }
${P} p.profile__actions { margin-top: auto; padding: 20px 28px; border-top: 1px solid var(--border-dark-active); }
@media (max-width: 992px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr); }
  ${P} .profile__media { max-width: none; border-right: 0; border-bottom: 1px solid var(--border-dark-active); }
}`,
  },

  "corporate-commercial": {
    heading: `
${OPEN} ${H} { max-width: 820px; padding: 44px 40px 40px; border: 1px solid var(--border-dark-inactive); border-top: 4px solid var(--accent-tag); border-radius: 4px; background-color: color-mix(in srgb, var(--primary-light) 92%, transparent); }
${OPEN} ${H} .hero-pretitle { color: var(--accent-button); letter-spacing: 0.2em; text-shadow: none; }
${OPEN} ${H} .hero-title { color: var(--typography-dark); letter-spacing: 0.04em; text-shadow: none; }
${OPEN} ${H} .hero-subtitle { color: var(--typography-dark); text-shadow: none; }
${headingOnLight}`,
    profile: `
${P} .profile__inner { gap: 48px; padding: 40px; border: 1px solid var(--border-dark-inactive); border-top: 4px solid var(--accent-tag); border-radius: 4px; }
${P} .profile__image { border-radius: 4px; }
${P} .profile__title { letter-spacing: 0.04em; }
@media (max-width: 768px) { ${P} .profile__inner { padding: 24px; } }`,
  },
};

// ---------- writing them ----------

const partnerDir = (spec) => ["HTML Fragments", ...spec, "gsm-styles"];
let written = 0;
for (const [id, t] of Object.entries(TEMPLATES)) {
  const galleryFiles = readdirSync(join(source, "CSS Injections", "GSM", t.folder, "gsm-styles")).filter((f) => f.endsWith(".css")).sort();
  const first = galleryFiles[0];
  for (const part of ["heading", "profile"]) {
    const dir = partnerDir(t[part]);
    const skeleton = read(...dir, first);
    const lookAt = skeleton.indexOf("/* ===== Partner look");
    const buttonsAt = skeleton.indexOf(part === "heading" ? "/* ===== Buttons" : "/* ===== Button:");
    if (lookAt < 0 || buttonsAt < lookAt) throw new Error(`${id} ${part}: the first partner doesn't have the usual sections.`);
    const header = skeleton.slice(0, skeleton.indexOf("*/") + 2);
    const base = skeleton.slice(header.length, lookAt).trim();
    const buttons = skeleton.slice(buttonsAt);
    for (const file of galleryFiles) {
      const slug = file.replace(/\.css$/, "").replace(/^\d+-/, "");
      const look = LOOKS[slug];
      if (!look || file === first) continue;
      if (existsSync(join(source, ...dir, file)) && !read(...dir, file).includes("Partner look")) continue; // a hand-written one
      const name = title(file);
      const head = header.replaceAll(title(first), name).replaceAll(first, file);
      const css = `${head}\n\n${base}\n\n/* ===== Partner look: ${name} ===== */\n${look[part]}\n\n${buttons}\n`;
      writeFileSync(join(source, ...dir, file), css);
      written++;
    }
  }
}
console.log(`Wrote ${written} partner files.`);
