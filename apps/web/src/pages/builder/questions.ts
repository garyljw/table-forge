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

/** A phone has the controls under the question, so it needs no pointing to them; a wider screen has them on the sheet. */
export function abilityQuestion(phone: boolean): Question {
  const how = phone ? "" : "Set your scores with the controls under each ability on the sheet. ";
  return { title: "What are you naturally good at?", lines: [`${how}Your race's bonus is added for you.`] };
}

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

export function skillsQuestion(state: keyof typeof SKILLS_LINES, onSheet = false): Question {
  const line = onSheet && state === "choose" ? "Press the outlined skills on the sheet to pick them. What you already have is filled in." : SKILLS_LINES[state];
  return { title: "What have you learned to do?", lines: [line] };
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

export function subclassQuestion(cls: string): Question {
  return { title: `What kind of ${cls} are you?`, lines: [`This is called a subclass. ${A(cls)} ${cls} chooses it at level 1, so pick one to finish this step.`] };
}

export function styleQuestion(cls: string): Question {
  return { title: "How do you like to fight?", lines: [`This is your Fighting Style. ${A(cls)} ${cls} picks one at level 1, so pick one to finish this step.`] };
}

export function subraceQuestion(race: string): Question {
  return { title: `What kind of ${race} are you?`, lines: ["This is called your subrace. Pick one to finish this step."] };
}
