import { useId } from "react";
import { ABILITY_ORDER } from "@table-forge/core";
import { NONE, type SheetEntry, type SheetModel, type SourceTag } from "../builderSheet.js";
import { Why } from "./Why.js";
import { Prompt } from "./parts.js";
import { STEP_CLASS } from "./StepBar.js";
import { Tags, useExplain } from "./sheetView.js";

/** One row: a proficiency marker (filled or hollow, with hidden text so colour is not the only cue), the name, the total, where it comes from, and the "Where from?" button. */
function ProfRow({ entry }: { entry: SheetEntry }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  const proficient = entry.proficient === true;
  return (
    <li className={`prof-row${proficient ? " is-prof" : ""}${className ? ` ${className}` : ""}`} {...boxProps}>
      <span className={`prof-dot${proficient ? " on" : ""}`} aria-hidden="true" />
      <span className="prof-name">
        {entry.short ?? entry.label}
        {entry.sub && <span className="b-quiet"> ({entry.sub})</span>}
        <span className="sr-only">, {proficient ? "proficient" : "not proficient"}</span>
      </span>
      <span className="prof-total">{entry.text}</span>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn" aria-label={`Where ${entry.label.toLowerCase()} comes from`} {...buttonProps}>
        Where from?
      </button>
      {pop}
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
          <p className="b-quiet">A filled dot means proficient: the proficiency bonus is added to the modifier.</p>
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

export function SkillsBox({ display }: { display: SheetModel }) {
  // The model adds the skills A-Z, so their order is kept.
  const rows = Object.values(display).filter((e) => e.key.startsWith("skill."));
  const pending = display.skillChoices;
  return (
    <ProfBox title="Skills" entries={rows} why="A skill total is the modifier of its ability, plus your proficiency bonus when your background, race or class makes you proficient.">
      {pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} />}
    </ProfBox>
  );
}

function PendingChoices({ entry }: { entry: SheetEntry }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  return (
    <div className={`prof-pending${className ? ` ${className}` : ""}`} {...boxProps}>
      <h3 className="b-step-title">Still to choose</h3>
      <ul>
        {(entry.items ?? []).map((t, i) => (
          <li key={i}>
            {t} <span className="b-quiet">&mdash; picked in Skills and languages (coming next)</span>
            {(entry.itemTags?.[i] ?? []).map((tag: SourceTag) => (
              <span key={`${tag.step}:${tag.text}`} className={`tag ${STEP_CLASS[tag.step]}`}>
                {tag.text}
              </span>
            ))}
          </li>
        ))}
      </ul>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <button type="button" className="b-why-btn" aria-label="Where skills to choose come from" {...buttonProps}>
        Where from?
      </button>
      {pop}
    </div>
  );
}
