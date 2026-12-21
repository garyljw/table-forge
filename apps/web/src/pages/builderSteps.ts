import { pointBuyLeft, validateChoicePicks, type BuilderChoice, type CheckedChoice, type ChoicePicks, type SpeciesIncreases } from "@table-forge/core";
import { baseScores, type AbilityState } from "./abilityScoreState.js";

/** The six guided steps, in the order suggested to a beginner. The character's name is not a step. */
export type StepId = "class" | "race" | "abilities" | "background" | "skills" | "equipment";

export const STEPS: readonly { id: StepId; label: string }[] = [
  { id: "class", label: "Class" },
  { id: "race", label: "Race" },
  { id: "abilities", label: "Ability scores" },
  { id: "background", label: "Background" },
  { id: "skills", label: "Skills and languages" },
  { id: "equipment", label: "Equipment" },
];

export interface StepInputs {
  /** Names of what is picked (null when nothing is). */
  className: string | null;
  subclassName: string | null;
  raceName: string | null;
  subraceName: string | null;
  /** True when the picked race has subraces, and none (or "just the race") has been chosen yet. */
  subracePending: boolean;
  /** True when the picked class chooses its subclass at level 1 and none has been chosen yet. */
  subclassPending: boolean;
  /** True when the picked class offers a Fighting Style at the character's level and none has been picked yet. */
  stylePending?: boolean;
  backgroundName: string | null;
  abilities: AbilityState;
  /** The picked race's recorded increases, if any. */
  increases: SpeciesIncreases | null;
  picks: ChoicePicks;
  /** Whether each step's tool choices (if any) all have their full, valid picks. */
  toolsDone: ToolsDone;
  /** How many of the skill, expertise and language picks (step 5) are made, and whether every one is complete. */
  skills: { picked: number; total: number; complete: boolean };
  /** How many of the starting-equipment choice groups are complete, and whether every one is (the groups come from the class and the background). */
  equipment: { picked: number; total: number; complete: boolean };
}

export type ToolsDone = Record<"class" | "race" | "background", boolean>;

/** For each step that has tool choices, whether every one is complete. A step with none counts as done. */
export function toolChoicesDone(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>): ToolsDone {
  const done = (step: BuilderChoice["step"]) => choices.filter((c) => c.kind === "tool" && c.step === step).every((c) => checked[c.id]?.complete === true);
  return { class: done("class"), race: done("race"), background: done("background") };
}

/** True when the chosen method has given every ability a base score (and, for point buy, spent every point). */
export function methodComplete(s: AbilityState): boolean {
  if (s.method === "pointBuy") return pointBuyLeft(s.pointBuy) === 0;
  return baseScores(s).every((v) => v !== null);
}

/** Points left in point buy, or the number of abilities still without a score for the other methods. */
export function methodRemaining(s: AbilityState): number {
  if (s.method === "pointBuy") return pointBuyLeft(s.pointBuy) ?? 0;
  return baseScores(s).filter((v) => v === null).length;
}

/** True when every free-choice increase of the race has its full number of valid picks. */
export function choicesComplete(increases: SpeciesIncreases | null, picks: ChoicePicks): boolean {
  if (!increases) return true;
  const valid = validateChoicePicks(increases.choices, picks);
  return increases.choices.every((c, i) => (valid[i]?.length ?? 0) >= c.count);
}

/** Which steps are done. Class: picked, a subclass when the class chooses one at level 1, a Fighting Style when it offers one, and its tool picks. Race: picked, a subrace (or "just the race") when it has subraces, and its tool picks. Background: picked, and its tool picks. Skills and languages: class, race and background are picked, with any subclass or subrace they need (so every pick that applies is known) and every one of its picks is complete. Equipment: class and background are picked and every starting-equipment group has a valid option with all its picks made. */
export function stepsDone(i: StepInputs): Record<StepId, boolean> {
  return {
    class: i.className !== null && !i.subclassPending && !i.stylePending && i.toolsDone.class,
    race: i.raceName !== null && !i.subracePending && i.toolsDone.race,
    abilities: methodComplete(i.abilities) && choicesComplete(i.increases, i.picks),
    background: i.backgroundName !== null && i.toolsDone.background,
    skills: i.className !== null && i.raceName !== null && i.backgroundName !== null && !i.subclassPending && !i.subracePending && i.skills.complete,
    equipment: i.className !== null && i.backgroundName !== null && i.equipment.complete,
  };
}

/** The first step that is not done and is not the one currently open (null when there is none). */
export function nextStep(done: Record<StepId, boolean>, open: StepId | null): StepId | null {
  return STEPS.find((s) => !done[s.id] && s.id !== open)?.id ?? null;
}

/** The step to open when the page loads: the first unfinished one, or none when all are done. */
export function firstUnfinished(done: Record<StepId, boolean>): StepId | null {
  return STEPS.find((s) => !done[s.id])?.id ?? null;
}

/** The step after this one in bar order (null after the last). */
export function stepAfter(id: StepId): StepId | null {
  const i = STEPS.findIndex((s) => s.id === id);
  return STEPS[i + 1]?.id ?? null;
}

/** The one-line summary under a step's name in the bar. */
export function stepSummary(id: StepId, i: StepInputs, done: boolean): string {
  switch (id) {
    case "class":
      return i.className === null ? "Not chosen" : i.subclassName ? `${i.className} — ${i.subclassName}` : i.className;
    case "race":
      return i.raceName === null ? "Not chosen" : i.subraceName ? `${i.raceName} — ${i.subraceName}` : i.raceName;
    case "background":
      return i.backgroundName ?? "Not chosen";
    case "skills": {
      const { picked, total } = i.skills;
      if (done) return total === 0 ? "Nothing to pick" : "All picked";
      if (i.className === null || i.raceName === null || i.backgroundName === null) return total === 0 ? "After class, race, background" : `${picked} of ${total} picked`;
      return `${picked} of ${total} picked`;
    }
    case "equipment": {
      const { picked, total } = i.equipment;
      if (i.className === null || i.backgroundName === null) return "After class and background";
      if (done) return total === 0 ? "Nothing to pick" : "All chosen";
      return `${picked} of ${total} chosen`;
    }
    case "abilities": {
      if (done) return "Scores set";
      if (i.abilities.method === "pointBuy" && pointBuyLeft(i.abilities.pointBuy) === null) return "Check your point buy scores";
      if (!methodComplete(i.abilities)) {
        const n = methodRemaining(i.abilities);
        return i.abilities.method === "pointBuy" ? `${n} point${n === 1 ? "" : "s"} left` : `${n} to set`;
      }
      return "Race bonus to choose";
    }
  }
}
