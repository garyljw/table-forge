import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { diffEntry, diffSheets, type SheetEntry, type SheetModel, type SourceTag } from "../builderSheet.js";
import { Popup, usePopup } from "./Popup.js";
import { STEP_CLASS } from "./StepBar.js";
import { hintForKey } from "./skillHints.js";

/** What the sheet needs to show a preview, a glow and an explanation: the committed sheet to compare against, and the interaction state. */
export interface SheetView {
  committed: SheetModel | null;
  /** True while a preview (hover, focus) is being shown instead of the committed sheet. */
  previewing: boolean;
  /** Entries that just changed, each with the glow variant to use (it alternates so a repeat change replays the animation). */
  glow: ReadonlyMap<string, "a" | "b">;
}

const NO_VIEW: SheetView = { committed: null, previewing: false, glow: new Map() };
export const SheetViewContext = createContext<SheetView>(NO_VIEW);

/** How one entry should look: dashed with a "was" note when a preview changes it, glowing right after a change. */
export function useEntryView(e: SheetEntry | undefined) {
  const v = useContext(SheetViewContext);
  if (!e) return { className: "", was: null as string | null, isNewTag: () => false };
  const before = v.committed?.[e.key];
  const diff = v.previewing && v.committed !== null ? diffEntry(before, e) : null;
  // A change in warnings, notes or hand marks the entry too; "was" only shows when the value itself differs.
  const textChanged = diff !== null && diff.from !== diff.to;
  const changed = diff !== null && (textChanged || diff.parts.length > 0);
  const glow = v.glow.get(e.key);
  const className = [changed ? "is-preview" : "", glow ? `glow-${glow}` : ""].filter(Boolean).join(" ");
  const had = new Set((before?.tags ?? []).map((t) => `${t.step}:${t.text}`));
  return {
    className,
    was: textChanged ? diff!.from : null,
    isNewTag: (t: SourceTag) => v.previewing && v.committed !== null && !had.has(`${t.step}:${t.text}`),
  };
}

/** Clicking anywhere on a sheet box explains it, unless the click was on something interactive in it. */
function explainOnClick(explain: () => void) {
  return (ev: React.MouseEvent) => {
    if ((ev.target as HTMLElement).closest("button, a, input, select, summary, label")) return;
    // Someone selecting text to copy it is not asking for the pop-up.
    if (window.getSelection()?.toString()) return;
    explain();
  };
}

/**
 * Everything a sheet box needs to explain itself in the shared pop-up: `view` (see useEntryView), the box's class (with `is-explained`
 * while the pop-up is open), `boxProps` for the box element (a click anywhere in it opens or closes the pop-up), `buttonProps` for its
 * "Where from?" button (the keyboard route), and `pop`, the pop-up to render inside the box. The text is from the committed sheet.
 */
export function useExplain(entry: SheetEntry | undefined) {
  const view = useEntryView(entry);
  const v = useContext(SheetViewContext);
  const popup = usePopup<HTMLButtonElement>();
  const className = [view.className, popup.open ? "is-explained" : ""].filter(Boolean).join(" ");
  const text = entry ? (v.committed?.[entry.key]?.explain ?? entry.explain) : "";
  // Skills and saving throws lead with their beginner hint (phones have no hover).
  const hint = entry ? hintForKey(entry.key) : undefined;
  const pop: ReactNode = entry ? (
    <Popup popup={popup} label={`Where ${entry.label.toLowerCase()} comes from`} className="explain-pop">
      {hint && <p className="ab-pop-text ab-pop-hint">{hint.text}</p>}
      <p className="ab-pop-text">{text}</p>
    </Popup>
  ) : null;
  return {
    view,
    className,
    popup,
    pop,
    // The pop-up sits under the "Where from?" button (a tall box would put it below the fold); a click on the box opens it there too.
    boxProps: { ref: popup.hostRef as React.RefObject<never>, onClick: entry ? explainOnClick(() => popup.toggle(null)) : undefined },
    buttonProps: {
      ref: popup.anchorRef as React.RefObject<never>,
      "aria-expanded": popup.open,
      "aria-controls": popup.open ? popup.id : undefined,
      onClick: (e: React.MouseEvent<HTMLButtonElement>) => popup.toggle(e.currentTarget),
    },
  };
}

/** The small coloured tags saying where a value came from. */
export function Tags({ entry, isNew }: { entry: SheetEntry | undefined; isNew: (t: SourceTag) => boolean }) {
  if (!entry || entry.tags.length === 0) return null;
  return (
    <span className="tags">
      {entry.tags.map((t) => (
        <span key={`${t.step}:${t.text}`} className={`tag ${STEP_CLASS[t.step]}${isNew(t) ? " tnew" : ""}`}>
          {t.text}
        </span>
      ))}
    </span>
  );
}

/** Notes which entries just changed so they can glow for a moment. Nothing glows on first show. Each new change flips the variant so the animation plays again. */
export function useGlow(model: SheetModel, quietOn?: unknown): ReadonlyMap<string, "a" | "b"> {
  const prev = useRef<SheetModel | null>(null);
  const lastQuiet = useRef(quietOn);
  const count = useRef(0);
  const [glow, setGlow] = useState<ReadonlyMap<string, "a" | "b">>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const before = prev.current;
    prev.current = model;
    // A change in `quietOn` (data arriving, not a choice by the player) moves the baseline without glowing.
    const quiet = lastQuiet.current !== quietOn;
    lastQuiet.current = quietOn;
    if (!before || quiet) return;
    const keys = diffSheets(before, model).map((c) => c.key);
    if (keys.length === 0) return;
    count.current += 1;
    const variant = count.current % 2 === 1 ? "a" : "b";
    setGlow(new Map(keys.map((k) => [k, variant])));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setGlow(new Map()), 1600);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return glow;
}
