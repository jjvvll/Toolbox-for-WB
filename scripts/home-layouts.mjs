// "Homes & listings": theme sets built from things found around real estate - yard signs, floor plans, windows,
// key tags... Written out by make-concepts.mjs, on the same base as photo-layouts.mjs.
//
// Same rules: any number of items (the arrangement repeats every three), root variables only, square corners,
// no solid fills in headings. No slanted cuts and no tinted bands over photos.

import { H, P, brand, buttons, headingStart, leftButtons, name, profileStart, serif, tagline } from "./concept-selectors.mjs";
import { mix, narrow, paperShadow, place, plain, wide } from "./photo-layouts.mjs";

/** A line drawing as a mask, so its color can come from a root variable. `stretch` fits it to any box. */
const drawing = (w, h, body, stretch = false) => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}'${stretch ? " preserveAspectRatio='none'" : ""}>${body}</svg>`;
  const url = `url("data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23")}")`;
  const value = `${url} center / ${stretch ? "100% 100%" : "contain"} no-repeat`;
  return `-webkit-mask: ${value}; mask: ${value};`;
};
const line = (d, width = 1.6) => `<path d='${d}' fill='none' stroke='#000' stroke-width='${width}' vector-effect='non-scaling-stroke'/>`;

const archLine = drawing(200, 300, line("M1 300V110A99 109 0 0 1 199 110V300", 1.4), true);
const archCut = `-webkit-mask: radial-gradient(50% 100% at 50% 100%, #000 99.6%, transparent) top / 100% 36.7% no-repeat, linear-gradient(#000 0 0) bottom / 100% 63.4% no-repeat; mask: radial-gradient(50% 100% at 50% 100%, #000 99.6%, transparent) top / 100% 36.7% no-repeat, linear-gradient(#000 0 0) bottom / 100% 63.4% no-repeat;`;
const key = drawing(60, 150, "<path fill-rule='evenodd' d='M30 2a26 26 0 0 1 6 51v89l-6 6-6-6v-4h-14v-10h8v-8h-10v-10h16V53a26 26 0 0 1 6-51zm0 9a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'/>");
const pin = drawing(260, 150, `<path fill-rule='evenodd' d='M130 6c-22 0-38 16-38 37 0 27 38 66 38 66s38-39 38-66c0-21-16-37-38-37zm0 22a15 15 0 1 1 0 30 15 15 0 0 1 0-30z'/>${[[26, 7], [66, 17], [118, 29]].map(([x, y]) => `<ellipse cx='130' cy='113' rx='${x}' ry='${y}' fill='none' stroke='#000' stroke-width='1.4'/>`).join("")}`);
const streetLines = "M-20 90C200 60 360 150 620 110S1040 20 1240 70M-20 330C240 300 420 380 700 340S1060 260 1240 300M-20 540C260 560 520 500 780 560S1080 590 1240 530M150-20C130 140 210 300 170 620M430-20C470 160 400 380 450 620M720-20C700 120 780 360 730 620M1000-20C1040 180 960 400 1010 620";
const lanes = "M170 210H440M440 230C540 260 640 210 740 230M740 440H1000M1010 160H1240M-20 440H180M300 100V340M590 120V335M870 60V290M880 340V560M310 350V550";
const streetsMask = (() => {
  const svg = `%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 600' preserveAspectRatio='xMidYMid slice'%3E%3Cg fill='none' stroke='%23000'%3E%3Cpath stroke-width='15' d='${streetLines}'/%3E%3Cpath stroke-width='7' d='${lanes}'/%3E%3C/g%3E%3C/svg%3E`;
  const value = `url("data:image/svg+xml,${svg}") center / cover no-repeat`;
  return `-webkit-mask: ${value}; mask: ${value};`;
})();
const streets = (color) => `content: ""; display: block; position: absolute; z-index: -1; inset: 0; pointer-events: none; background: ${color}; ${streetsMask}`;

const siding = `background: repeating-linear-gradient(180deg, transparent 0 27px, ${mix("primary-dark", 9)} 27px 28px), var(--primary-light-bg);`;
const grid24 = `background: linear-gradient(${mix("primary-dark", 6)} 1px, transparent 1px) 0 0 / 24px 24px, linear-gradient(90deg, ${mix("primary-dark", 6)} 1px, transparent 1px) 0 0 / 24px 24px, var(--primary-light);`;
/** A door swinging open: the leaf and the quarter circle it sweeps. */
const doorSwing = (color, size) => `width: ${size}px; height: ${size}px; background: linear-gradient(${color} 0 0) left / 2px 100% no-repeat, radial-gradient(circle at 0 100%, transparent ${size - 2}px, ${color} ${size - 1.5}px ${size - 0.5}px, transparent ${size}px);`;
/** A dimension line with a tick at each end. */
const measureAcross = (color) => `background: linear-gradient(${color} 0 0) center / 100% 1px no-repeat, linear-gradient(${color} 0 0) left / 1px 100% no-repeat, linear-gradient(${color} 0 0) right / 1px 100% no-repeat;`;
const measureDown = (color) => `background: linear-gradient(${color} 0 0) center / 1px 100% no-repeat, linear-gradient(${color} 0 0) top / 100% 1px no-repeat, linear-gradient(${color} 0 0) bottom / 100% 1px no-repeat;`;
/** A sign post with its arm and two chains. */
const signPost = (color, { arm = 22, chain = 30, from = "26%", to = "88%" } = {}) => `background: linear-gradient(${color} 0 0) 12px 0 / 9px 100% no-repeat, linear-gradient(${color} 0 0) 0 ${arm}px / 100% 7px no-repeat, linear-gradient(${color} 0 0) ${from} ${arm + 7}px / 2px ${chain}px no-repeat, linear-gradient(${color} 0 0) ${to} ${arm + 7}px / 2px ${chain}px no-repeat;`;
const louvres = `repeating-linear-gradient(180deg, var(--primary-dark) 0 9px, ${mix("primary-dark", 62)} 9px 11px)`;
const treads = (steps, w, h) => {
  let d = `M0 ${h - 1}`;
  for (let i = 0; i < steps; i++) d += `V${Math.round(h - ((i + 1) * h) / (steps + 1))}H${Math.round(((i + 1) * w) / steps)}`;
  return d;
};

export const HOME_LAYOUTS = {
  "yard-signs": {
    title: "Yard Signs",
    about: "The name on an outlined sign hanging from a post, with the video showing through it.",
    summary: "Photos hang as signs from yard posts along a lawn line, titles on the small rider below. They sway a little on hover. Instantly real estate. Suits neighborhood agents and listing-focused sites.",
    enter: "opacity: 0; translate: 0 -18px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 48px; max-width: 1180px; padding: 24px 0 20px; }
${card()} { padding: 58px 0 84px 44px; }
${card()}::before { content: ""; display: block; position: absolute; inset: 0; pointer-events: none; ${signPost("var(--primary-dark)")} }
${card()}::after { content: ""; display: block; position: absolute; left: -24px; right: -24px; bottom: 0; height: 2px; background: var(--border-dark-active); }
${photo()} { aspect-ratio: 1/1; border: 10px solid var(--primary-light); box-shadow: ${paperShadow}; transform-origin: 50% -30px; }
${title()} { position: relative; width: 78%; margin: 16px auto 0; padding: 14px 12px; background: var(--primary-light); box-shadow: 0 1px 2px ${mix("primary-dark", 25)}, 0 8px 18px -8px ${mix("primary-dark", 45)}; font-size: 20px; letter-spacing: 0.04em; text-align: center; }
${title()}::before { content: ""; display: block; position: absolute; left: 16%; right: 16%; top: -16px; height: 16px; background: linear-gradient(var(--primary-dark) 0 0) left / 2px 100% no-repeat, linear-gradient(var(--primary-dark) 0 0) right / 2px 100% no-repeat; }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); } ${card(":nth-child(3n+2)")} { padding-bottom: 150px; } ${grid} { align-items: end; } }`,
    motion: ({ photo, title, hover }) => `
${hover()} ${photo.inside} { animation: gsm-sway 1.4s ease-in-out; }
${hover()} ${title.inside} { animation: gsm-sway 1.4s ease-in-out 0.1s; }
@keyframes gsm-sway { 25% { rotate: 1.3deg; } 55% { rotate: -0.9deg; } 80% { rotate: 0.4deg; } }`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { position: relative; isolation: isolate; width: 620px; max-width: calc(100% - 60px); margin: 0 auto 0 max(30px, calc(50% - 535px)); padding: 108px 52px 122px 88px; text-align: left; }
${H}::before { content: ""; position: absolute; inset: 0 0 -60px; pointer-events: none; ${signPost(mix("primary-light", 80), { arm: 24, chain: 34, from: "22%", to: "90%" })} }
${H}::after { content: ""; position: absolute; z-index: -1; inset: 65px 18px 84px 48px; pointer-events: none; border: 2px solid var(--border-light-active); outline: 1px solid var(--border-light-inactive); outline-offset: -10px; background: ${mix("primary-dark-bg", 20)}; }
${name} { margin: 12px 0 8px; font-size: 48px; font-weight: 400; line-height: 1.08; letter-spacing: 0.02em; }
${tagline} { margin-bottom: 26px; font-size: 20px; }
${buttons} { flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { width: calc(100% - 32px); max-width: none; margin-inline: auto; padding: 86px 30px 76px 52px; text-align: center; }
  ${H}::after { inset: 65px 8px 48px 34px; }
  ${name} { font-size: 34px; }
  ${tagline} { font-size: 18px; }
}`,
    profile: `
${profileStart}
${P} { padding: 48px 0 0; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 72px; max-width: 1080px; padding: 0 30px; align-items: end; }
${P} .profile__media { max-width: none; padding: 66px 0 96px 54px; }
${P} .profile__media::before { content: ""; position: absolute; inset: 0; ${signPost("var(--primary-dark)", { arm: 24, chain: 36 })} }
${P} .profile__image { aspect-ratio: 1/1; border: 14px solid var(--primary-light); box-shadow: ${paperShadow}; }
${P} .profile__content { padding-bottom: 96px; }
${P} .profile__title { margin: 16px 0 20px; font-size: 44px; font-weight: 400; line-height: 1.12; }
${P} p.profile__actions { margin-top: 30px; }
${P}::after { content: ""; display: block; height: 48px; border-top: 2px solid var(--border-dark-active); }
@media (max-width: 992px) {
  ${P} .profile__inner { gap: 0; padding: 0 20px; }
  ${P} .profile__media { width: 100%; max-width: 420px; padding-bottom: 70px; }
  ${P} .profile__content { padding: 32px 0 0; border-top: 2px solid var(--border-dark-active); text-align: center; }
  ${P}::after { border: 0; }
  ${P} .profile__title { font-size: 32px; }
  ${P} p.profile__bio { margin-inline: auto; }
}`,
  },

  "floor-plan": {
    title: "Floor Plan",
    about: "The name, brokerage, tagline and buttons each sit in a room of a floor plan drawn over the video.",
    summary: "The menu is a floor plan: thick walls, door swings and dimension lines, with a photo in every room. Smart and architectural. Suits new builds, architects and detail-minded agents.",
    enter: "opacity: 0;",
    gallery: ({ root, grid, cell, card, photo, title, zoom }) => `
${root} { ${grid24} overflow-x: clip; }
${grid} { position: relative; gap: 10px; max-width: 1100px; padding: 10px; margin-block: 24px; background: var(--primary-dark); }
${card()} { display: flex; flex-direction: column; height: 100%; padding: 24px 24px 0; background: var(--primary-light); }
${photo()} { flex: none; aspect-ratio: 4/3; }
${title()} { flex: none; display: flex; align-items: center; justify-content: flex-end; min-height: 104px; padding: 10px 0 10px 88px; font-size: 20px; letter-spacing: 0.08em; text-align: right; }
${card()}::before { content: ""; display: block; position: absolute; z-index: 2; left: 24px; bottom: -10px; width: 72px; height: 10px; background: var(--primary-light); }
${card()}::after { content: ""; display: block; position: absolute; left: 24px; bottom: 0; ${doorSwing("var(--border-dark-active)", 72)} }
${zoom()}
${wide} {
  ${grid} { grid-template-columns: repeat(12, minmax(0, 1fr)); grid-auto-rows: 330px; margin-block: 44px 24px; width: calc(100% - 50px); }
  ${grid}::before, ${grid}::after { content: ""; display: block; position: absolute; }
  ${grid}::before { left: 0; right: 0; top: -34px; height: 13px; ${measureAcross("var(--border-dark-active)")} }
  ${grid}::after { top: 0; bottom: 0; left: -34px; width: 13px; ${measureDown("var(--border-dark-active)")} }
  ${photo()} { flex: 1 1 0; min-height: 0; aspect-ratio: auto; }
  ${title()} { min-height: 84px; }
  ${cell(":nth-child(3n+1)")} { grid-column: span 7; grid-row: span 2; }
  ${cell(":nth-child(3n+2)")}, ${cell(":nth-child(3n)")} { grid-column: span 5; }
  ${cell(":nth-child(3n+2):last-child")} { grid-row: span 2; }
  ${cell(":nth-child(3n+1):last-child")} { grid-column: 1 / -1; }
  ${title(":nth-child(3n+1)")} { min-height: 104px; font-size: 27px; }
}`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); grid-template-rows: 1fr 1fr auto; width: calc(100% - 60px); max-width: 1010px; min-height: 430px; padding: 0; border: 5px solid var(--border-light-active); text-align: left; }
${H}::before { content: ""; position: absolute; left: 0; right: 0; top: -32px; height: 13px; ${measureAcross("var(--border-light-active)")} }
${H}::after { content: ""; position: absolute; right: 0; bottom: 0; ${doorSwing("var(--border-light-active)", 78)} transform: scaleX(-1); }
${name} { grid-column: 1; grid-row: 1 / span 2; align-self: stretch; display: flex; align-items: center; padding: 36px 40px; border-right: 5px solid var(--border-light-active); font-size: 68px; font-weight: 400; line-height: 1.04; }
${brand} { grid-column: 2; grid-row: 1; display: flex; align-items: center; justify-content: center; padding: 24px; border-bottom: 5px solid var(--border-light-active); text-align: center; }
${brand} .hero-pretitle { line-height: 1.9; }
${tagline} { grid-column: 2; grid-row: 2; display: flex; align-items: center; justify-content: center; padding: 24px; text-align: center; }
${buttons} { grid-column: 1 / -1; grid-row: 3; padding: 30px 40px; border-top: 5px solid var(--border-light-active); }${leftButtons}
@media (max-width: 992px) {
  ${name} { padding: 28px; font-size: 46px; }
}
@media (max-width: 768px) {
  ${H} { grid-template-columns: minmax(0, 1fr); grid-template-rows: none; width: calc(100% - 32px); min-height: 0; border-width: 4px; text-align: center; }
  ${H}::before, ${H}::after { display: none; }
  ${name}, ${brand}, ${tagline}, ${buttons} { grid-column: 1; grid-row: auto; }
  ${name} { justify-content: center; padding: 26px 18px; border-right: 0; font-size: 36px; }
  ${brand} { padding: 16px; border-bottom-width: 4px; order: -1; }
  ${tagline} { padding: 16px; border-top: 4px solid var(--border-light-active); }
  ${buttons} { padding: 20px 18px; border-top-width: 4px; }
}`,
    profile: `
${profileStart}
${P} { padding: 84px 30px 64px; ${grid24} }
${P} .profile__inner { position: relative; gap: 12px; max-width: 1060px; align-items: stretch; padding: 12px; background: var(--primary-dark); }
${P} .profile__inner::before { content: ""; position: absolute; left: 0; right: 0; top: -36px; height: 13px; ${measureAcross("var(--border-dark-active)")} }
${P} .profile__media { max-width: none; padding: 30px; background: var(--primary-light); }
${P} .profile__image { height: 100%; min-height: 440px; aspect-ratio: auto; }
${P} .profile__content { position: relative; display: flex; flex-direction: column; justify-content: center; align-items: flex-start; padding: 48px 48px 48px 60px; background: var(--primary-light); }
${P} .profile__content::before { content: ""; position: absolute; left: 60px; bottom: -12px; width: 88px; height: 12px; background: var(--primary-light); }
${P} .profile__content::after { content: ""; position: absolute; left: 60px; bottom: 0; ${doorSwing("var(--border-dark-active)", 88)} }
${P} .profile__title { margin: 16px 0 20px; font-size: 40px; font-weight: 400; line-height: 1.12; }
${P} p.profile__actions { margin: 30px 0 84px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr); } }
@media (max-width: 992px) {
  ${P} { padding: 70px 20px 48px; }
  ${P} .profile__inner { max-width: 560px; }
  ${P} .profile__media { width: 100%; padding: 20px; }
  ${P} .profile__image { min-height: 0; aspect-ratio: 1/1; }
  ${P} .profile__content { align-items: center; padding: 32px 24px; text-align: center; }
  ${P} .profile__content::before, ${P} .profile__content::after { left: 24px; }
  ${P} .profile__title { font-size: 30px; }
}`,
  },

  "window-view": {
    title: "Window View",
    about: "The video is the view through a paned window, with the name set below the sill.",
    summary: "Each photo is the view through a window with panes, a sill and louvred shutters, set in a clapboard wall. On hover the lower sash slides up. Homely and welcoming. Suits family homes, cottages and coastal areas.",
    enter: "opacity: 0; translate: 0 16px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { ${siding} overflow-x: clip; }
${grid} { gap: 44px; max-width: 1180px; padding: 12px 0 20px; }
${card()} { display: flex; flex-direction: column; padding: 0 17%; }
${photo()} { z-index: 1; aspect-ratio: 5/7; border: 9px solid var(--primary-light); box-shadow: 0 2px 10px ${mix("primary-dark", 45)}; }
${card()}::before { content: ""; display: block; position: absolute; z-index: 2; left: 17%; right: 17%; top: 0; bottom: 84px; pointer-events: none; background: linear-gradient(var(--primary-light) 0 0) center / 6px 100% no-repeat, linear-gradient(var(--primary-light) 0 0) center / 100% 9px no-repeat, linear-gradient(var(--primary-light) 0 0) 0 25% / 100% 5px no-repeat, linear-gradient(var(--primary-light) 0 0) 0 75% / 100% 5px no-repeat; clip-path: inset(0); }
${card()}::after { content: ""; display: block; position: absolute; left: 0; right: 0; top: 0; bottom: 84px; pointer-events: none; background: ${louvres} left / 15.5% 100% no-repeat, ${louvres} right / 15.5% 100% no-repeat; }
${title()} { position: relative; z-index: 3; display: flex; align-items: center; justify-content: center; height: 84px; margin: 0 -14%; padding: 27px 4px 0; font-size: 21px; line-height: 1.2; letter-spacing: 0.04em; text-align: center; }
${title()}::before { content: ""; display: block; position: absolute; left: 0; right: 0; top: 0; height: 13px; background: var(--primary-light); box-shadow: 0 2px 3px ${mix("primary-dark", 30)}; }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 44px 30px; align-items: end; } ${photo(":nth-child(3n+2)")} { aspect-ratio: 5/8.4; } }`,
    motion: ({ card, hover }) => `
${card()}::before { transition: clip-path 0.7s cubic-bezier(0.3, 0, 0.2, 1); }
${hover()}::before { clip-path: inset(0 0 calc(50% - 5px) 0); }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { display: flex; flex-direction: column; align-items: center; max-width: 900px; text-align: center; }
${H}::before { content: ""; box-sizing: border-box; width: 100%; height: 250px; border: 8px solid ${mix("primary-light", 62)}; background: ${["33.33%", "66.66%"].map((x) => `linear-gradient(${mix("primary-light", 46)} 0 0) ${x} 0 / 5px 100% no-repeat`).join(", ")}, linear-gradient(${mix("primary-light", 46)} 0 0) 0 36% / 100% 5px no-repeat; }
${H}::after { content: ""; order: 0; width: calc(100% + 44px); height: 14px; margin-bottom: 30px; background: ${mix("primary-light", 72)}; }
${brand}, ${name}, ${tagline}, ${buttons} { order: 1; }
${name} { margin: 12px 0 8px; font-size: 56px; font-weight: 400; line-height: 1.06; letter-spacing: 0.03em; }
${tagline} { margin-bottom: 24px; font-size: 20px; }
@media (max-width: 992px) { ${H}::after { width: 100%; } }
@media (max-width: 768px) { ${H} { padding: 0 20px; } ${H}::before { height: 150px; border-width: 6px; } ${H}::after { margin-bottom: 22px; } ${name} { font-size: 36px; } ${buttons} { align-self: stretch; } }`,
    profile: `
${profileStart}
${P} { padding: 72px 30px; ${siding} }
${P} .profile__inner { gap: 76px; max-width: 1120px; }
${P} .profile__media { max-width: none; padding: 0 19% 14px; }
${P} .profile__media::before { content: ""; position: absolute; inset: 0 0 14px; background: ${louvres} left / 17.5% 100% no-repeat, ${louvres} right / 17.5% 100% no-repeat; }
${P} .profile__media::after { content: ""; position: absolute; left: 14%; right: 14%; bottom: 0; height: 14px; background: var(--primary-light); box-shadow: 0 3px 4px ${mix("primary-dark", 30)}; }
${P} .profile__image { position: relative; aspect-ratio: 5/7; border: 11px solid var(--primary-light); box-shadow: 0 2px 12px ${mix("primary-dark", 45)}; }
${P} .profile__content { padding: 44px; background: var(--primary-light); box-shadow: 0 1px 3px ${mix("primary-dark", 25)}; }
${P} .profile__title { margin: 16px 0 20px; font-size: 40px; font-weight: 400; line-height: 1.12; }
${P} p.profile__actions { margin-top: 30px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr); } }
@media (max-width: 992px) {
  ${P} { padding: 48px 20px; }
  ${P} .profile__inner { gap: 36px; }
  ${P} .profile__media { width: 100%; max-width: 460px; }
  ${P} .profile__content { max-width: 560px; margin-inline: auto; padding: 30px 24px; text-align: center; }
  ${P} .profile__title { font-size: 31px; }
}`,
  },

  archways: {
    title: "Archways",
    about: "The words stand inside a tall double-lined arch, open to the video on every side.",
    summary: "A row of arched openings with a second fine arch around each and a stepped base, the center one taller. The fine arch opens out on hover. Ornamental and elegant. Suits luxury, Mediterranean and historic homes.",
    enter: "opacity: 0; translate: 0 24px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 64px; max-width: 1080px; padding: 34px 20px 10px; }
${card()} { display: flex; flex-direction: column; }
${photo()} { aspect-ratio: 200/300; ${archCut} }
${card()}::before { content: ""; display: block; position: absolute; left: -16px; right: -16px; top: -20px; bottom: 96px; pointer-events: none; background: var(--accent-button); transform-origin: 50% 100%; ${archLine} }
${card()}::after { content: ""; display: block; position: absolute; left: 50%; top: -28px; width: 13px; height: 13px; margin-left: -7px; rotate: 45deg; background: var(--primary-light-bg); border: 1.5px solid var(--accent-button); }
${title()} { position: relative; display: flex; align-items: center; justify-content: center; height: 96px; margin: 0 -16px; padding: 24px 8px 0; font-size: 22px; line-height: 1.2; letter-spacing: 0.06em; text-align: center; }
${title()}::before { content: ""; display: block; position: absolute; left: 0; right: 0; top: 0; height: 9px; border: solid var(--accent-button); border-width: 1.5px 0; }
${title()}::after { content: ""; display: block; position: absolute; left: -12px; right: -12px; top: 17px; bottom: auto; width: auto; height: 1.5px; background: var(--accent-button); }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 64px 68px; align-items: end; } ${photo(":nth-child(3n+2)")} { aspect-ratio: 200/372; } }`,
    motion: ({ card, hover }) => `
${card()}::before { transition: transform 0.6s ease; }
${card()}::after { transition: translate 0.6s ease; }
${hover()}::before { transform: scale(1.05, 1.03); }
${hover()}::after { translate: 0 -10px; }`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { position: relative; isolation: isolate; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: 500px; max-width: calc(100% - 40px); min-height: 540px; padding: 150px 56px 36px; text-align: center; }
${H}::before, ${H}::after { content: ""; position: absolute; z-index: -1; pointer-events: none; background: var(--border-light-active); ${archLine} }
${H}::before { inset: 0; }
${H}::after { inset: 16px 14px 0; opacity: 0.55; }
${brand} .hero-pretitle { line-height: 1.8; }
${name} { margin: 16px 0 12px; font-size: 46px; font-weight: 400; line-height: 1.1; letter-spacing: 0.04em; }
${tagline} { margin-bottom: 28px; font-size: 20px; }
@media (min-width: 769px) { ${buttons}.buttons { flex-direction: column !important; align-items: center !important; } }
@media (max-width: 768px) {
  ${H} { width: calc(100% - 32px); max-width: none; min-height: 480px; padding: 120px 34px 26px; }
  ${name} { font-size: 34px; }
  ${tagline} { font-size: 18px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} { padding: 92px 30px 0; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 90px; max-width: 1040px; align-items: end; }
${P} .profile__media { order: 2; max-width: none; margin: 0 40px; }
${P} .profile__image { aspect-ratio: 200/290; ${archCut} }
${P} .profile__media::before, ${P} .profile__media::after { content: ""; position: absolute; pointer-events: none; background: var(--accent-button); ${archLine} }
${P} .profile__media::before { inset: -20px -18px 0; }
${P} .profile__media::after { inset: -40px -36px 0; opacity: 0.5; }
${P} .profile__content { order: 1; align-self: center; padding: 0 0 72px; text-align: center; }
${P} .profile__title { margin: 20px 0; font-size: 42px; font-weight: 400; line-height: 1.14; letter-spacing: 0.02em; }
${P} p.profile__bio { margin-inline: auto; }
${P} p.profile__actions { margin-top: 32px; }
${P}::after { content: ""; display: block; max-width: 1100px; height: 9px; margin: 0 auto 48px; border: solid var(--accent-button); border-width: 1.5px 0; }
@media (max-width: 992px) {
  ${P} { padding: 72px 20px 32px; }
  ${P}::after { display: none; }
  ${P} .profile__inner { gap: 0; }
  ${P} .profile__media { order: 0; width: calc(100% - 80px); max-width: 320px; margin: 0 auto; }
  ${P} .profile__content { padding: 34px 0 0; border-top: 1.5px solid var(--accent-button); }
  ${P} .profile__title { font-size: 32px; }
}`,
  },

  "neighborhood-map": {
    title: "Neighborhood Map",
    about: "A location pin with rings around it marks the spot above the name.",
    summary: "Photos are pinned to a street map at different heights, each pointing at its spot. A pin lifts and its marker widens on hover. Local and useful. Suits area guides, relocation and community experts.",
    enter: "opacity: 0; translate: 0 -26px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { position: relative; isolation: isolate; background: var(--primary-light-bg); overflow: clip; }
${root}::before { ${streets(mix("primary-dark", 11))} }
${grid} { gap: 76px; max-width: 1080px; padding: 10px 0 60px; }
${card()} { padding: 11px 11px 0; background: var(--primary-light); box-shadow: ${paperShadow}; }
${photo()} { z-index: 1; aspect-ratio: 4/3; }
${title()} { position: relative; z-index: 1; padding: 17px 8px 19px; font-size: 21px; letter-spacing: 0.03em; text-align: center; }
${card()}::before { content: ""; display: block; position: absolute; left: 50%; bottom: -14px; width: 28px; height: 28px; margin-left: -14px; rotate: 45deg; background: var(--primary-light); }
${card()}::after { content: ""; display: block; position: absolute; left: 50%; bottom: -54px; width: 46px; height: 46px; margin-left: -23px; background: radial-gradient(circle, var(--accent-button) 7px, transparent 8px 13px, var(--accent-button) 13.5px 14.5px, transparent 15px 21px, ${mix("accent-button", 45)} 21.5px 22.5px, transparent 23px); }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 84px 52px; align-items: start; }
  ${card(":nth-child(3n+1)")} { margin-top: 44px; }
  ${card(":nth-child(3n+2)")} { margin-top: 156px; }
  ${photo(":nth-child(3n+2)")} { aspect-ratio: 1/1; }
}`,
    motion: ({ card, hover }) => `
${card()}::after { transition: transform 0.4s ease; }
${hover()} { transform: translateY(-9px); }
${hover()}::after { transform: translateY(9px) scale(1.3); }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { display: flex; flex-direction: column; align-items: center; text-align: center; }
${H}::before { content: ""; width: 330px; height: 190px; margin-bottom: 20px; background: ${mix("primary-light", 88)}; ${pin} }
${name} { margin: 12px 0 10px; font-size: 62px; font-weight: 400; line-height: 1.05; letter-spacing: 0.03em; }
${tagline} { margin-bottom: 26px; }
@media (max-width: 768px) { ${H} { padding: 0 20px; } ${H}::before { width: 240px; height: 138px; } ${name} { font-size: 38px; } ${buttons} { align-self: stretch; } }`,
    profile: `
${profileStart}
${P} { position: relative; isolation: isolate; padding: 72px 30px 96px; background: var(--primary-light-bg); overflow: clip; }
${P}::before { ${streets(mix("primary-dark", 11))} }
${P} .profile__inner { gap: 64px; max-width: 1080px; align-items: start; }
${P} .profile__media { max-width: none; padding: 16px; background: var(--primary-light); box-shadow: ${paperShadow}; }
${P} .profile__media::before { content: ""; position: absolute; left: 50%; bottom: -17px; width: 36px; height: 36px; margin-left: -18px; rotate: 45deg; background: var(--primary-light); }
${P} .profile__media::after { content: ""; position: absolute; left: 50%; bottom: -72px; width: 60px; height: 60px; margin-left: -30px; background: radial-gradient(circle, var(--accent-button) 9px, transparent 10px 17px, var(--accent-button) 17.5px 18.5px, transparent 19px 27px, ${mix("accent-button", 45)} 27.5px 28.5px, transparent 29px); }
${P} .profile__image { position: relative; z-index: 1; aspect-ratio: 1/1; }
${P} .profile__content { margin-top: 110px; padding: 44px; background: var(--primary-light); box-shadow: ${paperShadow}; }
${P} .profile__title { margin: 14px 0 18px; font-size: 38px; font-weight: 400; line-height: 1.14; }
${P} p.profile__actions { margin-top: 28px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); } }
@media (max-width: 992px) {
  ${P} { padding: 40px 20px 48px; }
  ${P} .profile__inner { gap: 88px; }
  ${P} .profile__media { width: 100%; max-width: 400px; }
  ${P} .profile__content { max-width: 560px; margin: 0 auto; padding: 32px 24px; text-align: center; }
  ${P} .profile__title { font-size: 30px; }
}`,
  },

  "open-house-invitation": {
    title: "Open House Invitation",
    about: "An envelope drawn in fine lines: the flap folds down from the top edge and the words are written below it.",
    summary: "Photos slip out of open envelopes sealed with a dot of wax, titles written on the front. The photo slides up on hover. Personal and refined. Suits luxury open houses and by-appointment brands.",
    enter: "opacity: 0; translate: 0 26px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 60px; max-width: 1160px; padding: 36px 0 26px; }
${card()} { isolation: isolate; filter: drop-shadow(0 14px 14px ${mix("primary-dark", 26)}); }
${card()}::before { content: ""; display: block; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; height: 206px; background: linear-gradient(180deg, ${mix("primary-dark", 34)}, transparent 46%), var(--accent-tag); }
${photo()} { width: 84%; margin: 0 auto; aspect-ratio: 1/1; border: 9px solid var(--primary-light); }
${title()} { position: relative; display: flex; align-items: center; justify-content: center; height: 206px; margin-top: -104px; padding: 112px 20px 12px; background: var(--primary-light); clip-path: polygon(0 0, 50% 40%, 100% 0, 100% 100%, 0 100%); font-size: 24px; font-style: italic; ${plain} line-height: 1.2; letter-spacing: 0; text-align: center; }
${title()}::before { content: ""; display: block; position: absolute; left: 50%; top: 84px; width: 32px; height: 32px; margin-left: -16px; background: radial-gradient(circle, transparent 7px, ${mix("primary-light", 55)} 7.5px 8.5px, transparent 9px), radial-gradient(circle, var(--accent-button) 15px, transparent 15.6px); }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 64px 44px; } }`,
    motion: ({ photo, hover }) => `
${photo()} { transition: transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1); }
${hover()} ${photo.inside} { transform: translateY(-16px); }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; width: calc(100% - 60px); max-width: 800px; min-height: 480px; padding: 186px 60px 40px; border: 1.5px solid var(--border-light-active); text-align: center; }
${H}::before { content: ""; position: absolute; left: 0; right: 0; top: 0; height: 158px; pointer-events: none; background: var(--border-light-active); ${drawing(800, 158, line("M0 0L400 156L800 0"), true)} }
${H}::after { content: ""; position: absolute; left: 50%; top: 134px; width: 46px; height: 46px; margin-left: -23px; background: radial-gradient(circle, var(--border-light-active) 4px, transparent 4.8px 13px, var(--border-light-active) 13.6px 14.6px, transparent 15.2px 20px, var(--border-light-active) 20.6px 21.8px, transparent 22.4px); }
${brand} { margin-top: 8px; }
${name} { margin: 14px 0 8px; ${serif} font-size: 58px; font-style: italic; font-weight: 400; line-height: 1.06; letter-spacing: 0; ${plain} }
${tagline} { margin-bottom: 26px; font-size: 20px; }
@media (max-width: 768px) {
  ${H} { width: calc(100% - 32px); min-height: 420px; padding: 134px 22px 24px; }
  ${H}::before { height: 96px; }
  ${H}::after { top: 73px; }
  ${name} { font-size: 38px; }
  ${tagline} { font-size: 18px; }
  ${buttons} { align-self: stretch; }
}`,
    profile: `
${profileStart}
${P} { padding: 64px 30px 80px; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 84px; max-width: 1080px; }
${P} .profile__media { max-width: none; isolation: isolate; padding: 0 9% 64px; filter: drop-shadow(0 18px 18px ${mix("primary-dark", 28)}); }
${P} .profile__media::before { content: ""; position: absolute; z-index: -1; left: 0; right: 0; bottom: 0; height: 280px; background: linear-gradient(180deg, ${mix("primary-dark", 34)}, transparent 46%), var(--accent-tag); }
${P} .profile__media::after { content: ""; position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; height: 280px; background: radial-gradient(circle at 50% 152px, var(--accent-button) 21px, transparent 21.7px), var(--primary-light); clip-path: polygon(0 0, 50% 44%, 100% 0, 100% 100%, 0 100%); }
${P} .profile__image { aspect-ratio: 4/5; border: 12px solid var(--primary-light); object-position: 50% 0; }
${P} .profile__content { text-align: center; }
${P} .profile__title { margin: 18px 0; ${serif} font-size: 44px; font-style: italic; font-weight: 400; line-height: 1.12; ${plain} }
${P} p.profile__bio { margin-inline: auto; }
${P} p.profile__actions { margin-top: 32px; }
@media (max-width: 992px) {
  ${P} { padding: 40px 20px 56px; }
  ${P} .profile__inner { gap: 40px; }
  ${P} .profile__media { width: 100%; max-width: 420px; padding-bottom: 50px; }
  ${P} .profile__media::before, ${P} .profile__media::after { height: 190px; }
  ${P} .profile__media::after { background: radial-gradient(circle at 50% 108px, var(--accent-button) 17px, transparent 17.7px), var(--primary-light); }
  ${P} .profile__title { font-size: 33px; }
}`,
  },

  "key-tags": {
    title: "Key Tags",
    about: "The name on an outlined key tag hanging from a ring at the side, with a house key beside it.",
    summary: "Photos on key tags hanging from hooks, each with a house key behind it. They swing gently on hover. The moment of handing over the keys. Suits first-home buyers, rentals and friendly teams.",
    enter: "opacity: 0; translate: 0 -20px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { gap: 44px; max-width: 1100px; padding: 26px 16px 30px; }
${card()} { isolation: isolate; padding: 144px 18px 0; transform-origin: 50% 7px; filter: drop-shadow(0 12px 12px ${mix("primary-dark", 26)}); }
${card()}::before { content: ""; display: block; position: absolute; left: 50%; top: 0; width: 16px; height: 112px; margin-left: -8px; background: radial-gradient(circle at 50% 7px, var(--primary-dark) 6.4px, transparent 7px), linear-gradient(var(--primary-dark) 0 0) 50% 8px / 2px 100% no-repeat; }
${card()}::after { content: ""; display: block; position: absolute; z-index: -1; inset: 78px 0 0; background: radial-gradient(circle at 50% 34px, transparent 11px, ${mix("primary-dark", 55)} 11.5px 14px, var(--primary-light) 14.6px); clip-path: polygon(24% 0, 76% 0, 100% 74px, 100% 100%, 0 100%, 0 74px); }
${photo()} { aspect-ratio: 1/1; }
${title()} { padding: 20px 4px 24px; font-size: 22px; letter-spacing: 0.03em; text-align: center; }
${title()}::before { content: ""; display: block; position: absolute; z-index: -2; left: calc(50% - 20px); top: -10px; width: 40px; height: 100px; transform-origin: 50% 18%; rotate: -48deg; background: var(--accent-button); ${key} }
${wide} { ${grid} { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 56px 54px; align-items: start; } ${card(":nth-child(3n+2)")} { margin-top: 52px; } }`,
    motion: ({ hover }) => `
${hover()} { animation: gsm-swing 1.7s ease-in-out; }
@keyframes gsm-swing { 22% { transform: rotate(1.8deg); } 50% { transform: rotate(-1.2deg); } 76% { transform: rotate(0.6deg); } }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; isolation: isolate; width: 760px; max-width: calc(100% - 120px); margin: 0 auto; padding: 48px 56px 50px 176px; text-align: left; }
${H}::before { content: ""; position: absolute; z-index: -1; inset: 0; pointer-events: none; background: var(--border-light-active); ${drawing(760, 330, line("M100 1H759V329H100L1 236V94Z", 2), true)} }
${H}::after { content: ""; position: absolute; left: 44px; top: calc(50% - 22px); width: 76px; height: 190px; pointer-events: none; background: ${mix("primary-light", 86)}; ${drawing(76, 190, `<circle cx='38' cy='22' r='19' fill='none' stroke='#000' stroke-width='2.4'/><path transform='translate(8 34) rotate(-12 30 10)' fill-rule='evenodd' d='M30 2a26 26 0 0 1 6 51v89l-6 6-6-6v-4h-14v-10h8v-8h-10v-10h16V53a26 26 0 0 1 6-51zm0 9a9 9 0 1 0 0 18 9 9 0 0 0 0-18z'/>`)} }
${name} { margin: 12px 0 10px; font-size: 56px; font-weight: 400; line-height: 1.06; letter-spacing: 0.02em; }
${tagline} { margin-bottom: 26px; font-size: 20px; }
${buttons} { flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { width: calc(100% - 36px); max-width: none; padding: 150px 26px 28px; text-align: center; }
  ${H}::before { ${drawing(340, 420, line("M88 1H252L339 84V419H1V84Z", 2), true)} }
  ${H}::after { left: calc(50% - 26px); top: 14px; width: 52px; height: 130px; }
  ${name} { font-size: 35px; }
  ${tagline} { font-size: 18px; }
}`,
    profile: `
${profileStart}
${P} { padding: 72px 30px 84px; background: var(--primary-light-bg); overflow-x: clip; filter: none; }
${P} .profile__inner { position: relative; isolation: isolate; gap: 56px; max-width: 1080px; padding: 44px 60px 44px 190px; filter: drop-shadow(0 18px 18px ${mix("primary-dark", 26)}); }
${P} .profile__inner::before { content: ""; position: absolute; z-index: -1; inset: 0; background: radial-gradient(circle at 78px 50%, transparent 17px, ${mix("primary-dark", 55)} 17.6px 21px, var(--primary-light) 21.6px); clip-path: polygon(130px 0, 100% 0, 100% 100%, 130px 100%, 0 70%, 0 30%); }
${P} .profile__inner::after { content: ""; position: absolute; left: 46px; top: calc(50% - 22px); width: 64px; height: 160px; transform-origin: 50% 14%; rotate: -10deg; background: var(--accent-button); ${key} }
${P} .profile__media { max-width: none; }
${P} .profile__image { aspect-ratio: 4/5; }
${P} .profile__title { margin: 16px 0 18px; font-size: 38px; font-weight: 400; line-height: 1.14; }
${P} p.profile__actions { margin-top: 28px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); } }
@media (max-width: 992px) {
  ${P} { padding: 48px 20px 56px; }
  ${P} .profile__inner { gap: 28px; max-width: 460px; padding: 124px 28px 34px; }
  ${P} .profile__inner::before { background: radial-gradient(circle at 50% 56px, transparent 15px, ${mix("primary-dark", 55)} 15.6px 18.6px, var(--primary-light) 19.2px); clip-path: polygon(26% 0, 74% 0, 100% 110px, 100% 100%, 0 100%, 0 110px); }
  ${P} .profile__inner::after { left: calc(50% - 21px); top: 42px; width: 42px; height: 104px; rotate: -68deg; }
  ${P} .profile__media { width: 100%; }
  ${P} .profile__image { aspect-ratio: 1/1; }
  ${P} .profile__content { text-align: center; }
  ${P} .profile__title { font-size: 30px; }
}`,
  },

  "coffee-table-books": {
    title: "Coffee Table Books",
    about: "The heading is laid out like a book cover: brokerage down the spine, name and tagline on the front.",
    summary: "Photos are the covers of design books standing on a shelf, titles down the spines. A book is pulled up slightly on hover. Cultured and calm. Suits interior-led homes and high-end agents.",
    enter: "opacity: 0; translate: 0 -22px;",
    gallery: ({ root, grid, card, photo, title }) => `
${root} { background: var(--primary-light); overflow-x: clip; }
${grid} { gap: 56px; max-width: 1120px; padding: 38px 0 34px; }
${card()} { display: grid; grid-template-columns: auto minmax(0, 1fr); padding: 0 34px 0 6px; }
${photo()} { grid-column: 2; grid-row: 1; height: 400px; box-shadow: inset 8px 0 8px -6px ${mix("primary-dark", 60)}, 3px -3px 0 var(--primary-light), 3px -3px 0 1px ${mix("primary-dark", 30)}, 6px -6px 0 var(--primary-light), 6px -6px 0 1px ${mix("primary-dark", 30)}, 9px -9px 0 var(--primary-light), 9px -9px 0 1px ${mix("primary-dark", 40)}, 22px 0 26px -6px ${mix("primary-dark", 45)}; }
${title()} { grid-column: 1; grid-row: 1; display: flex; align-items: center; justify-content: flex-start; min-width: 62px; max-width: 96px; height: 400px; padding: 26px 12px; background: linear-gradient(90deg, ${mix("primary-dark-bg", 0)}, ${mix("primary-light", 14)} 45%, transparent), var(--primary-dark-bg); color: var(--typography-light); writing-mode: vertical-rl; rotate: 180deg; font-size: 21px; letter-spacing: 0.08em; line-height: 1.2; text-align: right; }
${card()}::after { content: ""; display: block; position: absolute; z-index: 1; left: -28px; right: -28px; bottom: -12px; height: 12px; background: var(--accent-tag); box-shadow: 0 10px 14px -4px ${mix("primary-dark", 40)}; }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 76px 0; align-items: end; }
  ${photo(":nth-child(3n+1)")}, ${title(":nth-child(3n+1)")} { height: 470px; }
  ${photo(":nth-child(3n+2)")}, ${title(":nth-child(3n+2)")} { height: 400px; }
  ${photo(":nth-child(3n)")}, ${title(":nth-child(3n)")} { height: 436px; }
}`,
    motion: ({ photo, title, hover }) => `
${title()} { transition: translate 0.45s ease; }
${hover()} ${photo.inside} { transform: translateY(-10px); }
${hover()} ${title.inside} { translate: 0 -10px; }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: grid; grid-template-columns: 92px minmax(0, 1fr); grid-template-rows: 1fr auto auto; width: 660px; max-width: calc(100% - 90px); min-height: 460px; margin: 0 auto 0 max(40px, calc(50% - 535px)); padding: 0; border: 1.5px solid var(--border-light-active); text-align: left; }
${H}::before { content: ""; position: absolute; left: 92px; top: 0; bottom: 0; width: 7px; border: solid var(--border-light-active); border-width: 0 1.5px; }
${H}::after { content: ""; position: absolute; inset: -13px -13px 12px 12px; pointer-events: none; border: solid var(--border-light-inactive); border-width: 1.5px 1.5px 0 0; }
${brand} { grid-column: 1; grid-row: 1 / -1; display: flex; align-items: center; justify-content: center; writing-mode: vertical-rl; rotate: 180deg; max-height: 440px; text-align: center; }
${name} { grid-column: 2; grid-row: 1; padding: 44px 44px 20px 48px; font-size: 64px; font-weight: 400; line-height: 1.04; letter-spacing: 0.01em; }
${tagline} { grid-column: 2; grid-row: 2; padding: 0 44px 24px 48px; }
${buttons} { grid-column: 2; grid-row: 3; padding: 0 44px 44px 48px; flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { grid-template-columns: 52px minmax(0, 1fr); width: calc(100% - 44px); max-width: none; min-height: 420px; margin: 0 26px 0 18px; }
  ${H}::before { left: 52px; }
  ${name} { padding: 30px 18px 16px 26px; font-size: clamp(30px, 9.4vw, 40px); }
  ${tagline} { padding: 0 18px 20px 26px; font-size: 19px; }
  ${buttons} { padding: 0 18px 22px 26px; }
}`,
    profile: `
${profileStart}
${P} { padding: 72px 0 60px; }
${P} .profile__inner { position: relative; gap: 84px; max-width: 1060px; padding: 0 30px; align-items: end; }
${P} .profile__inner::after { content: ""; position: absolute; left: 0; right: 0; bottom: -14px; height: 14px; background: var(--accent-tag); box-shadow: 0 12px 16px -4px ${mix("primary-dark", 40)}; }
${P} .profile__media { max-width: none; padding-left: 58px; background: linear-gradient(90deg, transparent, ${mix("primary-light", 14)} 26px, transparent 58px), var(--primary-dark-bg); box-shadow: 4px -4px 0 var(--primary-light), 4px -4px 0 1px ${mix("primary-dark", 30)}, 8px -8px 0 var(--primary-light), 8px -8px 0 1px ${mix("primary-dark", 30)}, 12px -12px 0 var(--primary-light), 12px -12px 0 1px ${mix("primary-dark", 40)}, 30px 0 34px -8px ${mix("primary-dark", 45)}; }
${P} .profile__image { aspect-ratio: 4/5; }
${P} .profile__content { align-self: center; padding: 20px 0 56px; }
${P} .profile__title { margin: 16px 0 20px; font-size: 42px; font-weight: 400; line-height: 1.12; }
${P} p.profile__actions { margin-top: 30px; }
@media (min-width: 993px) { ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); } }
@media (max-width: 992px) {
  ${P} { padding: 48px 0 40px; }
  ${P} .profile__inner { gap: 0; padding: 0 20px; }
  ${P} .profile__inner::after { display: none; }
  ${P} .profile__media { width: calc(100% - 24px); max-width: 380px; padding-left: 42px; }
  ${P} .profile__content { padding: 34px 0 0; border-top: 14px solid var(--accent-tag); text-align: center; }
  ${P} .profile__title { font-size: 32px; }
  ${P} p.profile__bio { margin-inline: auto; }
}`,
  },

  staircase: {
    title: "Staircase",
    about: "A staircase drawn in one line climbs the right side of the video; the words stay straight and easy to read on the left.",
    summary: "Photos climb a staircase drawn in one fine line, each a step higher than the last. Architectural and quiet. Suits townhouses, architects and move-up buyers.",
    enter: "opacity: 0; translate: 0 30px;",
    gallery: ({ root, grid, cell, card, photo, title, zoom }) => `
${root} { background: var(--primary-light); overflow-x: clip; }
${grid} { gap: 34px; max-width: 1140px; padding: 28px 0 12px; }
${card()} { display: flex; flex-direction: column; }
${photo()} { aspect-ratio: 1/1; }
${title()} { padding: 20px 0 6px 20px; border: solid var(--border-dark-active); border-width: 3px 0 0 3px; font-size: 23px; letter-spacing: 0.03em; text-align: left; }
${zoom()}
${narrow} { ${cell(":nth-child(3n+2)")} { margin-left: 9%; } ${cell(":nth-child(3n)")} { margin-left: 18%; } }
${wide} {
  ${grid} { grid-template-columns: repeat(auto-fit, minmax(30%, 1fr)); gap: 60px 0; align-items: end; }
  ${photo()} { width: calc(100% - 44px); margin: 0 22px; aspect-ratio: 5/6; }
  ${title()} { min-height: 82px; padding: 22px 22px 0; font-size: 25px; }
  ${title(":nth-child(3n+2)")} { min-height: 182px; }
  ${title(":nth-child(3n)")} { min-height: 282px; }
}`,
    heading: (t) => `${place(t, "flex-end")}
${headingStart}
${H} { position: relative; min-height: 460px; display: flex; flex-direction: column; justify-content: flex-end; align-items: flex-start; padding-bottom: 20px; text-align: left; }
${H}::before { content: ""; position: absolute; right: 0; bottom: 0; width: 47%; height: 430px; pointer-events: none; background: var(--border-light-active); ${drawing(520, 430, line(treads(6, 520, 430), 2) + line(Array.from({ length: 6 }, (_, i) => { const x = Math.round(((i + 0.5) * 520) / 6); const y = Math.round(430 - ((i + 1) * 430) / 7); return `M${x} ${y}V${y - 58}`; }).join("") + "M43 311L477 4", 1.2), true)} }
${brand}, ${name}, ${tagline}, ${buttons} { max-width: 50%; }
${name} { margin: 14px 0 12px; font-size: 66px; font-weight: 400; line-height: 1.04; }
${tagline} { margin-bottom: 28px; }
${buttons} { flex-wrap: wrap; }${leftButtons}
@media (max-width: 768px) {
  ${H} { min-height: 0; align-items: stretch; padding: 0 20px 10px; }
  ${H}::before { position: static; width: 78%; height: 170px; margin: 0 0 22px auto; }
  ${brand}, ${name}, ${tagline}, ${buttons} { max-width: 100%; }
  ${name} { font-size: 40px; }
  ${tagline} { margin-bottom: 22px; }
}`,
    profile: `
${profileStart}
${P} { padding: 64px 0; }
${P} .profile__inner { gap: 0; max-width: 1140px; padding: 0 30px; align-items: end; }
${P} .profile__media { max-width: none; padding: 0 28px; }
${P} .profile__media::after { content: ""; position: absolute; left: 0; right: 0; bottom: -3px; height: 3px; background: var(--border-dark-active); }
${P} .profile__image { aspect-ratio: 4/5; }
${P} .profile__title { font-size: 38px; font-weight: 400; line-height: 1.14; }
@media (min-width: 993px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1.05fr) minmax(0, 2fr); }
  ${P} .profile__content { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: 130px auto 1fr auto; }
  ${P} p.profile__pretitle { grid-column: 1; grid-row: 2; padding: 26px 24px 14px; border: solid var(--border-dark-active); border-width: 3px 0 0 3px; }
  ${P} .profile__title { grid-column: 1; grid-row: 3 / span 2; min-height: 190px; padding: 0 24px 20px; border-left: 3px solid var(--border-dark-active); }
  ${P} p.profile__bio { grid-column: 2; grid-row: 1 / span 3; padding: 26px 0 26px 28px; border: solid var(--border-dark-active); border-width: 3px 0 0 3px; }
  ${P} p.profile__actions { grid-column: 2; grid-row: 4; padding-left: 28px; border-left: 3px solid var(--border-dark-active); }
}
@media (max-width: 992px) {
  ${P} { padding: 32px 0 48px; }
  ${P} .profile__inner { padding: 0 20px; }
  ${P} .profile__media { width: 100%; max-width: 420px; }
  ${P} .profile__content { text-align: left; padding: 28px 0 0 24px; border: solid var(--border-dark-active); border-width: 3px 0 0 3px; }
  ${P} .profile__title { margin: 14px 0 18px; font-size: 31px; }
  ${P} p.profile__actions { margin-top: 26px; }
}`,
  },

  "property-magazine": {
    title: "Property Magazine",
    about: "The video is a magazine cover: masthead name centered at the top, cover lines at the foot, the middle left clear.",
    summary: "An open property magazine: a cover photo under its own headline, then the contents page listing the rest with small photos. Editorial and trustworthy. Suits established brokerages and content-rich sites.",
    enter: "opacity: 0; translate: 0 18px;",
    gallery: ({ root, grid, cell, card, photo, title, zoom }) => `
${root} { background: var(--primary-light-bg); overflow-x: clip; }
${grid} { max-width: 1100px; padding: 26px 24px; background: var(--primary-light); box-shadow: ${paperShadow}; }
${card()} { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); align-items: center; gap: 24px; padding: 20px 0; border-top: 1px solid ${mix("primary-dark", 32)}; }
${photo()} { aspect-ratio: 4/3; }
${title()} { font-size: clamp(20px, 2.3vw, 29px); line-height: 1.16; text-align: left; }
${card(":first-child")} { grid-template-columns: minmax(0, 1fr); gap: 16px; align-content: start; padding: 0 0 24px; border-top: 0; }
${title(":first-child")} { order: -1; padding-bottom: 14px; border-bottom: 1px solid var(--border-dark-active); font-size: clamp(34px, 5vw, 60px); line-height: 1; letter-spacing: 0.02em; text-align: center; }
${zoom()}
${wide} {
  ${grid} { grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr); column-gap: 88px; padding: 44px; background: linear-gradient(90deg, transparent, ${mix("primary-dark", 12)} 49.9%, ${mix("primary-dark", 12)} 50.1%, transparent) 53.4% 0 / 60px 100% no-repeat, var(--primary-light); }
  ${cell()} { grid-column: 2; }
  ${cell(":first-child")} { grid-column: 1; }
${[3, 4, 5, 6].map((n) => `  ${cell(`:first-child:nth-last-child(${n})`)} { grid-row: span ${n - 1}; }`).join("\n")}
  ${photo(":first-child")} { aspect-ratio: 5/6; }
  ${card(":first-child")} { padding: 0; }
  ${card(":nth-child(2)")} { border-top: 1px solid var(--border-dark-active); }
}`,
    motion: ({ title, hover }) => `
${title()} { transition: translate 0.5s ease; }
${hover(":nth-child(n+2)")} ${title.inside} { translate: 8px 0; }`,
    heading: (t) => `${place(t, "center")}
${headingStart}
${H} { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; grid-template-rows: auto auto 1fr; width: calc(100% - 60px); max-width: 1070px; min-height: 500px; padding: 26px 40px 34px; border: 1.5px solid var(--border-light-active); text-align: center; }
${brand} { grid-column: 1 / -1; grid-row: 1; padding-bottom: 18px; border-bottom: 1px solid var(--border-light-active); }
${name} { grid-column: 1 / -1; grid-row: 2; padding-top: 22px; font-size: clamp(60px, 8.4vw, 112px); font-weight: 400; line-height: 0.98; letter-spacing: 0.01em; }
${tagline} { grid-column: 1; grid-row: 3; align-self: end; max-width: 380px; font-size: 24px; text-align: left; }
${buttons} { grid-column: 2; grid-row: 3; align-self: end; }
@media (max-width: 992px) {
  ${H} { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto 1fr auto; width: calc(100% - 32px); padding: 20px 20px 24px; }
  ${name} { font-size: clamp(38px, 11.4vw, 84px); }
  ${tagline} { max-width: none; padding: 60px 0 20px; font-size: 20px; text-align: center; }
  ${buttons} { grid-column: 1; grid-row: 4; }
}`,
    profile: `
${profileStart}
${P} { padding: 56px 30px 72px; background: var(--primary-light-bg); }
${P} .profile__inner { gap: 0 48px; max-width: 1100px; align-items: start; padding: 48px; background: var(--primary-light); box-shadow: ${paperShadow}; }
${P} .profile__media { max-width: none; }
${P} .profile__image { aspect-ratio: 4/5; }
${P} .profile__title { font-size: 62px; font-weight: 400; line-height: 1.02; }
${P} p.profile__bio::first-letter { float: left; padding: 5px 12px 0 0; ${serif} font-size: 66px; line-height: 0.8; color: var(--accent-button); }
@media (min-width: 993px) {
  ${P} .profile__inner { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); grid-template-rows: auto auto auto 1fr; }
  ${P} .profile__content { display: contents; }
  ${P} p.profile__pretitle { grid-column: 1 / -1; grid-row: 1; padding-bottom: 14px; border-bottom: 1px solid var(--border-dark-active); text-align: center; }
  ${P} .profile__title { grid-column: 1 / -1; grid-row: 2; padding: 26px 0 32px; text-align: center; }
  ${P} .profile__media { grid-column: 1; grid-row: 3 / span 2; }
  ${P} p.profile__bio { grid-column: 2; grid-row: 3; padding-top: 22px; border-top: 1px solid var(--border-dark-inactive); font-size: 18px; }
  ${P} p.profile__actions { grid-column: 2; grid-row: 4; padding-top: 30px; }
}
@media (max-width: 992px) {
  ${P} { padding: 32px 16px 48px; }
  ${P} .profile__inner { gap: 28px; max-width: 560px; padding: 24px; }
  ${P} .profile__media { width: 100%; }
  ${P} .profile__content { text-align: left; }
  ${P} .profile__title { margin: 12px 0 18px; font-size: 38px; }
  ${P} p.profile__actions { margin-top: 26px; }
}`,
  },
};
