import type { AbilityKey, ClassFact, SpeciesFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { analyseClassAbilities, describeClassFact, describeSpeciesFact, rankClassesForRace, rankRacesForClass, raceFitForClass, speciesAbilityIncreases, subclassChoiceLevel } from "./index.js";

const src = (name = "Thing") => ({ featureId: null, name });
type Distribute<T> = T extends unknown ? Omit<T, "level" | "source"> & { level?: number } : never;
const cf = (f: Distribute<ClassFact>): ClassFact => ({ level: 1, source: src(), ...f }) as ClassFact;
const get = (r: ReturnType<typeof analyseClassAbilities>, a: AbilityKey) => r.find((e) => e.ability === a)!;

describe("analyseClassAbilities weights", () => {
  it("returns all six abilities, constitution 1 for hit points, in tie order", () => {
    const r = analyseClassAbilities({ facts: [], savingThrows: [] });
    expect(r.map((e) => e.ability)).toEqual(["constitution", "strength", "dexterity", "intelligence", "wisdom", "charisma"]);
    expect(get(r, "constitution").weight).toBe(1);
    expect(get(r, "constitution").reasons[0]!.label).toBe("Everyone needs hit points");
  });
  it("spellcasting ability is 3", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "spellcastingAbility", ability: "intelligence" })], savingThrows: [] });
    expect(r[0]!.ability).toBe("intelligence");
    expect(r[0]!.weight).toBe(3);
    expect(r[0]!.reasons[0]!.label).toBe("Spellcasting uses Intelligence");
  });
  it.each([
    ["armorClass", 2], ["attack", 2], ["saveDC", 2], ["damage", 1], ["featureUses", 1], ["savingThrow", 1], ["hitPoints", 1], ["abilityCheck", 0.5],
  ] as const)("abilityUse %s all gives each ability %s", (use, w) => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "abilityUse", abilities: ["wisdom", "charisma"], mode: "all", use })], savingThrows: [] });
    expect(get(r, "wisdom").weight).toBe(w);
    expect(get(r, "charisma").weight).toBe(w);
  });
  it("abilityUse either splits the weight", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "abilityUse", abilities: ["strength", "dexterity"], mode: "either", use: "saveDC" })], savingThrows: [] });
    expect(get(r, "strength").weight).toBe(1);
    expect(get(r, "dexterity").weight).toBe(1);
  });
  it("labels abilityUse with the feature name", () => {
    const f: ClassFact = { kind: "abilityUse", abilities: ["dexterity", "constitution"], mode: "all", use: "armorClass", level: 1, source: src("Stoneskin") };
    const r = analyseClassAbilities({ facts: [f], savingThrows: [] });
    expect(get(r, "dexterity").reasons[0]!.label).toBe("Armour class uses Dexterity and Constitution (Stoneskin)");
  });
  it("heavy armour gives strength 1", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "armorTraining", armor: "heavy" })], savingThrows: [] });
    expect(get(r, "strength").weight).toBe(1);
    expect(get(r, "strength").reasons[0]!.label).toBe("Heavy armour training");
  });
  it("light only gives dexterity 1; medium without heavy 0.5 (and light adds nothing then)", () => {
    const light = analyseClassAbilities({ facts: [cf({ kind: "armorTraining", armor: "light" })], savingThrows: [] });
    expect(get(light, "dexterity").weight).toBe(1);
    const lm = analyseClassAbilities({ facts: [cf({ kind: "armorTraining", armor: "light" }), cf({ kind: "armorTraining", armor: "medium" })], savingThrows: [] });
    expect(get(lm, "dexterity").weight).toBe(0.5);
  });
  it("light, medium and heavy gives only strength; shields give nothing", () => {
    const facts = (["light", "medium", "heavy", "shields"] as const).map((armor) => cf({ kind: "armorTraining", armor }));
    const r = analyseClassAbilities({ facts, savingThrows: [] });
    expect(get(r, "strength").weight).toBe(1);
    expect(get(r, "dexterity").weight).toBe(0);
  });
  it("a subclass granting heavy armour changes the light-only result", () => {
    const base = [cf({ kind: "armorTraining", armor: "light" })];
    const sub = [cf({ kind: "armorTraining", armor: "heavy", level: 3 })];
    const r = analyseClassAbilities({ facts: base, subclassFacts: sub, savingThrows: [] });
    expect(get(r, "dexterity").weight).toBe(0);
    expect(get(r, "strength").weight).toBe(1);
  });
  it("martial weapons split strength/dexterity; simple and specific give nothing", () => {
    const m = analyseClassAbilities({ facts: [cf({ kind: "weaponTraining", category: "martial" })], savingThrows: [] });
    expect(get(m, "strength").weight).toBe(0.5);
    expect(get(m, "dexterity").weight).toBe(0.5);
    const none = analyseClassAbilities({ facts: [cf({ kind: "weaponTraining", category: "simple" }), cf({ kind: "weaponTrainingSpecific", weaponId: null, name: "Zorp glaive" })], savingThrows: [] });
    expect(get(none, "strength").weight).toBe(0);
    expect(get(none, "dexterity").weight).toBe(0);
  });
  it("saving throws count 0.5 each, case-insensitively, ignoring unknown names", () => {
    const r = analyseClassAbilities({ facts: [], savingThrows: ["Wisdom", "charisma", "Luck"] });
    expect(get(r, "wisdom").weight).toBe(0.5);
    expect(get(r, "charisma").weight).toBe(0.5);
    expect(get(r, "wisdom").reasons[0]!.label).toBe("Saving throw proficiency (Wisdom)");
  });
  it("subclassChoice contributes nothing", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "subclassChoice", level: 2 })], savingThrows: [] });
    expect(r.reduce((t, e) => t + e.weight, 0)).toBe(1);
  });
});

describe("analyseClassAbilities levels and merging", () => {
  const high = cf({ kind: "spellcastingAbility", ability: "charisma", level: 5 });
  it("ignores facts above maxLevel (default 3)", () => {
    expect(get(analyseClassAbilities({ facts: [high], savingThrows: [] }), "charisma").weight).toBe(0);
    expect(get(analyseClassAbilities({ facts: [high], savingThrows: [], maxLevel: 5 }), "charisma").weight).toBe(3);
  });
  it("merges subclass facts and keeps sources on reasons", () => {
    const sub: ClassFact = { kind: "spellcastingAbility", ability: "intelligence", level: 3, source: { featureId: "zz_sub_cast", name: "Spellcasting" } };
    const r = analyseClassAbilities({ facts: [cf({ kind: "armorTraining", armor: "heavy" })], subclassFacts: [sub], savingThrows: [] });
    expect(r[0]!.ability).toBe("intelligence");
    expect(r[0]!.reasons[0]!.source).toEqual({ featureId: "zz_sub_cast", name: "Spellcasting" });
  });
  it("sorts by weight, ties by fixed order", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "spellcastingAbility", ability: "wisdom" }), cf({ kind: "abilityUse", abilities: ["charisma", "strength"], mode: "all", use: "damage" })], savingThrows: [] });
    expect(r.map((e) => e.ability).slice(0, 4)).toEqual(["wisdom", "strength", "constitution", "charisma"]);
  });
});

describe("subclassChoiceLevel", () => {
  it("reads the fact or returns null", () => {
    expect(subclassChoiceLevel([cf({ kind: "subclassChoice", level: 2 })])).toBe(2);
    expect(subclassChoiceLevel([])).toBeNull();
    expect(subclassChoiceLevel(undefined)).toBeNull();
  });
});

const inc = (ability: AbilityKey, amount: number, name = "Ability Score Increase"): SpeciesFact => ({ kind: "abilityScoreIncrease", ability, amount, source: src(name) });
const choice: SpeciesFact = { kind: "abilityScoreChoice", count: 2, amount: 1, excludes: ["charisma"], source: src() };

describe("species", () => {
  it("combines parent and subrace increases", () => {
    const r = speciesAbilityIncreases([inc("constitution", 2), inc("wisdom", 1)], [inc("wisdom", 1, "Sub"), choice]);
    expect(r.fixed.map((f) => [f.ability, f.amount, f.sources.length])).toEqual([["constitution", 2, 1], ["wisdom", 2, 2]]);
    expect(r.choices).toHaveLength(1);
    expect(speciesAbilityIncreases(undefined)).toEqual({ fixed: [], choices: [] });
  });
  it("describes facts", () => {
    expect(describeSpeciesFact(inc("strength", 2))).toBe("+2 Strength");
    expect(describeSpeciesFact(choice)).toBe("+1 to 2 different abilities of your choice (not Charisma)");
    expect(describeClassFact(cf({ kind: "subclassChoice", level: 3 }))).toBe("Subclass chosen at level 3");
  });
});

describe("race fit", () => {
  const ranking = analyseClassAbilities({ facts: [cf({ kind: "spellcastingAbility", ability: "intelligence" }), cf({ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass" })], savingThrows: [] });
  // intelligence 3, dexterity 2, constitution 1, others 0
  it("strong when a fixed increase hits the top ability", () => {
    const fit = raceFitForClass(ranking, speciesAbilityIncreases([inc("intelligence", 2)]));
    expect(fit).toMatchObject({ tier: "strong", score: 6, flexible: false });
    expect(fit.reasons[0]).toBe("+2 Intelligence: Intelligence is this class's top ability");
  });
  it("good on the second ability", () => {
    expect(raceFitForClass(ranking, speciesAbilityIncreases([inc("dexterity", 2)]))).toMatchObject({ tier: "good", score: 4 });
  });
  it("flexible with only a choice, none with a poor match", () => {
    expect(raceFitForClass(ranking, speciesAbilityIncreases([inc("charisma", 1)], [choice]))).toMatchObject({ tier: "flexible", flexible: true, score: 0 });
    expect(raceFitForClass(ranking, speciesAbilityIncreases([inc("charisma", 1)]))).toMatchObject({ tier: "none", flexible: false });
  });
  it("strong plus a choice stays strong but is flagged flexible", () => {
    expect(raceFitForClass(ranking, speciesAbilityIncreases([inc("intelligence", 1), choice]))).toMatchObject({ tier: "strong", flexible: true });
  });
  it("counts a lesser ability's weight in the score", () => {
    const fit = raceFitForClass(ranking, speciesAbilityIncreases([inc("constitution", 2)]));
    expect(fit.tier).toBe("none");
    expect(fit.score).toBe(2);
  });
  it("ranks races by tier, then score, then name", () => {
    const races = [
      { name: "Zed", f: [inc("charisma", 2)] },
      { name: "Bee", f: [inc("dexterity", 2)] },
      { name: "Ant", f: [inc("dexterity", 2)] },
      { name: "Cat", f: [inc("intelligence", 1)] },
      { name: "Dog", f: [choice] },
    ];
    const out = rankRacesForClass(races, (r) => speciesAbilityIncreases(r.f), ranking);
    expect(out.map((o) => o.item.name)).toEqual(["Cat", "Ant", "Bee", "Dog", "Zed"]);
  });
  it("ranks classes for a race", () => {
    const wizard = ranking;
    const brute = analyseClassAbilities({ facts: [cf({ kind: "abilityUse", abilities: ["strength"], mode: "all", use: "attack" })], savingThrows: [] });
    const out = rankClassesForRace([{ name: "Wiz", r: wizard }, { name: "Brute", r: brute }], (c) => c.r, speciesAbilityIncreases([inc("strength", 2)]));
    expect(out.map((o) => o.item.name)).toEqual(["Brute", "Wiz"]);
  });
});
