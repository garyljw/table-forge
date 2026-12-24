import { checkGoldRoll, pointBuyLeft, toolChoicePhrase, validateChoicePicks, type BuilderChoice, type CheckedChoice, type CheckedFeatureChoice, type FeatureChoice, type ChoicePicks, type EquipmentData, type GoldRoll, type SpeciesIncreases, type StartingEquipment } from "@table-forge/core";
import type { FeatureChoiceKind } from "@table-forge/shared";
import { baseScores, type AbilityState } from "./abilityScoreState.js";
import { article } from "./builder/questions.js";
import { groupTitles, optionText, slotsLeft } from "./builderEquipment.js";

/** The guided steps, in the order suggested to a beginner. The character's name is not a step. "spells" is there only when there are spells to choose. */
export type StepId = "class" | "race" | "abilities" | "background" | "skills" | "spells" | "equipment";

export const STEPS: readonly { id: StepId; label: string }[] = [
  { id: "class", label: "Class" },
  { id: "race", label: "Race" },
  { id: "abilities", label: "Ability scores" },
  { id: "background", label: "Background" },
  { id: "skills", label: "Skills and languages" },
  { id: "spells", label: "Spells" },
  { id: "equipment", label: "Equipment" },
];

/** The steps this character has: every one, or all but Spells. */
export const stepList = (spells: boolean) => (spells ? STEPS : STEPS.filter((s) => s.id !== "spells"));
/** The steps `done` has an answer for (see `stepsDone`). */
const stepsIn = (done: Partial<Record<StepId, boolean>>) => STEPS.filter((s) => s.id in done);

export interface StepInputs {
  /** Names of what is picked (null when nothing is). */
  className: string | null;
  subclassName: string | null;
  /** What the picked class calls its subclass ("domain"); "subclass" when not given. */
  subclassWord?: string;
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
  /** What the picked records' features still ask for (see `featuresLeft`). */
  features?: Partial<Record<"class" | "race", readonly Todo[]>>;
  /** Present only when there are spells to choose: what is left of them, and how many picks count. */
  spells?: { left: readonly Todo[]; picked: number; total: number };
}

/** One thing still to choose in a step. */
export interface Todo {
  /** The `data-todo` of the element in the step's panel that holds it. */
  target: string;
  /** Its name in a list: "a subclass", "2 skills". */
  label: string;
  /** A shorter name, for where the full one does not fit the bar. */
  short?: string;
  /** How many picks it still takes (1 when not given). */
  count?: number;
  /** Something stored to put right, not a pick still to make. */
  fix?: boolean;
  /** Items of one kind are added up in the message, named by `plural`. */
  kind?: string;
  plural?: (n: number) => string;
  /** Its name says nothing useful beside the others, so only the count is given. */
  unnamed?: boolean;
  /** Something did not load: there is nothing to pick until the page is reloaded. */
  reload?: boolean;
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
  const word = i.subclassWord ?? "subclass";
  const aSubclass = `${article(word)} ${word}`;
  switch (id) {
    case "class":
      if (i.className === null) return [{ target: "cards", label: "a class", say: "Choose a class" }];
      return [
        ...(i.subclassPending ? [{ target: "subclass", label: aSubclass, say: `Choose ${aSubclass}` }] : []),
        ...(i.stylePending ? [{ target: "style", label: "a Fighting Style" }] : []),
        ...(i.features?.class ?? []),
        ...tools("class"),
      ];
    case "race":
      if (i.raceName === null) return [{ target: "cards", label: "a race", say: "Choose a race" }];
      return [...(i.subracePending ? [{ target: "subrace", label: "a subrace", say: "Choose a subrace" }] : []), ...(i.features?.race ?? []), ...tools("race")];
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
        out.push({ target: "scores", label: say, say, short: say.replace(/ (to spend|still to set)$/, "").replace("Fix your point buy scores", "Fix point buy") });
      }
      if (i.increases && !choicesComplete(i.increases, i.picks)) {
        out.push({ target: bonusTarget(i.increases, i.picks), label: "your race's ability bonus", say: "Pick your race's ability bonus", short: "race bonus" });
      }
      return out;
    }
    case "background":
      if (i.backgroundName === null) return [{ target: "cards", label: "a background", say: "Choose a background" }];
      return tools("background");
    case "skills":
      if (i.className === null) return blocked("class", "class");
      if (i.subclassPending) return blocked("class", word);
      if (i.raceName === null) return blocked("race", "race");
      if (i.subracePending) return blocked("race", "subrace");
      if (i.backgroundName === null) return blocked("background", "background");
      return listed("skills", i.skills.complete, { target: "", label: "a skill or language" });
    case "spells":
      return [...(i.spells?.left ?? [])];
    case "equipment":
      if (i.className === null) return blocked("class", "class");
      if (i.backgroundName === null) return blocked("background", "background");
      return listed("equipment", i.equipment.complete, { target: "", label: "equipment" });
  }
}

export function stepsDone(i: StepInputs): Record<StepId, boolean> {
  return Object.fromEntries(stepList(i.spells !== undefined).map((s) => [s.id, outstanding(s.id, i).length === 0])) as Record<StepId, boolean>;
}

/** Keeps the bar's message short, about two lines on a phone: names are dropped to stay within it (nothing is truncated). */
export const MESSAGE_FITS = 46;

const picksOf = (items: readonly Todo[]) => items.reduce((n, t) => n + (t.count ?? 1), 0);

const things = (n: number) => `${n} ${n === 1 ? "thing" : "things"}`;

/** Adds up the items of one kind: "a skill" twice is "2 skills". */
function addUp(items: readonly Todo[]): Todo[] {
  const out: Todo[] = [];
  for (const t of items) {
    const n = out.findIndex((x) => t.plural !== undefined && x.kind === t.kind && x.fix === t.fix);
    if (n < 0) out.push(t);
    else {
      const count = (out[n]!.count ?? 1) + (t.count ?? 1);
      out[n] = { ...out[n]!, count, label: t.plural!(count), short: undefined };
    }
  }
  return out;
}

/** "<lead>: a, b and 3 more<tail>" with as many names (two at most, full before short) as fit, or null when none does or two read alike. */
function withNames(lead: string, items: readonly Todo[], tail: string): string | null {
  if (items.some((t) => t.unnamed) || new Set(items.map((t) => t.label)).size < items.length) return null;
  for (const take of [2, 1]) {
    for (const short of [false, true]) {
      const named = items.slice(0, take);
      const rest = picksOf(items) - picksOf(named);
      const text = `${lead}: ${named.map((t) => (short ? (t.short ?? t.label) : t.label)).join(", ")}${rest > 0 ? ` and ${rest} more` : ""}${tail}`;
      if (text.length <= MESSAGE_FITS) return text;
    }
  }
  return null;
}

/** The words for the only thing left. */
function oneMessage(t: Todo): string {
  const n = t.count ?? 1;
  if (t.unnamed) return `${n} more ${n === 1 ? "thing" : "things"} to choose`;
  // "Choose 2 skills" where the name already says the number; never "1 more to choose: 2 …".
  const numbered = /^\d/.test(t.label) && (n === 1 || t.label.startsWith(`${n} `));
  const full = t.say ?? (t.fix ? `Fix ${t.label}` : numbered ? `Choose ${t.label}` : `${n} more to choose: ${t.label}`);
  if (full.length <= MESSAGE_FITS) return full;
  if (t.fix) return "1 thing to fix";
  const short = t.short && (n === 1 ? `Choose one more: ${t.short}` : `${n} more to choose: ${t.short}`);
  return short && short.length <= MESSAGE_FITS ? short : `${n} more ${n === 1 ? "thing" : "things"} to choose`;
}

/**
 * The words for what is left. They are never cut off: names are dropped until the message fits. The leading number counts picks,
 * never fixes. When something did not load, that is all the bar says.
 */
export function todoMessage(all: readonly Todo[]): string {
  const failed = all.find((t) => t.reload);
  if (failed) return failed.say ?? failed.label;
  const items = addUp(all);
  const [first] = items;
  if (!first) return "";
  if (items.length === 1) return oneMessage(first);
  // Ability scores: each item is a sentence of its own.
  if (items.every((t) => t.target === "scores" || t.target.startsWith("bonus:"))) {
    const joined = [items.map((t) => t.say ?? t.label), items.map((t) => t.short ?? t.label)].map((x) => x.join(" · "));
    return joined.find((x) => x.length <= MESSAGE_FITS) ?? `${things(items.length)} to choose`;
  }
  const picks = items.filter((t) => !t.fix);
  const fixes = items.filter((t) => t.fix);
  if (picks.length === 0) return withNames(`${fixes.length} to fix`, fixes.map((t) => ({ ...t, count: 1 })), "") ?? `${things(fixes.length)} to fix`;
  const n = picksOf(picks);
  const tail = fixes.length > 0 ? ` · ${fixes.length} to fix` : "";
  return withNames(`${n} more to choose`, picks, tail) ?? `${n} more ${n === 1 ? "thing" : "things"} to choose${tail}`;
}

const many = (n: number, one: string) => (n === 1 ? `${/^[aeiou]/i.test(one) ? "an" : "a"} ${one}` : `${n} ${one}s`);

/**
 * What an unfinished choice needs: the picks still to make, and a fix when something stored is wrong. A stored tool pick takes a
 * place, valid or not.
 */
function choiceLeft(c: BuilderChoice, checked: CheckedChoice | undefined, names: (n: number) => { label: string; short?: string; kind: string; plural: (n: number) => string }, fix: string): Todo[] {
  const target = `${c.kind === "tool" ? "tool" : "pick"}:${c.id}`;
  // Outside tools a wasted pick takes no room (the next press replaces it), so only valid picks count and it is not a fix of its own.
  const tool = c.kind === "tool";
  const n = Math.max(0, c.count - ((tool ? checked?.picks : checked?.valid)?.length ?? 0));
  return [
    ...(n > 0 ? [{ target, ...names(n), count: n }] : []),
    ...(n === 0 || (tool && (checked?.problems.length ?? 0) > 0) ? [{ target, label: fix, fix: true }] : []),
  ];
}

const FEATURE_THING: Record<FeatureChoiceKind, string> = { dragonAncestor: "a dragon ancestor", favoredEnemy: "a favoured enemy", favoredTerrain: "a favoured terrain" };

/** The unfinished feature choices of one step: the pick, or the names it still wants, or a name typed twice. */
export function featuresLeft(choices: readonly FeatureChoice[], checked: Readonly<Record<string, CheckedFeatureChoice>>, step: FeatureChoice["step"]): Todo[] {
  return choices
    .filter((c) => c.step === step && checked[c.id]?.complete !== true)
    .flatMap((c): Todo[] => {
      const target = `feature:${c.id}`;
      const now = checked[c.id];
      if (!now?.option) return [{ target, label: FEATURE_THING[c.choice] }];
      // An enemy's names are kinds of creature.
      const word = c.choice === "favoredEnemy" ? "kind" : "name";
      const n = now.namesLeft;
      return [
        ...(n > 0 ? [{ target, label: word === "name" && n === 1 ? "a name" : `${n} ${word}${n === 1 ? "" : "s"}`, count: n }] : []),
        ...(now.duplicate ? [{ target, label: `a repeated ${word}`, fix: true }] : []),
      ];
    });
}

/** The unfinished tool choices of one step. */
export function toolsLeft(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>, step: BuilderChoice["step"]): Todo[] {
  return choices
    .filter((c) => c.kind === "tool" && c.step === step && checked[c.id]?.complete !== true)
    .flatMap((c) =>
      choiceLeft(
        c,
        checked[c.id],
        (n) => {
          const name = (k: number) => {
            if (!c.categories) return many(k, "tool");
            const phrase = toolChoicePhrase(k, c.categories);
            return k === 1 ? phrase.replace(/^1 (?=type of|[^aeiou])/i, "a ").replace(/^1 /, "an ") : phrase;
          };
          const both = c.categories !== undefined && c.categories.length > 1 && c.categories.includes("musicalInstrument");
          const short = both ? (n === 1 ? "a tool or instrument" : `${n} tools or instruments`) : c.categories && many(n, "tool");
          return { label: name(n), ...(short ? { short } : {}), kind: `tool:${c.categories?.join("+") ?? ""}`, plural: name };
        },
        "a tool pick",
      ),
    );
}

/** The unfinished skill, expertise and language choices, counting the picks still to make. */
export function skillsLeft(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>): Todo[] {
  return choices
    .filter((c) => c.step === "skills" && checked[c.id]?.complete !== true)
    .flatMap((c) => {
      const noun = c.kind === "language" ? "language" : c.kind === "expertise" ? "expertise pick" : "skill";
      const name = (n: number) => many(n, noun);
      return choiceLeft(c, checked[c.id], (n) => ({ label: name(n), kind: noun, plural: name }), many(1, c.kind === "expertise" ? noun : `${noun} pick`));
    });
}

/** The unfinished equipment groups, or in gold mode what is wrong with the gold and the basket. */
export function equipmentLeft(equipment: StartingEquipment, data: EquipmentData, roll: GoldRoll | null, itemsFailed = false): Todo[] {
  if (equipment.complete) return [];
  if (equipment.mode === "gold") {
    if (itemsFailed) {
      const say = "Reload: the item list did not load";
      return [{ target: "gold", label: say, say, reload: true }];
    }
    const gold = (say: string, fix = true): Todo[] => [{ target: "gold", label: say, say, fix }];
    if (!equipment.wealth || !checkGoldRoll(equipment.wealth, roll).ok) return gold("Set your starting gold", false);
    if (equipment.shop?.over) return gold("Over your gold: take something out");
    if (equipment.shop && equipment.shop.gone.length > 0) return gold("Take out what is no longer sold");
    // Nothing can be bought or checked until the list is there.
    if (!equipment.shop) return gold("No item list yet", false);
    return gold("Check what you are buying");
  }
  const titles = groupTitles(equipment.groups, data);
  return equipment.groups
    .filter((c) => !c.complete)
    .flatMap((c): Todo[] => {
      const target = `group:${c.group.id}`;
      // With no option in force, the pick to make is the option itself (a stale saved one included).
      if (c.option === null) {
        const title = titles.get(c.group.id)!;
        const owner = `${c.group.ownerName}: `;
        return [{ target, label: title.startsWith(owner) ? title.slice(owner.length) : title, count: 1 }];
      }
      const out: Todo[] = [];
      // An option that may not be used can only be swapped: nothing picked inside it would help.
      if (!c.problems.some((p) => p.reason === "notAllowed")) {
        const { failed, ...left } = slotsLeft(c, data);
        if (left.count > 0) out.push({ target, ...left });
        if (failed) out.push({ target, label: "a list that did not load", say: "Reload: a list did not load", reload: true });
      }
      if (c.problems.length > 0) out.push({ target, label: optionText(c, data), fix: true });
      return out;
    });
}

/** The first step that is not done and is not the one currently open (null when there is none). */
export function nextStep(done: Partial<Record<StepId, boolean>>, open: StepId | null): StepId | null {
  return stepsIn(done).find((s) => !done[s.id] && s.id !== open)?.id ?? null;
}

/**
 * Where a phone goes once a card has been chosen in `open`: to what that step still needs, else to the next unfinished step
 * (wrapping round to earlier ones) that can be used now, else nowhere.
 */
export function afterPick(open: StepId, i: StepInputs): { target: string } | { step: StepId } | null {
  const left = outstanding(open, i);
  const first = left.find((t) => t.reload) ?? left[0];
  if (first) return { target: first.target };
  const steps = stepList(i.spells !== undefined);
  const at = steps.findIndex((s) => s.id === open);
  const step = [...steps.slice(at + 1), ...steps.slice(0, at)].find((s) => outstanding(s.id, i).some((t) => !t.blockedBy));
  return step ? { step: step.id } : null;
}

/** The step to open when the page loads: the first unfinished one, or none when all are done. */
export function firstUnfinished(done: Partial<Record<StepId, boolean>>): StepId | null {
  return stepsIn(done).find((s) => !done[s.id])?.id ?? null;
}

/** The step after this one in bar order (null after the last). `spells` says whether the character has that step. */
export function stepAfter(id: StepId, spells = false): StepId | null {
  const steps = stepList(spells || id === "spells");
  const i = steps.findIndex((s) => s.id === id);
  return steps[i + 1]?.id ?? null;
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
    case "spells": {
      if (done) return "All chosen";
      const { picked, total } = i.spells ?? { picked: 0, total: 0 };
      return `${picked} of ${total} chosen`;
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
