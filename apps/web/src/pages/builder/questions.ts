import type { FeatureChoice } from "@table-forge/core";
import { distinctTitles } from "../builderPicks.js";

/** The plain-English question each step of the coach asks, with the line or two under it. Words only: the facts are passed in. */
export interface Question {
  title: string;
  lines: string[];
}

export const article = (word: string): "a" | "an" => (/^[aeiou]/i.test(word) ? "an" : "a");

const A = (word: string) => (article(word) === "an" ? "An" : "A");

/** `orderedFor` is the race the classes are ordered for, when they are. */
export function classQuestion(phone: boolean, orderedFor: string | null): Question {
  const how = phone ? "Tap one to see what it does to your sheet." : "Point at one and watch the sheet.";
  return {
    title: "What do you want to do in a fight?",
    lines: [`This is the biggest choice. ${how}`, ...(orderedFor ? [`Ordered by how well each class suits your ${orderedFor}.`] : [])],
  };
}

/** `rankedFor` is the class the races are ranked for, when they are. */
export function raceQuestion(rankedFor: string | null): Question {
  return {
    title: "Who are your people?",
    lines: ["Each one nudges your numbers.", ...(rankedFor ? [`The best matches for ${article(rankedFor)} ${rankedFor} come first.`] : [])],
  };
}

export const ABILITY_QUESTION: Question = { title: "What are you naturally good at?", lines: ["Your race's bonus is added for you."] };

/** `matchHint` says why the backgrounds are not ranked, when they are not. */
export function backgroundQuestion(matchHint: string | null): Question {
  return {
    title: "What did you do before all this?",
    lines: ["Your old life taught you a few things. Pick the story you like.", matchHint ?? "Ordered by how well each background's skills suit your ability scores."],
  };
}

const SKILLS_LINES = {
  waiting: "Pick your class, race and background first: they decide which skills and languages you can pick, and which you already have.",
  none: "Nothing to pick: your class, race and background give no skill or language choices.",
  choose: "Skills and languages you already have are marked as taken.",
};

export function skillsQuestion(state: keyof typeof SKILLS_LINES): Question {
  return { title: "What have you learned to do?", lines: [SKILLS_LINES[state]] };
}

/** The spells are chosen on the sheet, so the coach on a wide screen only says what there is; a phone lists them here. */
export function spellsQuestion(phone: boolean): Question {
  return {
    title: phone ? "What magic do you know?" : "Choose your spells on the sheet",
    lines: [phone ? "Your class or race gives you spells. Tap + to pick one, or its name to read it." : "There are too many to fit here, so this step is different: pick them in the Spells section, lit up on your sheet."],
  };
}

/** `waiting`: no class or background yet. `gold`: buying instead. `empty`: nothing recorded. `fixed`: lists with nothing to choose between. */
export function equipmentQuestion(state: "waiting" | "gold" | "empty" | "fixed" | "choose", phone: boolean): Question {
  const lists = "Your class and your background each give a list. Where it offers a choice, pick one option.";
  const lines = {
    waiting: ["Pick your class and background first: they decide what equipment you start with."],
    gold: [],
    empty: ["Nothing to choose: no starting equipment is recorded for your class and background yet."],
    fixed: [lists],
    choose: [lists, ...(phone ? [] : ["Watch Armour Class and Attacks as you try each one."])],
  }[state];
  return { title: "What are you carrying?", lines };
}

/** `word` is what the class calls its subclass (see `subclassWord`). */
export function subclassQuestion(cls: string, word: string): Question {
  return { title: `What kind of ${cls} are you?`, lines: [`This is called ${article(word)} ${word}. ${A(cls)} ${cls} chooses it at level 1, so pick one to finish this step.`] };
}

export function styleQuestion(cls: string): Question {
  return { title: "How do you like to fight?", lines: [`This is your Fighting Style. ${A(cls)} ${cls} picks one at level 1, so pick one to finish this step.`] };
}

/** The question for a feature's pick. A dragon in the family is asked of a race; one behind a class's magic is asked differently. */
export function featureQuestion(c: Pick<FeatureChoice, "choice" | "step" | "sourceName">): Question {
  const title = {
    dragonAncestor: c.step === "race" ? "Which dragon is in your family?" : "Which dragon does your magic come from?",
    favoredEnemy: "What do you hunt best?",
    favoredTerrain: "Where do you feel at home?",
  }[c.choice];
  return { title, lines: [`This is called ${c.sourceName}. Pick one to finish this step.`] };
}

export function subraceQuestion(race: string): Question {
  return { title: `What kind of ${race} are you?`, lines: ["This is called your subrace. Pick one to finish this step."] };
}

const EQUIPMENT_ASK = {
  weapon: ["Which weapon do you want?", "Which other weapon do you want?"],
  armour: ["Which armour do you want?", "Which other armour do you want?"],
  pack: ["Which pack do you want?", "Which other pack do you want?"],
  roll: ["What do you get when you roll?", "And what else do you get when you roll?"],
};

/**
 * One question for each choice of equipment. Weapons, armour, packs and rolls are asked for by what they are; anything else, and a third of a
 * kind, by name (`named`). No two read alike: where they would, everything is named, and then they are numbered.
 */
export function equipmentQuestions(asked: readonly { kind: keyof typeof EQUIPMENT_ASK | "other"; named: { short: string; long: string } }[]): string[] {
  const seen = new Map<string, number>();
  const list = asked.map(({ kind, named }, i) => {
    const n = seen.get(kind) ?? 0;
    seen.set(kind, n + 1);
    return { id: String(i), short: (kind === "other" ? undefined : EQUIPMENT_ASK[kind][n]) ?? named.short, long: named.long };
  });
  const titles = distinctTitles(list, (q) => q.id, (q) => q.short, (q) => q.long);
  return list.map((q) => titles.get(q.id)!);
}
