import { checkGoldRoll, pointBuyLeft, toolChoicePhrase, validateChoicePicks, type BuilderChoice, type CheckedChoice, type ChoicePicks, type EquipmentData, type GoldRoll, type SpeciesIncreases, type StartingEquipment } from "@table-forge/core";
import { baseScores, type AbilityState } from "./abilityScoreState.js";
import { groupTitles } from "./builderEquipment.js";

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
  /** The unfinished tool, skill and equipment choices by name. A step its flag calls unfinished still lists something without them. */
  left?: Partial<Record<"class" | "race" | "background" | "skills" | "equipment", readonly Todo[]>>;
}

/** One thing still to choose in a step. */
export interface Todo {
  /** The `data-todo` of the element in the step's panel that holds it. */
  target: string;
  /** Its name in a list: "a subclass", "2 skills". */
  label: string;
  /** How many picks it still takes (1 when not given). */
  count?: number;
  /** Something stored to put right, not a pick still to make. */
  fix?: boolean;
  /** What to say when it is the only one, in place of "1 more to choose: …". */
  say?: string;
  /** The step that has to be dealt with before this one can be. */
  blockedBy?: StepId;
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

const blocked = (step: StepId, what: string): Todo[] => [{ target: "", label: what, say: `Choose your ${what} first`, blockedBy: step }];

/** The first free-choice race bonus still short of picks. */
function bonusTarget(increases: SpeciesIncreases, picks: ChoicePicks): string {
  const valid = validateChoicePicks(increases.choices, picks);
  return `bonus:${increases.choices.findIndex((c, n) => (valid[n]?.length ?? 0) < c.count)}`;
}

/**
 * What a step still needs, in the order its panel shows it; a step is done exactly when this is empty. Class: a pick, a subclass when
 * the class chooses one at level 1, a Fighting Style when it offers one, and its tool picks. Race: a pick, a subrace (or "just the
 * race") when it has subraces, and its tool picks. Background: a pick and its tool picks. Skills and languages: class, race and
 * background picked, with any subclass or subrace they need (so every pick that applies is known), and every one of its picks
 * complete. Equipment: class and background picked, and every starting-equipment group (or the gold shop) in order.
 */
export function outstanding(id: StepId, i: StepInputs): Todo[] {
  const listed = (key: keyof NonNullable<StepInputs["left"]>, complete: boolean, fallback: Todo): Todo[] => {
    if (complete) return [];
    const list = i.left?.[key];
    return list && list.length > 0 ? [...list] : [fallback];
  };
  const tools = (step: "class" | "race" | "background") => listed(step, i.toolsDone[step], { target: "cards", label: "a tool" });
  switch (id) {
    case "class":
      if (i.className === null) return [{ target: "cards", label: "a class", say: "Choose a class" }];
      return [
        ...(i.subclassPending ? [{ target: "subclass", label: "a subclass", say: "Choose a subclass" }] : []),
        ...(i.stylePending ? [{ target: "style", label: "a Fighting Style" }] : []),
        ...tools("class"),
      ];
    case "race":
      if (i.raceName === null) return [{ target: "cards", label: "a race", say: "Choose a race" }];
      return [...(i.subracePending ? [{ target: "subrace", label: "a subrace", say: "Choose a subrace" }] : []), ...tools("race")];
    case "abilities": {
      const out: Todo[] = [];
      if (!methodComplete(i.abilities)) {
        const pointBuy = i.abilities.method === "pointBuy";
        const n = methodRemaining(i.abilities);
        const say =
          pointBuy && pointBuyLeft(i.abilities.pointBuy) === null
            ? "Fix your point buy scores"
            : pointBuy
              ? `${n} point${n === 1 ? "" : "s"} left to spend`
              : `${n} score${n === 1 ? "" : "s"} still to set`;
        out.push({ target: "scores", label: say, say });
      }
      if (i.increases && !choicesComplete(i.increases, i.picks)) {
        out.push({ target: bonusTarget(i.increases, i.picks), label: "your race's ability bonus", say: "Pick your race's ability bonus" });
      }
      return out;
    }
    case "background":
      if (i.backgroundName === null) return [{ target: "cards", label: "a background", say: "Choose a background" }];
      return tools("background");
    case "skills":
      if (i.className === null) return blocked("class", "class");
      if (i.subclassPending) return blocked("class", "subclass");
      if (i.raceName === null) return blocked("race", "race");
      if (i.subracePending) return blocked("race", "subrace");
      if (i.backgroundName === null) return blocked("background", "background");
      return listed("skills", i.skills.complete, { target: "", label: "a skill or language" });
    case "equipment":
      if (i.className === null) return blocked("class", "class");
      if (i.backgroundName === null) return blocked("background", "background");
      return listed("equipment", i.equipment.complete, { target: "", label: "equipment" });
  }
}

export function stepsDone(i: StepInputs): Record<StepId, boolean> {
  return Object.fromEntries(STEPS.map((s) => [s.id, outstanding(s.id, i).length === 0])) as Record<StepId, boolean>;
}

/** The most characters two names may take together in the bar before only the first is named. */
const NAMES_FIT = 60;

const picksOf = (items: readonly Todo[]) => items.reduce((n, t) => n + (t.count ?? 1), 0);

/** The first one or two names, and how much the others come to. */
function namesOf(items: readonly Todo[]): string {
  let named = items.slice(0, 2);
  if (named.map((t) => t.label).join(", ").length > NAMES_FIT) named = named.slice(0, 1);
  const rest = picksOf(items) - picksOf(named);
  return `${named.map((t) => t.label).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}`;
}

/** The words for what is left, short enough for two lines. The leading number counts picks, never fixes. */
export function todoMessage(items: readonly Todo[]): string {
  const [first] = items;
  if (!first) return "";
  if (items.length === 1) {
    if (first.say) return first.say;
    if (first.fix) return `Fix ${first.label}`;
    const n = first.count ?? 1;
    // "Choose 2 skills" where the name already says the number.
    return n > 1 && first.label.startsWith(`${n} `) ? `Choose ${first.label}` : `${n} more to choose: ${first.label}`;
  }
  // Ability scores: each item is a sentence of its own.
  if (items.every((t) => t.target === "scores" || t.target.startsWith("bonus:"))) return items.map((t) => t.say ?? t.label).join(" · ");
  const picks = items.filter((t) => !t.fix);
  const fixes = items.filter((t) => t.fix);
  if (picks.length === 0) return `${fixes.length} to fix: ${namesOf(fixes.map((t) => ({ ...t, count: 1 })))}`;
  return `${picksOf(picks)} more to choose: ${namesOf(picks)}${fixes.length > 0 ? ` · ${fixes.length} to fix` : ""}`;
}

const many = (n: number, one: string) => (n === 1 ? `${/^[aeiou]/i.test(one) ? "an" : "a"} ${one}` : `${n} ${one}s`);

/** How many picks a choice still takes; 0 when there is no room to add one, so what is stored has to be put right. */
const toMake = (c: BuilderChoice, checked: CheckedChoice | undefined) => ((checked?.picks.length ?? 0) >= c.count ? 0 : c.count - (checked?.valid.length ?? 0));

/** The unfinished tool choices of one step. */
export function toolsLeft(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>, step: BuilderChoice["step"]): Todo[] {
  return choices
    .filter((c) => c.kind === "tool" && c.step === step && checked[c.id]?.complete !== true)
    .map((c) => {
      const target = `tool:${c.id}`;
      const n = toMake(c, checked[c.id]);
      if (n === 0) return { target, label: "a tool pick", fix: true };
      const phrase = c.categories ? toolChoicePhrase(n, c.categories) : null;
      const label = phrase === null ? many(n, "tool") : n === 1 ? phrase.replace(/^1 (?=type of|[^aeiou])/i, "a ").replace(/^1 /, "an ") : phrase;
      return { target, label, count: n };
    });
}

/** The unfinished skill, expertise and language choices, counting the picks still to make. */
export function skillsLeft(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>): Todo[] {
  return choices
    .filter((c) => c.step === "skills" && checked[c.id]?.complete !== true)
    .map((c) => {
      const target = `pick:${c.id}`;
      const noun = c.kind === "language" ? "language" : c.kind === "expertise" ? "expertise pick" : "skill";
      const n = toMake(c, checked[c.id]);
      return n === 0 ? { target, label: many(1, c.kind === "skill" ? "skill pick" : c.kind === "language" ? "language pick" : noun), fix: true } : { target, label: many(n, noun), count: n };
    });
}

/** The unfinished equipment groups, or in gold mode what is wrong with the gold and the basket. */
export function equipmentLeft(equipment: StartingEquipment, data: EquipmentData, roll: GoldRoll | null): Todo[] {
  if (equipment.complete) return [];
  if (equipment.mode === "gold") {
    const gold = (say: string, fix = true): Todo[] => [{ target: "gold", label: say, say, fix }];
    if (!equipment.wealth || !checkGoldRoll(equipment.wealth, roll).ok) return gold("Set your starting gold", false);
    if (equipment.shop?.over) return gold("Over your gold: take something out");
    if (equipment.shop && equipment.shop.gone.length > 0) return gold("Take out what is no longer sold");
    return gold("Check what you are buying");
  }
  const titles = groupTitles(equipment.groups, data);
  return equipment.groups
    .filter((c) => !c.complete)
    .map((c) => {
      const title = titles.get(c.group.id)!;
      const owner = `${c.group.ownerName}: `;
      const name = (title.startsWith(owner) ? title.slice(owner.length) : title).replace(/^pick /, "");
      const target = `group:${c.group.id}`;
      return c.problems.length > 0 ? { target, label: name, fix: true } : { target, label: name, count: c.option === null ? 1 : Math.max(c.missing, 1) };
    });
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
