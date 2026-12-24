import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { diffEntry, diffItems, diffSheets, type SheetEntry, type SheetModel, type SourceTag } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import type { Said } from "./ChangedNote.js";
import { whatChanged } from "./whatChanged.js";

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

/** The committed sheet while a preview shows: for prompts, which are about what is picked, not about what is pointed at. */
export function useSettled(display: SheetModel): SheetModel {
  const v = useContext(SheetViewContext);
  return v.previewing && v.committed !== null ? v.committed : display;
}

/**
 * A block that stays as tall as it has been in this step, so that previews do not make what follows bounce. A press inside it (something
 * opened or closed) or another width starts again.
 */
export function Tallest({ hold, spare = 0, className, children }: { hold: string; /** Room kept beyond what it holds now, for previews to grow into. */ spare?: number; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const kept = useRef({ key: "", height: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const key = `${hold}:${el.offsetWidth}:${spare}`;
    const fresh = kept.current.key !== key;
    if (fresh) {
      kept.current = { key, height: 0 };
      el.style.minHeight = "";
    }
    // A picker open inside is not the block's own height, nor is something on its way shut.
    if (el.querySelector(".pick-fold, .fold[data-closing]")) return;
    const height = el.offsetHeight + (fresh ? spare : 0);
    if (height <= kept.current.height) return;
    kept.current.height = height;
    el.style.minHeight = `${height}px`;
  });
  const forget = () => {
    kept.current.height = 0;
    ref.current!.style.minHeight = "";
  };
  return (
    <div ref={ref} className={className} onClickCapture={(e) => !(e.target as Element).closest(".pick-fold, [data-opener]") && forget()}>
      {children}
    </div>
  );
}

/** How one entry should look: dashed with a "was" note when a preview changes it, glowing right after a change. */
export function useEntryView(e: SheetEntry | undefined) {
  return entryView(useContext(SheetViewContext), e);
}

/** The same, for something that stands for several entries at once. */
export function entryView(v: SheetView, e: SheetEntry | undefined) {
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

/**
 * What a preview does to a list: which of the shown items are new (by position) and which of the current ones would go.
 * A repeated item counts each time.
 */
export function useListDiff(e: SheetEntry | undefined) {
  const v = useContext(SheetViewContext);
  const { added, removed } = e && v.previewing && v.committed !== null ? diffItems(v.committed[e.key]?.items ?? [], e.items ?? []) : { added: new Set<number>(), removed: [] };
  return { added, removed, changed: added.size > 0 || removed.length > 0 };
}

/** The items a preview would take away, struck through, with words for screen readers. */
export function RemovedItems({ items }: { items: string[] }) {
  return items.map((t, i) => (
    <li key={`gone-${i}`} className="is-removed">
      <span className="sr-only">removed: </span>
      <s>{t}</s>
    </li>
  ));
}

/**
 * The names of where a value came from, for screen readers only: on screen, pointing at the sentence at the top of the sheet shows it instead.
 * The CSS puts ", from " before each one, so they read as part of a sentence without changing the text of the line.
 */
export function SourceNames({ tags, isNew }: { tags: readonly SourceTag[] | undefined; isNew?: (t: SourceTag) => boolean }) {
  if (!tags || tags.length === 0) return null;
  return (
    <span className="tags">
      {tags.map((t) => (
        <span key={`${t.step}:${t.text}`} className={`tag src ${STEP_CLASS[t.step]}${isNew?.(t) ? " tnew" : ""}`}>
          {t.text}
        </span>
      ))}
    </span>
  );
}

/** How long a changed value stays washed; the same as the `cb-wash` animation in builder.css. */
const GLOW_MS = 2400;

/**
 * Notes which entries just changed so they can glow for a moment, and what to say about it. Nothing on first show. Each new change flips
 * the variant so the animation plays again. What is said stays until the next change, or until `hold` changes (another step, start again,
 * clear): the change that comes with that is not said.
 */
export function useGlow(model: SheetModel, quietOn: unknown, hold: string): { glow: ReadonlyMap<string, "a" | "b">; said: Said | null } {
  const prev = useRef<SheetModel | null>(null);
  const lastQuiet = useRef(quietOn);
  const lastHold = useRef(hold);
  const count = useRef(0);
  const [glow, setGlow] = useState<ReadonlyMap<string, "a" | "b">>(new Map());
  const [said, setSaid] = useState<Said | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const before = prev.current;
    prev.current = model;
    // A change in `quietOn` (data arriving, not a choice by the player) moves the baseline without glowing.
    const quiet = lastQuiet.current !== quietOn;
    lastQuiet.current = quietOn;
    const moved = lastHold.current !== hold;
    lastHold.current = hold;
    if (moved) setSaid(null);
    if (!before || quiet) return;
    const keys = diffSheets(before, model).map((c) => c.key);
    if (keys.length === 0) return;
    count.current += 1;
    const variant = count.current % 2 === 1 ? "a" : "b";
    setGlow(new Map(keys.map((k) => [k, variant])));
    if (!moved) setSaid({ id: count.current, hold, lines: whatChanged(before, model) });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setGlow(new Map()), GLOW_MS);
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return { glow, said };
}
