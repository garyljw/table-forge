import { abilityName, backgroundSheetLines, classRuleFacts, describeClassFact, taglineOf, type ChoicePicks, type SpeciesIncreases } from "@table-forge/core";
import type { ReactNode, Ref } from "react";
import { classFighting, classRanking, type BackgroundOption, type ClassOption, type SpeciesOption } from "../builderLogic.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import type { AbilityState } from "../abilityScoreState.js";
import { AbilityScores } from "./AbilityScores.js";
import { Box, Meaning, Prompt } from "./parts.js";

export function SheetBody({
  background,
  race,
  subrace,
  cls,
  subclass,
  choiceLevel,
  increases,
  subracePending,
  abilities,
  picks,
  onAbilities,
  abilitiesOpen = false,
  abilitiesFooter,
  abilitiesRef,
  part = "all",
}: {
  background: BackgroundOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  choiceLevel: number | null;
  increases: SpeciesIncreases | null;
  subracePending: boolean;
  abilities: AbilityState;
  picks: ChoicePicks;
  onAbilities: (patch: ParamPatch) => void;
  /** True while the Ability scores step is open: its controls show inside the ability area. */
  abilitiesOpen?: boolean;
  abilitiesFooter?: ReactNode;
  abilitiesRef?: Ref<HTMLElement>;
  /** On a phone's "Choose" view only the ability area is wanted; on the "Sheet" view everything. */
  part?: "all" | "abilitiesOnly";
}) {
  const ranking = cls ? classRanking(cls, subclass) : null;
  const fighting = cls ? classFighting(cls, subclass) : null;
  const subclassRules = classRuleFacts(subclass?.facts);
  const taglines = [
    {
      role: "race",
      text: (subrace ? taglineOf(subrace.facts) : null) ?? (race ? taglineOf(race.facts) : null),
    },
    {
      role: "background",
      text: background ? taglineOf(background.facts) : null,
    },
    {
      role: "class",
      text: (subclass ? taglineOf(subclass.facts) : null) ?? (cls ? taglineOf(cls.facts) : null),
    },
  ].filter((t): t is { role: string; text: string } => t.text !== null);
  const best = ranking ? ranking.filter((e) => e.weight > 0).slice(0, 3) : [];
  const from = cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined;

  const abilityArea = (
    <AbilityScores
      race={race}
      subrace={subrace}
      increases={increases}
      subracePending={subracePending}
      scores={abilities}
      picks={picks}
      ranking={ranking}
      onChange={onAbilities}
      editing={abilitiesOpen}
      footer={abilitiesFooter}
      sectionRef={abilitiesRef}
    />
  );
  if (part === "abilitiesOnly") return <div className="sheet-body">{abilityArea}</div>;

  return (
    <>
      {taglines.length > 0 && (
        <div className="sheet-taglines">
          {taglines.map((t) => (
            <p key={t.role} className="sheet-tagline">
              {t.text}
            </p>
          ))}
        </div>
      )}
      <div className="sheet-body">
        {abilityArea}
        <div className="sheet-boxes">
          <Box title="Hit die" why={cls ? <Meaning meaning="The die you roll for hit points when you gain a level." from={cls.summary.name} /> : undefined}>
            {cls ? cls.summary.hitDice ? cls.summary.hitDice.toLowerCase() : <Prompt>Not recorded.</Prompt> : <Prompt>Comes with the class.</Prompt>}
          </Box>

          <Box title="Saving throws" why={cls ? <Meaning meaning="You add your proficiency bonus when you make these saving throws." from={cls.summary.name} /> : undefined}>
            {cls ? cls.savingThrows.length > 0 ? cls.savingThrows.join(", ") : <Prompt>Not recorded.</Prompt> : <Prompt>Come with the class.</Prompt>}
          </Box>

          <Box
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
            {!cls ? (
              <Prompt>Pick a class to see this.</Prompt>
            ) : !fighting ? (
              <Prompt>Not recorded yet for this class.</Prompt>
            ) : (
              <>
                {fighting.mainAttack.style}
                {fighting.spellcasting.role === "none" ? "" : fighting.mainAttack.style === "spells" ? "" : " and some spells"}
              </>
            )}
          </Box>

          <Box title="Best abilities" why={ranking ? <BestWhy ranking={ranking} from={from} /> : undefined}>
            {!cls ? (
              <Prompt>Pick a class to see this.</Prompt>
            ) : !ranking ? (
              <Prompt>Not recorded yet for this class.</Prompt>
            ) : best.length === 0 ? (
              <Prompt>None stand out.</Prompt>
            ) : (
              best.map((e) => abilityName(e.ability)).join(", ")
            )}
          </Box>

          <Box
            title="Subclass"
            why={
              cls && subclass && subclassRules.length > 0 ? (
                <>
                  <Meaning meaning="A specialisation inside your class. It adds features from the level you choose it." from={subclass.summary.name} />
                  <ul>
                    {subclassRules.map((f, i) => (
                      <li key={i}>
                        {describeClassFact(f)}{" "}
                        <span className="b-quiet">
                          (level {f.level}, {f.source.name})
                        </span>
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
          </Box>
          <BackgroundBox background={background} />
        </div>
      </div>
    </>
  );
}

/** The Background box: skills, tools and languages from the background's recorded facts only, each saying where it came from. */
function BackgroundBox({ background }: { background: BackgroundOption | null }) {
  const lines = background && background.facts !== null ? backgroundSheetLines(background.facts) : null;
  const groups = lines
    ? ([
        ["Skills", lines.skills],
        ["Tools", lines.tools],
        ["Languages", lines.languages],
      ] as const).filter(([, l]) => l.length > 0)
    : [];
  const name = background?.summary.name ?? "";
  return (
    <Box
      title="Background"
      why={
        lines && groups.length > 0 ? (
          <>
            <Meaning meaning="What your background gives you. Choices are picked later, when the sheet can record them." from={name} />
            <ul>
              {groups.flatMap(([title, list]) =>
                list.map((l, i) => (
                  <li key={`${title}-${i}`}>
                    {title}: {l.text} <span className="b-quiet">({l.from})</span>
                  </li>
                )),
              )}
            </ul>
          </>
        ) : undefined
      }
    >
      {!background ? (
        <Prompt>Pick a background to see this.</Prompt>
      ) : lines === null || groups.length === 0 ? (
        <>
          {name}
          <p className="b-quiet">{lines === null ? "No facts recorded yet." : "No skills, tools or languages recorded."}</p>
        </>
      ) : (
        groups.map(([title, list]) => (
          <div key={title} className="sheet-bg-group">
            <h3 className="b-step-title">{title}</h3>
            <ul>
              {list.map((l, i) => (
                <li key={i}>
                  {l.text} <span className="b-quiet">Background: {name}</span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Box>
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
