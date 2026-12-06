/** Pure breadcrumb-trail logic: no React, no browser APIs. */

export type Crumb = { url: string; title?: string };

export const HOME_URL = "/";
export const MAX_TRAIL = 8;

export function pathOf(url: string): string {
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut);
}

/** "magic-items" -> "Magic items" */
export function deslug(segment: string): string {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    // Malformed escape: use the text as written.
  }
  s = s.replace(/[-_]+/g, " ").trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : segment;
}

export type UpdateOptions = {
  /** A top-level link was used: start again from Home. */
  root?: boolean;
  /** The move came from the browser's Back/Forward buttons. */
  popped?: boolean;
  sections?: Record<string, string>;
};

/**
 * The trail after moving to `url`. The trail always starts with Home.
 * - `root`: start again, [Home, page].
 * - Same path as the last crumb: only the URL changes (filters, paging, picks).
 * - Path seen earlier: cut back to it (browser Back, or a crumb click).
 * - Browser Back/Forward to a path not in the trail: rebuild from the URL.
 * - Otherwise: add a crumb.
 */
export function updateTrail(trail: Crumb[], url: string, opts: UpdateOptions = {}): Crumb[] {
  const path = pathOf(url);
  const fresh = (): Crumb[] => (path === HOME_URL ? [{ url }] : [{ url: HOME_URL }, { url }]);
  if (opts.root || trail.length === 0) return fresh();
  const last = trail[trail.length - 1]!;
  if (pathOf(last.url) === path) return [...trail.slice(0, -1), { ...last, url }];
  const at = trail.findIndex((c) => pathOf(c.url) === path);
  if (at !== -1) return [...trail.slice(0, at), { ...trail[at]!, url }];
  if (opts.popped) return deriveFromUrl(url, opts.sections ?? {});
  const next = [...trail, { url }];
  // Over the cap: keep the root, drop the oldest after it.
  return next.length > MAX_TRAIL ? [next[0]!, ...next.slice(next.length - MAX_TRAIL + 1)] : next;
}

/** Record the current page's title on the last crumb, if it is for that path. */
export function setLastTitle(trail: Crumb[], path: string, title: string): Crumb[] {
  const last = trail[trail.length - 1];
  if (!last || pathOf(last.url) !== path || last.title === title) return trail;
  return [...trail.slice(0, -1), { ...last, title }];
}

/**
 * Crumbs worked out from the URL alone (a fresh tab or a deep link):
 * Home, then each prefix that is a known section, then the page itself.
 */
export function deriveFromUrl(url: string, sections: Record<string, string>): Crumb[] {
  const path = pathOf(url);
  const segs = path.split("/").filter(Boolean);
  const out: Crumb[] = [{ url: HOME_URL, title: "Home" }];
  for (let i = 1; i <= segs.length; i++) {
    const prefix = "/" + segs.slice(0, i).join("/");
    const isLast = i === segs.length;
    if (isLast) out.push({ url, title: untitled(prefix, sections) });
    else if (sections[prefix]) out.push({ url: prefix, title: sections[prefix] });
  }
  return out;
}

/** What to show: the real trail, or URL-derived crumbs when there is no history yet. */
export function displayTrail(trail: Crumb[], url: string, sections: Record<string, string>): Crumb[] {
  const derived = deriveFromUrl(url, sections);
  if (trail.length > 1) return trail.map((c) => ({ ...c, title: c.title ?? fallbackTitle(c.url, sections) }));
  const only = trail[0];
  if (only?.title && derived.length > 0) derived[derived.length - 1] = { ...derived[derived.length - 1]!, title: only.title };
  return derived;
}

export const PENDING_TITLE = "\u2026";

/** The label of the nearest nav section at or above `path`, if any. */
export function sectionLabelFor(path: string, sections: Record<string, string>): string | undefined {
  const segs = path.split("/").filter(Boolean);
  for (let n = segs.length; n > 0; n--) {
    const label = sections["/" + segs.slice(0, n).join("/")];
    if (label) return label;
  }
  return undefined;
}

/** A page with no published title: its own nav label; "…" for a record under a section; else the de-slugged last segment. */
function untitled(path: string, sections: Record<string, string>): string {
  const own = sections[path];
  if (own) return own;
  if (sectionLabelFor(path, sections)) return PENDING_TITLE;
  return deslug(path.split("/").filter(Boolean).at(-1) ?? path);
}

export function fallbackTitle(url: string, sections: Record<string, string>): string {
  const path = pathOf(url);
  if (path === HOME_URL) return "Home";
  return untitled(path, sections);
}
