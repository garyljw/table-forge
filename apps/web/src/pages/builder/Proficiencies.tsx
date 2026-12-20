import { useCallback, useId } from "react";
import { ABILITY_ORDER } from "@table-forge/core";
import { NONE, type SheetEntry, type SheetModel, type SourceTag } from "../builderSheet.js";
import { Why } from "./Why.js";
import { Prompt } from "./parts.js";
import { STEP_CLASS } from "./StepBar.js";
import type { StepId } from "../builderSteps.js";
import { Tags, useExplain } from "./sheetView.js";
import { hintForKey } from "./skillHints.js";
import { useHint } from "./Hint.js";

/** One row: a proficiency marker (filled or hollow, with hidden text so colour is not the only cue), the name, the total, where it comes from, and the "Where from?" button. */
function ProfRow({ entry }: { entry: SheetEntry }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  const hintInfo = hintForKey(entry.key);
  const hint = useHint(entry.short ?? entry.label, hintInfo?.text);
  const hostRef = boxProps.ref as unknown;
  const hintRef = hint.ref;
  const setRef = useCallback(
    (n: HTMLElement | null) => {
      if (typeof hostRef === "function") hostRef(n);
      else if (hostRef && typeof hostRef === "object") (hostRef as { current: HTMLElement | null }).current = n;
      hintRef(n);
    },
    [hostRef, hintRef],
  );
  // Every handler the box and the hint both define runs, box first.
  const box: Record<string, unknown> = { ...boxProps };
  delete box.ref;
  const both = <T extends unknown[]>(a?: (...args: T) => void, b?: (...args: T) => void) => (a && b ? (...args: T) => (a(...args), b(...args)) : (a ?? b));
  const merged: Record<string, unknown> = { ...box, ...hint.props };
  for (const k of Object.keys(box)) {
    const x = box[k], y = (hint.props as Record<string, unknown>)[k];
    if (typeof x === "function" && typeof y === "function") merged[k] = both(x as (...a: unknown[]) => void, y as (...a: unknown[]) => void);
  }
  const proficient = entry.proficient === true;
  const expert = entry.expert === true;
  return (
    <li className={`prof-row${proficient ? " is-prof" : ""}${className ? ` ${className}` : ""}`} {...merged}
      ref={setRef}
    >
      <span className={`prof-dot${proficient ? " on" : ""}${expert ? " expert" : ""}`} aria-hidden="true" />
      <span className="prof-name">
        {entry.short ?? entry.label}
        {entry.sub && <span className="b-quiet"> ({entry.sub})</span>}
        {expert && (
          <span className="prof-ex" aria-hidden="true">
            {" "}
            expertise
          </span>
        )}
        <span className="sr-only">, {expert ? "proficient, expertise" : proficient ? "proficient" : "not proficient"}</span>
      </span>
      <span className="prof-total">{entry.text}</span>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn" aria-label={`Where ${entry.label.toLowerCase()} comes from`} aria-describedby={hint.props["aria-describedby"]} {...buttonProps}>
        Where from?
      </button>
      {pop}
      {hint.tip}
    </li>
  );
}

/** A box of proficiency rows (saving throws or skills). */
function ProfBox({ title, entries, why, children }: { title: string; entries: SheetEntry[]; why: string; children?: React.ReactNode }) {
  const headId = useId();
  return (
    <section className="sheet-box prof-box" aria-labelledby={headId}>
      <h2 id={headId}>{title}</h2>
      <ul className="prof-list">
        {entries.map((e) => (
          <ProfRow key={e.key} entry={e} />
        ))}
      </ul>
      {children}
      <div className="box-actions">
        <Why about={`about ${title.toLowerCase()}`}>
          <p>{why}</p>
          <p className="b-quiet">A filled dot means proficient: the proficiency bonus is added to the modifier. A double ring means expertise: the bonus is added twice.</p>
        </Why>
      </div>
    </section>
  );
}

export function SavesBox({ display }: { display: SheetModel }) {
  const rows = ABILITY_ORDER.map((a) => display[`save.${a}`]).filter((e): e is SheetEntry => e !== undefined);
  return (
    <ProfBox title="Saving throws" entries={rows} why="A saving throw is the ability modifier, plus your proficiency bonus when your class makes you proficient in it.">
      {rows.every((e) => e.text === NONE) && <Prompt>Set your ability scores to see these.</Prompt>}
    </ProfBox>
  );
}

export function SkillsBox({ display, onOpenStep }: { display: SheetModel; onOpenStep?: (id: StepId) => void }) {
  // The model adds the skills A-Z, so their order is kept.
  const rows = Object.values(display).filter((e) => e.key.startsWith("skill."));
  const pending = display.skillChoices;
  return (
    <ProfBox title="Skills" entries={rows} why="A skill total is the modifier of its ability, plus your proficiency bonus when your background, race or class makes you proficient.">
      {pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} label="skills to choose" onOpenStep={onOpenStep} />}
    </ProfBox>
  );
}

/** The picks still to make (by default those of the Skills and languages step), each a button that opens the step that makes them. */
export function PendingChoices({ entry, label, onOpenStep, inBox = false, step = "skills" }: { entry: SheetEntry; label: string; onOpenStep?: (id: StepId) => void; inBox?: boolean; step?: StepId }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  // Inside a sheet box that explains itself on click, this note has no explanation of its own (the box's covers it).
  return (
    <div className={`prof-pending${className && !inBox ? ` ${className}` : ""}`} {...(inBox ? {} : boxProps)}>
      <h3 className="b-step-title">Still to choose</h3>
      <ul>
        {(entry.items ?? []).map((t, i) => (
          <li key={i}>
            <button type="button" className="b-link pending-open" onClick={() => onOpenStep?.(step)}>
              {t}
            </button>
            {(entry.itemTags?.[i] ?? []).map((tag: SourceTag) => (
              <span key={`${tag.step}:${tag.text}`} className={`tag ${STEP_CLASS[tag.step]}`}>
                {tag.text}
              </span>
            ))}
          </li>
        ))}
      </ul>
      {!inBox && view.was !== null && <span className="was">was {view.was}</span>}
      {!inBox && (
        <button type="button" className="b-why-btn" aria-label={`Where ${label} come from`} {...buttonProps}>
          Where from?
        </button>
      )}
      {!inBox && pop}
    </div>
  );
}
