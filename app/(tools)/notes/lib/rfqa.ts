// The "sending for RFQA" message for a note: its RFQA notes, its Front End and Client Folder links,
// the palette tool's current :root colors and the pages in the site's side menu.

import { fetchPage, parseHtml, pathKey, readStartPage } from "@/app/(tools)/audit/lib/audit";
import { paletteKey, savedRootColors } from "@/app/(tools)/color-palette/lib/saved-root";
import { hasWords } from "./convert";
import type { Note } from "./db";

export type RfqaParts = {
  /** The RFQA notes as list items (HTML); empty without any. */
  notes: string;
  frontEnd: string;
  clientFolder: string;
  colors: string[];
  pages: string[];
  /** Why the pages couldn't be read, if they couldn't. */
  pagesError: string;
};

const withScheme = (url: string) => (/^https?:\/\//i.test(url) ? url : `https://${url}`);

/**
 * The page names in the site's side menu, read the same way as the Audit tool reads
 * the start page (which already skips Home Search and the search portal).
 */
export async function sideMenuPages(frontEnd: string): Promise<string[]> {
  const page = await fetchPage(withScheme(frontEnd));
  const read = readStartPage(parseHtml(page.body), page.url);
  if ("error" in read) throw new Error(read.error);
  const seen = new Set<string>();
  const names: string[] = [];
  for (const link of read.links) {
    if (link.source !== "Menu") continue;
    const key = pathKey(new URL(link.href).pathname);
    // The home page is always listed as "Home" (its menu link is often a logo, or has no text).
    const name = key === "/" ? "Home" : link.text || key;
    if (seen.has(key) || /^home search$/i.test(name)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

/** Reads everything the message needs; call it in the browser. */
export async function rfqaParts(note: Pick<Note, "id" | "links" | "rfqa">): Promise<RfqaParts> {
  const frontEnd = note.links?.frontEnd?.trim() ?? "";
  const clientFolder = note.links?.clientFolder?.trim() ?? "";
  let colors: string[] = [];
  try {
    colors = savedRootColors(localStorage.getItem(paletteKey(note.id)));
  } catch {
    // storage blocked
  }
  let pages: string[] = [];
  let pagesError = "";
  if (frontEnd) {
    try {
      pages = await sideMenuPages(frontEnd);
      if (!pages.length) pagesError = "No side menu links found on the Front End page.";
    } catch (e) {
      pagesError = `Couldn't read the Front End page: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return { notes: hasWords(note.rfqa) ? asItems(note.rfqa!) : "", frontEnd, clientFolder, colors, pages, pagesError };
}

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html").body;
const isList = (n: Node | null | undefined) => n?.nodeName === "UL" || n?.nodeName === "OL";

/** Editor HTML as it should be pasted: no highlights, empty lines or attributes, only the text, its formatting and its links. */
export function cleanHtml(html: string): string {
  const body = parse(html);
  body.querySelectorAll("mark").forEach((m) => m.replaceWith(...m.childNodes));
  // From the inside out, so a list with only empty bullets goes too.
  for (const el of [...body.querySelectorAll("p, li, ul, ol")].reverse()) if (!el.textContent?.trim()) el.remove();
  for (const li of body.querySelectorAll("li")) {
    const lines = [...li.children].filter((c) => c.tagName === "P");
    if (lines.length === 1) lines[0].replaceWith(...lines[0].childNodes);
  }
  for (const el of body.querySelectorAll("*")) for (const { name } of [...el.attributes]) if (name !== "href") el.removeAttribute(name);
  return body.innerHTML;
}

/** Notes as list items, also the lines that were written without a bullet. */
const asItems = (html: string) => [...parse(cleanHtml(html)).children].map((el) => (isList(el) ? el.innerHTML : el.textContent?.trim() ? `<li>${el.innerHTML}</li>` : "")).join("");

/** The message as plain text: "•" for bullets, and each link's address after its words. */
export function messageText(html: string): string {
  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
    if (node.nodeName === "BR") return "\n";
    const text = [...node.childNodes].map(inline).join("");
    if (node.nodeName === "P") return `${text} `;
    const url = node instanceof HTMLAnchorElement ? node.getAttribute("href") : null;
    if (!url || withScheme(text.trim()).replace(/\/$/, "") === url.replace(/\/$/, "")) return text;
    return /^(Front End|Client Folder)$/.test(text) ? `${text}: ${url}` : `${text} (${url})`;
  };
  const items = (list: Element, indent = ""): string[] =>
    [...list.children].flatMap((li, i) => [
      `${indent}${list.tagName === "OL" ? `${i + 1}.` : "•"} ${[...li.childNodes].filter((n) => !isList(n)).map(inline).join("").trim()}`,
      ...[...li.children].filter(isList).flatMap((l) => items(l, `${indent}   `)),
    ]);
  return [...parse(cleanHtml(html)).children].reduce((out, el) => {
    const text = isList(el) ? items(el).join("\n") : inline(el).trim();
    // A list goes right under its title.
    return out ? `${out}${isList(el) && !isList(el.previousElementSibling) ? "\n" : "\n\n"}${text}` : text;
  }, "");
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const href = (url: string) => esc(withScheme(url));

/** The whole message. The notes, and their heading, are only there when the note has some. */
export function rfqaHtml(p: RfqaParts): string {
  const link = (label: string, url: string) => (url ? `<a href="${href(url)}">${label}</a>` : label);
  const bullets = (list: string[]) => (list.length ? `<ul>${list.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "");
  return [
    "<p>Hi Team! Done implementing WD Build for this client, sending this for RFQA, please see notes below.</p>",
    p.notes && `<p>Notes</p><ul>${p.notes}</ul>`,
    `<p>${link("Front End", p.frontEnd)} | ${link("Client Folder", p.clientFolder)}</p>`,
    `<p>Color palette</p>${bullets(p.colors)}`,
    `<p>Pages Created</p>${bullets(p.pages)}`,
    "<p>Please let me know if there are any concerns. Thank you!<br>cc:</p>",
  ].join("");
}
