import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { anyPopupOpen, subscribePopups } from "./Popup.js";

const DELAY_MS = 300;
const WIDTH = 352; // 22rem
const MARGIN = 8;

/**
 * A small beginner tooltip for an element: shown after the pointer rests on it (or at once on keyboard focus), hidden on leave,
 * blur or Escape, and never while a click pop-up is open. It is drawn in a portal, takes no focus and no clicks.
 * Spread `props` on the anchor and render `tip` anywhere. With no `text` nothing is attached.
 */
export function useHint(title: string, text: string | undefined) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const anchor = useRef<HTMLElement | null>(null);
  const popupOpen = useSyncExternalStore(subscribePopups, anyPopupOpen, () => false);
  const show = !!text && (hovered || focused) && !popupOpen;

  const clear = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => clear, []);
  // Opening a pop-up ends the hint for good (it does not come back when the pop-up closes).
  useEffect(() => {
    if (popupOpen) {
      clear();
      setHovered(false);
      setFocused(false);
    }
  }, [popupOpen]);
  useEffect(() => {
    if (!show) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      // Only swallow the key when focus is on the anchor (the hint is then the topmost thing); otherwise let other layers close too.
      if (anchor.current?.contains(document.activeElement)) ev.stopPropagation();
      clear();
      setHovered(false);
      setFocused(false);
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [show]);

  const ref = useCallback((n: HTMLElement | null) => {
    anchor.current = n;
  }, []);
  const props = text
    ? {
        onPointerEnter: (ev: React.PointerEvent) => {
          if (ev.pointerType === "touch") return;
          clear();
          if (anyPopupOpen()) return;
          timer.current = setTimeout(() => {
            if (!anyPopupOpen()) setHovered(true);
          }, DELAY_MS);
        },
        onPointerLeave: () => {
          clear();
          setHovered(false);
        },
        // Keyboard focus only: a tap or click that happens to focus the element does not show (or stick) the hint.
        onFocus: (ev: React.FocusEvent) => {
          if (keyboardFocus(ev.target)) setFocused(true);
        },
        onBlur: () => setFocused(false),
        onPointerDown: () => {
          clear();
          setHovered(false);
          setFocused(false);
        },
        "aria-describedby": show ? id : undefined,
      }
    : {};
  const tip = show && text ? <Tip id={id} anchor={anchor} title={title} text={text} /> : null;
  return { ref, props, tip };
}

/** True when the element is focused the way a keyboard user focuses it (where the browser cannot say, assume so). */
function keyboardFocus(el: EventTarget): boolean {
  try {
    return (el as HTMLElement).matches(":focus-visible");
  } catch {
    return true;
  }
}

function Tip({ id, anchor, title, text }: { id: string; anchor: { current: HTMLElement | null }; title: string; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });
  useLayoutEffect(() => {
    const place = () => {
      const el = anchor.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.max(0, Math.min(WIDTH, vw - MARGIN * 2));
      const left = Math.max(MARGIN, Math.min(r.left, vw - width - MARGIN));
      const height = ref.current?.offsetHeight ?? 60;
      const flip = vh - r.bottom - MARGIN < height + 4 && r.top > vh - r.bottom;
      setStyle(flip ? { left, maxWidth: width, bottom: vh - r.top + 4 } : { left, maxWidth: width, top: r.bottom + 4 });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);
  return createPortal(
    <div ref={ref} id={id} role="tooltip" className="hint-tip" style={style}>
      <strong>{title}</strong> {text}
    </div>,
    document.body,
  );
}
