import { useEffect, useRef, useState } from "react";
import { subclassChoiceLevel } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { getBuilderOptions } from "../api/builder.js";
import { Async } from "../components/States.js";
import { useApi } from "../hooks/useApi.js";
import { useDebouncedParam, useQueryParams } from "../hooks/useQueryParams.js";
import { aloneCard, baseClasses, baseSpecies, classCards, classRanking, increasesFor, raceCards, subclassesOf, subspeciesOf, withAlone, type ClassOption, type SpeciesOption } from "./builderLogic.js";
import { CardGroup } from "./builder/Cards.js";
import { BuilderSection } from "./builder/Section.js";
import { Sheet } from "./builder/Sheet.js";

/** Every URL parameter the builder uses. */
const BUILDER_PARAMS = ["name", "class", "subclass", "race", "subrace"] as const;

export function CharacterBuilderPage() {
  const state = useApi((s) => getBuilderOptions(s), "builder-options");
  return (
    <section className="builder-wide">
      <h1>Character builder</h1>
      <Async state={state}>{(options) => <Builder options={options} />}</Async>
    </section>
  );
}

function Builder({ options }: { options: BuilderOptionsResponse }) {
  const { params, update } = useQueryParams();
  const [name, setName, resetName] = useDebouncedParam(params.get("name") ?? "", (v) => update({ name: v }));
  // undefined = open the first unfinished section; "" = everything closed; otherwise the id of the open section.
  const [openId, setOpenId] = useState<string | undefined>(undefined);
  const [nameConfirmed, setNameConfirmed] = useState(name.trim() !== "");
  const [confirmingReset, setConfirmingReset] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const startAgainRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmingReset) yesRef.current?.focus();
  }, [confirmingReset]);

  // Picks from the URL are only used when they match the data (and each other).
  const race: SpeciesOption | null = baseSpecies(options).find((s) => s.summary.id === params.get("race")) ?? null;
  const subraceNone = race !== null && params.get("subrace") === "none" && subspeciesOf(options, race.summary.id).length > 0;
  const subrace: SpeciesOption | null = race ? (subspeciesOf(options, race.summary.id).find((s) => s.summary.id === params.get("subrace")) ?? null) : null;
  const cls: ClassOption | null = baseClasses(options).find((c) => c.summary.id === params.get("class")) ?? null;
  const subclassNone = cls !== null && params.get("subclass") === "none" && subclassesOf(options, cls.summary.id).length > 0;
  const subclass: ClassOption | null = cls ? (subclassesOf(options, cls.summary.id).find((c) => c.summary.id === params.get("subclass")) ?? null) : null;

  if (baseClasses(options).length === 0 && baseSpecies(options).length === 0) {
    return <p className="builder-note">Character building currently uses the Player&apos;s Handbook, which isn&apos;t available to you yet.</p>;
  }

  const ranking = cls ? classRanking(cls, subclass) : null;
  const increases = increasesFor(race, subrace);
  const raceSubs = race ? subspeciesOf(options, race.summary.id) : [];
  const clsSubs = cls ? subclassesOf(options, cls.summary.id) : [];
  const choiceLevel = cls ? subclassChoiceLevel(cls.facts ?? undefined) : null;

  const races = raceCards(options, ranking, race);
  const classes = classCards(options, increases, cls);

  const raceDone = race !== null && (raceSubs.length === 0 || subrace !== null || subraceNone);
  const classDone = cls !== null && (clsSubs.length === 0 || subclass !== null || subclassNone);
  const nameDone = nameConfirmed || race !== null || cls !== null;

  const hasPicks = name.trim() !== "" || nameConfirmed || BUILDER_PARAMS.some((k) => params.has(k));
  const startAgain = () => {
    update(Object.fromEntries(BUILDER_PARAMS.map((k) => [k, undefined])));
    resetName();
    setNameConfirmed(false);
    setOpenId(undefined);
    setConfirmingReset(false);
  };
  const cancelReset = () => {
    setConfirmingReset(false);
    startAgainRef.current?.focus();
  };

  const first = !nameDone ? "name" : !classDone ? "class" : !raceDone ? "race" : undefined;
  const isOpen = (id: string) => (openId === undefined ? first === id : openId === id);
  const toggle = (id: string) => setOpenId(isOpen(id) ? "" : id);
  /** After a pick: stay in the section if it still has a step to do, otherwise move on to the next unfinished one. */
  const after = (id: string, stillOpen: boolean) => setOpenId(stillOpen ? id : undefined);

  const raceSummary = race ? `${race.summary.name}${subrace ? ` — ${subrace.summary.name}` : ""}` : null;
  const classSummary = cls ? `${cls.summary.name}${subclass ? ` — ${subclass.summary.name}` : ""}` : null;

  return (
    <div className="builder">
      <div className="builder-steps">
        {hasPicks && (
          <div className="b-reset">
            {confirmingReset ? (
              <div role="group" aria-label="Confirm start again" className="b-reset-confirm" onKeyDown={(e) => e.key === "Escape" && cancelReset()}>
                <span>Clear all choices?</span>
                <button type="button" ref={yesRef} className="b-btn b-danger" onClick={startAgain}>
                  Yes, start again
                </button>
                <button type="button" className="b-btn" onClick={cancelReset}>
                  Cancel
                </button>
              </div>
            ) : (
              <button type="button" ref={startAgainRef} className="b-btn" onClick={() => setConfirmingReset(true)}>
                Start again
              </button>
            )}
          </div>
        )}
        <BuilderSection title="Name" summary={name.trim() !== "" ? name.trim() : "not named yet"} done={nameDone} open={isOpen("name")} onToggle={() => toggle("name")}>
          <label className="builder-name field">
            <span>What is your character called?</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  setNameConfirmed(true);
                  setOpenId(undefined);
                }
              }}
            />
          </label>
          <button
            type="button"
            className="b-btn b-primary"
            onClick={() => {
              setNameConfirmed(true);
              setOpenId(undefined);
            }}
          >
            {name.trim() !== "" ? "Continue" : "Skip for now"}
          </button>
        </BuilderSection>

        <BuilderSection title="Class" summary={classSummary} done={classDone} open={isOpen("class")} onToggle={() => toggle("class")}>
          {increases && race && <p className="b-hint">Ordered by how well each class suits your {race.summary.name}.</p>}
          <CardGroup
            label="Class"
            name="class"
            cards={classes.base}
            isSelected={(c) => cls?.summary.id === c.primary}
            onPick={(c) => {
              update({ class: c.primary, subclass: undefined });
              after("class", subclassesOf(options, c.primary).length > 0);
            }}
          />
          {cls && clsSubs.length > 0 && (
            <>
              <h3 className="b-step-title">Subclass</h3>
              <p className="b-hint">
                {choiceLevel !== null ? `You choose this at level ${choiceLevel}` : "You choose this later"} — you can pick now to preview it, or skip.
              </p>
              <CardGroup
                label="Subclass"
                name="subclass"
                heading="h4"
                cards={classes.subs}
                isSelected={(c) => subclass?.summary.id === c.secondary}
                onPick={(c) => {
                  update({ subclass: c.secondary ?? undefined });
                  after("class", false);
                }}
              />
              <button
                type="button"
                className="b-btn"
                onClick={() => {
                  update({ subclass: "none" });
                  after("class", false);
                }}
              >
                Skip subclass for now
              </button>
            </>
          )}
          {cls && (
            <button type="button" className="b-btn b-clear" onClick={() => update({ class: undefined, subclass: undefined })}>
              Clear class
            </button>
          )}
        </BuilderSection>

        <BuilderSection title="Race" summary={raceSummary} done={raceDone} open={isOpen("race")} onToggle={() => toggle("race")}>
          {ranking && cls && <p className="b-hint">Ordered by how well each race suits your {cls.summary.name}.</p>}
          <CardGroup
            label="Race"
            name="race"
            cards={races.base}
            isSelected={(c) => race?.summary.id === c.primary}
            onPick={(c) => {
              update({ race: c.primary, subrace: undefined });
              after("race", subspeciesOf(options, c.primary).length > 0);
            }}
          />
          {race && raceSubs.length > 0 && (
            <>
              <h3 className="b-step-title">Subrace</h3>
              <CardGroup
                label="Subrace"
                name="subrace"
                heading="h4"
                cards={withAlone(races.subs, aloneCard(options, ranking, race))}
                isSelected={(c) => (c.secondary === null ? subraceNone : subrace?.summary.id === c.secondary)}
                onPick={(c) => {
                  update({ subrace: c.secondary ?? "none" });
                  after("race", false);
                }}
              />
            </>
          )}
          {race && (
            <button type="button" className="b-btn b-clear" onClick={() => update({ race: undefined, subrace: undefined })}>
              Clear race
            </button>
          )}
        </BuilderSection>
      </div>

      <Sheet name={name} race={race} subrace={subrace} cls={cls} subclass={subclass} choiceLevel={choiceLevel} />
    </div>
  );
}
