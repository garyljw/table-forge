import { ABILITY_ORDER, abilityName, SKILL_ABILITY } from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { formatModifier } from "../builderLogic.js";
import { abilityKey, NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { SourceNames } from "./sheetView.js";
import { Chips, EntryDetail, Fold, useOpen, useValue } from "./sheetUi.js";
import { ABILITY_HINTS, ABILITY_NOTES, hintForKey } from "./skillHints.js";

/** The six ability columns: the modifier large and the score small, the saving throw, then the skills that use the ability, A to Z. */
export function AbilityColumns({ display }: { display: SheetModel }) {
  // The model adds the skills A-Z, so their order is kept.
  const skills = Object.values(display).filter((e) => e.key.startsWith("skill."));
  return (
    <div className="abs">
      {ABILITY_ORDER.map((a) => (
        <Column key={a} ability={a} display={display} skills={skills.filter((e) => SKILL_ABILITY[e.key.slice("skill.".length) as keyof typeof SKILL_ABILITY] === a)} />
      ))}
    </div>
  );
}

function Column({ ability, display, skills }: { ability: AbilityKey; display: SheetModel; skills: SheetEntry[] }) {
  const name = abilityName(ability);
  const entry = display[abilityKey(ability)];
  const save = display[`save.${ability}`];
  return (
    <section className="ab" aria-label={name}>
      {entry && <Head entry={entry} ability={ability} />}
      <ul className="prof-list">
        {save && <Row entry={save} save />}
        {skills.map((e) => (
          <Row key={e.key} entry={e} />
        ))}
      </ul>
      {ABILITY_NOTES[ability] && <p className="ab-also">{ABILITY_NOTES[ability]}</p>}
    </section>
  );
}

function Head({ entry, ability }: { entry: SheetEntry; ability: AbilityKey }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, entry.label.toLowerCase());
  const none = entry.modifier === null || entry.modifier === undefined;
  return (
    <div className={`ab-head ${v.className}`} data-key={entry.key} data-opened={at.open || undefined}>
      <button {...at.buttonProps} className="ab-head-btn">
        <span className="ab-name">{entry.label}</span>
        <span className={`ab-mod big${none ? " blank" : ""}`}>{none ? NONE : formatModifier(entry.modifier!)}</span>
        <span className="sr-only"> modifier, score </span>
        <span className="ab-score">{entry.text}</span>
        {v.was !== null && <span className="was">was {v.was}</span>}
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={at}>
        <Chips parts={entry.parts} />
        <p className="ab-pop-hint">{ABILITY_HINTS[ability]}</p>
        {entry.parts ? <p className="ab-pop-text">The large number is the one you add to rolls. The small one is the score it comes from: take 10 off it, halve it and round down.</p> : <p className="ab-pop-text">{entry.explain}</p>}
      </Fold>
    </div>
  );
}

/** One saving throw or skill: a mark (filled when proficient, ringed for expertise, with words for screen readers), the name and the total. */
function Row({ entry, save = false }: { entry: SheetEntry; save?: boolean }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, save ? entry.label.toLowerCase() : (entry.short ?? entry.label).toLowerCase());
  const proficient = entry.proficient === true;
  const expert = entry.expert === true;
  const hint = hintForKey(entry.key)?.text;
  return (
    <li className={`prof-row${save ? " is-save" : ""}${proficient ? " is-prof" : ""} ${v.className}`} data-key={entry.key} data-opened={at.open || undefined}>
      <button {...at.buttonProps} className="prof-btn">
        <span className={`prof-dot${proficient ? " on" : ""}${expert ? " expert" : ""}${entry.caveat ? " unknown" : ""}`} aria-hidden="true" />
        <span className="prof-name">
          {save ? "Save" : entry.short}
          {save && <span className="sr-only"> ({entry.label.toLowerCase()})</span>}
          {expert && (
            <span className="prof-ex" aria-hidden="true">
              {" "}
              ×2
            </span>
          )}
          <span className="sr-only">, {expert ? "proficient, expertise" : proficient ? "proficient" : entry.caveat ? "proficiency not known" : "not proficient"}</span>
        </span>
        <span className="prof-num">
          <span className={`prof-total${entry.text === NONE ? " blank" : ""}`}>{entry.text}</span>
          {v.was !== null && <span className="was">was {v.was}</span>}
        </span>
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={at}>
        <EntryDetail entry={entry} hint={`Roll a d20 and add this. ${hint ?? ""}${!save && !proficient ? " You are not trained in it, but you can still try." : ""}`} />
      </Fold>
    </li>
  );
}
