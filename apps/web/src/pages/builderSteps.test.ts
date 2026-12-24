import { describe, expect, it } from "vitest";
import { startingEquipment, type EquipmentData, type EquipmentPicks, type SpeciesIncreases } from "@table-forge/core";
import { parseAbilityState } from "./abilityScoreState.js";
import { MESSAGE_FITS, STEPS, afterPick, equipmentLeft, toolChoicesDone, choicesComplete, firstUnfinished, methodComplete, nextStep, outstanding, skillsLeft, stepAfter, stepList, stepSummary, stepsDone, todoMessage, toolsLeft, type StepInputs } from "./builderSteps.js";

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
  skills: { picked: 0, total: 0, complete: true },
  equipment: { picked: 0, total: 0, complete: true },
};
const choice = (count: number): SpeciesIncreases => ({
  fixed: [],
  choices: [{ count, amount: 1, excludes: [], source: { featureId: null, name: "Free" } }],
});

describe("step completeness", () => {
  it("starts with nothing done", () => {
    expect(stepsDone(none)).toEqual({ class: false, race: false, abilities: false, background: false, skills: false, equipment: false });
  });

  it("class is done once picked, unless it needs a subclass that is not chosen yet", () => {
    expect(stepsDone({ ...none, className: "Zed" }).class).toBe(true);
    expect(stepsDone({ ...none, className: "Zed", subclassPending: true }).class).toBe(false);
    expect(stepsDone({ ...none, className: "Zed", subclassName: "Path" }).class).toBe(true);
  });

  it("class is not done while its Fighting Style is still to pick", () => {
    expect(stepsDone({ ...none, className: "Zed", stylePending: true }).class).toBe(false);
    expect(stepsDone({ ...none, className: "Zed", stylePending: false }).class).toBe(true);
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

  it("skills and languages is done only when class, race and background are picked and every pick is complete", () => {
    const all = { ...none, className: "Zed", raceName: "Alpha", backgroundName: "Gamma" };
    expect(stepsDone(all).skills).toBe(true);
    expect(stepsDone({ ...all, skills: { picked: 1, total: 3, complete: false } }).skills).toBe(false);
    expect(stepsDone({ ...all, skills: { picked: 3, total: 3, complete: true } }).skills).toBe(true);
    // Nothing to pick yet is not "done" until the records that decide the picks are chosen.
    expect(stepsDone({ ...all, backgroundName: null }).skills).toBe(false);
    expect(stepsDone(none).skills).toBe(false);
    // A subclass or subrace still to choose can add picks, so the step waits for it.
    expect(stepsDone({ ...all, subclassPending: true }).skills).toBe(false);
    expect(stepsDone({ ...all, subracePending: true }).skills).toBe(false);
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

describe("the equipment step is done", () => {
  const full = { ...none, className: "Zed", backgroundName: "Gamma" };
  it("needs a class and a background, and every group complete (the race does not matter)", () => {
    expect(stepsDone(none).equipment).toBe(false);
    expect(stepsDone({ ...none, className: "Zed" }).equipment).toBe(false);
    expect(stepsDone({ ...none, backgroundName: "Gamma" }).equipment).toBe(false);
    expect(stepsDone(full).equipment).toBe(true);
    expect(stepsDone({ ...full, equipment: { picked: 1, total: 2, complete: false } }).equipment).toBe(false);
  });
});

describe("which step is next", () => {
  const done = { class: true, race: false, abilities: false, background: false, skills: false, equipment: false };
  it("is the first unfinished step that is not the open one", () => {
    expect(nextStep(done, null)).toBe("race");
    expect(nextStep(done, "race")).toBe("abilities");
    expect(nextStep({ class: true, race: true, abilities: true, background: true, skills: true, equipment: true }, null)).toBeNull();
  });
  it("opens the first unfinished step on load, or nothing when all are done", () => {
    expect(firstUnfinished(done)).toBe("race");
    expect(firstUnfinished({ class: true, race: true, abilities: true, background: true, skills: true, equipment: true })).toBeNull();
  });
  it("follows bar order for Next, and stops after the last step", () => {
    expect(stepAfter("class")).toBe("race");
    expect(stepAfter("abilities")).toBe("background");
    expect(stepAfter("background")).toBe("skills");
    expect(stepAfter("skills")).toBe("equipment");
    expect(stepAfter("equipment")).toBeNull();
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
  it("counts the skills and languages picked, or says all picked", () => {
    const all = { ...none, className: "Zed", raceName: "Alpha", backgroundName: "Gamma" };
    expect(stepSummary("skills", { ...all, skills: { picked: 3, total: 5, complete: false } }, false)).toBe("3 of 5 picked");
    expect(stepSummary("skills", { ...all, skills: { picked: 5, total: 5, complete: true } }, true)).toBe("All picked");
    expect(stepSummary("skills", all, true)).toBe("Nothing to pick");
    expect(stepSummary("skills", none, false)).toBe("After class, race, background");
  });
  it("counts the equipment groups chosen, or says all chosen", () => {
    const some = { ...none, className: "Zed", backgroundName: "Gamma" };
    expect(stepSummary("equipment", { ...some, equipment: { picked: 1, total: 3, complete: false } }, false)).toBe("1 of 3 chosen");
    expect(stepSummary("equipment", { ...some, equipment: { picked: 3, total: 3, complete: true } }, true)).toBe("All chosen");
    expect(stepSummary("equipment", some, true)).toBe("Nothing to pick");
    expect(stepSummary("equipment", { ...none, className: "Zed" }, false)).toBe("After class and background");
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

describe("what is left in a step", () => {
  const targets = (id: (typeof STEPS)[number]["id"], i: StepInputs) => outstanding(id, i).map((t) => t.target);
  const picked = { ...none, className: "Zed", raceName: "Alpha", backgroundName: "Gamma" };
  const mk = (id: string, step: string, kind: string, count = 1, categories?: string[]) => ({ id, step, kind, count, categories, options: ["x"], ownerName: "O", ownerRole: "class", sourceName: "S" }) as never;

  it("is empty exactly when the step is done", () => {
    const variants: Partial<StepInputs>[] = [
      {},
      { className: "Zed" },
      { raceName: "Alpha", subracePending: true },
      { subclassPending: true, stylePending: true },
      { toolsDone: { class: false, race: false, background: false } },
      { abilities: state(SPENT), increases: choice(1) },
      { abilities: state(SPENT), increases: choice(1), picks: [["dexterity"]] },
      { abilities: state("abm=array&abs=15,14,13,12,10,_") },
      { skills: { picked: 0, total: 1, complete: false } },
      { equipment: { picked: 0, total: 1, complete: false } },
      { left: { class: [{ target: "stale", label: "x" }] } },
    ];
    for (const base of [none, picked]) {
      for (const a of variants) {
        for (const b of variants) {
          const i = { ...base, ...a, ...b };
          for (const s of stepList(i.spells !== undefined)) expect(outstanding(s.id, i).length === 0).toBe(stepsDone(i)[s.id]);
        }
      }
    }
  });

  it("lists the class's choices in the order the panel shows them", () => {
    const tool = { target: "tool:a", label: "a gaming set" };
    const i = { ...picked, subclassPending: true, stylePending: true, toolsDone: { class: false, race: true, background: true }, left: { class: [tool] } };
    expect(targets("class", i)).toEqual(["subclass", "style", "tool:a"]);
    expect(todoMessage(outstanding("class", i))).toBe("3 more to choose: a subclass and 2 more");
  });

  it("words one thing, two, and many", () => {
    const t = (label: string) => ({ target: label, label });
    expect(todoMessage([t("a tool or instrument")])).toBe("1 more to choose: a tool or instrument");
    expect(todoMessage([{ ...t("a subclass"), say: "Choose a subclass" }])).toBe("Choose a subclass");
    expect(todoMessage([t("Fighting Style"), t("a tool")])).toBe("2 more to choose: Fighting Style, a tool");
    expect(todoMessage([t("a"), t("b"), t("c"), t("d"), t("e")])).toBe("5 more to choose: a, b and 3 more");
  });

  it("drops names rather than letting a message be cut off", () => {
    const t = (label: string, more: object = {}) => ({ target: label, label, ...more });
    const long = "z".repeat(50);
    expect(long.length).toBeGreaterThan(MESSAGE_FITS);
    expect(todoMessage([t("Zorp plate or Zorp cloak"), t(long), t("c")])).toBe("3 more things to choose");
    expect(todoMessage([t("Zorp axes"), t(long)])).toBe("2 more to choose: Zorp axes and 1 more");
    expect(todoMessage([t(long), t("b"), t("c"), t("d"), t("e"), t("f")])).toBe("6 more things to choose");
    expect(todoMessage([t(long)])).toBe("1 more thing to choose");
    expect(todoMessage([t(long, { count: 2 })])).toBe("2 more things to choose");
    expect(todoMessage([t(long, { short: "a tool or instrument" })])).toBe("Choose one more: a tool or instrument");
    expect(todoMessage([t(long, { fix: true })])).toBe("1 thing to fix");
    expect(todoMessage([t(long, { fix: true }), t(long, { fix: true })])).toBe("2 things to fix");
    const lots = [t(long), t(long), t("x", { fix: true })];
    expect(todoMessage(lots)).toBe("2 more things to choose · 1 to fix");
  });

  it("capitalises the short point-buy message when it leads", () => {
    const items = outstanding("abilities", { ...none, abilities: { ...state(""), pointBuy: [15, 15, 15, 15, 15, 15] }, increases: choice(1) });
    expect(todoMessage(items)).toBe("Fix point buy · race bonus");
  });

  it("says what the ability scores still need", () => {
    const say = (qs: string, increases: SpeciesIncreases | null = null) => todoMessage(outstanding("abilities", { ...none, abilities: state(qs), increases }));
    expect(say("abp=15,14,13,8,8,8")).toBe("6 points left to spend");
    expect(say("abm=array&abs=15,14,13,_,_,_")).toBe("3 scores still to set");
    expect(say(SPENT, choice(1))).toBe("Pick your race's ability bonus");
    expect(say("", choice(1))).toBe("27 points left · race bonus");
    const over = { ...state(""), pointBuy: [15, 15, 15, 15, 15, 15] };
    expect(todoMessage(outstanding("abilities", { ...none, abilities: over }))).toBe("Fix your point buy scores");
  });

  it("points a blocked step at the step needed first", () => {
    expect(outstanding("skills", none)[0]).toMatchObject({ blockedBy: "class", say: "Choose your class first" });
    expect(outstanding("skills", { ...picked, subracePending: true })[0]).toMatchObject({ blockedBy: "race", say: "Choose your subrace first" });
    expect(outstanding("equipment", { ...none, className: "Zed" })[0]).toMatchObject({ blockedBy: "background" });
  });

  it("names unfinished tool and skill choices, an invalid pick included", () => {
    const choices = [mk("a", "class", "tool", 1, ["artisansTools", "musicalInstrument"]), mk("b", "class", "tool", 1, ["artisansTools"]), mk("c", "skills", "skill", 2), mk("d", "skills", "language")];
    const checked = { c: { picks: ["x"], problems: [], valid: ["x"], complete: false }, d: { picks: ["x"], problems: [{ value: "x", reason: "alreadyHave" as const }], valid: [], complete: false } };
    expect(toolsLeft(choices, checked, "class").map((t) => t.label)).toEqual(["an artisan's tool or musical instrument", "a type of artisan's tools"]);
    expect(skillsLeft(choices, checked).map((t) => t.label)).toEqual(["a skill", "a language"]);
    // A wasted pick takes no room: what is left is what has no valid pick, with nothing extra to fix.
    const wasted = { picks: ["x", "y"], problems: [{ value: "x", reason: "alreadyHave" as const }], valid: ["y"], complete: false };
    expect(skillsLeft(choices, { ...checked, c: wasted }).filter((t) => t.target === "pick:c")).toMatchObject([{ label: "a skill", count: 1 }]);
  });

  it("never asks for more tool picks than there is room for, and reports what is wrong as a fix", () => {
    const choices = [mk("a", "class", "tool", 3, ["musicalInstrument"]), mk("b", "class", "tool", 1, ["gamingSet"])];
    const bad = { picks: ["y"], problems: [{ value: "y", reason: "notAnOption" as const }], valid: [], complete: false };
    const left = toolsLeft(choices, { a: { picks: ["x"], problems: [], valid: ["x"], complete: false }, b: bad }, "class");
    expect(left).toMatchObject([{ label: "2 musical instruments", count: 2 }, { label: "a tool pick", fix: true }]);
    expect(todoMessage(left)).toBe("2 more to choose: 2 tools · 1 to fix");
    // Over-full: every pick made, and one more besides.
    const over = { picks: ["x", "y"], problems: [{ value: "y", reason: "pickedTwice" as const }], valid: ["x"], complete: false };
    expect(todoMessage(toolsLeft([choices[1]!], { b: over }, "class"))).toBe("Fix a tool pick");
  });

  it("counts a bad pick as taking no room: both of two still to choose, and nothing extra to fix", () => {
    const one = { picks: ["x"], problems: [{ value: "x", reason: "alreadyHave" as const }], valid: [], complete: false };
    const left = skillsLeft([mk("c", "skills", "skill", 2)], { c: one });
    expect(todoMessage(left)).toBe("Choose 2 skills");
    expect(outstanding("skills", { ...picked, skills: { picked: 0, total: 2, complete: false }, left: { skills: left } })).toHaveLength(1);
  });

  it("shortens a tool choice from several categories to fit", () => {
    const left = toolsLeft([mk("a", "class", "tool", 1, ["artisansTools", "musicalInstrument"])], {}, "class");
    expect(todoMessage(left)).toBe("Choose one more: a tool or instrument");
  });

  it("leads with the total picks left and never says a number twice", () => {
    const skills = { target: "pick:a", label: "2 skills", count: 2, kind: "skill", plural: (n: number) => `${n} skills` };
    const languages = { target: "pick:b", label: "2 languages", count: 2 };
    const fix = { target: "pick:c", label: "a skill pick", fix: true };
    expect(todoMessage([skills])).toBe("Choose 2 skills");
    expect(todoMessage([{ target: "group:a", label: "Zorp axes", count: 2 }])).toBe("2 more to choose: Zorp axes");
    expect(todoMessage([skills, languages])).toBe("4 more to choose: 2 skills, 2 languages");
    expect(todoMessage([skills, languages, skills])).toBe("6 more to choose: 4 skills, 2 languages");
    expect(todoMessage([fix])).toBe("Fix a skill pick");
    expect(todoMessage([fix, { ...fix, label: "a language pick" }])).toBe("2 to fix: a skill pick, a language pick");
    expect(todoMessage([skills, fix])).toBe("2 more to choose: 2 skills · 1 to fix");
  });
});

describe("what is left in the equipment step", () => {
  const src = { featureId: null, name: "Equipment" };
  const weapon = (quantity: number) => ({ kind: "anyOf" as const, of: "martialWeapon" as const, quantity });
  const cls = (options: unknown[]) => ({ id: "zz", name: "Zorp-knight", facts: [{ kind: "startingEquipment", options, level: 1, source: src }] }) as never;
  const data: EquipmentData = {
    weapons: ["axe", "pike"].map((n) => ({ id: n, name: `Zorp ${n}`, category: "martial", kind: "melee" })) as never,
    weaponTraining: { categories: [{ category: "martial" }], specific: [] } as never,
    armorTraining: [],
    packs: new Map(),
    groups: new Map(),
    backgroundTools: [] as never,
  };
  const left = (options: unknown[], picks: (id: string) => EquipmentPicks = () => ({})) => {
    const sources = { cls: cls(options), background: null };
    const id = startingEquipment(sources, data, {}, 1).groups[0]!.group.id;
    return equipmentLeft(startingEquipment(sources, data, picks(id), 1), data, null);
  };
  const two = [{ entries: [weapon(2)] }, { entries: [weapon(1)] }];

  it("names the number left once an option is chosen, or when there is only one", () => {
    expect(todoMessage(left([{ entries: [weapon(2)] }]))).toBe("Choose 2 martial weapons");
    const one = left(two, (id) => ({ [id]: { option: 0, subs: [{ slot: 0, value: "axe", at: 0 }] } }));
    expect(todoMessage(one)).toBe("1 more to choose: a martial weapon");
  });

  it("says 'one of' a set of items only when it is all that is left, keeping its recorded name", () => {
    const set = { kind: "item" as const, ref: "item_sets" as const, itemId: "zz_orbs", name: "Zorp Orbs", quantity: 1 };
    expect(todoMessage(left([{ entries: [set] }]))).toBe("Choose one of: Zorp Orbs");
    expect(todoMessage(left([{ entries: [{ ...set, quantity: 2 }] }]))).toBe("Choose 2 of: Zorp Orbs");
    expect(todoMessage(left([{ entries: [weapon(1), { ...set, name: "Orbs" }] }]))).toBe("2 more to choose: a martial weapon and Orbs");
  });

  it("counts a bad pick as taking its place: a fix, never also a pick", () => {
    const bad = left(two, (id) => ({ [id]: { option: 0, subs: [{ slot: 0, value: "gone", at: 0 }] } }));
    expect(bad.map((t) => [t.count, t.fix])).toEqual([[1, undefined], [undefined, true]]);
    expect(todoMessage(bad)).toBe("1 more to choose: a martial weapon · 1 to fix");
    const full = left(two, (id) => ({ [id]: { option: 1, subs: [{ slot: 0, value: "gone", at: 0 }] } }));
    expect(full.map((t) => t.fix)).toEqual([true]);
  });

  it("asks only for another option when the chosen one may not be used", () => {
    const options = [{ entries: [weapon(2)], ifProficient: true }, { entries: [weapon(1)] }];
    const sources = { cls: cls(options), background: null };
    const untrained = { ...data, weaponTraining: { categories: [], specific: [] } } as EquipmentData;
    const id = startingEquipment(sources, untrained, {}, 1).groups[0]!.group.id;
    const todos = equipmentLeft(startingEquipment(sources, untrained, { [id]: { option: 0, subs: [] } }, 1), untrained, null);
    expect(todos.map((t) => t.fix)).toEqual([true]);
  });

  it("asks again for a one-option group's picks saved under another number", () => {
    expect(todoMessage(left([{ entries: [weapon(2)] }], (id) => ({ [id]: { option: 7, subs: [{ slot: 0, value: "axe", at: 0 }] } })))).toBe("Choose 2 martial weapons");
  });

  it("adds up entries and groups that ask for the same kind of thing", () => {
    expect(todoMessage(left([{ entries: [weapon(1), weapon(1)] }]))).toBe("Choose 2 martial weapons");
    const sources = { cls: { id: "zz", name: "Zorp-knight", facts: [1, 2].map(() => ({ kind: "startingEquipment", options: [{ entries: [weapon(1)] }], level: 1, source: src })) } as never, background: null };
    const todos = equipmentLeft(startingEquipment(sources, data, {}, 1), data, null);
    expect(todoMessage(todos)).toBe("Choose 2 martial weapons");
  });

  it("asks to reload, not to pick, when a list did not load", () => {
    const failed = { ...data, weapons: null, loadFailed: { weapons: true, groups: new Set<string>() } } as EquipmentData;
    const todos = equipmentLeft(startingEquipment({ cls: cls([{ entries: [weapon(1)] }]), background: null }, failed, {}, 1), failed, null);
    expect(todoMessage(todos)).toBe("Reload: a list did not load");
    expect(todos.some((t) => t.fix)).toBe(false);
  });

  it("says only to reload when a list did not load, whatever else is left", () => {
    const failed = { ...data, weapons: null, loadFailed: { weapons: true, groups: new Set<string>() } } as EquipmentData;
    const two = [{ entries: [weapon(1)] }, { entries: [{ kind: "item", ref: "items", itemId: null, name: "Zorp rope", quantity: 1 }] }];
    const facts = [two, [{ entries: [weapon(1)] }]].map((options) => ({ kind: "startingEquipment", options, level: 1, source: src }));
    const sources = { cls: { id: "zz", name: "Zorp-knight", facts } as never, background: null };
    const todos = equipmentLeft(startingEquipment(sources, failed, {}, 1), failed, null);
    // The other group is still to pick, and comes first.
    expect(todos.map((t) => t.reload)).toEqual([undefined, true]);
    expect(todoMessage(todos)).toBe("Reload: a list did not load");
    expect(todoMessage(todos).length).toBeLessThanOrEqual(MESSAGE_FITS);
  });

  it("says to reload for a failed item list in gold mode, and only waits while it loads", () => {
    const equipment = { complete: false, mode: "gold", wealth: { dice: 4, sides: 4, multiplier: 10 }, shop: null, groups: [], problems: [] } as never;
    const roll = { kind: "typed", total: 11 } as never;
    for (const r of [roll, null]) {
      expect(todoMessage(equipmentLeft(equipment, data, r, true))).toBe("Reload: the item list did not load");
      expect(todoMessage(equipmentLeft(equipment, data, r, true)).length).toBeLessThanOrEqual(MESSAGE_FITS);
    }
    expect(todoMessage(equipmentLeft(equipment, data, roll, false))).toBe("No item list yet");
  });

  it("gives only the count when two names are alike and cannot be added up", () => {
    const t = (target: string) => ({ target, label: "a holy symbol", count: 1 });
    expect(todoMessage([t("group:a"), t("group:b")])).toBe("2 more things to choose");
    expect(todoMessage([{ ...t("group:a"), fix: true }, { ...t("group:b"), fix: true }])).toBe("2 things to fix");
    expect(todoMessage([{ target: "group:a", label: "a holy symbol and a holy symbol", count: 2, unnamed: true }])).toBe("2 more things to choose");
  });

  it("treats a stale saved option as a pick to make, not a fix", () => {
    const stale = left(two, (id) => ({ [id]: { option: 7, subs: [] } }));
    expect(stale).toHaveLength(1);
    expect(stale[0]!.fix).toBeUndefined();
  });
});

describe("where a phone goes after a card is chosen", () => {
  const all: StepInputs = { ...none, className: "Zed", raceName: "Zed", backgroundName: "Zed", abilities: state(SPENT) };

  it("goes first to what the step still needs", () => {
    expect(afterPick("class", { ...all, subclassPending: true })).toEqual({ target: "subclass" });
    expect(afterPick("class", { ...all, stylePending: true })).toEqual({ target: "style" });
    expect(afterPick("race", { ...all, subracePending: true })).toEqual({ target: "subrace" });
  });

  it("goes to the next unfinished step after this one", () => {
    expect(afterPick("class", { ...none, className: "Zed" })).toEqual({ step: "race" });
    expect(afterPick("class", { ...all, backgroundName: null })).toEqual({ step: "background" });
  });

  it("wraps round to an earlier unfinished step when nothing later is left", () => {
    expect(afterPick("background", { ...all, abilities: state("") })).toEqual({ step: "abilities" });
  });

  it("passes over steps that cannot be used yet", () => {
    expect(afterPick("background", { ...none, backgroundName: "Zed" })).toEqual({ step: "class" });
  });

  it("stays when every step is done", () => {
    expect(afterPick("background", all)).toBeNull();
  });
});
