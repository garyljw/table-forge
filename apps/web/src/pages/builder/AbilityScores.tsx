import { useId, type Ref } from "react";
import {
  ABILITY_ORDER,
  abilityName,
  encodeChoicePicks,
  speciesIncreasesByOwner,
  validateChoicePicks,
  type AbilityRankEntry,
  type ChoicePicks,
  type IncreaseChoice,
  type SpeciesIncreases,
} from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { formatModifier, type SpeciesOption } from "../builderLogic.js";
import { abilityKey, type SheetModel } from "../builderSheet.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import { DEFAULT_ABILITY_STATE, leanAbilities, suggestionPatch, type AbilityState } from "../abilityScoreState.js";
import { AbilityControl, AbilityMethodPanel } from "./AbilityInputs.js";
import { Ask } from "./Cards.js";
import { abilityQuestion, article } from "./questions.js";
import { Meaning, Prompt } from "./parts.js";
import { Why } from "./Why.js";

/**
 * The coach's part of the Ability scores step: the method, what is left, the suggestion, the race's free-choice pickers and why the
 * bonuses apply. The scores themselves (the base from the method plus those bonuses) are set in the columns on the sheet, or on a
 * phone in rows here.
 */
export function AbilityScores({
  race,
  subrace,
  increases,
  scores = DEFAULT_ABILITY_STATE,
  picks = [],
  ranking = null,
  className = null,
  onChange,
  shown,
  sectionRef,
  id,
  onPreview,
}: {
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  increases: SpeciesIncreases | null;
  scores?: AbilityState;
  /** The player's free-choice picks, one list per choice (as read from the draft; validated here). */
  picks?: ChoicePicks;
  /** The picked class's ability ranking, used only to suggest. */
  ranking?: AbilityRankEntry[] | null;
  className?: string | null;
  onChange: (patch: ParamPatch) => void;
  /** Given on a phone, where the sheet is not beside the coach: the sheet to read each score from, in rows with the controls. */
  shown?: SheetModel;
  sectionRef?: Ref<HTMLElement>;
  id?: string;
  /** Called with what a hovered or focused control would change, or null when it is left. */
  onPreview?: (patch: ParamPatch | null) => void;
}) {
  const own = speciesIncreasesByOwner(race && { name: race.summary.name, facts: race.facts }, subrace && { name: subrace.summary.name, facts: subrace.facts });
  /** Each recorded fixed increase with the record (race or subrace) it came from. */
  const fixedByOwner = own.flatMap((o) => o.inc.fixed.map((f) => ({ owner: o.name, ability: f.ability, amount: f.amount, sources: f.sources })));
  /** Every free choice, in the same order as `increases.choices`; `i` is that index. */
  const choices = increases ? own.flatMap((o) => o.inc.choices.map((c) => ({ o, c }))).map((x, i) => ({ ...x, i })) : [];
  const valid = increases ? validateChoicePicks(increases.choices, picks) : [];
  /** The patch that picking (or unpicking) this ability in choice `i` would make. */
  const toggled = (i: number, ability: AbilityKey): ParamPatch => {
    const next = valid.map((g) => [...g]);
    const group = next[i] ?? [];
    const count = choices[i]?.c.count ?? 0;
    if (group.includes(ability)) next[i] = group.filter((a) => a !== ability);
    else if (count === 1) next[i] = [ability];
    else next[i] = [...group, ability];
    return { abc: encodeChoicePicks(next) };
  };
  const why = (
    <Why about="about ability bonuses">
      {!race || !increases ? (
        <Prompt>Race bonuses appear once you pick a race that has them recorded.</Prompt>
      ) : (
        <>
          <Meaning meaning="Each score starts from the method you chose above; race bonuses are added on top, including any free choices you make." from="the race you picked" />
          <ul>
            {[...fixedByOwner]
              .sort((a, b) => ABILITY_ORDER.indexOf(a.ability) - ABILITY_ORDER.indexOf(b.ability))
              .map((f, i) => (
                <li key={`${f.owner}-${f.ability}-${i}`}>
                  <strong>
                    {formatModifier(f.amount)} {abilityName(f.ability)}
                  </strong>
                  <span className="b-quiet"> from {f.sources.map((src) => `${f.owner}: ${src.name}`).join("; ")}</span>
                </li>
              ))}
            {choices.map(({ o, c, i }) => (
              <li key={`${o.name}-${c.source.name}-${i}`}>
                <strong>
                  +{c.amount} to {c.count === 1 ? "one ability" : `${c.count} different abilities`} of your choice
                  {c.excludes.length > 0 ? ` (not ${c.excludes.map(abilityName).join(" or ")})` : ""}
                </strong>
                <span className="b-quiet">
                  {" "}
                  from {o.name}: {c.source.name}.{" "}
                  {(valid[i] ?? []).length > 0 ? `You chose ${(valid[i] ?? []).map(abilityName).join(" and ")}.` : "Nothing chosen yet."}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Why>
  );
  return (
    <section ref={sectionRef} id={id} tabIndex={-1} className="sheet-select st-abil" aria-label="Ability scores">
      <Ask question={abilityQuestion(shown !== undefined)} />
      <div data-todo="rolls" tabIndex={-1}>
        <AbilityMethodPanel state={scores} onChange={onChange} />
      </div>
      <Suggestion state={scores} ranking={ranking} className={className} onChange={onChange} onPreview={onPreview} />
      {shown && <ScoreRows state={scores} shown={shown} leans={leanAbilities(ranking)} onChange={onChange} />}
      {choices.map(({ o, c, i }) => (
        <ChoicePicker key={`${o.name}-${c.source.name}-${i}`} index={i} owner={o.name} choice={c} picked={valid[i] ?? []} ranking={ranking} onToggle={(a) => onChange(toggled(i, a))} patchFor={(a) => toggled(i, a)} onPreview={onPreview} />
      ))}
      {why}
    </section>
  );
}

/** A phone's six rows: the ability, what it comes to now, and its control. */
function ScoreRows({ state, shown, leans, onChange }: { state: AbilityState; shown: SheetModel; leans: readonly AbilityKey[]; onChange: (patch: ParamPatch) => void }) {
  return (
    <div className="ab-rows" role="group" aria-label="Scores" data-todo="scores" tabIndex={-1}>
      {ABILITY_ORDER.map((a, i) => {
        const e = shown[abilityKey(a)];
        return (
          <div key={a} className="ab-row">
            <span className="ab-row-name">
              {abilityName(a)}
              {leans.includes(a) && (
                <span className="ab-key">
                  {" "}
                  key<span className="sr-only"> for your class</span>
                </span>
              )}
            </span>
            <span className="ab-row-total">{e && e.modifier !== null && e.modifier !== undefined ? `${e.text} (${formatModifier(e.modifier)})` : "—"}</span>
            <div className="ab-set">
              <AbilityControl state={state} index={i} onChange={onChange} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The button that fills in the scores for the class, and what the class leans on. Its room is the same whatever it holds. */
function Suggestion({
  state,
  ranking,
  className,
  onChange,
  onPreview,
}: {
  state: AbilityState;
  ranking: AbilityRankEntry[] | null;
  className: string | null;
  onChange: (patch: ParamPatch) => void;
  onPreview?: (patch: ParamPatch | null) => void;
}) {
  const patch = suggestionPatch(state, ranking);
  const leans = leanAbilities(ranking).map(abilityName);
  const who = className && `${article(className)} ${className}`;
  return (
    <div className="ab-suggestion">
      {patch && (
        <button
          type="button"
          className="b-btn ab-use"
          onClick={() => onChange(patch)}
          onMouseEnter={() => onPreview?.(patch)}
          onMouseLeave={() => onPreview?.(null)}
          onFocus={() => onPreview?.(patch)}
          onBlur={() => onPreview?.(null)}
        >
          Use the suggestion for {who}
        </button>
      )}
      <p className="b-quiet">
        {!who
          ? "Pick a class and a suggestion for your scores appears here."
          : leans.length === 0
            ? `There is no suggestion: what ${who} relies on is not recorded.`
            : `${who[0]!.toUpperCase()}${who.slice(1)} leans on ${leans[0]} first${leans[1] ? `, then ${leans[1]}` : ""}.`}
      </p>
    </div>
  );
}

/** The abilities the class relies on most among those still allowed, up to `count`; none without a ranking. */
function suggestedAbilities(choice: IncreaseChoice, ranking: AbilityRankEntry[] | null): AbilityKey[] {
  if (!ranking) return [];
  return ranking
    .filter((e) => e.weight > 0 && !choice.excludes.includes(e.ability))
    .slice(0, choice.count)
    .map((e) => e.ability);
}

function ChoicePicker({
  index,
  owner,
  choice,
  picked,
  ranking,
  onToggle,
  patchFor,
  onPreview,
}: {
  index: number;
  owner: string;
  choice: IncreaseChoice;
  picked: AbilityKey[];
  ranking: AbilityRankEntry[] | null;
  onToggle: (ability: AbilityKey) => void;
  patchFor: (ability: AbilityKey) => ParamPatch;
  onPreview?: (patch: ParamPatch | null) => void;
}) {
  const id = useId();
  const full = picked.length >= choice.count;
  const suggested = suggestedAbilities(choice, ranking);
  const what = choice.count === 1 ? "one ability" : `${choice.count} different abilities`;
  const not = choice.excludes.length > 0 ? ` (not ${choice.excludes.map(abilityName).join(" or ")})` : "";
  return (
    <div className="ab-choice ab-picker" role="group" aria-labelledby={id} data-todo={`bonus:${index}`} tabIndex={-1}>
      <p id={id} className="ab-picker-title">
        {owner}: choose {what} for +{choice.amount}
        {not}
      </p>
      <ul className="ab-picker-list">
          {ABILITY_ORDER.map((a) => {
            const isPicked = picked.includes(a);
            const excluded = choice.excludes.includes(a);
            const isSuggested = suggested.includes(a);
            return (
              <li key={a}>
                <button
                  type="button"
                  className={`b-btn ab-pick${isSuggested && !isPicked ? " is-suggested" : ""}`}
                  aria-pressed={isPicked}
                  aria-label={`${abilityName(a)}${isSuggested ? ", suggested for your class" : ""}`}
                  disabled={excluded || (full && !isPicked && choice.count !== 1)}
                  onClick={() => onToggle(a)}
                  onMouseEnter={() => onPreview?.(patchFor(a))}
                  onMouseLeave={() => onPreview?.(null)}
                  onFocus={() => onPreview?.(patchFor(a))}
                  onBlur={() => onPreview?.(null)}
                >
                  {abilityName(a)}
                  {isSuggested && (
                    <span className="ab-suggest" aria-hidden="true">
                      {" "}
                      ★
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      <p className="b-quiet ab-picker-count" aria-live="polite">
        {picked.length} of {choice.count} chosen{suggested.length > 0 ? " (★ = suggested for your class)" : ""}
      </p>
    </div>
  );
}

