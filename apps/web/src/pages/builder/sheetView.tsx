import { createContext, useContext, useEffect, useRef, useState } from "react";
import { diffSheets, NONE, type SheetEntry, type SheetModel, type SourceTag } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";

/** What the sheet needs to show a preview, a glow and an explanation: the committed sheet to compare against, and the interaction state. */
export interface SheetView {
  committed: SheetModel | null;
  /** True while a preview (hover, focus) is being shown instead of the committed sheet. */
  previewing: boolean;
  /** Entries that just changed, each with the glow variant to use (it alternates so a repeat change replays the animation). */
  glow: ReadonlyMap<string, "a" | "b">;
  explainKey: string | null;
  onExplain: (key: string) => void;
}

const NO_VIEW: SheetView = { committed: null, previewing: false, glow: new Map(), explainKey: null, onExplain: () => {} };
export const SheetViewContext = createContext<SheetView>(NO_VIEW);

/** How one entry should look: dashed with a "was" note when a preview changes it, glowing right after a change, outlined when explained. */
export function useEntryView(e: SheetEntry | undefined) {
  const v = useContext(SheetViewContext);
  if (!e) return { className: "", explained: false, was: null as string | null, isNewTag: () => false, explain: () => {} };
  const before = v.committed?.[e.key];
  const changed = v.previewing && v.committed !== null && (before?.text ?? NONE) !== e.text;
  const glow = v.glow.get(e.key);
  const className = [changed ? "is-preview" : "", glow ? `glow-${glow}` : "", v.explainKey === e.key ? "is-explained" : ""].filter(Boolean).join(" ");
  const had = new Set((before?.tags ?? []).map((t) => `${t.step}:${t.text}`));
  return {
    className,
    explained: v.explainKey === e.key,
    was: changed ? (before?.text ?? NONE) : null,
    isNewTag: (t: SourceTag) => v.previewing && v.committed !== null && !had.has(`${t.step}:${t.text}`),
    explain: () => v.onExplain(e.key),
  };
}

/** Clicking anywhere on a sheet box explains it, unless the click was on something interactive in it. */
export function explainOnClick(explain: () => void) {
  return (ev: React.MouseEvent) => {
    if ((ev.target as HTMLElement).closest("button, a, input, select, summary, label")) return;
    explain();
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
export function useGlow(model: SheetModel): ReadonlyMap<string, "a" | "b"> {
  const prev = useRef<SheetModel | null>(null);
  const count = useRef(0);
  const [glow, setGlow] = useState<ReadonlyMap<string, "a" | "b">>(new Map());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const before = prev.current;
    prev.current = model;
    if (!before) return;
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
