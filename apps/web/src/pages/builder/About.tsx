import { useOpener } from "./Picker.js";
import { abilityName, backgroundSheetLines, classRuleFacts, describeClassFact, goodForOf, taglineOf, type CheckedChoice } from "@table-forge/core";
import { Link } from "wouter";
import { NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { classFighting, classRanking, subclassAtLevel1, type BackgroundOption, type ClassOption, type SpeciesOption } from "../builderLogic.js";
import type { StepId } from "../builderSteps.js";
import { joinList } from "../../format.js";
import { Panel } from "./Panel.js";
import { Meaning, Prompt } from "./parts.js";
import { RemovedItems, SourceNames, useEntryView, useListDiff } from "./sheetView.js";
import { useDim, stepsOf } from "./sheetUi.js";

interface AboutProps {
  display: SheetModel;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  background: BackgroundOption | null;
  checked: Readonly<Record<string, CheckedChoice>>;
  onOpenStep?: (id: StepId, what?: string) => void;
}

function Tagline({ step, text, goodFor }: { step: StepId; text: string | null; goodFor?: string[] | null }) {
  const dim = useDim([step]);
  return (
    <div className={`sheet-tagline-group${dim ? " dim" : ""}`}>
      {text !== null && <p className="sheet-tagline">{text}</p>}
      {goodFor && <p className="sheet-tagline sheet-goodfor">Good for: {joinList(goodFor, "and")}</p>}
    </div>
  );
}

/** Links to the rules pages of everything picked. */
function RulesLinks({ cls, subclass, race, subrace, background }: Pick<AboutProps, "cls" | "subclass" | "race" | "subrace" | "background">) {
  const links = [
    ["classes", cls],
    ["classes", subclass],
    ["races", race],
    ["races", subrace],
    ["backgrounds", background],
  ] as const;
  const picked = links.filter(([, i]) => i !== null);
  if (picked.length === 0) return null;
  return (
    <p className="sheet-rules">
      Read the rules:{" "}
      {picked.map(([base, i], n) => (
        <span key={i!.summary.id}>
          {n > 0 && " · "}
          <Link href={`/${base}/${i!.summary.id}`}>{i!.summary.name}</Link>
        </span>
      ))}
    </p>
  );
}

/** About the character: what the choices say about it, what it is good at, and what the background gave. */
export function About({ display, cls, subclass, race, subrace, background, checked, onOpenStep }: AboutProps) {
  const opener = useOpener();
  const ranking = cls ? classRanking(cls, subclass) : null;
  const fighting = cls ? classFighting(cls, subclass) : null;
  const subclassRules = classRuleFacts(subclass?.facts);
  const from = cls ? `recorded facts about ${cls.summary.name}${subclass ? ` and ${subclass.summary.name}` : ""}, levels 1 to 3` : undefined;
  const value = (key: string) => (display[key] && display[key].text !== NONE ? display[key].text : null);
  const taglines = [
    { step: "race" as const, text: (subrace ? taglineOf(subrace.facts) : null) ?? (race ? taglineOf(race.facts) : null), goodFor: null },
    { step: "background" as const, text: background ? taglineOf(background.facts) : null, goodFor: background ? goodForOf(background.facts) : null },
    { step: "class" as const, text: (subclass ? taglineOf(subclass.facts) : null) ?? (cls ? taglineOf(cls.facts) : null), goodFor: null },
  ].filter((t) => t.text !== null || t.goodFor != null);
  return (
    <section className="sheet-about" aria-labelledby="sheet-about-title">
      <h2 id="sheet-about-title">About this character</h2>
      {taglines.length > 0 && (
        <div className="sheet-taglines">
          {taglines.map((t) => (
            <Tagline key={t.step} {...t} />
          ))}
        </div>
      )}
      <RulesLinks cls={cls} subclass={subclass} race={race} subrace={subrace} background={background} />
      <div className="about-grid">
        <Panel
          title="Fights with"
          entry={display.fights}
          detail={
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
          {value("fights") ?? (!cls ? <Prompt>Pick a class to see this.</Prompt> : <Prompt>Not recorded yet for this class.</Prompt>)}
        </Panel>

        <Panel title="Best abilities" entry={display.best} detail={ranking ? <BestDetail ranking={ranking} from={from} /> : undefined}>
          {value("best") ?? (!cls ? <Prompt>Pick a class to see this.</Prompt> : !ranking ? <Prompt>Not recorded yet for this class.</Prompt> : <Prompt>None stand out.</Prompt>)}
        </Panel>

        {cls && subclassAtLevel1(cls) && (
          <Panel
            title="Subclass"
            entry={display.subclass}
            detail={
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
            {value("subclass") ?? (
              <button type="button" className="todo" onClick={() => onOpenStep?.("class", "subclass")} {...opener("about:subclass")}>
                Not picked yet. {cls.summary.name} chooses one at level 1.
              </button>
            )}
            {subclass && subclassRules.length === 0 && <p className="b-quiet">Not recorded yet for this subclass.</p>}
          </Panel>
        )}
        {display.fightingStyle && (
          <Panel title="Fighting Style" entry={display.fightingStyle} detail={
              <>
                <Meaning meaning="A fighting specialty your class lets you pick once. It gives a small, permanent bonus. Pick it in the Class step." />
                <p>{display.fightingStyle.explain}</p>
              </>
            }
          >
            {value("fightingStyle") ?? (
              <button type="button" className="todo" onClick={() => onOpenStep?.("class", "style")} {...opener("about:style")}>
                Not picked yet. Pick one in the Class step.
              </button>
            )}
          </Panel>
        )}
        <Background background={background} display={display} checked={checked} />
      </div>
    </section>
  );
}

/** Skills, tools and languages from the background's recorded facts only. */
function Background({ background, display, checked }: Pick<AboutProps, "background" | "display" | "checked">) {
  const picked = (i: number) => checked[`${background!.summary.id}#${i}`]?.valid ?? [];
  const lines = background && background.facts !== null ? backgroundSheetLines(background.facts, picked, picked) : null;
  const whyGroups = lines
    ? (
        [
          ["Skills", lines.skills],
          ["Tools", lines.tools],
          ["Languages", lines.languages],
        ] as const
      ).filter(([, l]) => l.length > 0)
    : [];
  const name = background?.summary.name ?? "";
  const groups = [display["bg.skills"], display["bg.tools"], display["bg.languages"]].filter((e): e is SheetEntry => e !== undefined && (e.items?.length ?? 0) > 0);
  return (
    <Panel
      title="Background"
      steps={["background"]}
      linesDim={groups.length > 0}
      detail={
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
      {groups.length === 0 ? (
        !background ? (
          <Prompt>Pick a background to see this.</Prompt>
        ) : (
          <>
            {name}
            <p className="b-quiet">{lines === null ? "No facts recorded yet." : "No skills, tools or languages recorded."}</p>
          </>
        )
      ) : (
        groups.map((e) => <BackgroundGroup key={e.key} entry={e} />)
      )}
    </Panel>
  );
}

function BackgroundGroup({ entry }: { entry: SheetEntry }) {
  const view = useEntryView(entry);
  const diff = useListDiff(entry);
  const dim = useDim(stepsOf(entry));
  return (
    <div className={`sheet-bg-group ${view.className}${diff.changed ? " is-list" : ""}${dim ? " dim" : ""}`} data-key={entry.key}>
      <h4>{entry.label}</h4>
      <ul>
        {(entry.items ?? []).map((t, i) => (
          <li key={i} className={diff.added.has(i) ? "is-added" : undefined}>
            {diff.added.has(i) && <span className="sr-only">new: </span>}
            {t}
          </li>
        ))}
        <RemovedItems items={diff.removed} />
      </ul>
      {view.was !== null && !diff.changed && <span className="was">was {view.was}</span>}
      <SourceNames tags={entry.tags} isNew={view.isNewTag} />
    </div>
  );
}

function BestDetail({ ranking, from }: { ranking: NonNullable<ReturnType<typeof classRanking>>; from?: string }) {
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
