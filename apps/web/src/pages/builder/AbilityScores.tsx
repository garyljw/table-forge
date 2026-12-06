import { useId } from "react";
import { ABILITY_ORDER, abilityName, speciesAbilityIncreases, type SpeciesIncreases } from "@table-forge/core";
import { abilityAbbr, abilityTotals, formatModifier, type SpeciesOption } from "../builderLogic.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import { baseScores, DEFAULT_ABILITY_STATE, type AbilityState } from "../abilityScoreState.js";
import { AbilityControl, AbilityMethodPanel } from "./AbilityInputs.js";
import { Meaning, Prompt } from "./parts.js";
import { Why } from "./Why.js";

/**
 * The six ability boxes. The base score comes from the chosen method (point buy unless changed), plus the
 * race's recorded fixed increases; free choices are only mentioned. Without `onChange` the method controls are hidden.
 */
export function AbilityScores({
  race,
  subrace,
  increases,
  subracePending = false,
  scores = DEFAULT_ABILITY_STATE,
  onChange,
}: {
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  increases: SpeciesIncreases | null;
  subracePending?: boolean;
  scores?: AbilityState;
  onChange?: (patch: ParamPatch) => void;
}) {
  const headId = useId();
  const totals = abilityTotals(baseScores(scores), increases);
  const own = [race, subrace].flatMap((r) => (r && r.facts ? [{ name: r.summary.name, inc: speciesAbilityIncreases(r.facts) }] : []));
  /** Each recorded fixed increase with the record (race or subrace) it came from. */
  const fixedByOwner = own.flatMap((o) => o.inc.fixed.map((f) => ({ owner: o.name, ability: f.ability, amount: f.amount, sources: f.sources })));
  const signed = (n: number) => `${n < 0 ? "\u2212" : "+"} ${Math.abs(n)}`;
  const choices = own.flatMap((o) => o.inc.choices.map((c, i) => ({ o, c, i })));
  return (
    <section className="sheet-abilities" aria-labelledby={headId}>
      <h2 id={headId} className="b-sr">
        Ability scores
      </h2>
      {onChange && <AbilityMethodPanel state={scores} onChange={onChange} />}
      <ul className="ab-list">
        {totals.map((t, i) => (
          <li key={t.ability} className="ab-box">
            <span className="ab-abbr" aria-hidden="true">
              {abilityAbbr(t.ability).toUpperCase()}
            </span>
            <span className="b-sr">{abilityName(t.ability)}</span>
            <span className="ab-mod">{t.modifier === null ? "\u2014" : formatModifier(t.modifier)}</span>
            <span className="ab-score">{t.total ?? "\u2014"}</span>
            {onChange && <AbilityControl state={scores} index={i} onChange={onChange} />}
            {t.bonus !== 0 && t.base !== null && (
              <span className="ab-note">
                {t.base}
                {fixedByOwner
                  .filter((f) => f.ability === t.ability)
                  .map((f) => ` ${signed(f.amount)} ${f.owner}`)
                  .join("")}
              </span>
            )}
          </li>
        ))}
      </ul>
      {choices.map(({ o, c, i }) => (
        <p key={`${o.name}-${c.source.name}-${i}`} className="b-quiet ab-choice">
          +{c.amount} to {c.count === 1 ? "one ability" : `${c.count} abilities`} of your choice: chosen later
        </p>
      ))}
      {!race && <p className="b-quiet ab-choice">Pick a race to add its bonuses.</p>}
      {subracePending && <p className="b-quiet ab-choice">Subrace bonuses not included yet.</p>}
      {race && !increases && <p className="b-quiet ab-choice">Race bonuses are not recorded yet for this race.</p>}
      <Why about="about ability bonuses">
        {!race || !increases ? (
          <Prompt>Race bonuses appear once you pick a race that has them recorded.</Prompt>
        ) : (
          <>
            <Meaning meaning="Each score starts from the method you chose above; race bonuses are added on top. Choices are made later." from="the race you picked" />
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
                    from {o.name}: {c.source.name}. You choose these later.
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Why>
    </section>
  );
}
