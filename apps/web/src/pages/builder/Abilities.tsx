import type { ReactNode } from "react";
import { ABILITY_ORDER, abilityName, SKILL_ABILITY } from "@table-forge/core";
import type { AbilityRankEntry } from "@table-forge/core";
import type { AbilityKey, SkillKey } from "@table-forge/shared";
import { formatModifier } from "../builderLogic.js";
import { abilityKey, NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { SourceNames } from "./sheetView.js";
import { Chips, EntryDetail, Fold, useOpen, useValue } from "./sheetUi.js";
import { ABILITY_HINTS, ABILITY_NOTES, hintForKey } from "./skillHints.js";
import { AbilityControl } from "./AbilityInputs.js";
import { canToggle, suggestedAbilities, togglePatch, type AbilityState, type FreeChoice } from "../abilityScoreState.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";

/** What the columns need to set the scores, while the coach is hidden. */
export interface ScoreControls {
  state: AbilityState;
  onChange: (patch: ParamPatch) => void;
  onPreview?: (patch: ParamPatch | null) => void;
  /** The abilities the class leans on, marked "key". */
  leans: readonly AbilityKey[];
  /** The race's free-choice increases, each offered as a toggle under the abilities it allows. */
  bonuses: readonly FreeChoice[];
  ranking: AbilityRankEntry[] | null;
}

/**
 * The six ability columns: the modifier large and the score small, the saving throw, then the skills that use the ability, A to Z.
 * With `controls`, each score has its control under it, and a row for the race's free choices (kept empty when there are none).
 */
export function AbilityColumns({ display, controls = null, picks = null }: { display: SheetModel; controls?: ScoreControls | null; picks?: SkillRowPicks | null }) {
  // The model adds the skills A-Z, so their order is kept.
  const skills = Object.values(display).filter((e) => e.key.startsWith("skill."));
  // While they set scores, the columns are one group, which a "Still to choose" link leads to.
  return (
    <div className="abs" {...(controls && { role: "group", "aria-label": "Scores", "data-todo": "scores", tabIndex: -1 })}>
      {ABILITY_ORDER.map((a, i) => (
        <Column key={a} ability={a} picks={picks} isKey={controls?.leans.includes(a) ?? false} display={display} skills={skills.filter((e) => SKILL_ABILITY[e.key.slice("skill.".length) as keyof typeof SKILL_ABILITY] === a)}>
          {controls && (
            <>
              <div className="ab-set">
                <AbilityControl state={controls.state} index={i} onChange={controls.onChange} onPreview={controls.onPreview} />
              </div>
              <BonusToggles ability={a} controls={controls} />
            </>
          )}
        </Column>
      ))}
    </div>
  );
}

/** A "+1" under an ability for each of the race's free choices that allows it. */
function BonusToggles({ ability, controls: { bonuses, ranking, onChange, onPreview } }: { ability: AbilityKey; controls: ScoreControls }) {
  const label = (f: FreeChoice) => `+${f.choice.amount} ${abilityName(ability)} from ${f.owner}`;
  return (
    <div className="ab-bonus">
      {bonuses.map((f) => {
        if (f.choice.excludes.includes(ability)) return null;
        const star = suggestedAbilities(f.choice, ranking).includes(ability);
        // Two choices from one record are told apart by the feature each comes from.
        const twin = bonuses.some((o) => o !== f && label(o) === label(f));
        const patch = () => togglePatch(bonuses, f.index, ability);
        return (
          <button
            key={f.index}
            type="button"
            className="b-btn ab-plus"
            data-choice={f.index}
            aria-pressed={f.picked.includes(ability)}
            aria-label={`${label(f)}${twin ? ` (${f.choice.source.name}, ${f.index + 1})` : ""}${star ? ", suggested for your class" : ""}`}
            disabled={!canToggle(f, ability)}
            onClick={() => onChange(patch())}
            onMouseEnter={() => onPreview?.(patch())}
            onMouseLeave={() => onPreview?.(null)}
            onFocus={() => onPreview?.(patch())}
            onBlur={() => onPreview?.(null)}
          >
            +{f.choice.amount}
            {star && <span aria-hidden="true"> {"\u2605"}</span>}
          </button>
        );
      })}
    </div>
  );
}

function Column({ ability, display, skills, children, isKey, picks }: { ability: AbilityKey; display: SheetModel; skills: SheetEntry[]; children: ReactNode; isKey: boolean; picks: SkillRowPicks | null }) {
  const name = abilityName(ability);
  const entry = display[abilityKey(ability)];
  const save = display[`save.${ability}`];
  return (
    <section className="ab" aria-label={name}>
      {entry && (
        <Head entry={entry} ability={ability} isKey={isKey}>
          {children}
        </Head>
      )}
      <ul className="prof-list">
        {save && <Row entry={save} save />}
        {skills.map((e) => (
          <Row key={e.key} entry={e} pick={picks?.[e.key.slice("skill.".length) as SkillKey]} />
        ))}
      </ul>
      {ABILITY_NOTES[ability] && <p className="ab-also">{ABILITY_NOTES[ability]}</p>}
    </section>
  );
}

function Head({ entry, ability, isKey, children }: { entry: SheetEntry; ability: AbilityKey; isKey: boolean; children: ReactNode }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, entry.label.toLowerCase());
  const none = entry.modifier === null || entry.modifier === undefined;
  return (
    <div className={`ab-head ${v.className}`} data-key={entry.key} data-opened={at.open || undefined}>
      <button {...at.buttonProps} className="ab-head-btn">
        <span className="ab-name">
          {entry.label}
          {isKey && (
            <span className="ab-key">
              {" "}
              key<span className="sr-only"> for your class</span>
            </span>
          )}
        </span>
        <span className={`ab-mod big${none ? " blank" : ""}`}>{none ? NONE : formatModifier(entry.modifier!)}</span>
        <span className="sr-only"> modifier, score </span>
        <span className="ab-score">{entry.text}</span>
        {v.was !== null && <span className="was">was {v.was}</span>}
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      {/* Above the opened detail, so opening it does not move them. */}
      {children}
      <Fold at={at}>
        <Chips parts={entry.parts} />
        <p className="ab-pop-hint">{ABILITY_HINTS[ability]}</p>
        {entry.parts ? <p className="ab-pop-text">The large number is the one you add to rolls. The small one is the score it comes from: take 10 off it, halve it and round down.</p> : <p className="ab-pop-text">{entry.explain}</p>}
      </Fold>
    </div>
  );
}

/** A skill row while the sheet is picking: one to pick or put back, one picked for another choice (a press goes to it), or a wasted pick. */
export interface SkillRowPick {
  /** "wasted": a pick of this choice that does nothing; it is not marked, and a press removes it. */
  state: "picked" | "open" | "other" | "wasted";
  /** What a press does, for screen readers. */
  action: string;
  onPress: () => void;
  onPoint?: (on: boolean) => void;
}
export type SkillRowPicks = Partial<Record<SkillKey, SkillRowPick>>;

/** One saving throw or skill: a mark (filled when proficient, ringed for expertise, with words for screen readers), the name and the total. */
function Row({ entry, save = false, pick }: { entry: SheetEntry; save?: boolean; pick?: SkillRowPick }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, save ? entry.label.toLowerCase() : (entry.short ?? entry.label).toLowerCase());
  const proficient = entry.proficient === true;
  const expert = entry.expert === true;
  const hint = hintForKey(entry.key)?.text;
  // A row that picks does not open.
  const button = pick ? { type: "button" as const, "aria-pressed": pick.state === "picked" || pick.state === "open" ? pick.state === "picked" : undefined, onClick: pick.onPress } : at.buttonProps;
  const point = pick?.onPoint && {
    onMouseEnter: () => pick.onPoint!(true),
    onMouseLeave: () => pick.onPoint!(false),
    onFocus: () => pick.onPoint!(true),
    onBlur: () => pick.onPoint!(false),
  };
  return (
    <li className={`prof-row${save ? " is-save" : ""}${proficient ? " is-prof" : ""} ${v.className}`} data-key={entry.key} data-opened={(!pick && at.open) || undefined} data-pick={pick?.state === "wasted" ? undefined : pick?.state}>
      <button {...button} {...point} className="prof-btn">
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
          {pick && <span className="sr-only">. {pick.action}</span>}
        </span>
        <span className="prof-num">
          <span className={`prof-total${entry.text === NONE ? " blank" : ""}`}>{entry.text}</span>
          {v.was !== null && <span className="was">was {v.was}</span>}
        </span>
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={pick ? { ...at, open: false } : at}>
        <EntryDetail entry={entry} hint={`Roll a d20 and add this. ${hint ?? ""}${!save && !proficient ? " You are not trained in it, but you can still try." : ""}`} />
      </Fold>
    </li>
  );
}
