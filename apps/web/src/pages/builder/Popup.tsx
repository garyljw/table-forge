import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * The one pop-up the whole builder shares (the ability chips, every "Why?", and the sheet's "where it comes from").
 * Only one is open at a time: the store below holds the id of the open one. A pop-up is drawn in a portal on the page
 * with fixed positioning, so no `overflow: hidden` card or panel can clip it, and it is kept inside the viewport.
 */
let openId: string | null = null;
const listeners = new Set<() => void>();
const setOpenId = (id: string | null) => {
  if (openId === id) return;
  openId = id;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Whether any pop-up is open, and a subscription to that (the hover hints stand down while one is). */
export const anyPopupOpen = () => openId !== null;
export const subscribePopups = subscribe;

/** Closes whichever pop-up is open (used when the open step changes). */
export function closeAllPopups() {
  setOpenId(null);
}

const POPUP_WIDTH = 320;
const MARGIN = 8;
const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visible = (el: HTMLElement) => {
  if (el.closest("[hidden]")) return false;
  const st = getComputedStyle(el);
  return st.display !== "none" && st.visibility !== "hidden";
};
const tabbables = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter(visible);

/**
 * State for one pop-up. `anchorRef` is the element it sits under and counts as "inside" for outside clicks;
 * `toggle(opener)` opens or closes it (closing any other); `opener` is the button to give focus back to on Escape.
 */
export function usePopup<A extends HTMLElement = HTMLElement>() {
  const id = useId();
  const current = useSyncExternalStore(subscribe, () => openId, () => null);
  const open = current === id;
  const anchorRef = useRef<A | null>(null);
  // Optional bigger element that counts as "inside" for outside clicks and focus (a sheet box whose button is the anchor).
  const hostRef = useRef<HTMLElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const toggle = useCallback(
    (opener?: HTMLElement | null) => {
      openerRef.current = opener ?? null;
      setOpenId(openId === id ? null : id);
    },
    [id],
  );
  const close = useCallback(() => {
    if (openId === id) setOpenId(null);
  }, [id]);
  // A pop-up that goes away while open must not leave the store pointing at it.
  useEffect(() => close, [close]);
  return { id, open, anchorRef, hostRef, openerRef, toggle, close };
}

/** The pop-up itself. Render it only while open (or let `open` decide). Labelled by `label` or by the element `labelledBy`. */
export function Popup({
  popup,
  label,
  labelledBy,
  className,
  children,
}: {
  popup: ReturnType<typeof usePopup>;
  label?: string;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const { id, open, anchorRef, hostRef, openerRef, close } = popup;
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  // Tab order: the pop-up is at the end of the page, so Tab from the opener is sent into it, and Tab past its last item
  // goes to whatever follows the opener (Shift+Tab reverses both). Focus anywhere else closes it. Escape closes it first (captured, so the same keypress does not also close the step panel) and gives focus back to the opener,
  // but only if focus was on it or in the pop-up. A press or focus outside the anchor and pop-up closes it.
  useEffect(() => {
    if (!open) return;
    const inside = (t: EventTarget | null) =>
      t instanceof Node && ((anchorRef.current?.contains(t) ?? false) || (hostRef.current?.contains(t) ?? false) || (ref.current?.contains(t) ?? false));
    const onDown = (ev: Event) => {
      if (!inside(ev.target)) close();
    };
    const onFocus = (ev: Event) => {
      if (!inside(ev.target)) close();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Tab") {
        const pop = ref.current;
        const opener = openerRef.current ?? anchorRef.current;
        if (!pop || !opener) return;
        const items = tabbables(pop);
        const target = ev.target as Node | null;
        if (items.length === 0 || !target) return;
        if (!ev.shiftKey && target === opener) {
          ev.preventDefault();
          items[0]!.focus();
        } else if (pop.contains(target)) {
          const first = items[0]!;
          const last = items[items.length - 1]!;
          if (ev.shiftKey && target === first) {
            ev.preventDefault();
            opener.focus();
          } else if (!ev.shiftKey && target === last) {
            // Only redirect when the opener is found in the page's tab order; otherwise close and let the default Tab happen.
            const outside = tabbables(document.body).filter((el) => !pop.contains(el));
            const at = outside.indexOf(opener);
            const next = at === -1 ? undefined : outside[at + 1];
            close();
            if (next) {
              ev.preventDefault();
              next.focus();
            }
          }
        }
        return;
      }
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      const had = inside(document.activeElement);
      const opener = openerRef.current;
      close();
      if (had) opener?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, anchorRef, hostRef, openerRef, close]);

  // Under the anchor, centred on it, clamped inside the window (full width less margins on a phone). Flips above if there is
  // clearly more room there. A tall anchor with no button is clamped to the visible part of the window. Re-placed on resize,
  // on scroll anywhere outside the pop-up (the sticky ability strip moves while the page scrolls), and when the size of the
  // anchor or of the pop-up changes (its content changes on a hover preview).
  useLayoutEffect(() => {
    if (!open) return;
    let last = "";
    const place = () => {
      const anchor = anchorRef.current ?? hostRef.current;
      if (!anchor) return;
      const r = anchor.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      // Scrolled completely out of view: close rather than float somewhere off-screen.
      if (r.bottom < 0 || r.top > vh) {
        close();
        return;
      }
      const top = Math.max(r.top, 0);
      const bottom = Math.min(r.bottom, vh);
      const width = Math.max(0, Math.min(POPUP_WIDTH, vw - MARGIN * 2));
      const left = Math.max(MARGIN, Math.min(r.left + r.width / 2 - width / 2, vw - width - MARGIN));
      const below = vh - bottom - MARGIN;
      const above = top - MARGIN;
      const flip = below < 160 && above > below;
      const next: CSSProperties = flip
        ? { left, width, bottom: vh - top + 4, maxHeight: Math.max(80, above - 4) }
        : { left, width, top: bottom + 4, maxHeight: Math.max(80, below - 4) };
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      setStyle(next);
    };
    const onScroll = (ev: Event) => {
      if (ev.target instanceof Node && ref.current?.contains(ev.target)) return;
      place();
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", onScroll, true);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    const watched = [anchorRef.current ?? hostRef.current, ref.current];
    for (const el of watched) if (ro && el) ro.observe(el);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", onScroll, true);
      ro?.disconnect();
    };
  }, [open, anchorRef, hostRef, close]);

  if (!open) return null;
  // Clicks inside must not reach React parents (the portal still bubbles through the React tree to a clickable box or card).
  return createPortal(
    <div
      ref={ref}
      id={id}
      className={`ab-pop${className ? ` ${className}` : ""}`}
      role="region"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      style={style}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>,
    document.body,
  );
}

