import { useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { usePublishedTitle } from "./usePageTitle.js";
import { deriveFromUrl, HOME_URL, MAX_TRAIL, pathOf, setLastTitle, updateTrail, type Crumb } from "../lib/trail.js";

const KEY = "table-forge.trail";

function load(url: string, sections: Record<string, string>): Crumb[] {
  try {
    const raw = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as unknown;
    if (Array.isArray(raw)) {
      const valid: Crumb[] = [];
      for (const c of raw as unknown[]) {
        if (!c || typeof c !== "object") continue;
        const { url: u, title } = c as { url?: unknown; title?: unknown };
        if (typeof u !== "string" || !u.startsWith("/")) continue;
        if (title !== undefined && typeof title !== "string") continue;
        valid.push(title === undefined ? { url: u } : { url: u, title });
      }
      if (valid.length > 0) {
        if (pathOf(valid[0]!.url) !== HOME_URL) valid.unshift({ url: HOME_URL });
        // Only trust the stored trail if it contains this page (a reload); otherwise it is another visit's.
        const path = pathOf(url);
        if (valid.some((c) => pathOf(c.url) === path)) return updateTrail(valid.slice(0, MAX_TRAIL), url, { sections });
      }
    }
  } catch {
    // No storage, or damaged: start again.
  }
  // Fresh tab or deep link: seed with what the URL itself tells us.
  return deriveFromUrl(url, sections);
}

function save(trail: Crumb[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trail));
  } catch {
    // Storage unavailable: the trail just won't survive a reload.
  }
}

/**
 * The path the person took in this tab. Query changes only update the last crumb; top-level links
 * (anything marked `data-trail-root`) start again. Titles come from `usePageTitle`.
 */
export function useTrail(sections: Record<string, string>) {
  const [location] = useLocation();
  const search = useSearch();
  const url = search ? `${location}?${search}` : location;
  const [trail, setTrail] = useState<Crumb[]>(() => load(url, sections));
  // Path of the last plain click on a top-level link; only counts if the location then moves to that path.
  const rootPath = useRef<string | null>(null);
  // Path the browser moved to on Back/Forward; only counts if the location then arrives there.
  const poppedPath = useRef<string | null>(null);
  const first = useRef(true);
  const current = useRef(url);
  current.current = url;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      rootPath.current = null;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a[data-trail-root]") : null;
      if (!a) return;
      const target = a.getAttribute("target");
      if (target && target !== "_self") return;
      const href = a.getAttribute("href");
      // Clicking the page you are already on changes nothing, so it must not count.
      if (href !== null && href !== current.current) rootPath.current = pathOf(href);
    };
    const onPop = () => {
      // A hash-only step stays on the same path: no page change is coming.
      if (window.location.pathname === pathOf(current.current)) return;
      poppedPath.current = window.location.pathname;
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop, true);
    };
  }, []);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const root = rootPath.current !== null && rootPath.current === pathOf(url);
    const wasPopped = poppedPath.current !== null && poppedPath.current === pathOf(url);
    rootPath.current = null;
    poppedPath.current = null;
    setTrail((t) => updateTrail(t, url, { root, popped: wasPopped, sections }));
  }, [url]);

  const published = usePublishedTitle();
  useEffect(() => {
    if (published) setTrail((t) => setLastTitle(t, published.path, published.title));
  }, [published]);

  useEffect(() => save(trail), [trail]);

  return { trail, url };
}
