// Social media links: spotting template defaults (facebook.com, instagram.com/username …) that
// mean the client's own profile was never filled in, and the networks that can't be checked.

const NETWORKS: [RegExp, string][] = [
  [/(^|\.)(facebook|fb)\.com$/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(twitter|x)\.com$/, "X (Twitter)"],
  [/(^|\.)linkedin\.com$/, "LinkedIn"],
  [/(^|\.)youtube\.com$/, "YouTube"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)pinterest\.[a-z.]+$/, "Pinterest"],
  [/(^|\.)threads\.(net|com)$/, "Threads"],
  [/(^|\.)snapchat\.com$/, "Snapchat"],
  [/(^|\.)(wa\.me|whatsapp\.com)$/, "WhatsApp"],
];

/** The social network a link points to, or null. */
export function socialNetwork(url: string): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  return NETWORKS.find(([re]) => re.test(host))?.[1] ?? null;
}

// Share buttons ("post this listing"): they open the network's share box, which asks to log in.
const SHARE_PATH = /^\/(intent\/(tweet|post)|share|sharer(\.php)?|sharing\/share-offsite|shareArticle|dialog\/(share|feed)|pin\/create\/button|send)\/?$/i;

/** Whether a link is a share button rather than a link to a profile. */
export function isShareLink(url: string): boolean {
  if (!socialNetwork(url)) return false;
  return SHARE_PATH.test(new URL(url).pathname.replace(/\/{2,}/g, "/"));
}

// Paths that are not anyone's profile: the network's home, bare section roots, its own account.
const BARE_SECTIONS = /^\/(home(\.php)?|pages|people|profile(\.php)?|groups|company|school|in|pub|user|users|channel|c|@|pin|explore|accounts|search|login|signup)\/?$/i;
const OWN_ACCOUNTS = /^\/(@?)(facebook|instagram|twitter|x|linkedin|company\/linkedin|youtube|tiktok|pinterest|threads|snapchat|whatsapp)\/?$/i;
const PLACEHOLDER = /^(your|my|the|client|agent)?[-_]?(page|profile|name|user(name)?|handle|account|company|channel|business|link|url|id)$|^(example|placeholder|test|xxx+|username|handle)$/i;

/**
 * Why a social link looks like a template default instead of the client's own profile,
 * or null when it looks like a real profile.
 */
export function defaultSocialReason(url: string): string | null {
  const network = socialNetwork(url);
  if (!network || isShareLink(url)) return null;
  const u = new URL(url);
  let path = u.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // keep it as written
  }
  path = path.replace(/\/{2,}/g, "/");
  if (path === "/" || path === "") {
    // facebook.com/profile.php?id=… and wa.me/?phone=… carry the profile in the query.
    if (/[?&](id|phone)=\d/.test(u.search)) return null;
    return `default ${network} link (just the home page)`;
  }
  if (path === "/profile.php" && /[?&]id=\d/.test(u.search)) return null;
  if (BARE_SECTIONS.test(path)) return `default ${network} link (no profile in it)`;
  if (OWN_ACCOUNTS.test(path)) return `default ${network} link (${network}'s own page)`;
  const last = path.split("/").filter(Boolean).pop()?.replace(/^@/, "") ?? "";
  if (PLACEHOLDER.test(last)) return `default ${network} link (placeholder “${last}”)`;
  return null;
}

/**
 * Networks that show the same page whether a profile exists or not to anyone not logged in,
 * so a plain request can't confirm them. The link route asks again in a real browser (TikTok:
 * its embed API); this list is used when that couldn't tell either. X, YouTube and LinkedIn
 * answer 404 for missing profiles; Pinterest is read by the link route.
 */
export const UNCHECKABLE_SOCIAL = new Set(["Facebook", "Instagram", "TikTok", "Threads", "Snapchat"]);
