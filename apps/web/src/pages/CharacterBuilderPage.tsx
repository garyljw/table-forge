import { useState } from "react";
import { Link } from "wouter";
import { abilityName, describeClassFact, speciesAbilityIncreases, subclassChoiceLevel, type SpeciesIncreases } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { getBuilderOptions } from "../api/builder.js";
import { Async } from "../components/States.js";
import { useApi } from "../hooks/useApi.js";
import { useDebouncedParam, useQueryParams } from "../hooks/useQueryParams.js";
import {
  baseClasses,
  baseSpecies,
  classChoicesForRace,
  classFighting,
  classRanking,
  increasesFor,
  plainChoices,
  raceChoicesForClass,
  subclassChoicesForRace,
  subclassesOf,
  subspeciesOf,
  TIER_LABEL,
  type Choice,
  type ClassOption,
  type SpeciesOption,
} from "./builderLogic.js";

export function CharacterBuilderPage() {
  const state = useApi((s) => getBuilderOptions(s), "builder-options");
  return (
    <section className="builder-wide">
      <h1>Character builder</h1>
      <Async state={state}>{(options) => <Builder options={options} />}</Async>
    </section>
  );
}

function ChoiceList({ legend, name, choices, isSelected, onPick, onClear }: {
  legend: string;
  name: string;
  choices: Choice[];
  isSelected: (c: Choice) => boolean;
  onPick: (c: Choice) => void;
  onClear: () => void;
}) {
  return (
    <fieldset className="builder-choices">
      <legend>{legend}</legend>
      {choices.length === 0 && <p className="muted">Nothing to choose from.</p>}
      <ul className="rows">
        {choices.map((c) => {
          const tier = c.fit ? TIER_LABEL[c.fit.tier] : null;
          return (
            <li key={c.key} className={isSelected(c) ? "builder-picked" : undefined}>
              <label className="builder-choice">
                <input type="radio" name={name} checked={isSelected(c)} onChange={() => onPick(c)} />
                <span className="row-name">{c.label}</span>
              </label>
              {tier && <span className={`tag tier-${c.fit!.tier}`}>{tier}</span>}
              {c.noFacts && <span className="builder-quiet"> No facts recorded yet</span>}
              {c.fit && c.fit.reasons.length > 0 && (
                <ul className="builder-reasons">
                  {c.fit.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className="builder-clear" onClick={onClear}>
        Clear {legend.toLowerCase()}
      </button>
    </fieldset>
  );
}

function Builder({ options }: { options: BuilderOptionsResponse }) {
  const { params, update } = useQueryParams();
  const [name, setName] = useDebouncedParam(params.get("name") ?? "", (v) => update({ name: v }));

  // Picks from the URL are only used when they match the data (and each other).
  const race: SpeciesOption | null = baseSpecies(options).find((s) => s.summary.id === params.get("race")) ?? null;
  const subrace: SpeciesOption | null = race ? (subspeciesOf(options, race.summary.id).find((s) => s.summary.id === params.get("subrace")) ?? null) : null;
  const cls: ClassOption | null = baseClasses(options).find((c) => c.summary.id === params.get("class")) ?? null;
  const subclass: ClassOption | null = cls ? (subclassesOf(options, cls.summary.id).find((c) => c.summary.id === params.get("subclass")) ?? null) : null;

  const ranking = cls ? classRanking(cls, subclass) : null;
  const fighting = cls ? classFighting(cls, subclass) : null;
  const increases = increasesFor(race, subrace);

  const raceChoices: Choice[] = ranking && cls ? raceChoicesForClass(options, ranking) : plainChoices(baseSpecies(options).map((s) => ({ id: s.summary.id, name: s.summary.name })));
  const classChoices: Choice[] = increases && race ? classChoicesForRace(options, increases) : plainChoices(baseClasses(options).map((c) => ({ id: c.summary.id, name: c.summary.name })));
  // A race with no facts of its own gives no ranking, even if a class is picked.
  const subraces = race ? subspeciesOf(options, race.summary.id) : [];
  const subraceChoices = subraces.map((s) => ({ key: s.summary.id, label: s.summary.name, primary: race!.summary.id, secondary: s.summary.id, fit: null }) as Choice);
  const subclassChoices = cls ? subclassChoicesForRace(options, cls, increases) : [];
  const choiceLevel = cls ? subclassChoiceLevel(cls.facts ?? undefined) : null;

  return (
    <div className="builder">
      <div className="builder-steps">
        <h2>Build your character</h2>
        <label className="builder-name field">
          <span>1. Name</span>
          <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <h3>2. Race</h3>
        <ChoiceList
          legend="Race"
          name="race"
          choices={raceChoices}
          isSelected={(c) => race?.summary.id === c.primary && (c.secondary === null ? (!ranking || !subrace) : subrace?.summary.id === c.secondary)}
          onPick={(c) => update({ race: c.primary, subrace: c.secondary ?? undefined })}
          onClear={() => update({ race: undefined, subrace: undefined })}
        />
        {race && subraces.length > 0 && (
          <ChoiceList
            legend="Subrace"
            name="subrace"
            choices={subraceChoices}
            isSelected={(c) => subrace?.summary.id === c.secondary}
            onPick={(c) => update({ subrace: c.secondary ?? undefined })}
            onClear={() => update({ subrace: undefined })}
          />
        )}

        <h3>3. Class</h3>
        <ChoiceList
          legend="Class"
          name="class"
          choices={classChoices}
          isSelected={(c) => cls?.summary.id === c.primary}
          onPick={(c) => update({ class: c.primary, subclass: undefined })}
          onClear={() => update({ class: undefined, subclass: undefined })}
        />
        {cls && subclassChoices.length > 0 && (
          <>
            <p className="builder-note">{choiceLevel !== null ? `A subclass is chosen at level ${choiceLevel}. You can pick one now to see what it adds.` : "A subclass is optional."}</p>
            <ChoiceList
              legend="Subclass"
              name="subclass"
              choices={subclassChoices}
              isSelected={(c) => subclass?.summary.id === c.secondary}
              onPick={(c) => update({ subclass: c.secondary ?? undefined })}
              onClear={() => update({ subclass: undefined })}
            />
          </>
        )}
      </div>

      <Sheet name={name} race={race} subrace={subrace} cls={cls} subclass={subclass} choiceLevel={choiceLevel} ranking={ranking} fighting={fighting} />
    </div>
  );
}

function Entry({ title, from, meaning, children }: { title: string; from?: string; meaning: string; children: React.ReactNode }) {
  return (
    <div className="sheet-entry">
      <h3>{title}</h3>
      <div className="sheet-value">{children}</div>
      <p className="sheet-meaning">{meaning}</p>
      {from && <p className="sheet-from">From: {from}</p>}
    </div>
  );
}

const Prompt = ({ children }: { children: React.ReactNode }) => <span className="builder-quiet">{children}</span>;

function Sheet({ name, race, subrace, cls, subclass, choiceLevel, ranking, fighting }: {
  name: string;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  choiceLevel: number | null;
  ranking: ReturnType<typeof classRanking>;
  fighting: ReturnType<typeof classFighting>;
}) {
  const [showAll, setShowAll] = useState(false);
  const combined: SpeciesIncreases | null = race ? speciesAbilityIncreases(race.facts ?? undefined, subrace?.facts ?? undefined) : null;
  const ownIncreases = [race, subrace].flatMap((r) => (r && r.facts ? [{ name: r.summary.name, inc: speciesAbilityIncreases(r.facts) }] : []));
  const recorded = race ? race.facts !== null || (subrace !== null && subrace.facts !== null) : false;
  const shown = ranking ? (showAll ? ranking : ranking.slice(0, 3)) : [];

  return (
    <aside className="builder-sheet" aria-label="Character sheet">
      <h2>Character sheet</h2>
      <p className="builder-quiet">Not saved yet: saving comes next.</p>

      <Entry title="Name" meaning="What your character is called.">
        {name.trim() !== "" ? name : <Prompt>Type a name on the left.</Prompt>}
      </Entry>

      <Entry title="Race" from={race ? "the race you picked" : undefined} meaning="Your character's people. It gives ability score increases and traits.">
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
          <Prompt>Pick a race.</Prompt>
        )}
      </Entry>

      <Entry title="Ability score increases" meaning="Added to your ability scores when you set them.">
        {!race ? (
          <Prompt>These appear once you pick a race.</Prompt>
        ) : !recorded || !combined ? (
          <Prompt>No facts recorded yet for this race.</Prompt>
        ) : (
          <>
            {combined.fixed.length === 0 && combined.choices.length === 0 && <Prompt>None recorded.</Prompt>}
            <ul>
              {combined.fixed.map((f) => (
                <li key={f.ability}>
                  <strong>
                    +{f.amount} {abilityName(f.ability)}
                  </strong>
                  <span className="builder-quiet">
                    {" "}
                    from{" "}
                    {ownIncreases
                      .flatMap((o) => o.inc.fixed.filter((x) => x.ability === f.ability).flatMap((x) => x.sources.map((s) => `${o.name}: ${s.name}`)))
                      .join("; ")}
                  </span>
                </li>
              ))}
              {ownIncreases.flatMap((o) =>
                o.inc.choices.map((c) => (
                  <li key={`${o.name}-${c.source.name}`}>
                    <strong>
                      +{c.amount} to {c.count === 1 ? "one ability" : `${c.count} different abilities`} of your choice
                      {c.excludes.length > 0 ? ` (not ${c.excludes.map(abilityName).join(" or ")})` : ""}
                    </strong>
                    <span className="builder-quiet">
                      {" "}
                      from {o.name}: {c.source.name}. You choose these later.
                    </span>
                  </li>
                )),
              )}
            </ul>
          </>
        )}
      </Entry>

      <Entry title="Class" from={cls ? "the class you picked" : undefined} meaning="What your character does best. It sets your hit die, saving throws and class features.">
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
          <Prompt>Pick a class.</Prompt>
        )}
      </Entry>

      <Entry title="Hit die" from={cls ? `${cls.summary.name}` : undefined} meaning="The die you roll for hit points when you gain a level.">
        {cls ? (cls.summary.hitDice ? cls.summary.hitDice.toLowerCase() : <Prompt>Not recorded.</Prompt>) : <Prompt>Comes with the class.</Prompt>}
      </Entry>

      <Entry title="Saving throw proficiencies" from={cls ? `${cls.summary.name}` : undefined} meaning="You add your proficiency bonus when you make these saving throws.">
        {cls ? cls.savingThrows.length > 0 ? cls.savingThrows.join(", ") : <Prompt>Not recorded.</Prompt> : <Prompt>Come with the class.</Prompt>}
      </Entry>

      <Entry
        title="How this class fights"
        from={cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined}
        meaning="What the class is built around: weapons or spells, and how much spellcasting it has."
      >
        {!cls ? (
          <Prompt>Pick a class to see this.</Prompt>
        ) : !fighting ? (
          <Prompt>No facts recorded yet for this class.</Prompt>
        ) : (
          <ul>
            <li>
              <strong>Main attack: {fighting.mainAttack.style}</strong>
              <ul>
                {fighting.mainAttack.reasons.length === 0 && <li className="builder-quiet">No weapon or spell facts recorded.</li>}
                {fighting.mainAttack.reasons.map((r, i) => (
                  <li key={i}>
                    {r.label}
                    {r.source && <span className="builder-quiet"> ({r.source.name})</span>}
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
                      {r.source && <span className="builder-quiet"> ({r.source.name})</span>}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          </ul>
        )}
      </Entry>

      <Entry
        title="Abilities this class relies on"
        from={cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined}
        meaning="The abilities worth putting your best scores in, worked out from what the class does. Heaviest first."
      >
        {!cls ? (
          <Prompt>Pick a class to see this.</Prompt>
        ) : !ranking ? (
          <Prompt>No facts recorded yet for this class.</Prompt>
        ) : (
          <>
            <ol className="builder-ranking">
              {shown.map((e) => (
                <li key={e.ability}>
                  <strong>{abilityName(e.ability)}</strong> <span className="tag">weight {e.weight}</span>
                  <ul>
                    {e.reasons.map((r, i) => (
                      <li key={i}>
                        {r.label}
                        {r.source && <span className="builder-quiet"> ({r.source.name})</span>}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <button type="button" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Show top three" : "Show all six"}
            </button>
          </>
        )}
      </Entry>

      <Entry
        title="Subclass"
        from={subclass ? subclass.summary.name : undefined}
        meaning="A specialisation inside your class. It adds features from the level you choose it."
      >
        {!cls ? (
          <Prompt>Pick a class first.</Prompt>
        ) : (
          <>
            {choiceLevel !== null ? <p>Chosen at level {choiceLevel}.</p> : <p className="builder-quiet">The level it is chosen at is not recorded.</p>}
            {subclass ? (
              subclass.facts && subclass.facts.length > 0 ? (
                <ul>
                  {subclass.facts.map((f, i) => (
                    <li key={i}>
                      {describeClassFact(f)} <span className="builder-quiet">(level {f.level}, {f.source.name})</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="builder-quiet">No facts recorded yet for this subclass.</p>
              )
            ) : (
              <p className="builder-quiet">None picked. This is optional for now.</p>
            )}
          </>
        )}
      </Entry>
    </aside>
  );
}
