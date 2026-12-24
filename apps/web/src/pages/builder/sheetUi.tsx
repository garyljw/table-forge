import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { SheetEntry } from "../builderSheet.js";
import type { StepId } from "../builderSteps.js";
import { useEntryView } from "./sheetView.js";
import { hintForKey } from "./skillHints.js";

/** The sheet's own interaction state: which value is opened in place (only one at a time) and which step's values are being pointed at. */
export interface SheetUi {
  openKey: string | null;
  toggle: (key: string) => void;
  /** While set, values that did not come from this step are faded. */
  source: StepId | null;
}

export const SheetUiContext = createContext<SheetUi>({ openKey: null, toggle: () => {}, source: null });

/** The state for a `SheetUiContext`: `toggle` opens one value and closes any other, and Escape closes the open one. */
export function useSheetUi(source: StepId | null): SheetUi {
  const [openKey, setOpenKey] = useState<string | null>(null);
  useEffect(() => {
    if (openKey === null) return;
    const onKey = (ev: KeyboardEvent) => {
      // A pop-up or hint takes Escape first, and Escape inside the coach or the tray is theirs.
      if (ev.key !== "Escape" || ev.defaultPrevented || (ev.target as Element | null)?.closest?.(".coach, .tray, .picker")) return;
      ev.stopPropagation();
      const had = document.activeElement?.closest("[data-opened]");
      setOpenKey(null);
      had?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [openKey]);
  return { openKey, toggle: (key) => setOpenKey((k) => (k === key ? null : key)), source };
}

/** The steps a value came from: its tags and the parts of its sum. */
export const stepsOf = (e: SheetEntry | undefined): StepId[] => (e ? [...new Set([...e.tags.map((t) => t.step), ...(e.parts ?? []).flatMap((p) => (p.step ? [p.step] : []))])] : []);

/** Whether to fade something that came from `steps`, while a part of the sentence is pointed at. */
export function useDim(steps: readonly StepId[]): boolean {
  const { source } = useContext(SheetUiContext);
  return source !== null && !steps.includes(source);
}

/** How one value looks now: previewed, just changed, faded, and whether it is opened in place. */
export function useValue(entry: SheetEntry | undefined) {
  const view = useEntryView(entry);
  const ui = useContext(SheetUiContext);
  // A value still to be worked out ("—") already knows where it comes from.
  const dim = useDim(stepsOf(entry));
  const open = entry !== undefined && ui.openKey === entry.key;
  const className = [view.className, dim ? "dim" : "", open ? "is-explained open" : ""].filter(Boolean).join(" ");
  return { ...view, open, dim, className };
}

/** One value or heading that opens in place. `name` is what the opened detail is about ("hit points"). */
export function useOpen(key: string, name: string) {
  const ui = useContext(SheetUiContext);
  const id = useId();
  const open = ui.openKey === key;
  return {
    open,
    id,
    name,
    buttonProps: {
      type: "button" as const,
      "data-explain": name,
      "aria-expanded": open,
      "aria-controls": open ? id : undefined,
      onClick: () => ui.toggle(key),
    },
  };
}

/** How long a fold takes to shut, with a little to spare: `.fold` in builder.css. A timer, as `transitionend` cannot be relied on. */
export const FOLD_MS = 430;

/** No animation: reduced motion, or nothing to animate with (tests). */
const still = () => typeof document.documentElement.animate !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/**
 * The opened detail. It takes its own room (nothing is covered), unfolds, and folds away again. While folding away it keeps showing
 * what it showed, at the width it had (so that nothing rewraps taller), out of reach and no longer a region; then it is gone.
 */
export function Fold({ at, label = `Where ${at.name} comes from`, className = "why explain-pop", children }: { at: ReturnType<typeof useOpen>; label?: string; className?: string; children: ReactNode }) {
  const { open } = at;
  const ref = useRef<HTMLDivElement>(null);
  const kept = useRef(children);
  if (open) kept.current = children;
  const [mounted, setMounted] = useState(open);
  if (mounted !== open && (open || still())) setMounted(open);
  const closing = mounted && !open;
  // The width to hold, read before anything moves: by the time the change shows, the box around it may be narrower.
  const width = useRef(0);
  if (closing) width.current ||= (ref.current?.firstElementChild?.firstElementChild as HTMLElement | null | undefined)?.offsetWidth ?? 0;
  else width.current = 0;

  useLayoutEffect(() => {
    const content = ref.current?.firstElementChild?.firstElementChild as HTMLElement | null | undefined;
    // Opened again part way: the held width is let go once it is back.
    if (!content || (open && !content.style.width)) return;
    if (!open) content.style.width = `${width.current}px`;
    const timer = setTimeout(() => (open ? (content.style.width = "") : setMounted(false)), FOLD_MS);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <div ref={ref} className={`fold${open ? " o" : ""}`} data-closing={closing || undefined} inert={closing}>
      <div>
        {(open || mounted) && (
          <div id={open ? at.id : undefined} role={open ? "region" : undefined} aria-label={open ? label : undefined} className={className}>
            {open ? children : kept.current}
          </div>
        )}
      </div>
    </div>
  );
}

/** The parts of a sum as small chips. */
export function Chips({ parts }: { parts: SheetEntry["parts"] }) {
  if (!parts || parts.length === 0) return null;
  return (
    <p className="sum">
      {parts.map((p, i) => (
        <span key={i} className="chip">
          <b>{p.value}</b> {p.label}
        </span>
      ))}
    </p>
  );
}

/**
 * What an opened value says: any lead, the sum, when to use it, then anything more. An entry with no sum (nothing to show yet, or a list)
 * says its own explanation; `withExplain` also gives it for a sum, where it names things the chips do not.
 */
export function EntryDetail({ entry, hint, withExplain, children }: { entry: SheetEntry; hint?: string; withExplain?: boolean; children?: ReactNode }) {
  const text = hint ?? hintForKey(entry.key)?.text;
  const showExplain = withExplain === true || !entry.parts;
  return (
    <>
      {entry.lead && <p className="ab-pop-text">{entry.lead}</p>}
      <Chips parts={entry.parts} />
      {/* Not repeated when the explanation below already says it. */}
      {entry.caveat && !(showExplain && entry.explain.includes(entry.caveat)) && <p className="sheet-caveat">{entry.caveat}</p>}
      {text && !entry.lead && <p className="ab-pop-hint">{text}</p>}
      {children}
      {showExplain && <p className="ab-pop-text">{entry.explain}</p>}
    </>
  );
}
