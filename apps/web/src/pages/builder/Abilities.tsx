import type { ReactNode } from "react";
import { ABILITY_ORDER, abilityName, SKILL_ABILITY } from "@table-forge/core";
import type { AbilityKey, SkillKey } from "@table-forge/shared";
import { formatModifier } from "../builderLogic.js";
import { abilityKey, NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { SourceNames } from "./sheetView.js";
import { Chips, EntryDetail, Fold, useOpen, useValue } from "./sheetUi.js";
import { ABILITY_HINTS, ABILITY_NOTES, hintForKey } from "./skillHints.js";
import { AbilityControl } from "./AbilityInputs.js";
import type { AbilityState } from "../abilityScoreState.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";

/** What the columns need to set the base scores, while that is the step in hand. */
export interface ScoreControls {
  state: AbilityState;
  onChange: (patch: ParamPatch) => void;
  onPreview?: (patch: ParamPatch | null) => void;
  /** The abilities the class leans on, marked "key". */
  leans: readonly AbilityKey[];
}

/**
 * The six ability columns: the modifier large and the score small, the saving throw, then the skills that use the ability, A to Z.
 * `room` keeps a row under each score for its control, filled while `controls` is given.
 */
export function AbilityColumns({ display, room = false, controls = null, picks = null }: { display: SheetModel; room?: boolean; controls?: ScoreControls | null; picks?: SkillRowPicks | null }) {
  // The model adds the skills A-Z, so their order is kept.
  const skills = Object.values(display).filter((e) => e.key.startsWith("skill."));
  // While setting, the columns are one group, which the coach's foot bar leads to.
  return (
    <div className="abs" {...(controls && { role: "group", "aria-label": "Scores", "data-todo": "scores", tabIndex: -1 })}>
      {ABILITY_ORDER.map((a, i) => (
        <Column key={a} ability={a} picks={picks} isKey={controls?.leans.includes(a) ?? false} display={display} skills={skills.filter((e) => SKILL_ABILITY[e.key.slice("skill.".length) as keyof typeof SKILL_ABILITY] === a)}>
          {room && <div className="ab-set">{controls && <AbilityControl state={controls.state} index={i} onChange={controls.onChange} onPreview={controls.onPreview} />}</div>}
        </Column>
      ))}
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

/** One saving throw or skill: a mark (filled when proficient, ringed for expertise, with words for screen readers), the name and the total. */
/** A skill row while the active choice has something to say about it: one that can be pressed to pick, or one already had. */
export interface SkillRowPick {
  state: "picked" | "open" | "taken";
  /** What a press does, for screen readers. Not given where a press opens the explanation as usual. */
  action?: string;
  onPress?: () => void;
  onPoint: (on: boolean) => void;
  describedBy?: string;
}
export type SkillRowPicks = Partial<Record<SkillKey, SkillRowPick>>;

function Row({ entry, save = false, pick }: { entry: SheetEntry; save?: boolean; pick?: SkillRowPick }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, save ? entry.label.toLowerCase() : (entry.short ?? entry.label).toLowerCase());
  const proficient = entry.proficient === true;
  const expert = entry.expert === true;
  const hint = hintForKey(entry.key)?.text;
  const press = pick?.onPress;
  // A row that picks does not open: the coach says what the skill is for.
  const button = press ? { type: "button" as const, "aria-pressed": pick.state === "picked", onClick: press } : at.buttonProps;
  const point = pick && {
    onMouseEnter: () => pick.onPoint(true),
    onMouseLeave: () => pick.onPoint(false),
    onFocus: () => pick.onPoint(true),
    onBlur: () => pick.onPoint(false),
    "aria-describedby": pick.describedBy,
  };
  return (
    <li className={`prof-row${save ? " is-save" : ""}${proficient ? " is-prof" : ""} ${v.className}`} data-key={entry.key} data-opened={(!press && at.open) || undefined} data-pick={press ? pick.state : undefined}>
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
          {press && <span className="sr-only">. {pick.action}</span>}
        </span>
        <span className="prof-num">
          <span className={`prof-total${entry.text === NONE ? " blank" : ""}`}>{entry.text}</span>
          {v.was !== null && <span className="was">was {v.was}</span>}
        </span>
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={press ? { ...at, open: false } : at}>
        <EntryDetail entry={entry} hint={`Roll a d20 and add this. ${hint ?? ""}${!save && !proficient ? " You are not trained in it, but you can still try." : ""}`} />
      </Fold>
    </li>
  );
}
