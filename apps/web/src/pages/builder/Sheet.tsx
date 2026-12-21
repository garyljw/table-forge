import { abilityName, backgroundSheetLines, classRuleFacts, describeClassFact, goodForOf, taglineOf, type CheckedChoice, type ChoicePicks, type SpeciesIncreases } from "@table-forge/core";
import type { ReactNode, Ref } from "react";
import { NONE, trainingEmptyText, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import { classFighting, classRanking, subclassAtLevel1, type BackgroundOption, type ClassOption, type SpeciesOption } from "../builderLogic.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import type { AbilityState } from "../abilityScoreState.js";
import { AbilityScores } from "./AbilityScores.js";
import { Box, Meaning, Prompt } from "./parts.js";
import { joinList } from "../../format.js";
import { Tags, useExplain } from "./sheetView.js";
import { PendingChoices, SavesBox, SkillsBox } from "./Proficiencies.js";
import { VITAL_HINTS } from "./skillHints.js";
import { AttacksBox, VitalsRow } from "./Vitals.js";
import { EquipmentBox } from "./EquipmentBox.js";
import type { StepId } from "../builderSteps.js";

export function SheetBody({
  display,
  onPreview,
  background,
  race,
  subrace,
  cls,
  subclass,
  increases,
  subracePending,
  abilities,
  picks,
  checked,
  onAbilities,
  onOpenStep,
  abilitiesOpen = false,
  abilitiesFooter,
  abilitiesRef,
  abilitiesId,
  part = "all",
}: {
  /** What to show: the committed sheet, or a preview of a choice. */
  display: SheetModel;
  /** Hovering or focusing an ability control shows what it would change. */
  onPreview?: (patch: ParamPatch | null) => void;
  background: BackgroundOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  increases: SpeciesIncreases | null;
  subracePending: boolean;
  abilities: AbilityState;
  picks: ChoicePicks;
  /** The player's picks of tools, skills, expertise and languages, checked, by choice id. */
  checked: Readonly<Record<string, CheckedChoice>>;
  onAbilities: (patch: ParamPatch) => void;
  /** A "Still to choose" button opens this step. */
  onOpenStep?: (id: StepId) => void;
  /** True while the Ability scores step is open: its controls show inside the ability area. */
  abilitiesOpen?: boolean;
  abilitiesFooter?: ReactNode;
  abilitiesRef?: Ref<HTMLElement>;
  /** The id of the ability area, so the step button can point at it while it is open. */
  abilitiesId?: string;
  /** On a phone's "Choose" view only the ability area is wanted; on the "Sheet" view everything. On wide screens the ability scores live in the strip and the step panel, so "noAbilities". */
  part?: "all" | "abilitiesOnly" | "noAbilities";
}) {
  const ranking = cls ? classRanking(cls, subclass) : null;
  const fighting = cls ? classFighting(cls, subclass) : null;
  const subclassRules = classRuleFacts(subclass?.facts);
  const taglines: { role: string; text: string | null; goodFor?: string[] | null }[] = [
    {
      role: "race",
      text: (subrace ? taglineOf(subrace.facts) : null) ?? (race ? taglineOf(race.facts) : null),
    },
    {
      role: "background",
      text: background ? taglineOf(background.facts) : null,
      goodFor: background ? goodForOf(background.facts) : null,
    },
    {
      role: "class",
      text: (subclass ? taglineOf(subclass.facts) : null) ?? (cls ? taglineOf(cls.facts) : null),
    },
  ].filter((t) => t.text !== null || t.goodFor != null);
  /** The displayed value of an entry, or null when it has none (the box then shows its prompt). */
  const shown = (key: string) => (display[key] && display[key].text !== NONE ? display[key].text : null);
  const from = cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined;

  // Armour and weapons: nothing to show means nothing is picked, a record has no recorded facts, or there is no training.
  const trainingNone = trainingEmptyText({ cls, subclass, race, subrace });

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
      shown={display}
      onPreview={onPreview}
      editing={abilitiesOpen}
      footer={abilitiesFooter}
      sectionRef={abilitiesRef}
      id={abilitiesId}
    />
  );
  if (part === "abilitiesOnly") return <div className="sheet-body">{abilityArea}</div>;

  return (
    <>
      <div className="sheet-body">
        {part === "all" && abilityArea}
        <VitalsRow display={display} />
        <AttacksBox display={display} />
        <div className="sheet-profs">
          <SavesBox display={display} />
          <SkillsBox display={display} onOpenStep={onOpenStep} />
        </div>
      </div>
      <section className="sheet-about" aria-labelledby="sheet-about-title">
        <h3 id="sheet-about-title" className="sheet-about-title">About this character</h3>
        {taglines.length > 0 && (
          <div className="sheet-taglines">
            {taglines.map((t) => (
              <div key={t.role} className="sheet-tagline-group">
                {t.text !== null && <p className="sheet-tagline">{t.text}</p>}
                {t.goodFor && <p className="sheet-tagline sheet-goodfor">Good for: {joinList(t.goodFor, "and")}</p>}
              </div>
            ))}
          </div>
        )}
        <div className="sheet-boxes">
          <Box title="Proficiency bonus" entry={display.profBonus} why={<Meaning meaning="A bonus added to saving throws, skills and attacks you are proficient in. It depends only on your level." />}>
            {shown("profBonus")}
          </Box>

          <Box
            title="Fights with"
            entry={display.fights}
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
            {shown("fights") ?? (!cls ? <Prompt>Pick a class to see this.</Prompt> : <Prompt>Not recorded yet for this class.</Prompt>)}
          </Box>

          <Box title="Best abilities" entry={display.best} why={ranking ? <BestWhy ranking={ranking} from={from} /> : undefined}>
            {shown("best") ?? (!cls ? <Prompt>Pick a class to see this.</Prompt> : !ranking ? <Prompt>Not recorded yet for this class.</Prompt> : <Prompt>None stand out.</Prompt>)}
          </Box>

          {cls && subclassAtLevel1(cls) && (
            <Box
              title="Subclass"
              entry={display.subclass}
              why={
                subclass && subclassRules.length > 0 ? (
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
              {shown("subclass") ?? <Prompt>Not picked yet. {cls.summary.name} chooses one at level 1.</Prompt>}
              {subclass && subclassRules.length === 0 && <p className="b-quiet">Not recorded yet for this subclass.</p>}
            </Box>
          )}
          {display.fightingStyle && (
            <Box title="Fighting Style" entry={display.fightingStyle} hint={VITAL_HINTS.fightingStyle} why={<Meaning meaning="A fighting specialty your class lets you pick once. Pick it in the Class step." />}>
              {shown("fightingStyle") ?? <Prompt>Not picked yet. Pick one in the Class step.</Prompt>}
            </Box>
          )}
          <ToolsBox display={display} />
          <TrainingBox title="Armour" entry={display.armor} none={trainingNone} hint={VITAL_HINTS.armor} meaning="The kinds of armour you are trained in. Your class and race can give it." />
          <TrainingBox title="Weapons" entry={display.weapons} none={trainingNone} hint={VITAL_HINTS.weapons} meaning="The weapons you are trained in: whole groups (simple, martial) and individual weapons. A weapon already in a group you have is dimmed." />
          <EquipmentBox display={display} onOpenStep={onOpenStep} />
          <LanguagesBox display={display} onOpenStep={onOpenStep} />
          <BackgroundBox background={background} display={display} checked={checked} />
        </div>
      </section>
    </>
  );
}

/** The Background box: skills, tools and languages from the background's recorded facts only, each group with a tag naming the background. */
function BackgroundBox({ background, display, checked }: { background: BackgroundOption | null; display: SheetModel; checked: Readonly<Record<string, CheckedChoice>> }) {
  const lines = background && background.facts !== null ? backgroundSheetLines(background.facts, (i) => checked[`${background.summary.id}#${i}`]?.valid ?? [], (i) => checked[`${background.summary.id}#${i}`]?.valid ?? []) : null;
  const whyGroups = lines
    ? ([
        ["Skills", lines.skills],
        ["Tools", lines.tools],
        ["Languages", lines.languages],
      ] as const).filter(([, l]) => l.length > 0)
    : [];
  const name = background?.summary.name ?? "";
  const shownGroups = [display["bg.skills"], display["bg.tools"], display["bg.languages"]].filter((e): e is SheetEntry => e !== undefined && (e.items?.length ?? 0) > 0);
  return (
    <Box
      title="Background"
      why={
        lines && whyGroups.length > 0 ? (
          <>
            <Meaning meaning="What your background gives you. Tool picks are made in the Class, Race and Background steps; skills and languages in Skills and languages." from={name} />
            <ul>
              {whyGroups.flatMap(([title, list]) =>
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
      {shownGroups.length === 0 ? (
        !background ? (
          <Prompt>Pick a background to see this.</Prompt>
        ) : (
          <>
            {name}
            <p className="b-quiet">{lines === null ? "No facts recorded yet." : "No skills, tools or languages recorded."}</p>
          </>
        )
      ) : (
        shownGroups.map((e) => <BackgroundGroup key={e.key} entry={e} />)
      )}
    </Box>
  );
}

/** A box listing items with a source tag each (tools, languages). */
function ListBox({ title, entry, meaning, none, hint, children }: { title: string; entry: SheetEntry | undefined; meaning: string; none: string; hint?: string; children?: ReactNode }) {
  const items = entry?.items ?? [];
  return (
    <Box title={title} entry={entry} hint={hint} why={items.length > 0 ? <Meaning meaning={meaning} /> : undefined}>
      {items.length === 0 ? (
        <Prompt>{none}</Prompt>
      ) : (
        <ul className="tool-list">
          {items.map((t, i) => (
            <li key={`${t}-${i}`} className={entry?.itemDim?.[i] ? "is-covered" : undefined}>
              {t}
              {(entry?.itemTags?.[i] ?? []).map((tag) => (
                <span key={`${tag.step}:${tag.text}`} className={`tag ${STEP_CLASS[tag.step]}`}>
                  {tag.text}
                </span>
              ))}
            </li>
          ))}
        </ul>
      )}
      {children}
    </Box>
  );
}

/** Every tool the character has: what the records give outright and the player's picks, each with the colour of the step it came from. */
function ToolsBox({ display }: { display: SheetModel }) {
  return <ListBox title="Tools" entry={display.tools} none="None yet." meaning="Tools you are proficient with: your class, race and background give some outright, and you pick others." />;
}

/** Armour or weapon training, each item with the colour of the step it came from. */
function TrainingBox({ title, entry, none, hint, meaning }: { title: string; entry: SheetEntry | undefined; none: string; hint?: string; meaning: string }) {
  return <ListBox title={title} entry={entry} none={none} hint={hint} meaning={meaning} />;
}

/** Every language the character knows, fixed and picked, each with the colour of the step it came from; picks still to make link to step 5. */
function LanguagesBox({ display, onOpenStep }: { display: SheetModel; onOpenStep?: (id: StepId) => void }) {
  const pending = display.languageChoices;
  return (
    <ListBox title="Languages" entry={display.languages} none="None yet." meaning="Languages you can speak and read: your race and background give some outright, and you pick others.">
      {pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} label="languages to choose" onOpenStep={onOpenStep} inBox />}
    </ListBox>
  );
}

function BackgroundGroup({ entry }: { entry: SheetEntry }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  return (
    <div className={`sheet-bg-group${className ? ` ${className}` : ""}`} {...boxProps}>
      <h3 className="b-step-title">{entry.label}</h3>
      <ul>
        {(entry.items ?? []).map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn" aria-label={`Where ${entry.label.toLowerCase()} come from`} {...buttonProps}>
        Where from?
      </button>
      {pop}
    </div>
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
