// Copies the LP folder (gallery style menu injections and their heading/profile partners)
// into the Theme Sets tool, one JSON file per site template.
//
//   node scripts/import-lp.mjs [path to the LP folder, default ../LP]
//
// Run it again after changing anything in that folder.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const source = process.argv[2] ?? join(import.meta.dirname, "..", "..", "LP");
const target = join(import.meta.dirname, "..", "app", "(tools)", "themes", "data");

const read = (...path) => readFileSync(join(source, ...path), "utf8").replace(/^﻿/, "").replace(/\r\n/g, "\n").trim();

const cssFiles = (...path) =>
  readdirSync(join(source, ...path))
    .filter((name) => name.endsWith(".css"))
    .sort();

/** "01-museum-placard.css" is "Museum Placard". */
const title = (file) =>
  file
    .replace(/\.css$/, "")
    .replace(/^\d+-/, "")
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");

// `partner` groups have a matching heading and profile for every gallery style.
const GROUPS = [
  { id: "styles", dir: ["gsm-styles"], partner: true },
  { id: "lowest", dir: ["gsm-tiers", "1-lowest-tier"], partner: true },
  { id: "middle", dir: ["gsm-tiers", "2-middle-tier"], partner: true },
  { id: "premium", dir: ["gsm-tiers", "3-premium-tier"], partner: true },
  { id: "moods", dir: ["gsm-moods"], partner: true },
  { id: "logo", dir: ["gsm-logo"], partner: false },
  { id: "logo-hover", dir: ["gsm-logo", "hover-styles"], partner: false },
];

// Where each template's heading and profile fragments are.
const boxedAndHomepage = (template) => ({
  heading: { html: ["Homepage Opening", "hero.html"], css: ["Homepage Opening", template] },
  profile: { html: ["Boxed Text", "profile.html"], css: ["Boxed Text", template] },
});
const TEMPLATES = {
  masterpiece: { folder: "Masterpiece", original: "masterpiece-gsm", ...boxedAndHomepage("Masterpiece") },
  producer: { folder: "Producer", original: "producer-gsm", ...boxedAndHomepage("Producer") },
  visionary: {
    folder: "Visionary",
    original: "visionary-gsm",
    heading: { html: ["Visionary Opening", "hero.html"], css: ["Visionary Opening"] },
    profile: { html: ["Full Bleed CTA", "profile.html"], css: ["Full Bleed CTA"] },
  },
};

mkdirSync(target, { recursive: true });
for (const [id, template] of Object.entries(TEMPLATES)) {
  const { folder, original, heading, profile } = template;
  const data = {
    original: {
      // The captured page is a fixed pixel width; the previews set their own.
      html: read("Original", folder, `${original}.html`).replace(/width:\d+px;/g, ""),
      css: read("Original", folder, `${original}.css`),
    },
    headingHtml: read("HTML Fragments", ...heading.html),
    profileHtml: read("HTML Fragments", ...profile.html),
    groups: GROUPS.map((group) => ({
      id: group.id,
      designs: cssFiles("CSS Injections", "GSM", folder, ...group.dir).map((file) => ({
        id: file.replace(/\.css$/, ""),
        name: title(file),
        gallery: read("CSS Injections", "GSM", folder, ...group.dir, file),
        // Throws when a gallery style has no partner, so a missing file is noticed here.
        ...(group.partner && {
          heading: read("HTML Fragments", ...heading.css, ...group.dir, file),
          profile: read("HTML Fragments", ...profile.css, ...group.dir, file),
        }),
      })),
    })),
  };
  writeFileSync(join(target, `${id}.json`), JSON.stringify(data) + "\n");
  console.log(id, data.groups.map((g) => `${g.id}: ${g.designs.length}`).join(", "));
}
