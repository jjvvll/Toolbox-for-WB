// Second opinion for links a plain request can't settle (bot walls, login walls, social
// networks that show the same empty page for real and missing profiles): open the link in a
// real headless Chrome and read what the page says. Uses the Chrome already installed on this
// computer (or CHROME_PATH). Where there is none, such as on Vercel, it is simply skipped.

import { existsSync } from "node:fs";
import type { Browser, Page } from "playwright-core";
import { assertPublic, isPrivateAddress } from "./safe-fetch";

export type BrowserVerdict = {
  /** ok: the page is there. missing: the site says it doesn't exist. unknown: still can't tell. */
  verdict: "ok" | "missing" | "unknown";
  status: number;
  note: string;
};

const CHROME_PATHS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
];

const chromePath = () => CHROME_PATHS.find((p) => p && existsSync(p));

/** Whether this server can run browser checks. */
export const browserAvailable = () => !process.env.VERCEL && !!chromePath();

const MAX_PAGES = 3;
const IDLE_CLOSE_MS = 60_000;
const NAV_TIMEOUT_MS = 20_000;

let browser: Promise<Browser> | null = null;
let active = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
const queue: (() => void)[] = [];

async function getBrowser(): Promise<Browser> {
  browser ??= import("playwright-core").then(({ chromium }) =>
    chromium.launch({ executablePath: chromePath(), headless: true }).then((b) => {
      b.on("disconnected", () => (browser = null));
      return b;
    }),
  );
  browser.catch(() => (browser = null));
  return browser;
}

async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (idleTimer) clearTimeout(idleTimer);
  if (active >= MAX_PAGES) await new Promise<void>((r) => queue.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    queue.shift()?.();
    if (active === 0 && !queue.length) {
      idleTimer = setTimeout(() => browser?.then((b) => b.close()).catch(() => {}), IDLE_CLOSE_MS);
    }
  }
}

// Every request the page makes must go to a public address, like the plain link check.
const publicHosts = new Map<string, Promise<boolean>>();
const isPublic = (url: URL) => {
  const key = `${url.protocol}//${url.host}`;
  let p = publicHosts.get(key);
  if (!p) {
    p = assertPublic(url).then(() => true, () => false);
    publicHosts.set(key, p);
  }
  return p;
};
const SKIP_TYPES = new Set(["image", "media", "font", "stylesheet"]);

/** Bot and login walls: the page shown isn't the one linked. */
const WALL_TITLE = /^(just a moment|attention required|access denied|please wait|security check|verify you are human|log ?in|sign ?in)\b|captcha/i;
const MISSING_TEXT = /(page|profile|content|account|user) (isn't|is not|isn’t) available|this (page|account) (doesn't|does not|doesn’t) exist|page not found|404 not found|couldn't find this account|user not found/i;

export async function browserCheck(url: string, network: string | null): Promise<BrowserVerdict> {
  if (!browserAvailable()) return { verdict: "unknown", status: 0, note: "no browser on this server" };
  return slot(async () => {
    const b = await getBrowser();
    const context = await b.newContext({ locale: "en-US", viewport: { width: 1280, height: 900 } });
    let page: Page | null = null;
    try {
      page = await context.newPage();
      await page.route("**/*", async (route) => {
        const req = route.request();
        if (SKIP_TYPES.has(req.resourceType())) return route.abort();
        let u: URL;
        try {
          u = new URL(req.url());
        } catch {
          return route.abort();
        }
        if (u.protocol === "data:" || u.protocol === "blob:") return route.continue();
        return (await isPublic(u)) ? route.continue() : route.abort();
      });
      const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
      // Chrome looks the name up again by itself, so check where it really went.
      const server = await res?.serverAddr().catch(() => null);
      if (server && isPrivateAddress(server.ipAddress.replace(/^\[|\]$/g, ""))) return { verdict: "unknown", status: 0, note: "that address isn't a public website" };
      const status = res?.status() ?? 0;
      if (status === 404 || status === 410) return { verdict: "missing", status, note: status === 410 ? "gone (410)" : "not found" };
      // Social pages fill in their title and text with scripts after loading.
      await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
      const title = (await page.title()).trim();
      const text = (await page.locator("body").innerText({ timeout: 3_000 }).catch(() => "")).slice(0, 20_000);
      return judge(network, status, title, text, page.url());
    } catch (err) {
      const timedOut = err instanceof Error && err.name === "TimeoutError";
      return { verdict: "unknown", status: 0, note: timedOut ? "the page didn't load in time" : "the browser couldn't open it" };
    } finally {
      await context.close().catch(() => {});
    }
  });
}

function judge(network: string | null, status: number, title: string, text: string, finalUrl: string): BrowserVerdict {
  const has = (re: RegExp) => re.test(title) || re.test(text);
  const loginPath = /\/(login|signin|sign-in|accounts\/login|authwall|checkpoint|uas\/login)\b/i.test(new URL(finalUrl).pathname);
  switch (network) {
    case "Instagram":
      // Real: "NASA (@nasa) • Instagram photos and videos". Missing: "Profile isn't available • Instagram".
      if (/isn't available|not available/i.test(title) || has(/Sorry, this page isn't available/i)) return { verdict: "missing", status, note: "Instagram says this profile isn't available" };
      if (/\(@[^)]+\)/.test(title)) return { verdict: "ok", status, note: "profile found" };
      break;
    case "Facebook":
      // Missing: "This content isn't available right now". Real: the page's name in the title.
      if (has(/content isn't available|page isn't available|isn't available right now/i)) return { verdict: "missing", status, note: "Facebook says this page isn't available" };
      if (title && !/^(facebook|log in|log into facebook)/i.test(title) && !loginPath) return { verdict: "ok", status, note: "page found" };
      break;
    case "Threads":
      // Real: "NASA (@nasa) • Threads". Missing: Threads shows its login page instead.
      if (/\(@[^)]+\)/.test(title)) return { verdict: "ok", status, note: "profile found" };
      if (/^threads\s*•\s*log in/i.test(title)) return { verdict: "missing", status, note: "Threads shows its login page instead of a profile, so it doesn't exist" };
      break;
  }
  if (status >= 400) return { verdict: "unknown", status, note: `the site answered ${status} in a browser too` };
  if (loginPath || WALL_TITLE.test(title)) return { verdict: "unknown", status, note: "a login or bot-check page came up" };
  if (MISSING_TEXT.test(title) || (text.length < 3000 && MISSING_TEXT.test(text))) return { verdict: "missing", status, note: "the page says it doesn't exist" };
  if (network) return { verdict: "unknown", status, note: `${network} showed a page, but not one that names a profile` };
  if (status >= 200 && status < 400) return { verdict: "ok", status, note: "opened in a browser" };
  return { verdict: "unknown", status, note: "no answer" };
}
