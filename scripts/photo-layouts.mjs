// "Photobook & more": theme sets that each arrange the photos in their own way (an album, prints on a table,
// a street of houses...) instead of decorating the same three tiles. Written out by make-concepts.mjs.
//
// Each has a gallery menu, a heading and a profile. The gallery takes any number of items: the arrangement
// repeats every three. Each part moves a little on hover, and items settle in as they scroll into view. Colors are root variables only, corners are square, and headings have no solid fills.

import { H, P, brand, buttons, headingStart, leftButtons, name, place as placeBase, profileStart, serif, tagline } from "./concept-selectors.mjs";

export const mix = (color, percent) => `color-mix(in srgb, var(--${color}) ${percent}%, transparent)`;
// Visionary keeps its heading in a narrower box; these use the whole video.
export const place = (template, where) =>
  placeBase(template, where) + (template === "Visionary" ? "\n.opening-search__description:has(.hero-copy) { max-width: 100%; padding-inline: 0; }" : "");
export const plain = "text-transform: none !important;";
export const wide = "@media (min-width: 768px)";
export const narrow = "@media (max-width: 767px)";

/** Triangles that hold a photo in place, one in each corner. */
const photoCorners = (color, size) =>
  `background: ${[
    ["135deg", "left top"],
    ["225deg", "right top"],
    ["45deg", "left bottom"],
    ["315deg", "right bottom"],
  ]
    .map(([angle, at]) => `linear-gradient(${angle}, ${color} 50%, transparent 50.5%) ${at} / ${size} ${size} no-repeat`)
    .join(", ")};`;

/** A row of film sprocket holes. */
const holes = (color, hole, gap) => `background: repeating-linear-gradient(90deg, transparent 0 ${gap / 2}px, ${color} ${gap / 2}px ${gap / 2 + hole}px, transparent ${gap / 2 + hole}px ${gap + hole}px);`;
const holesDown = (color, hole, gap) => holes(color, hole, gap).replace("90deg", "180deg");

/** Airmail stripes around a card. */
const airmail = (a, b, clear) => `border-image: repeating-linear-gradient(-45deg, ${a} 0 14px, ${clear} 14px 28px, ${b} 28px 42px, ${clear} 42px 56px) 10;`;

export const paperShadow = `0 1px 2px ${mix("primary-dark", 25)}, 0 14px 30px -10px ${mix("primary-dark", 45)}`;

// House outlines, chimneys included.
const HOUSES = {
  gable: "polygon(0 30%, 50% 0, 70% 12%, 70% 3%, 82% 3%, 82% 19.2%, 100% 30%, 100% 100%, 0 100%)",
  townhouse: "polygon(0 14%, 14% 14%, 14% 9%, 28% 9%, 28% 4.5%, 40% 4.5%, 40% 0, 60% 0, 60% 4.5%, 72% 4.5%, 72% 9%, 86% 9%, 86% 14%, 100% 14%, 100% 100%, 0 100%)",
  lean: "polygon(0 26%, 100% 0, 100% 100%, 0 100%)",
};
const skyline = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 120' preserveAspectRatio='none'%3E%3Cpath d='M0 118H90V62L170 20L200 36V14H222V48L250 62V118H310V34H430V118H480V70L610 8L740 70V118H790V44H815V26H845V44H910V118H960V74L1110 30V118H1200' fill='none' stroke='%23000' stroke-width='1.6' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E")`;

export const PHOTO_LAYOUTS = {
  photobook: {
    title: "Photobook",
    about: "The video is a photo held in an album by its corners, with the name written under it. The profile is an open spread.",
    summary: "An open photo album: two pages, a centre fold, photos held by corners, italic captions. Warm and personal. Suits family homes and agents who sell on stories.",
    enter: "opacity: 0; translate: 0 14px;",
    gallery: ({ root, grid, cell, card, photo, title, zoom }) => `
${zoom()}
${root} { background: var(--primary-light-bg); }
${grid} { gap: 30px; max-width: 1160px; padding: 26px; background: var(--primary-light); box-shadow: ${paperShadow}; }
${card()} { display: flex; flex-direction: column; height: 100%; }
${photo()} { flex: 1 1 0; min-height: 0; }
${card()}::before { content: ""; display: block; position: absolute; z-index: 2; inset: -6px -6px 46px; pointer-events: none; ${photoCorners("var(--primary-dark)", "30px")} }
${title()} { flex: none; height: 52px; padding-top: 14px; font-size: 21px; font-style: italic; ${plain} letter-spacing: 0; text-align: center; }
${narrow} { ${photo()} { flex: none; aspect-ratio: 4/3; } }
${wide} {
  ${grid} { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 290px; gap: 34px 108px; padding: 54px; background: linear-gradient(90deg, transparent 43%, ${mix("primary-dark", 9)} 48%, ${mix("primary-dark", 34)} 50%, ${mix("primary-dark", 9)} 52%, transparent 57%), var(--primary-light); box-shadow: 0 0 0 1px ${mix("primary-dark", 14)}, 5px 5px 0 var(--primary-light), 5px 5px 0 1px ${mix("primary-dark", 14)}, 10px 10px 0 var(--primary-light), 10px 10px 0 1px ${mix("primary-dark", 14)}, 10px 34px 50px -18px ${mix("primary-dark", 55)}; }
  ${cell(":nth-child(3n+1)")} { grid-column: 1; grid-row: span 2; }
  ${cell(":nth-child(3n+2)")}, ${cell(":nth-child(3n)")} { grid-column: 2; }
  ${cell(":nth-child(3n+2):last-child")} { grid-row: span 2; }
  ${cell(":nth-child(3n+1):last-child")} { grid-column: 1 / -1; }
}`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; min-height: 470px; padding: 40px 60px 44px; text-align: center; }
${H}::before { content: ""; position: absolute; inset: 0; pointer-events: none; ${photoCorners(mix("primary-light", 82), "46px")} }
${H}::after { content: ""; position: absolute; inset: 12px; pointer-events: none; border: 1px solid var(--border-light-inactive); }
${brand} { order: 1; }
${name} { order: 2; margin: 12px 0 10px; ${serif} font-size: 60px; font-style: italic; font-weight: 400; line-height: 1.08; letter-spacing: 0; ${plain} }
${tagline} { order: 3; margin-bottom: 26px; font-size: 20px; }
${buttons} { order: 4; position: relative; z-index: 1; }
@media (max-width: 768px) {
  ${H} { min-height: 430px; width: calc(100% - 32px); padding: 30px 24px 34px; }
  ${name} { font-size: 40px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} { padding: 56px 24px 72px; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 0; align-items: stretch; max-width: 1080px; background: linear-gradient(90deg, transparent 43%, ${mix("primary-dark", 9)} 48%, ${mix("primary-dark", 34)} 50%, ${mix("primary-dark", 9)} 52%, transparent 57%), var(--primary-light); box-shadow: 0 0 0 1px ${mix("primary-dark", 14)}, 5px 5px 0 var(--primary-light), 5px 5px 0 1px ${mix("primary-dark", 14)}, 10px 10px 0 var(--primary-light), 10px 10px 0 1px ${mix("primary-dark", 14)}, 10px 34px 50px -18px ${mix("primary-dark", 55)}; }
${P} .profile__media { max-width: none; align-self: center; margin: 54px 64px 54px 54px; }
${P} .profile__media::before { content: ""; position: absolute; z-index: 2; inset: -7px; pointer-events: none; ${photoCorners("var(--primary-dark)", "38px")} }
${P} .profile__content { display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 54px 54px 54px 64px; text-align: center; }
${P} .profile__title { margin: 18px 0; ${serif} font-size: 40px; font-style: italic; font-weight: 400; ${plain} }
${P} p.profile__actions { margin-top: 28px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 992px) {
  ${P} .profile__inner { max-width: 560px; background: var(--primary-light); }
  ${P} .profile__media { width: auto; margin: 32px 32px 0; }
  ${P} .profile__content { padding: 32px; }
  ${P} .profile__title { font-size: 32px; }
}`,
  },

  snapshots: {
    title: "Snapshots",
    about: "A see-through instant print tilted over the video. The profile is a taped print with another one under it.",
    summary: "Instant prints scattered and taped to a table, overlapping at angles; they straighten on hover. Playful and friendly. Suits lifestyle, neighborhood and first-home brands.",
    enter: "opacity: 0; translate: 0 -26px; rotate: -3deg;",
    gallery: ({ root, grid, card, photo, title, hover }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 44px; max-width: 1180px; padding: 30px 24px 56px; }
${card()} { padding: 16px 16px 0; background: var(--primary-light); box-shadow: ${paperShadow}; }
${photo()} { aspect-ratio: 1/1; }
${card()}::before { content: ""; display: block; position: absolute; z-index: 2; left: 50%; top: -16px; width: 116px; height: 34px; margin-left: -58px; background: ${mix("accent-tag", 62)}; transform: rotate(-4deg); pointer-events: none; }
${title()} { display: flex; align-items: center; justify-content: center; min-height: 82px; padding: 8px 4px; font-size: 22px; font-style: italic; ${plain} letter-spacing: 0; text-align: center; }
${card(":nth-child(3n+1)")} { transform: rotate(-2deg); }
${card(":nth-child(3n+2)")} { transform: rotate(1.5deg); }
${card(":nth-child(3n)")} { transform: rotate(-1deg); }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 40px 0; }
  ${card()} { margin-inline: -8px; }
  ${card(":nth-child(3n+1)")} { transform: rotate(-6deg); }
  ${card(":nth-child(3n+2)")} { z-index: 2; transform: translateY(38px) rotate(2.5deg); }
  ${card(":nth-child(3n)")} { transform: translateY(-6px) rotate(6deg); }
  ${card(":nth-child(3n+2)")}::before { transform: rotate(7deg); }
}
${hover()} { z-index: 3; transform: rotate(0deg) scale(1.03); }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; width: 600px; max-width: calc(100% - 60px); margin-left: max(30px, calc(50% - 535px)); padding: 150px 34px 30px; border: 16px solid ${mix("primary-light", 26)}; border-bottom-width: 92px; text-align: left; transform: rotate(-2.5deg); }
${H}::before { content: ""; position: absolute; left: 50%; top: -34px; width: 150px; height: 38px; margin-left: -75px; background: ${mix("accent-tag", 45)}; transform: rotate(-3deg); }
${name} { margin: 12px 0 26px; ${serif} font-size: 62px; font-style: italic; font-weight: 400; line-height: 1.04; letter-spacing: 0; ${plain} }
${tagline} { position: absolute; left: 20px; right: 20px; bottom: -76px; height: 60px; display: flex; align-items: center; justify-content: center; font-size: 21px; line-height: 1.25; text-align: center; opacity: 1; }${leftButtons}
@media (max-width: 768px) {
  ${H} { width: calc(100% - 48px); max-width: none; margin-inline: auto; padding: 90px 18px 24px; border-width: 12px 12px 84px; text-align: center; }
  ${name} { font-size: 38px; }
  ${tagline} { left: 6px; right: 6px; font-size: 18px; }
}`,
    profile: `
${profileStart}
${P} { padding: 84px 30px 90px; background: var(--primary-light-bg); overflow-x: clip; }
${P} .profile__inner { gap: 96px; max-width: 1040px; }
${P} .profile__media { order: 2; padding: 20px 20px 92px; background: var(--primary-light); box-shadow: ${paperShadow}; transform: rotate(4deg); }
${P} .profile__media::before { content: ""; position: absolute; z-index: -1; inset: 0; background: var(--primary-light); box-shadow: ${paperShadow}; transform: rotate(-9deg); }
${P} .profile__media::after { content: ""; position: absolute; z-index: 2; left: 50%; top: -20px; width: 150px; height: 40px; margin-left: -75px; background: ${mix("accent-tag", 62)}; transform: rotate(-5deg); }
${P} .profile__image { aspect-ratio: 1/1; }
${P} .profile__content { order: 1; }
${P} .profile__title { margin: 16px 0 22px; ${serif} font-size: 50px; font-style: italic; font-weight: 400; line-height: 1.1; ${plain} }
${P} p.profile__actions { margin-top: 32px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); } }
@media (max-width: 992px) {
  ${P} .profile__inner { gap: 60px; }
  ${P} .profile__media { order: 0; width: calc(100% - 40px); max-width: 380px; }
  ${P} .profile__content { text-align: center; }
  ${P} .profile__title { font-size: 34px; }
  ${P} p.profile__bio { margin-inline: auto; }
}`,
  },

  "film-strip": {
    title: "Film Strip",
    about: "Sprocket holes run above and below the video like a strip of film, with the brokerage and tagline on the edge.",
    summary: "One continuous strip of film running edge to edge at a slight angle, with sprocket holes and frame numbers. Cinematic. Suits agents who lead with video.",
    enter: "opacity: 0; translate: 50px 0;",
    gallery: ({ root, grid, cell, card, photo, title, wrap, zoom }) => `
${zoom()}
${root} { padding-left: 0; padding-right: 0; overflow: clip; background: var(--primary-light); }
${wrap ? `${wrap} { max-width: none; padding-left: 0; padding-right: 0; }` : ""}
${grid} { position: relative; gap: 12px; max-width: none; padding: 58px 34px; background: var(--primary-dark-bg); counter-reset: frame; }
${grid}::before, ${grid}::after { content: ""; display: block; position: absolute; left: 0; right: 0; top: 18px; height: 22px; width: auto; ${holes("var(--primary-light)", 16, 22)} }
${grid}::after { top: auto; bottom: 18px; }
${cell()} { counter-increment: frame; }
${photo()} { aspect-ratio: 3/2; }
${title()} { padding: 14px 64px 0 4px; font-size: clamp(17px, 1.6vw, 23px); letter-spacing: 0.08em; text-align: left; color: var(--typography-light); }
${card()}::after { content: counter(frame) "A"; display: block; position: absolute; right: 6px; bottom: 2px; width: auto; padding: 0; color: var(--accent-tag); font: 700 15px/1.6 var(--global-secondary-font-family, sans-serif); letter-spacing: 0.1em; }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); width: calc(100% + 40px); margin: 34px -20px; transform: rotate(-2deg); } }`,
    motion: ({ grid }) => `
${grid}::before, ${grid}::after { transition: background-position 1.2s ease; }
${grid}:hover::before, ${grid}:hover::after { background-position: 38px 0; }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: grid; grid-template-columns: 1fr 1fr; align-content: space-between; min-height: 440px; max-width: none; padding: 52px 40px; text-align: center; }
${H}::before, ${H}::after { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 22px; ${holes(mix("primary-light", 55), 16, 26)} }
${H}::after { top: auto; bottom: 0; }
${brand} { grid-column: 1; grid-row: 1; text-align: left; }
${tagline} { grid-column: 2; grid-row: 1; font-size: 17px; text-align: right; }
${name} { grid-column: 1 / -1; grid-row: 2; padding: 40px 0; font-size: 84px; font-weight: 300; line-height: 1.05; letter-spacing: 0.14em; }
${buttons} { grid-column: 1 / -1; grid-row: 3; }
@media (max-width: 768px) {
  ${H} { min-height: 420px; padding: 46px 20px; }
  ${brand}, ${tagline} { grid-column: 1 / -1; text-align: center; }
  ${tagline} { grid-row: 3; margin-bottom: 22px; }
  ${name} { padding: 24px 0 16px; font-size: 40px; letter-spacing: 0.08em; }
  ${buttons} { grid-row: 4; }
}`,
    profile: `
${profileStart}
${P} .profile__inner { gap: 56px; max-width: 1180px; align-items: stretch; }
${P} .profile__media { max-width: none; padding: 22px 54px; background: var(--primary-dark-bg); }
${P} .profile__media::before, ${P} .profile__media::after { content: ""; position: absolute; top: 0; bottom: 0; left: 16px; width: 22px; ${holesDown("var(--primary-light)", 16, 22)} }
${P} .profile__media::after { left: auto; right: 16px; }
${P} .profile__image { height: 100%; min-height: 460px; aspect-ratio: auto; }
${P} .profile__content { text-align: center; }
${P} .profile__title { margin: 16px 0; font-size: 36px; font-weight: 300; letter-spacing: 0.08em; }
@media (min-width: 993px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) 420px minmax(0, 1fr); }
  ${P} .profile__content { display: contents; }
  ${P} .profile__media { grid-column: 2; grid-row: 1 / span 4; }
  ${P} p.profile__pretitle { grid-column: 1; grid-row: 2; padding-top: 80px; text-align: right; }
  ${P} .profile__title { grid-column: 1; grid-row: 3; align-self: start; text-align: right; }
  ${P} p.profile__bio { grid-column: 3; grid-row: 2 / span 2; align-self: end; text-align: left; }
  ${P} p.profile__actions { grid-column: 3; grid-row: 4; align-self: start; padding: 26px 0 80px; text-align: left; }
  ${P} .profile__inner { grid-template-rows: 1fr auto auto 1fr; row-gap: 0; }
}
@media (max-width: 992px) {
  ${P} .profile__content { padding-bottom: 48px; }
  ${P} .profile__media { width: 100%; max-width: 440px; }
  ${P} .profile__title { font-size: 30px; }
  ${P} p.profile__bio { margin: 0 auto 28px; }
}`,
  },

  "gallery-wall": {
    title: "Gallery Wall",
    about: "A small outlined museum label at the bottom right; the rest of the video is the artwork.",
    summary: "Framed and matted photos hung at different sizes and heights on a wall, each with a small label. Refined, art-led. Suits luxury listings and design-minded sellers.",
    enter: "opacity: 0; translate: 0 -14px;",
    gallery: ({ root, grid, cell, card, photo, title }) => `
${root} { background: var(--primary-light-bg); }
${grid} { gap: 72px; max-width: 1180px; padding: 40px 0 16px; }
${card()} { display: flex; flex-direction: column; align-items: flex-start; }
${photo()} { padding: 22px; border: 10px solid var(--primary-dark); background: var(--primary-light); box-shadow: 0 18px 26px -10px ${mix("primary-dark", 50)}; aspect-ratio: 4/3; }
${card()}::before { content: ""; display: block; position: absolute; left: 25%; right: 25%; top: -42px; width: auto; height: 42px; pointer-events: none; background: linear-gradient(to bottom right, transparent calc(50% - 0.8px), var(--border-dark-active) 50%, transparent calc(50% + 0.8px)) left / 50% 100% no-repeat, linear-gradient(to top right, transparent calc(50% - 0.8px), var(--border-dark-active) 50%, transparent calc(50% + 0.8px)) right / 50% 100% no-repeat; }
${card()}::after { content: ""; display: block; position: absolute; left: 50%; top: -47px; width: 10px; height: 10px; margin-left: -5px; padding: 0; background: radial-gradient(circle, var(--primary-dark) 4px, transparent 4.8px); }
${title()} { width: fit-content; max-width: 100%; margin-top: 26px; padding: 9px 16px; background: var(--primary-light); border: 1px solid var(--border-dark-inactive); font-size: 15px; line-height: 1.4; letter-spacing: 0.06em; text-align: left; }
${wide} {
  ${grid} { grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 76px 36px; align-items: start; }
  ${cell(":nth-child(3n+1)")} { grid-column: span 6; margin-top: 34px; }
  ${cell(":nth-child(3n+2)")} { grid-column: span 3; }
  ${cell(":nth-child(3n)")} { grid-column: span 3; margin-top: 118px; }
  ${photo(":nth-child(3n+2)")} { aspect-ratio: 3/4; padding: 16px; }
  ${photo(":nth-child(3n)")} { aspect-ratio: 1/1; padding: 16px; }
  ${title(":nth-child(3n+1)")} { align-self: flex-end; }
}`,
    motion: ({ card, hover }) => `
${card()} { transform-origin: 50% -42px; }
${hover()} { animation: gsm-hang 1.6s ease-in-out; }
@keyframes gsm-hang { 25% { transform: rotate(0.9deg); } 55% { transform: rotate(-0.6deg); } 80% { transform: rotate(0.25deg); } }`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { width: 400px; max-width: calc(100% - 60px); margin: 0 max(30px, calc(50% - 535px)) 10px auto; padding: 28px 30px 30px; border: 1px solid var(--border-light-active); background: ${mix("primary-dark-bg", 22)}; text-align: left; }
${name} { font-size: 32px; font-weight: 400; line-height: 1.2; letter-spacing: 0.02em; }
${brand} { margin-bottom: 14px; }
${brand} .hero-pretitle { font-size: 11px; letter-spacing: 0.2em; }
${tagline} { margin: 8px 0 24px; padding-bottom: 20px; border-bottom: 1px solid var(--border-light-inactive); font-size: 17px; }${leftButtons}
@media (min-width: 769px) { ${buttons}.buttons { flex-direction: column !important; align-items: stretch !important; } }
@media (max-width: 768px) { ${H} { width: auto; max-width: none; margin: 0 20px 10px; padding: 24px 20px; text-align: center; } ${name} { font-size: 28px; } }`,
    profile: `
${profileStart}
${P} { padding: 96px 30px 72px; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 40px; max-width: 1040px; align-items: end; }
${P} .profile__media { max-width: none; }
${P} .profile__media::before { content: ""; position: absolute; left: 30%; right: 30%; top: -56px; height: 56px; background: linear-gradient(to bottom right, transparent calc(50% - 0.8px), var(--border-dark-active) 50%, transparent calc(50% + 0.8px)) left / 50% 100% no-repeat, linear-gradient(to top right, transparent calc(50% - 0.8px), var(--border-dark-active) 50%, transparent calc(50% + 0.8px)) right / 50% 100% no-repeat; }
${P} .profile__image { padding: 40px; border: 14px solid var(--primary-dark); background: var(--primary-light); box-shadow: 0 26px 36px -14px ${mix("primary-dark", 50)}; aspect-ratio: 1/1; }
${P} .profile__content { padding: 28px 30px 30px; border: 1px solid var(--border-dark-inactive); background: var(--primary-light); }
${P} .profile__title { margin: 12px 0 14px; font-size: 26px; font-weight: 400; line-height: 1.25; }
${P} p.profile__bio { padding-top: 16px; border-top: 1px solid var(--border-dark-inactive); font-size: 15px; line-height: 1.75; }
${P} p.profile__actions { margin-top: 22px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr); } }
@media (max-width: 992px) { ${P} .profile__media { width: 100%; max-width: 520px; } ${P} .profile__image { padding: 24px; } ${P} .profile__content { max-width: 520px; margin-inline: auto; text-align: center; } }`,
  },

  streetscape: {
    title: "Streetscape",
    about: "A fine roofline drawn across the video, with the name standing under it. The profile photo is a house on the same street.",
    summary: "Photos cut into houses with different roofs and heights, standing side by side on one street line. Charming and clearly about homes. Suits neighborhood experts and local teams.",
    enter: "opacity: 0; translate: 0 36px;",
    gallery: ({ root, grid, card, photo, title, hover }) => `
${root} { background: var(--primary-light); }
${grid} { position: relative; gap: 40px 14px; max-width: 1180px; padding: 10px 0 0; }
${card()} { display: flex; flex-direction: column; justify-content: flex-end; height: 100%; }
${photo()} { height: 400px; clip-path: ${HOUSES.gable}; transform-origin: 50% 100%; }
${photo(":nth-child(3n+2)")} { clip-path: ${HOUSES.townhouse}; }
${photo(":nth-child(3n)")} { clip-path: ${HOUSES.lean}; }
${title()} { min-height: 74px; padding: 20px 6px 0; border-top: 2px solid var(--border-dark-active); font-size: clamp(18px, 1.7vw, 25px); letter-spacing: 0.04em; text-align: center; }
${hover()} ${photo.inside} { transform: scaleY(1.04); }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 48px 0; align-items: end; }
  ${photo()} { width: calc(100% - 20px); margin-inline: 10px; }
  ${photo(":nth-child(3n+1)")} { height: 540px; }
  ${photo(":nth-child(3n+2)")} { height: 430px; }
  ${photo(":nth-child(3n)")} { height: 490px; }
}`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { display: grid; justify-items: center; max-width: none; padding: 0 0 16px; text-align: center; }
${H}::before { content: ""; width: 100%; height: 120px; margin-bottom: 30px; background: var(--border-light-active); -webkit-mask: ${skyline} center / 100% 100% no-repeat; mask: ${skyline} center / 100% 100% no-repeat; }
${name} { padding: 0 30px; font-size: 64px; font-weight: 400; line-height: 1.05; letter-spacing: 0.04em; }
${brand} { margin-bottom: 14px; }
${tagline} { margin: 12px 0 26px; padding: 0 30px; }
@media (max-width: 768px) { ${H}::before { height: 70px; margin-bottom: 22px; } ${name} { font-size: 38px; } ${buttons} { width: calc(100% - 40px); } }`,
    profile: `
${profileStart}
${P} { padding: 40px 0 0; }
${P} .profile__inner { gap: 64px; max-width: 1120px; align-items: end; padding: 0 30px; }
${P} .profile__media { max-width: none; }
${P} .profile__image { aspect-ratio: 4/5; object-position: 50% 40%; clip-path: ${HOUSES.gable}; }
${P} .profile__content { padding-bottom: 56px; }
${P} .profile__title { margin: 16px 0 20px; font-size: 46px; font-weight: 400; line-height: 1.1; }
${P} p.profile__actions { margin-top: 30px; }
${P}::after { content: ""; display: block; border-top: 2px solid var(--border-dark-active); margin-bottom: 40px; }
@media (max-width: 992px) {
  ${P} .profile__inner { gap: 0; padding: 0 20px; }
  ${P} .profile__media { width: 100%; max-width: 420px; }
  ${P} .profile__content { padding: 28px 0 44px; border-top: 2px solid var(--border-dark-active); text-align: center; }
  ${P}::after { display: none; }
  ${P} .profile__title { font-size: 32px; }
  ${P} p.profile__bio { margin-inline: auto; }
}`,
  },

  "folded-brochure": {
    title: "Folded Brochure",
    about: "The heading reads across three panels divided by soft folds. The profile is a leaflet standing open.",
    summary: "A printed leaflet standing open: panels fold back and forth with light and shade on each. Crisp, developer-brochure feel. Suits new builds, condos and project marketing.",
    enter: "opacity: 0; translate: 0 20px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 0; max-width: 1140px; padding: 24px 0 44px; filter: drop-shadow(0 26px 22px ${mix("primary-dark", 32)}); }
${card()} { background: var(--primary-light); }
${photo()} { aspect-ratio: 4/3; }
${title()} { display: flex; align-items: center; min-height: 132px; padding: 24px 30px; font-size: clamp(20px, 2vw, 29px); line-height: 1.2; text-align: left; }
${card()}::after { content: ""; display: block; position: absolute; z-index: 2; inset: 0; width: auto; padding: 0; pointer-events: none; background: linear-gradient(180deg, ${mix("primary-dark", 22)}, transparent 14%, transparent 90%, ${mix("primary-dark", 12)}); }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); padding: 44px 0 64px; }
  ${photo()} { aspect-ratio: 4/5; }
  ${card(":nth-child(odd)")} { transform: skewY(4deg); }
  ${card(":nth-child(even)")} { transform: skewY(-4deg); }
  ${card(":nth-child(odd)")}::after { background: linear-gradient(90deg, transparent 55%, ${mix("primary-dark", 34)}); }
  ${card(":nth-child(even)")}::after { background: linear-gradient(90deg, ${mix("primary-dark", 12)}, transparent 30%); }
}`,
    motion: ({ card, hover }) => `
${card()}::after { transition: opacity 0.6s ease; }
${hover()}::after { opacity: 0.35; }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.7fr) minmax(0, 1fr); align-items: center; min-height: 420px; padding: 0; text-align: center; background: linear-gradient(90deg, transparent 13%, ${mix("primary-dark-bg", 26)} 27%, var(--border-light-inactive) 27% calc(27% + 1px), transparent calc(27% + 1px)), linear-gradient(90deg, transparent 59%, ${mix("primary-dark-bg", 26)} 73%, var(--border-light-inactive) 73% calc(73% + 1px), transparent calc(73% + 1px)); }
${brand} { grid-column: 1; grid-row: 1 / span 2; padding: 0 28px; }
${brand} .hero-pretitle { line-height: 2.1; }
${name} { grid-column: 2; grid-row: 1 / span 2; padding: 0 28px; font-size: 62px; font-weight: 400; line-height: 1.1; }
${tagline} { grid-column: 3; grid-row: 1; align-self: end; padding: 0 28px 22px; font-size: 20px; }
${buttons} { grid-column: 3; grid-row: 2; align-self: start; padding: 0 28px; }
@media (min-width: 1200px) { ${buttons}.buttons { flex-direction: column !important; align-items: center !important; } }
@media (max-width: 1199px) {
  ${H} { display: block; min-height: 0; padding: 0 20px; background: none; }
  ${brand}, ${name}, ${tagline} { padding: 0 0 18px; }
  ${name} { font-size: 38px; }
  ${buttons} { padding: 0; }
}`,
    profile: `
${profileStart}
${P} { padding: 84px 30px 96px; background: var(--primary-light-bg); overflow-x: clip; }
${P} .profile__inner { gap: 0; max-width: 1060px; align-items: stretch; filter: drop-shadow(0 28px 24px ${mix("primary-dark", 32)}); }
${P} .profile__media { max-width: none; background: var(--primary-light); }
${P} .profile__media::after { content: ""; position: absolute; z-index: 2; inset: 0; background: linear-gradient(90deg, transparent 60%, ${mix("primary-dark", 40)}); }
${P} .profile__image { height: 100%; min-height: 560px; aspect-ratio: auto; }
${P} .profile__content { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; padding: 56px; background: linear-gradient(90deg, ${mix("primary-dark", 14)}, transparent 26%), var(--primary-light); }
${P} .profile__title { margin: 18px 0; font-size: 40px; font-weight: 400; }
${P} p.profile__actions { margin-top: 30px; }
@media (min-width: 993px) {
  ${P} .profile__inner { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  ${P} .profile__media { transform: skewY(3deg); }
  ${P} .profile__content { transform: skewY(-3deg); }
}
@media (max-width: 992px) {
  ${P} { padding: 40px 20px; }
  ${P} .profile__inner { max-width: 520px; }
  ${P} .profile__image { min-height: 0; aspect-ratio: 4/5; }
  ${P} .profile__media::after { background: linear-gradient(180deg, transparent 80%, ${mix("primary-dark", 34)}); }
  ${P} .profile__content { align-items: center; padding: 36px 26px 40px; background: linear-gradient(180deg, ${mix("primary-dark", 14)}, transparent 18%), var(--primary-light); text-align: center; }
  ${P} .profile__title { font-size: 32px; }
}`,
  },

  postcards: {
    title: "Postcards",
    about: "The video framed as the back of a postcard: the name on the left, a stamp and address lines on the right.",
    summary: "Wide postcards with airmail edges, a stamp and address lines, stacked left and right. Travel and place-led. Suits second homes, relocation and coastal markets.",
    enter: "opacity: 0; translate: -34px 0;",
    gallery: ({ root, grid, cell, card, photo, title, hover }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 26px; max-width: 1120px; padding: 10px 0 24px; }
${card()} { padding: 14px; border: 10px solid var(--accent-button); ${airmail("var(--accent-button)", "var(--primary-dark)", "var(--primary-light)")} background: var(--primary-light); box-shadow: ${paperShadow}; }
${photo()} { aspect-ratio: 3/2; }
${title()} { padding: 20px 4px 8px; font-size: 25px; font-style: italic; ${plain} letter-spacing: 0; text-align: left; }
${wide} {
  ${grid} { gap: 0; }
  ${cell()} { width: 74%; }
  ${cell(":nth-child(n+2)")} { margin-top: -46px; }
  ${cell(":nth-child(even)")} { justify-self: end; }
  ${card()} { display: grid; grid-template-columns: 56% minmax(0, 1fr); align-items: start; padding: 18px; transform: rotate(-1.4deg); }
  ${card(":nth-child(even)")} { transform: rotate(1.4deg); }
  ${photo()} { height: 290px; aspect-ratio: auto; }
  ${title()} { grid-column: 2; margin: 0 0 0 24px; padding: 20px 104px 0 24px; min-height: 290px; border-left: 1px solid var(--border-dark-inactive); font-size: clamp(22px, 2.2vw, 31px); line-height: 1.2; }
  ${card()}::before { content: ""; display: block; position: absolute; right: 26px; top: 26px; width: 74px; height: 90px; border: 2px dashed var(--border-dark-inactive); background: repeating-linear-gradient(135deg, ${mix("accent-tag", 70)} 0 5px, ${mix("accent-tag", 34)} 5px 10px) content-box; padding: 7px; }
  ${card()}::after { content: ""; display: block; position: absolute; left: calc(56% + 58px); right: 30px; bottom: 34px; width: auto; height: 103px; padding: 0; background: repeating-linear-gradient(180deg, transparent 0 33px, var(--border-dark-inactive) 33px 34px); }
}
${hover()} { z-index: 3; }
${wide} { ${hover()} { transform: rotate(0deg); } }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); grid-template-rows: auto 1fr auto; column-gap: 72px; width: calc(100% - 60px); max-width: 1070px; min-height: 420px; padding: 40px; border: 10px solid ${mix("primary-light", 50)}; ${airmail(mix("primary-light", 78), mix("primary-light", 78), "transparent")} text-align: left; background: linear-gradient(${mix("primary-light", 50)}, ${mix("primary-light", 50)}) 44.5% 50% / 1px calc(100% - 80px) no-repeat; }
${brand} { grid-column: 2; grid-row: 1; justify-self: end; display: grid; place-items: center; width: 138px; min-height: 138px; padding: 10px; border: 2px dashed var(--border-light-active); text-align: center; }
${brand} .hero-pretitle { font-size: 11px; line-height: 1.7; letter-spacing: 0.14em; }
${name} { grid-column: 1; grid-row: 1 / -1; align-self: center; ${serif} font-size: 64px; font-style: italic; font-weight: 400; line-height: 1.06; letter-spacing: 0; ${plain} }
${tagline} { grid-column: 2; grid-row: 2; align-self: end; margin-bottom: 24px; padding-bottom: 12px; border-bottom: 1px solid var(--border-light-active); font-size: 20px; }
${buttons} { grid-column: 2; grid-row: 3; flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { display: flex; flex-direction: column; align-items: center; width: calc(100% - 32px); min-height: 0; padding: 26px 18px; background: none; text-align: center; }
  ${brand} { width: 112px; min-height: 112px; align-self: flex-end; }
  ${name} { margin: 22px 0 18px; font-size: 42px; }
  ${tagline} { align-self: stretch; margin-bottom: 20px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} { padding: 72px 30px 84px; background: var(--primary-light-bg); overflow-x: clip; }
${P} .profile__inner { gap: 0; max-width: 1100px; align-items: stretch; padding: 26px; border: 12px solid var(--accent-button); ${airmail("var(--accent-button)", "var(--primary-dark)", "var(--primary-light)")} background: var(--primary-light); box-shadow: ${paperShadow}; }
${P} .profile__media { max-width: none; }
${P} .profile__image { height: 100%; min-height: 460px; aspect-ratio: auto; }
${P} .profile__content { position: relative; margin-left: 40px; padding: 16px 0 10px 40px; border-left: 1px solid var(--border-dark-inactive); }
${P} .profile__content::before { content: ""; position: absolute; right: 0; top: 0; width: 86px; height: 106px; padding: 8px; border: 2px dashed var(--border-dark-inactive); background: repeating-linear-gradient(135deg, ${mix("accent-tag", 70)} 0 5px, ${mix("accent-tag", 34)} 5px 10px) content-box; }
${P} p.profile__pretitle { padding-right: 110px; }
${P} .profile__title { margin: 14px 0 26px; padding-right: 110px; min-height: 110px; ${serif} font-size: 36px; font-style: italic; font-weight: 400; line-height: 1.16; ${plain} }
${P} p.profile__bio { line-height: 40px; background: repeating-linear-gradient(180deg, transparent 0 39px, var(--border-dark-inactive) 39px 40px); }
${P} p.profile__actions { margin-top: 32px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 992px) {
  ${P} { padding: 40px 20px; }
  ${P} .profile__inner { max-width: 560px; padding: 16px; }
  ${P} .profile__media { width: 100%; }
  ${P} .profile__image { min-height: 0; aspect-ratio: 4/3; }
  ${P} .profile__content { margin: 0; padding: 26px 6px 10px; border-left: 0; text-align: left; }
  ${P} .profile__content::before { top: 26px; }
  ${P} .profile__title { font-size: 29px; }
}`,
  },

  collage: {
    title: "Collage",
    about: "A large name breaking out of two thin overlapping outlines. The profile text overlaps the corner of a wide photo.",
    summary: "Three photos of different sizes overlapping like a mood board, titles set in the space around them. Editorial and airy. Suits stylists, boutique teams and design-led homes.",
    enter: "opacity: 0; translate: 0 30px;",
    gallery: ({ root, grid, cell, card, photo, title }) => `
${root} { background: var(--primary-light); }
${grid} { gap: 36px; max-width: 1140px; padding: 24px 0; }
${card()} { display: flex; flex-direction: column; }
${photo()} { aspect-ratio: 3/2; }
${title()} { padding: 16px 0 0; font-size: clamp(24px, 3vw, 42px); font-weight: 400; line-height: 1.1; text-align: left; }
${narrow} { ${cell(":nth-child(even)")} { margin-left: 14%; } ${cell(":nth-child(odd)")} { margin-right: 14%; } }
${wide} {
  ${grid} { gap: 0; }
  ${cell(":nth-child(3n+1)")} { width: 62%; }
  ${cell(":nth-child(3n+4)")} { margin-top: 70px; }
  ${title(":nth-child(3n+1)")} { order: -1; padding: 0 0 18px; }
  ${cell(":nth-child(3n+2)")} { position: relative; z-index: 2; width: 45%; justify-self: end; margin-top: -23.5%; }
  ${title(":nth-child(3n+2)")} { order: -1; padding: 0 0 18px 42%; text-align: right; }
  ${photo(":nth-child(3n+2)")} { aspect-ratio: 5/4; border: 12px solid var(--primary-light); border-right: 0; }
  ${cell(":nth-child(3n)")} { position: relative; z-index: 3; width: 34%; margin: -26% 0 0 26%; }
  ${photo(":nth-child(3n)")} { aspect-ratio: 1/1; border: 12px solid var(--primary-light); }
  ${title(":nth-child(3n)")} { padding: 6px 12px 0; }
}`,
    motion: ({ hover, photo }) => `
${hover()} ${photo.inside} { transform: translateY(-7px); }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; min-height: 430px; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; padding: 60px 64px 60px 96px; text-align: left; }
${H}::before, ${H}::after { content: ""; position: absolute; pointer-events: none; border: 1px solid var(--border-light-active); }
${H}::before { left: 30px; top: 0; width: 46%; height: 52%; }
${H}::after { right: 30px; bottom: 0; width: 58%; height: 70%; border-color: var(--border-light-inactive); }
${name} { position: relative; z-index: 1; margin: 18px 0 14px; font-size: 92px; font-weight: 400; line-height: 0.98; letter-spacing: 0; }
${tagline} { align-self: flex-end; width: 54%; margin-bottom: 26px; }
${buttons} { align-self: flex-end; width: 54%; position: relative; z-index: 1; flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { min-height: 400px; padding: 40px 34px; }
  ${H}::before { inset: 0 28px 14px 14px; width: auto; height: auto; }
  ${H}::after { inset: 14px 14px 0 28px; width: auto; height: auto; }
  ${name} { max-width: 100%; font-size: clamp(34px, 10.5vw, 46px); }
  ${tagline}, ${buttons} { width: 100%; }
}`,
    profile: `
${profileStart}
${P} { padding: 0 0 64px; }
${P} .profile__inner { gap: 0; max-width: 1200px; padding: 0 30px; align-items: end; }
${P} .profile__media { max-width: none; }
${P} .profile__image { aspect-ratio: 5/4; }
${P} .profile__content { position: relative; z-index: 2; padding: 48px 0 0 56px; background: var(--primary-light); }
${P} .profile__title { margin: 14px 0 24px -170px; padding: 18px 0 0 32px; background: var(--primary-light); font-size: 62px; font-weight: 400; line-height: 1.02; }
${P} p.profile__actions { margin-top: 30px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: repeat(12, minmax(0, 1fr)); } ${P} .profile__media { grid-column: 1 / 9; grid-row: 1; } ${P} .profile__content { grid-column: 8 / 13; grid-row: 1; margin-bottom: -64px; } }
@media (max-width: 992px) {
  ${P} .profile__inner { padding: 0 20px; }
  ${P} .profile__media { width: 100%; max-width: 560px; }
  ${P} .profile__content { width: calc(100% - 40px); max-width: 520px; margin: -70px auto 0; padding: 30px 24px 0; text-align: center; }
  ${P} .profile__title { margin: 12px 0 18px; padding: 0; font-size: 34px; }
}`,
  },

  "big-type": {
    title: "Big Type",
    about: "The name as large as the screen allows along the bottom, everything else small on one line above it.",
    summary: "Full-width photo rows with very large titles cut into their corners, left then right. Bold and modern. Suits confident city brands and teams.",
    enter: "opacity: 0; translate: 0 26px;",
    gallery: ({ root, grid, cell, photo, title, zoom }) => `
${zoom()}
${root} { background: var(--primary-light); }
${grid} { gap: 22px; max-width: 1240px; padding: 24px 0; }
${photo()} { height: 230px; }
${title()} { position: absolute; z-index: 2; left: 0; bottom: 0; max-width: 88%; padding: 14px 22px 0 0; background: var(--primary-light); font-size: 34px; font-weight: 700; line-height: 0.95; letter-spacing: -0.02em; text-align: left; }
${title(":nth-child(even)")} { left: auto; right: 0; bottom: auto; top: 0; padding: 0 0 14px 22px; text-align: right; }
${wide} {
  ${photo()} { height: 380px; }
  ${cell(":nth-child(odd)")} { width: 88%; }
  ${cell(":nth-child(even)")} { width: 88%; justify-self: end; }
  ${title()} { max-width: 94%; padding: 22px 40px 0 0; font-size: clamp(42px, 5.7vw, 84px); }
  ${title(":nth-child(even)")} { padding: 0 0 24px 44px; }
}`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 0 36px; max-width: none; padding: 0 40px 8px; text-align: left; }
${brand} { grid-column: 1; grid-row: 1; max-width: 300px; }
${tagline} { grid-column: 2; grid-row: 1; padding-left: 36px; border-left: 1px solid var(--border-light-active); font-size: 19px; }
${buttons} { grid-column: 3; grid-row: 1; }
${name} { grid-column: 1 / -1; grid-row: 2; margin-top: 26px; font-size: clamp(80px, 12.4vw, 190px); font-weight: 700; line-height: 0.88; letter-spacing: -0.03em; text-wrap: wrap; }
@media (max-width: 768px) { ${buttons}.buttons { justify-self: stretch; } }
@media (max-width: 992px) {
  ${H} { grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 0 20px 8px; }
  ${brand}, ${tagline}, ${buttons}, ${name} { grid-column: 1; grid-row: auto; max-width: none; }
  ${name} { order: -1; margin: 0; font-size: clamp(56px, 17vw, 120px); }
  ${tagline} { padding: 0; border: 0; }
  ${buttons} { justify-self: start; }
}`,
    profile: `
${profileStart}
${P} { padding: 48px 0 56px; }
${P} .profile__inner { gap: 0 56px; max-width: 1240px; padding: 0 30px; align-items: start; }
${P} .profile__media { max-width: none; }
${P} .profile__image { aspect-ratio: 4/5; }
${P} .profile__title { position: relative; z-index: 2; font-size: clamp(64px, 8.6vw, 124px); font-weight: 700; line-height: 0.92; letter-spacing: -0.03em; }
@media (min-width: 993px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); grid-template-rows: auto auto 1fr auto; }
  ${P} .profile__content { display: contents; }
  ${P} .profile__title { grid-column: 1 / -1; grid-row: 1; padding-bottom: 36px; }
  ${P} .profile__media { grid-column: 2; grid-row: 2 / span 3; }
  ${P} .profile__image { aspect-ratio: 16/11; }
  ${P} p.profile__pretitle { grid-column: 1; grid-row: 2; padding-top: 18px; border-top: 4px solid var(--border-dark-active); }
  ${P} p.profile__bio { grid-column: 1; grid-row: 3; padding: 22px 0 30px; font-size: 18px; }
  ${P} p.profile__actions { grid-column: 1; grid-row: 4; }
}
@media (max-width: 992px) {
  ${P} .profile__inner { padding: 0 20px; gap: 28px; }
  ${P} .profile__media { width: 100%; max-width: 560px; }
  ${P} .profile__content { text-align: left; }
  ${P} .profile__title { margin: 12px 0 18px; font-size: clamp(42px, 12vw, 84px); }
  ${P} p.profile__bio { margin-bottom: 26px; }
}`,
  },
};

// ---------- the gallery menu's two markups ----------
// Producer and Masterpiece wrap each card in a column; in Visionary the card itself is the grid item.
// `cell(pick)` is the grid item, `card/photo/title(pick)` are inside it, and `pick` is an :nth-child().
const component = () => {
  const root = ".gallery-component.redesign:not(#_)";
  const grid = `${root} .gallery-component__row`;
  const cell = (pick = "") => `${grid} > .gallery-component__col${pick}`;
  return { root, wrap: `${root} .gallery-component__container`, grid, cell, card: (p) => `${cell(p)} > .gallery-card`, photoClass: ".gallery-card__preview", titleClass: ".gallery-card__title" };
};
const menu = () => {
  const root = ".gallery-style-menu:not(#_)";
  const grid = `${root} .gallery-style-menu-grid`;
  const cell = (pick = "") => `${grid} > .gallery-style-menu-grid__item${pick}`;
  return { root, wrap: null, grid, cell, card: cell, photoClass: ".gallery-style-menu-grid__image", titleClass: ".gallery-style-menu-grid__title" };
};

/** A layout's gallery CSS for one template: the site's tiles undone, then the layout. */
export function photoGallery(layout, template) {
  const m = template === "Visionary" ? menu() : component();
  const photo = (pick) => `${m.card(pick)} ${m.photoClass}`;
  photo.inside = m.photoClass;
  const titleOf = (pick) => `${m.card(pick)} ${m.titleClass}`;
  titleOf.inside = m.titleClass;
  const parts = { ...m, photo, title: titleOf, hover: (pick) => `${m.card(pick)}:is(:hover, :focus-visible)` };
  // The photo grows inside its own edges: the crop shrinks as much as the scale grows.
  parts.zoom = () => `${photo()} { clip-path: inset(0); }
${parts.hover()} ${m.photoClass} { transform: scale(1.05); clip-path: inset(2.38%); }`;
  const { grid, cell, card, title } = parts;
  const css = `${grid} { display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; margin: 0 auto; padding: 0; }
${grid}::before, ${grid}::after { display: none; }
${m.wrap ? `${cell()} { width: auto; min-width: 0; max-width: none; margin: 0; padding: 0; }` : ""}
${card()} { position: relative; display: block; min-width: 0; height: auto; aspect-ratio: auto; padding: 0; overflow: visible; align-items: stretch; background: none; }
${card()}::before, ${card()}::after { display: none; inset: auto; width: auto; height: auto; padding: 0; opacity: 1; transform: none; background: none; }
${title()}::after { display: none; }
${photo()} { position: relative; inset: auto; display: block; width: 100%; height: auto; object-fit: cover; }
${m.wrap ? `${photo()} img { width: 100%; height: 100%; object-fit: cover; }` : ""}
${parts.hover()} ${m.photoClass}, ${parts.hover()} ${m.photoClass} img { transform: none; }
${title()} { position: static; width: auto; margin: 0; transform: none; border: 0; color: var(--typography-dark); font-family: var(--global-primary-font-family); font-weight: 400; line-height: 1.25; text-shadow: none; text-transform: var(--text-case); }
${card()}:focus-visible { outline: 3px solid var(--primary-dark); outline-offset: 4px; }
${layout.gallery(parts).trim()}
@media (prefers-reduced-motion: no-preference) {
${card()}, ${photo()} { transition: transform 0.5s ease, clip-path 0.5s ease; }
@supports ((animation-timeline: view()) and (animation-range: entry)) {
${cell()} { animation: gsm-enter auto ease-out backwards; animation-timeline: view(); animation-range: entry 0% entry 60%; }
@keyframes gsm-enter { from { ${layout.enter} } }
}
${layout.motion ? layout.motion(parts).trim() : ""}
}`;
  // Visionary forces its section spacing onto the grid with !important, so the grid's own padding needs it too.
  return css
    .split("\n")
    .map((rule) => (rule.trim().startsWith(`${grid} {`) ? rule.replace(/([\s;{]padding: [^;]+);/, "$1 !important;") : rule))
    .join("\n")
    .replace(/\n{2,}/g, "\n");
}
