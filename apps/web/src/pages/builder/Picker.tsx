import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/**
 * A wide screen with the coach hidden chooses on the sheet: what is chosen elsewhere in the coach's steps unfolds in the sheet, below the
 * button that asks for it. Only a press moves anything: hovering and previewing move nothing.
 */
export type PickerSiteName = "who" | "notes" | "equipment" | "languages" | "armour" | "hands";

export interface Openers {
  /** The `data-opener` of the button whose picker is open, or null. */
  open: string | null;
  id: string;
  /** Called as a button is pressed, before it asks for its picker. */
  press: (key: string) => void;
  /** Where the open picker unfolds, and what is in it. */
  site: PickerSiteName | null;
  render: () => ReactNode;
}

/** Null while the coach shows (and on a phone): the sheet's buttons then open the coach's steps, as ordinary buttons. */
export const PickerContext = createContext<Openers | null>(null);

/** The attributes of a sheet button that opens a picker. `key` names the button, so that focus can come back to it. */
export function useOpener() {
  const ctx = useContext(PickerContext);
  return (key: string) =>
    ctx === null
      ? {}
      : {
          "data-opener": key,
          "aria-expanded": ctx.open === key,
          "aria-controls": ctx.open === key ? ctx.id : undefined,
          onClickCapture: () => ctx.press(key),
        };
}

/** One of the places in the sheet where a picker can unfold. */
export function PickerSite({ at }: { at: PickerSiteName }) {
  const ctx = useContext(PickerContext);
  if (ctx === null) return null;
  return <Unfold>{ctx.site === at ? ctx.render() : null}</Unfold>;
}

const DURATION = 200;
/** A picker that shows less than this much of itself is out of sight. */
const IN_SIGHT = 120;
/** How much of one opened below the screen is brought up into view. */
const SHOWN = 280;

/** While anything is sliding, the sheet takes no presses: a second click must not land on what has slid under the pointer. */
function hold(sheet: HTMLElement | null, by: number) {
  if (!sheet) return;
  const n = Number(sheet.dataset.folding ?? 0) + by;
  if (n > 0) sheet.dataset.folding = String(n);
  else delete sheet.dataset.folding;
}

/** True inside an `Unfold`. */
const InFold = createContext(false);

/**
 * Slides from the height it had to the height its content has now (nothing, when there is no content), so that opening, closing, swapping
 * and growing after a pick are each one movement. While closing it keeps showing what it showed, out of reach. One inside another that is
 * open from the start is simply there, so that the outer one measures all of it and makes the one movement.
 */
export function Unfold({ children }: { children: ReactNode }) {
  const open = children !== null;
  const nested = useContext(InFold);
  const appear = useRef(nested && open);
  const kept = useRef(children);
  if (open) kept.current = children;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const ref = useRef<HTMLDivElement>(null);
  /** The height it is at, or sliding to. */
  const height = useRef(0);
  const sliding = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      height.current = 0;
      return;
    }
    const to = open ? (el.firstElementChild as HTMLElement).offsetHeight : 0;
    const still = !el.animate || appear.current || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    appear.current = false;
    if (still || to === height.current) {
      height.current = to;
      if (!open && !sliding.current) setMounted(false);
      return;
    }
    const from = sliding.current ? el.getBoundingClientRect().height : height.current;
    sliding.current?.cancel();
    const sheet = el.closest<HTMLElement>(".cb-sheet");
    const slideTo = (from: number, to: number) => {
      height.current = to;
      const slide = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: DURATION, easing: "ease-out", fill: open ? "none" : "forwards" });
      sliding.current = slide;
      el.style.overflow = "clip";
      hold(sheet, 1);
      slide.onfinish = () => {
        hold(sheet, -1);
        sliding.current = null;
        el.style.overflow = "";
        if (!open) return setMounted(false);
        // What changed height during the slide is followed now.
        const now = (el.firstElementChild as HTMLElement).offsetHeight;
        if (now !== to) slideTo(to, now);
      };
      slide.oncancel = () => hold(sheet, -1);
    };
    slideTo(from, to);
  });

  // Content that changes on its own (a list arriving) changes the height to slide from.
  useEffect(() => {
    const inner = ref.current?.firstElementChild;
    if (!inner || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(() => {
      if (!sliding.current) height.current = (inner as HTMLElement).offsetHeight;
    });
    watch.observe(inner);
    return () => watch.disconnect();
  }, [mounted]);

  if (!mounted) return null;
  return (
    <div ref={ref} className="pick-fold" inert={!open}>
      <div>
        <InFold.Provider value>{open ? children : kept.current}</InFold.Provider>
      </div>
    </div>
  );
}

/** The open picker: its name, what it still has to choose, Close, and the step's choices. Escape closes it too. */
export function PickerSection({
  id,
  kind,
  title,
  label,
  left,
  opener,
  target,
  anchor,
  above = false,
  bodyRef,
  onClose,
  children,
}: {
  id: string;
  kind: string;
  title: string;
  /** The region's name (the sheet already has parts headed Equipment and Languages). */
  label: string;
  /** What it still has to choose (empty when nothing; null where there is never anything to choose). */
  left: string | null;
  opener: string;
  /** The `data-todo` asked for: it comes first, and takes focus. */
  target?: string;
  /** The button that opened it, or null once it has gone. */
  anchor: () => HTMLElement | null;
  /** It opens above its button, so the page itself sees to where it is scrolled. */
  above?: boolean;
  bodyRef: React.RefCallback<HTMLDivElement>;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const latest = useRef({ anchor, onClose });
  latest.current = { anchor, onClose };

  // Focus goes to the choice asked for, else to the current pick, else to the section (focusing an unpicked option would preview it).
  useEffect(() => {
    const root = ref.current!;
    const asked = target ? [...root.querySelectorAll<HTMLElement>("[data-todo]")].find((el) => el.dataset.todo === target) : undefined;
    // First in the section, so that it is just below the button that asked for it.
    if (asked && !above) asked.style.order = "-1";
    // An equipment button is not focused unasked: it previews what pressing it would do, which is to put it back.
    (asked ?? root.querySelector<HTMLElement>('.b-name[aria-pressed="true"]:not(.eq-chip)') ?? root).focus({ preventScroll: true });
    // Once it has its height: if it has opened out of sight, the page follows, but never so far as to lose the button that was pressed.
    const later = window.setTimeout(() => {
      if (above) return;
      const top = root.getBoundingClientRect().top;
      if (top >= 0 && top <= window.innerHeight - IN_SIGHT) return;
      const button = latest.current.anchor()?.getBoundingClientRect().top;
      // Below the screen, only as far as shows a fair part of it.
      let by = top < 0 ? top - 8 : top - Math.max(window.innerHeight - SHOWN, 8);
      if (by > 0 && button !== undefined && button < top) by = Math.min(by, button - 8);
      window.scrollBy?.({ top: by, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, DURATION + 20);
    return () => {
      window.clearTimeout(later);
      if (asked) asked.style.order = "";
    };
  }, [opener, target, above]);

  // A button that goes with its own press (Clear) leaves focus nowhere: it comes back to the section.
  useEffect(() => {
    if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
  });

  // Bubbling, so that a question, pop-up or hint inside takes its Escape first.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A closing section is out of reach, and takes no key.
      if (e.key !== "Escape" || e.defaultPrevented || ref.current?.closest("[inert]")) return;
      e.stopPropagation();
      latest.current.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <section ref={ref} id={id} className={`picker is-${kind}`} aria-label={label} tabIndex={-1}>
      <div className="picker-head">
        <h2>{title}</h2>
        {/* Always there, so that finishing moves nothing. */}
        <p className="picker-left" aria-live="polite">
          {left === null ? "" : left === "" ? "All chosen." : `Still to choose: ${left}`}
        </p>
        <button type="button" className="b-btn picker-close" onClick={onClose}>
          Close
        </button>
      </div>
      <div ref={bodyRef} className="picker-body" tabIndex={-1}>
        {children}
      </div>
    </section>
  );
}
