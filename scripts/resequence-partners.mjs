// Changes the reading order of a few heading and profile partners (tagline, name, brokerage, buttons) with CSS
// only, so the pasted HTML stays the same. Writes into the LP folder, at the end of each partner file.
//
//   node scripts/resequence-partners.mjs [path to the LP folder, default ../LP]
//   node scripts/import-lp.mjs     (then, to bring them into the Theme Sets tool)
//
// Safe to run again: it replaces what it wrote before. Run it after make-partners.mjs, which rewrites
// some of these files.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2] ?? join(import.meta.dirname, "..", "..", "LP");

const MARK = "/* ===== Sequence:";
const FOLDERS = {
  heading: [["Homepage Opening", "Masterpiece"], ["Homepage Opening", "Producer"], ["Visionary Opening"]],
  profile: [["Boxed Text", "Masterpiece"], ["Boxed Text", "Producer"], ["Full Bleed CTA"]],
};

const H = ":is(.opening-description, .opening-search__description) .hero-copy.hero-copy:not(#_)";
const P = ".profile:not(#_)";

// The heading's four pieces: brokerage (the first <p>), name, tagline, buttons.
const column = `${H} { display: flex; flex-direction: column; }`;
const brand = `${H} > p:first-child`;
const name = `${H} > .hero-title`;
const tagline = `${H} > p.hero-subtitle`;
const buttons = `${H} > .buttons`;
const italic = "font-style: italic; font-size: 21px; line-height: 1.5; letter-spacing: 0.04em; text-transform: none;";

const SEQUENCES = [
  {
    // Tagline leads in, the brokerage signs off.
    file: ["gsm-styles", "05-editorial-luxury.css"],
    heading: ["Tagline, Name, Buttons, Brokerage", `
${column}
${tagline} { order: 1; margin: 0 0 14px; ${italic} }
${name} { order: 2; margin: 0 0 30px; }
${buttons} { order: 3; margin: 0; }
${brand} { order: 4; margin: 26px 0 0; padding: 0; }
${brand}::before { content: ""; display: block; width: 1px; height: 36px; margin: 0 auto 14px; background-color: var(--typography-light); opacity: 0.6; }`],
    profile: ["Headline, Bio, Signature, Button", `
${P} .profile__content { display: flex; flex-direction: column; }
${P} .profile__title { order: 1; margin-bottom: 24px; }
${P} p.profile__bio { order: 2; margin-bottom: 28px; }
${P} p.profile__pretitle { order: 3; margin: 0 0 28px; }
${P} p.profile__pretitle::before { content: ""; display: inline-block; width: 40px; margin-right: 14px; vertical-align: middle; border-top: 1px solid currentColor; }
${P} p.profile__actions { order: 4; margin: 0; }`],
  },
  {
    // Name first, the house under it between two fine lines.
    file: ["gsm-moods", "05-midnight-gold.css"],
    heading: ["Name, Brokerage, Tagline, Buttons", `
${column}
${name} { order: 1; margin: 0 0 16px; }
${brand} { order: 2; display: flex; align-items: center; justify-content: center; gap: 16px; margin: 0 0 16px; padding: 0; }
${brand}::before, ${brand}::after { content: ""; flex: 0 1 56px; border-top: 1px solid var(--accent-tag); }
${brand} .hero-pretitle { margin: 0; }
${brand} .hero-pretitle::before, ${brand} .hero-pretitle::after { display: none; }
${tagline} { order: 3; margin: 0 0 28px; }
${buttons} { order: 4; margin: 0; }`],
    profile: ["Headline, Name, Bio, Button", `
${P} .profile__content { display: flex; flex-direction: column; }
${P} .profile__title { order: 1; margin-bottom: 14px; }
${P} p.profile__pretitle { order: 2; margin: 0 0 24px; }
${P} p.profile__pretitle::after { content: ""; display: inline-block; width: 56px; margin-left: 14px; vertical-align: middle; border-top: 1px solid var(--accent-tag); }
${P} p.profile__bio { order: 3; margin-bottom: 28px; }
${P} p.profile__actions { order: 4; margin: 0; }`],
  },
  {
    // An invitation: the tagline above the name, the brokerage just over the ribbon.
    file: ["gsm-moods", "08-rose-silk.css"],
    heading: ["Tagline, Name, Buttons, Brokerage", `
${column}
${tagline} { order: 1; margin: 0 0 10px; ${italic} }
${name} { order: 2; margin: 0 0 28px; }
${buttons} { order: 3; margin: 0; }
${brand} { order: 4; margin: 24px 0 0; padding: 0; }
${brand} .hero-pretitle { margin: 0; }`],
  },
  {
    // The buttons sit right under the name; the tagline closes the block.
    file: ["gsm-moods", "12-green-velvet.css"],
    heading: ["Brokerage, Name, Buttons, Tagline", `
${column}
${brand} { order: 1; }
${name} { order: 2; margin: 0 0 28px; }
${buttons} { order: 3; margin: 0; }
${tagline} { order: 4; align-self: center; margin: 28px 0 0; padding: 16px 32px 0; border-top: 1px solid var(--border-light-inactive); ${italic} }`],
  },
];

let written = 0;
for (const sequence of SEQUENCES) {
  for (const part of ["heading", "profile"]) {
    if (!sequence[part]) continue;
    const [label, css] = sequence[part];
    for (const folder of FOLDERS[part]) {
      const path = join(source, "HTML Fragments", ...folder, ...sequence.file);
      if (!existsSync(path)) throw new Error(`Missing partner file: ${path}`);
      const text = readFileSync(path, "utf8");
      const eol = text.includes("\r\n") ? "\r\n" : "\n";
      const base = text.replace(/\r\n/g, "\n").split(MARK)[0].trimEnd();
      writeFileSync(path, `${base}\n\n${MARK} ${label} ===== */${css}\n`.replace(/\n/g, eol));
      written++;
    }
  }
}
console.log(`Resequenced ${written} partner files.`);
