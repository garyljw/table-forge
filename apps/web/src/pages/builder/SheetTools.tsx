import type { BuilderChoice } from "@table-forge/core";
import { afterPress, choiceTitles, pickOptions, problemText, sheetChoices, type PickInput } from "../builderPicks.js";
import { methodPatch, type AbilityState } from "../abilityScoreState.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import { METHODS, MethodStatus, RollBoxes, useRoller } from "./AbilityInputs.js";
import { RollAgain } from "./Confirm.js";

/**
 * A wide screen with the coach hidden: what the sheet's own controls need, above the ability columns. The way of setting scores and
 * what it leaves to do, then which skill or expertise choice the rows are picking for, and anything about it that is not a row.
 */
export function SheetTools({ scores, onChange, input, active, onActivate, onPick }: {
  scores: AbilityState;
  onChange: (patch: ParamPatch) => void;
  input: PickInput;
  /** The choice the skill rows are picking for (null when there is none). */
  active: string | null;
  onActivate: (choiceId: string) => void;
  onPick: (c: BuilderChoice, picks: string[]) => void;
}) {
  const rolling = scores.method === "roll";
  const { asked, doRoll } = useRoller(onChange, rolling);
  const titles = choiceTitles(input);
  const list = sheetChoices(input.choices);
  return (
    <div className="sheet-tools">
      <div className="st-line">
        <div role="group" aria-label="How to set base scores" className="st-methods">
          {METHODS.map((m) => (
            <button key={m.id} type="button" className="b-btn st-btn" aria-pressed={scores.method === m.id} onClick={() => onChange(methodPatch(m.id))}>
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {/* One line for every method, so it is never empty: the rolls and their button while rolling, then what is left (last, as its words change). */}
      <div className="st-line st-state">
        {rolling && <RollBoxes state={scores} />}
        {rolling &&
          (scores.rolls ? (
            <RollAgain asked={asked} question="Clear rolls?" onYes={doRoll} />
          ) : (
            <button type="button" className="b-btn st-btn" data-roll onClick={doRoll}>
              Roll dice
            </button>
          ))}
        <MethodStatus state={scores} />
      </div>
      <div className="st-line st-choices">
        {list.map((c) => {
          const x = input.checked[c.id];
          const picks = x?.picks ?? [];
          const thieves = pickOptions(input, c).find((o) => o.value === "thievesTools");
          const next = thieves && afterPress(c, x, thieves.value, thieves.takenBy !== undefined);
          return (
            <span key={c.id} className="st-choice">
              <button type="button" className="b-btn st-btn" data-choice-id={c.id} aria-pressed={c.id === active} onClick={() => onActivate(c.id)}>
                {titles.get(c.id)} {"\u00b7"} {x?.valid.length ?? 0} of {c.count}
                {/* Its room is always there, so that finishing a choice moves nothing. */}
                <span style={x?.complete ? undefined : { visibility: "hidden" }}> {"\u2713"}</span>
              </button>
              {thieves && (
                <button type="button" className="b-btn st-btn" aria-pressed={picks.includes(thieves.value)} aria-disabled={!next || undefined} onClick={() => next && onPick(c, next)}>
                  {thieves.label}
                </button>
              )}
            </span>
          );
        })}
      </div>
      {list.map((c) => {
        const x = input.checked[c.id];
        return (
          (x?.problems.length ?? 0) > 0 && (
            <ul key={c.id} className="tool-problems" role="alert">
              {x!.problems.map((p, i) => {
                const label = pickOptions(input, c).find((o) => o.value === p.value)?.label ?? p.value;
                return (
                  <li key={i}>
                    {problemText(input, c, p)}{" "}
                    <button type="button" className="b-btn st-btn" aria-label={`Remove ${label}`} onClick={() => onPick(c, x!.picks.filter((v) => v !== p.value))}>
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )
        );
      })}
    </div>
  );
}
