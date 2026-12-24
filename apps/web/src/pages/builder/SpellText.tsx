import type { Spell } from "@table-forge/shared";
import { Markdown } from "../../components/Markdown.js";
import { componentsText } from "../../components/SpellCard.js";
import { capitalise, castingTimeLabel } from "../../format.js";

/** A spell's facts and rules text, as the sheet and the spellbook show them. */
export function SpellDetails({ spell: s, headingStart }: { spell: Spell; headingStart: number }) {
  const facts = [
    ["Casting time", s.castingTime === "reaction" && s.reactionCondition ? `1 reaction, ${s.reactionCondition}` : castingTimeLabel(s.castingTime)],
    ["Range", s.range],
    ["Duration", `${s.concentration ? "Concentration, " : ""}${capitalise(s.duration)}`],
    ["Components", `${componentsText(s.components)}${s.components.materialCostGp !== null ? ` — ${s.components.materialCostGp} gp` : ""}${s.components.materialConsumed ? " (used up)" : ""}`],
  ];
  return (
    <>
      <dl className="spell-facts">
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Markdown headingStart={headingStart}>{s.description}</Markdown>
      {s.higherLevel && <Markdown headingStart={headingStart}>{`**At higher levels.** ${s.higherLevel}`}</Markdown>}
    </>
  );
}
