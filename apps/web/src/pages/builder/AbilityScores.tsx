import { useId, type ReactNode, type Ref } from "react";
import {
  ABILITY_ORDER,
  abilityName,
  encodeChoicePicks,
  speciesAbilityIncreases,
  validateChoicePicks,
  type AbilityRankEntry,
  type ChoicePicks,
  type IncreaseChoice,
  type SpeciesIncreases,
} from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { abilityAbbr, formatModifier, type SpeciesOption } from "../builderLogic.js";
import { abilityEntries, abilityKey, type SheetEntry, type SheetModel } from "../builderSheet.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import { DEFAULT_ABILITY_STATE, type AbilityState } from "../abilityScoreState.js";
import { AbilityControl, AbilityMethodPanel } from "./AbilityInputs.js";
import { Meaning, Prompt } from "./parts.js";
import { Tags, explainOnClick, useEntryView } from "./sheetView.js";
import { Why } from "./Why.js";

/**
 * The six ability boxes. The base score comes from the chosen method (point buy unless changed), plus the
 * race's recorded fixed increases and the player's free-choice picks. Without `onChange` the method controls are hidden.
 */
export function AbilityScores({
  race,
  subrace,
  increases,
  subracePending = false,
  scores = DEFAULT_ABILITY_STATE,
  picks = [],
  ranking = null,
  onChange,
  editing = onChange !== undefined,
  footer,
  sectionRef,
  id,
  shown,
  onPreview,
  layout = "boxes",
}: {
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  increases: SpeciesIncreases | null;
  subracePending?: boolean;
  scores?: AbilityState;
  /** The player's free-choice picks, one list per choice (as read from the draft; validated here). */
  picks?: ChoicePicks;
  /** The picked class's ability ranking, used only to suggest picks. */
  ranking?: AbilityRankEntry[] | null;
  onChange?: (patch: ParamPatch) => void;
  /** True while the Ability scores step is open: the method panel, the per-box controls and the pickers show. Closed, the boxes only show scores and their breakdown. */
  editing?: boolean;
  /** Shown at the foot of the open area (the "Next" button). */
  footer?: ReactNode;
  sectionRef?: Ref<HTMLElement>;
  id?: string;
  /** The sheet to show (the committed one, or a preview of a choice). When absent, the boxes show what `scores` and `picks` give. */
  shown?: SheetModel;
  /** Called with what a hovered or focused control would change, or null when it is left. */
  onPreview?: (patch: ParamPatch | null) => void;
  /** "boxes": the six full boxes (phone). "panel": the wide-screen step panel with a compact row per ability (the scores themselves are in the strip); it only shows while editing. */
  layout?: "boxes" | "panel";
}) {
  const headId = useId();
  const entries: (SheetEntry | undefined)[] = shown ? ABILITY_ORDER.map((a) => shown[abilityKey(a)]) : abilityEntries({ race, subrace, increases, abilities: scores, picks });
  const own = [race, subrace].flatMap((r) => (r && r.facts ? [{ name: r.summary.name, inc: speciesAbilityIncreases(r.facts) }] : []));
  /** Each recorded fixed increase with the record (race or subrace) it came from. */
  const fixedByOwner = own.flatMap((o) => o.inc.fixed.map((f) => ({ owner: o.name, ability: f.ability, amount: f.amount, sources: f.sources })));
  /** Every free choice, in the same order as `increases.choices`; `i` is that index. */
  const choices = increases ? own.flatMap((o) => o.inc.choices.map((c) => ({ o, c }))).map((x, i) => ({ ...x, i })) : [];
  const valid = increases ? validateChoicePicks(increases.choices, picks) : [];
  const edit = editing ? onChange : undefined;
  const controls = edit !== undefined;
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
  const notes = (
    <>
      {!race && <p className="b-quiet ab-choice">Pick a race to add its bonuses.</p>}
      {subracePending && <p className="b-quiet ab-choice">Subrace bonuses not included yet.</p>}
      {race && !increases && <p className="b-quiet ab-choice">Race bonuses are not recorded yet for this race.</p>}
    </>
  );
  const rest = (
    <>
      {choices.map(({ o, c, i }) => (
        <ChoicePicker key={`${o.name}-${c.source.name}-${i}`} owner={o.name} choice={c} picked={valid[i] ?? []} ranking={ranking} interactive={controls} onToggle={(a) => onChange?.(toggled(i, a))} patchFor={(a) => toggled(i, a)} onPreview={onPreview} />
      ))}
      {notes}
      {why}
      {controls && footer}
    </>
  );
  if (layout === "panel") {
    if (!edit) {
      // Closed: a compact read-only section keeps the free-choice picks, the notes and the Why? in view.
      return (
        <section ref={sectionRef} id={id} tabIndex={-1} className="sheet-select-summary st-abil" aria-label="Ability score bonuses">
          {choices.map(({ o, c, i }) => {
            const got = valid[i] ?? [];
            return (
              <p key={`${o.name}-${c.source.name}-${i}`} className="ab-choice ab-choice-summary">
                {o.name}: {got.length > 0 ? `${got.map((a) => `${formatModifier(c.amount)} ${abilityName(a)}`).join(", ")} (your choice)` : "not chosen yet"}
              </p>
            );
          })}
          {notes}
          {why}
        </section>
      );
    }
    return (
      <section ref={sectionRef} id={id} tabIndex={-1} className="sheet-select st-abil" aria-labelledby={headId}>
        <h2 id={headId}>Ability scores</h2>
        <p className="b-hint">The scores themselves are in the strip above the sheet.</p>
        <AbilityMethodPanel state={scores} onChange={edit} />
        <ul className="ab-rows" aria-label="Base scores">
          {ABILITY_ORDER.map((a, i) => (
            <li key={a} className="ab-row">
              <span className="ab-row-name">
                <span aria-hidden="true">{abilityAbbr(a).toUpperCase()}</span>
                <span className="b-sr">{abilityName(a)}</span>
              </span>
              <AbilityControl state={scores} index={i} onChange={edit} onPreview={onPreview} />
            </li>
          ))}
        </ul>
        {rest}
      </section>
    );
  }
  return (
    <section ref={sectionRef} id={id} tabIndex={-1} className={`sheet-abilities st-abil${controls ? " is-open" : ""}`} aria-labelledby={headId}>
      <h2 id={headId} className="b-sr">
        Ability scores
      </h2>
      {edit && <AbilityMethodPanel state={scores} onChange={edit} />}
      <ul className="ab-list">
        {entries.map((e, i) => (
          <AbilityBox key={ABILITY_ORDER[i]} entry={e} ability={ABILITY_ORDER[i]!}>
            {edit && <AbilityControl state={scores} index={i} onChange={edit} onPreview={onPreview} />}
          </AbilityBox>
        ))}
      </ul>
      {rest}
    </section>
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
  owner,
  choice,
  picked,
  ranking,
  interactive,
  onToggle,
  patchFor,
  onPreview,
}: {
  owner: string;
  choice: IncreaseChoice;
  picked: AbilityKey[];
  ranking: AbilityRankEntry[] | null;
  interactive: boolean;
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
    <div className="ab-choice ab-picker" role="group" aria-labelledby={id}>
      <p id={id} className="ab-picker-title">
        {owner}: choose {what} for +{choice.amount}
        {not}
      </p>
      {interactive && (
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
                  {abilityAbbr(a).toUpperCase()}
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
      )}
      <p className="b-quiet ab-picker-count" aria-live="polite">
        {picked.length} of {choice.count} chosen{suggested.length > 0 && interactive ? " (★ = suggested for your class)" : ""}
      </p>
    </div>
  );
}

/** One ability box: the score and modifier, its source tags, and what the step's controls add (children). A click anywhere in it explains it. */
function AbilityBox({ entry, ability, children }: { entry: SheetEntry | undefined; ability: AbilityKey; children?: ReactNode }) {
  const view = useEntryView(entry);
  const none = entry === undefined || entry.modifier === null || entry.modifier === undefined;
  return (
    <li className={`ab-box${view.className ? ` ${view.className}` : ""}`} onClick={explainOnClick(view.explain)}>
      <span className="ab-abbr" aria-hidden="true">
        {abilityAbbr(ability).toUpperCase()}
      </span>
      <span className="b-sr">{abilityName(ability)}</span>
      <span className="ab-mod">{none ? "\u2014" : formatModifier(entry.modifier!)}</span>
      <span className="ab-score">{entry?.text ?? "\u2014"}</span>
      {view.was !== null && <span className="was">was {view.was}</span>}
      {children}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn ab-explain" aria-label={`Where ${abilityName(ability)} comes from`} onClick={view.explain}>
        Where from?
      </button>
    </li>
  );
}
