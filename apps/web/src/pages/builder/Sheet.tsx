import type { ReactNode } from "react";
import { Link } from "wouter";
import { abilityName, classRuleFacts, describeClassFact, speciesAbilityIncreases, taglineOf, type SpeciesIncreases } from "@table-forge/core";
import { classFighting, classRanking, increasesFor, raceChips, type ClassOption, type SpeciesOption } from "../builderLogic.js";
import { Why } from "./Why.js";

const Prompt = ({ children }: { children: ReactNode }) => <span className="b-quiet">{children}</span>;

function Entry({ title, why, children }: { title: string; why?: ReactNode; children: ReactNode }) {
  return (
    <div className="sheet-entry">
      <h3>{title}</h3>
      <div className="sheet-value">{children}</div>
      {why && <Why about={`about ${title.toLowerCase()}`}>{why}</Why>}
    </div>
  );
}

const Meaning = ({ meaning, from }: { meaning: string; from?: string }) => (
  <>
    <p>{meaning}</p>
    {from && <p className="b-quiet">From: {from}</p>}
  </>
);

export function Sheet({ name, race, subrace, cls, subclass, choiceLevel }: {
  name: string;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  choiceLevel: number | null;
}) {
  const ranking = cls ? classRanking(cls, subclass) : null;
  const fighting = cls ? classFighting(cls, subclass) : null;
  const combined: SpeciesIncreases | null = increasesFor(race, subrace);
  const ownIncreases = [race, subrace].flatMap((r) => (r && r.facts ? [{ name: r.summary.name, inc: speciesAbilityIncreases(r.facts) }] : []));
  const recorded = combined !== null;
  const subclassRules = classRuleFacts(subclass?.facts);
  const taglines = [
    { role: "race", text: (subrace ? taglineOf(subrace.facts) : null) ?? (race ? taglineOf(race.facts) : null) },
    { role: "class", text: (subclass ? taglineOf(subclass.facts) : null) ?? (cls ? taglineOf(cls.facts) : null) },
  ].filter((t): t is { role: string; text: string } => t.text !== null);
  const best = ranking ? ranking.filter((e) => e.weight > 0).slice(0, 3) : [];
  const from = cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined;

  return (
    <aside className="builder-sheet" aria-label="Character sheet">
      <h2>{name.trim() !== "" ? name : <span className="b-quiet">Your character</span>}</h2>
      <p className="sheet-line">
        {race ? (
          <>
            <Link href={`/races/${race.summary.id}`}>{race.summary.name}</Link>
            {subrace && (
              <>
                {" — "}
                <Link href={`/races/${subrace.summary.id}`}>{subrace.summary.name}</Link>
              </>
            )}
          </>
        ) : (
          <Prompt>No race yet</Prompt>
        )}
        {" · "}
        {cls ? (
          <>
            <Link href={`/classes/${cls.summary.id}`}>{cls.summary.name}</Link>
            {subclass && (
              <>
                {" — "}
                <Link href={`/classes/${subclass.summary.id}`}>{subclass.summary.name}</Link>
              </>
            )}
          </>
        ) : (
          <Prompt>No class yet</Prompt>
        )}
      </p>
      {taglines.map((t) => (
        <p key={t.role} className="sheet-tagline">{t.text}</p>
      ))}
      <Why about="about race, class and name">
        <p>Name: what your character is called.</p>
        <p>Race: your character's people. It gives ability score increases and traits. From the race you picked.</p>
        <p>Class: what your character does best. It sets your hit die, saving throws and class features. From the class you picked.</p>
      </Why>

      <Entry
        title="Ability bonuses"
        why={
          race && recorded && combined ? (
            <>
              <Meaning meaning="Added to your ability scores when you set them." from="the race you picked" />
              <ul>
                {combined.fixed.map((f) => (
                  <li key={f.ability}>
                    <strong>
                      +{f.amount} {abilityName(f.ability)}
                    </strong>
                    <span className="b-quiet">
                      {" "}
                      from{" "}
                      {ownIncreases
                        .flatMap((o) => o.inc.fixed.filter((x) => x.ability === f.ability).flatMap((x) => x.sources.map((s) => `${o.name}: ${s.name}`)))
                        .join("; ")}
                    </span>
                  </li>
                ))}
                {ownIncreases.flatMap((o) =>
                  o.inc.choices.map((c, i) => (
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
                  )),
                )}
              </ul>
            </>
          ) : undefined
        }
      >
        {!race ? (
          <Prompt>Appear once you pick a race.</Prompt>
        ) : !recorded || !combined ? (
          <Prompt>Not recorded yet for this race.</Prompt>
        ) : raceChips(combined).length === 0 ? (
          <Prompt>None recorded.</Prompt>
        ) : (
          <span className="b-chips">
            {raceChips(combined).map((c) => (
              <span key={c} className="b-chip">{c}</span>
            ))}
          </span>
        )}
      </Entry>

      <Entry title="Hit die" why={cls ? <Meaning meaning="The die you roll for hit points when you gain a level." from={cls.summary.name} /> : undefined}>
        {cls ? cls.summary.hitDice ? cls.summary.hitDice.toLowerCase() : <Prompt>Not recorded.</Prompt> : <Prompt>Comes with the class.</Prompt>}
      </Entry>

      <Entry title="Saving throws" why={cls ? <Meaning meaning="You add your proficiency bonus when you make these saving throws." from={cls.summary.name} /> : undefined}>
        {cls ? cls.savingThrows.length > 0 ? cls.savingThrows.join(", ") : <Prompt>Not recorded.</Prompt> : <Prompt>Come with the class.</Prompt>}
      </Entry>

      <Entry
        title="Fights with"
        why={
          fighting ? (
            <>
              <Meaning meaning="What the class is built around: weapons or spells, and how much spellcasting it has." from={from} />
              <ul>
                <li>
                  <strong>Main attack: {fighting.mainAttack.style}</strong>
                  <ul>
                    {fighting.mainAttack.reasons.length === 0 && <li className="b-quiet">No weapon or spell facts recorded.</li>}
                    {fighting.mainAttack.reasons.map((r, i) => (
                      <li key={i}>
                        {r.label}
                        {r.source && <span className="b-quiet"> ({r.source.name})</span>}
                      </li>
                    ))}
                  </ul>
                </li>
                <li>
                  <strong>
                    Spellcasting:{" "}
                    {fighting.spellcasting.role === "none"
                      ? "none"
                      : `${fighting.spellcasting.role} — ${fighting.spellcasting.slots} slot${fighting.spellcasting.slots === 1 ? "" : "s"}${fighting.spellcasting.recovery === "shortRest" ? " (short rest)" : ""}, ${fighting.spellcasting.cantrips} cantrip${fighting.spellcasting.cantrips === 1 ? "" : "s"} at level 3`}
                  </strong>
                  {fighting.spellcasting.reasons.length > 0 && (
                    <ul>
                      {fighting.spellcasting.reasons.map((r, i) => (
                        <li key={i}>
                          {r.label}
                          {r.source && <span className="b-quiet"> ({r.source.name})</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              </ul>
            </>
          ) : undefined
        }
      >
        {!cls ? <Prompt>Pick a class to see this.</Prompt> : !fighting ? <Prompt>Not recorded yet for this class.</Prompt> : <>{fighting.mainAttack.style}{fighting.spellcasting.role === "none" ? "" : fighting.mainAttack.style === "spells" ? "" : " and some spells"}</>}
      </Entry>

      <Entry title="Best abilities" why={ranking ? <BestWhy ranking={ranking} from={from} /> : undefined}>
        {!cls ? <Prompt>Pick a class to see this.</Prompt> : !ranking ? <Prompt>Not recorded yet for this class.</Prompt> : best.length === 0 ? <Prompt>None stand out.</Prompt> : best.map((e) => abilityName(e.ability)).join(", ")}
      </Entry>

      <Entry
        title="Subclass"
        why={
          cls && subclass && subclassRules.length > 0 ? (
            <>
              <Meaning meaning="A specialisation inside your class. It adds features from the level you choose it." from={subclass.summary.name} />
              <ul>
                {subclassRules.map((f, i) => (
                  <li key={i}>
                    {describeClassFact(f)} <span className="b-quiet">(level {f.level}, {f.source.name})</span>
                  </li>
                ))}
              </ul>
            </>
          ) : undefined
        }
      >
        {!cls ? (
          <Prompt>Pick a class first.</Prompt>
        ) : (
          <>
            {subclass ? subclass.summary.name : <Prompt>None picked. Optional for now.</Prompt>}
            <p className="b-quiet">{choiceLevel !== null ? `Chosen at level ${choiceLevel}.` : "The level it is chosen at is not recorded."}</p>
            {subclass && subclassRules.length === 0 && <p className="b-quiet">Not recorded yet for this subclass.</p>}
          </>
        )}
      </Entry>

      <p className="b-quiet b-unsaved">Not saved yet: saving comes next.</p>
    </aside>
  );
}

function BestWhy({ ranking, from }: { ranking: NonNullable<ReturnType<typeof classRanking>>; from?: string }) {
  return (
    <>
      <Meaning meaning="The abilities worth putting your best scores in, worked out from what the class does. Heaviest first." from={from} />
      <ol className="builder-ranking">
        {ranking.map((e) => (
          <li key={e.ability}>
            <strong>{abilityName(e.ability)}</strong> <span className="b-chip">weight {e.weight}</span>
            <ul>
              {e.reasons.map((r, i) => (
                <li key={i}>
                  {r.label}
                  {r.source && <span className="b-quiet"> ({r.source.name})</span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}
