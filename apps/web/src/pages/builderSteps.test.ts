import { describe, expect, it } from "vitest";
import type { SpeciesIncreases } from "@table-forge/core";
import { parseAbilityState } from "./abilityScoreState.js";
import { toolChoicesDone, choicesComplete, firstUnfinished, methodComplete, nextStep, stepAfter, stepSummary, stepsDone, type StepInputs } from "./builderSteps.js";

const state = (qs: string) => {
  const p = new URLSearchParams(qs);
  return parseAbilityState((k) => p.get(k));
};
const SPENT = "abp=15,14,13,12,10,8";
const none: StepInputs = {
  className: null,
  subclassName: null,
  raceName: null,
  subraceName: null,
  subracePending: false,
  subclassPending: false,
  backgroundName: null,
  abilities: state(""),
  increases: null,
  picks: [],
  toolsDone: { class: true, race: true, background: true },
};
const choice = (count: number): SpeciesIncreases => ({
  fixed: [],
  choices: [{ count, amount: 1, excludes: [], source: { featureId: null, name: "Free" } }],
});

describe("step completeness", () => {
  it("starts with nothing done", () => {
    expect(stepsDone(none)).toEqual({ class: false, race: false, abilities: false, background: false });
  });

  it("class is done once picked, unless it needs a subclass that is not chosen yet", () => {
    expect(stepsDone({ ...none, className: "Zed" }).class).toBe(true);
    expect(stepsDone({ ...none, className: "Zed", subclassPending: true }).class).toBe(false);
    expect(stepsDone({ ...none, className: "Zed", subclassName: "Path" }).class).toBe(true);
  });

  it("race needs a subrace (or 'just the race') when it has subraces", () => {
    expect(stepsDone({ ...none, raceName: "Alpha" }).race).toBe(true);
    expect(stepsDone({ ...none, raceName: "Alpha", subracePending: true }).race).toBe(false);
    expect(stepsDone({ ...none, raceName: "Alpha", subraceName: "Beta" }).race).toBe(true);
    expect(stepsDone({ ...none, subracePending: false }).race).toBe(false);
  });

  it("background is done once picked", () => {
    expect(stepsDone({ ...none, backgroundName: "Gamma" }).background).toBe(true);
  });

  it("a step with an unfinished tool pick is not done", () => {
    const open = { class: false, race: false, background: false };
    expect(stepsDone({ ...none, className: "Zed", toolsDone: { ...open, class: false, race: true, background: true } }).class).toBe(false);
    expect(stepsDone({ ...none, raceName: "Alpha", toolsDone: { ...open, race: false, class: true, background: true } }).race).toBe(false);
    expect(stepsDone({ ...none, backgroundName: "Gamma", toolsDone: { ...open, background: false, class: true, race: true } }).background).toBe(false);
  });

  it("works out which steps have all their tool picks", () => {
    const mk = (id: string, step: "class" | "race" | "background", kind: "tool" | "skill" = "tool") => ({ id, step, kind, count: 1, options: ["x"], ownerName: "O", ownerRole: step, sourceName: "S" }) as never;
    const choices = [mk("a", "background"), mk("b", "class"), mk("c", "race", "skill")];
    const checked = { a: { picks: ["x"], problems: [], valid: ["x"], complete: true }, b: { picks: [], problems: [], valid: [], complete: false } };
    expect(toolChoicesDone(choices, checked)).toEqual({ class: false, race: true, background: true });
    expect(toolChoicesDone([], {})).toEqual({ class: true, race: true, background: true });
  });

  it("point buy is complete only when every point is spent", () => {
    expect(methodComplete(state(""))).toBe(false);
    expect(methodComplete(state(SPENT))).toBe(true);
  });

  it("standard array and manual need all six; rolled needs all six assigned", () => {
    expect(methodComplete(state("abm=array&abs=15,14,13,12,10,_"))).toBe(false);
    expect(methodComplete(state("abm=array&abs=15,14,13,12,10,8"))).toBe(true);
    expect(methodComplete(state("abm=manual&abn=10,10,10,10,10,_"))).toBe(false);
    expect(methodComplete(state("abm=manual&abn=10,10,10,10,10,9"))).toBe(true);
    const rolls = "abr=1111.2222.3333.4444.5555.6666";
    expect(methodComplete(state(`abm=roll&${rolls}`))).toBe(false);
    expect(methodComplete(state(`abm=roll&${rolls}&abra=0,1,2,3,4,_`))).toBe(false);
    expect(methodComplete(state(`abm=roll&${rolls}&abra=0,1,2,3,4,5`))).toBe(true);
  });

  it("free-choice race bonuses must be fully picked too", () => {
    expect(choicesComplete(null, [])).toBe(true);
    expect(choicesComplete(choice(2), [])).toBe(false);
    expect(choicesComplete(choice(2), [["strength"]])).toBe(false);
    expect(choicesComplete(choice(2), [["strength", "wisdom"]])).toBe(true);
    // Invalid picks do not count.
    expect(choicesComplete(choice(2), [["strength", "strength"]])).toBe(false);
    const inputs = { ...none, abilities: state(SPENT), increases: choice(1) };
    expect(stepsDone(inputs).abilities).toBe(false);
    expect(stepsDone({ ...inputs, picks: [["dexterity"]] }).abilities).toBe(true);
  });
});

describe("which step is next", () => {
  const done = { class: true, race: false, abilities: false, background: false };
  it("is the first unfinished step that is not the open one", () => {
    expect(nextStep(done, null)).toBe("race");
    expect(nextStep(done, "race")).toBe("abilities");
    expect(nextStep({ class: true, race: true, abilities: true, background: true }, null)).toBeNull();
  });
  it("opens the first unfinished step on load, or nothing when all are done", () => {
    expect(firstUnfinished(done)).toBe("race");
    expect(firstUnfinished({ class: true, race: true, abilities: true, background: true })).toBeNull();
  });
  it("follows bar order for Next, and stops after the last step", () => {
    expect(stepAfter("class")).toBe("race");
    expect(stepAfter("abilities")).toBe("background");
    expect(stepAfter("background")).toBeNull();
  });
});

describe("step summaries", () => {
  it("says 'Not chosen' until picked, then names the pick", () => {
    expect(stepSummary("class", none, false)).toBe("Not chosen");
    expect(stepSummary("class", { ...none, className: "Zed" }, true)).toBe("Zed");
    expect(stepSummary("class", { ...none, className: "Zed", subclassName: "Path" }, true)).toBe("Zed — Path");
    expect(stepSummary("race", { ...none, raceName: "Alpha", subraceName: "Beta" }, true)).toBe("Alpha — Beta");
    expect(stepSummary("background", { ...none, backgroundName: "Gamma" }, true)).toBe("Gamma");
  });
  it("shows points left, or 'Scores set' when done", () => {
    expect(stepSummary("abilities", none, false)).toBe("27 points left");
    expect(stepSummary("abilities", { ...none, abilities: state("abp=15,15,14,9,8,8") }, false)).toBe("1 point left");
    expect(stepSummary("abilities", { ...none, abilities: state(SPENT) }, true)).toBe("Scores set");
  });
  it("asks to check the scores when point buy is over budget, instead of '0 points left'", () => {
    expect(stepSummary("abilities", { ...none, abilities: { ...state(""), pointBuy: [15, 15, 15, 15, 15, 15] } }, false)).toBe("Check your point buy scores");
  });
  it("counts what is left to set for the other methods, and notes an unpicked race bonus", () => {
    expect(stepSummary("abilities", { ...none, abilities: state("abm=array&abs=15,14,13,12,10,_") }, false)).toBe("1 to set");
    expect(stepSummary("abilities", { ...none, abilities: state(SPENT), increases: choice(1) }, false)).toBe("Race bonus to choose");
  });
});
