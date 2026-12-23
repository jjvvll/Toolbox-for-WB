// The designs from the LP folder, written by scripts/import-lp.mjs. One file per template,
// loaded only when that template is shown.

import type { SiteTemplate } from "../../sections/lib/template";

export type GroupId = "photo" | "homes" | "styles" | "lowest" | "middle" | "premium" | "moods" | "effects" | "logo" | "logo-hover" | "layouts";

export type Design = {
  id: string;
  name: string;
  /** CSS added to the original gallery style menu. */
  gallery: string;
  /** CSS for the matching heading and profile; logo designs have neither. */
  heading?: string;
  profile?: string;
};

export type ThemeData = {
  /** The templated site's own gallery style menu. */
  original: { html: string; css: string };
  headingHtml: string;
  profileHtml: string;
  groups: { id: GroupId; designs: Design[] }[];
};

export const GROUP_LABELS: Record<GroupId, string> = {
  photo: "Photobook & more",
  homes: "Homes & listings",
  styles: "Gallery styles",
  lowest: "Lowest tier",
  middle: "Middle tier",
  premium: "Premium tier",
  moods: "Moods",
  effects: "Effects",
  logo: "Logo add-ons",
  "logo-hover": "Logo hover",
  layouts: "New layouts",
};

const LOADERS: Record<SiteTemplate, () => Promise<{ default: unknown }>> = {
  masterpiece: () => import("../data/masterpiece.json"),
  producer: () => import("../data/producer.json"),
  visionary: () => import("../data/visionary.json"),
};

export const loadThemeData = async (template: SiteTemplate) => (await LOADERS[template]()).default as ThemeData;
