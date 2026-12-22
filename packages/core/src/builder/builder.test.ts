import type { AbilityKey, ClassFact, SpeciesFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { analyseClassAbilities, analyseHowClassFights, SPELLCASTING_FORMULA, SPELLCASTING_FORMULAS, describeClassFact, describeSpeciesFact, rankClassesForRace, rankRacesForClass, raceFitForClass, speciesAbilityIncreases, speciesIncreasesByOwner, validateChoicePicks, choiceBonuses, parseChoicePicks, encodeChoicePicks, type IncreaseChoice, subclassChoiceLevel, taglineOf, classRuleFacts, speciesRuleFacts } from "./index.js";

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
  it("spellcasting ability with no recorded numbers gets the flat 1 (formula 1)", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "spellcastingAbility", ability: "intelligence" })], savingThrows: [], spellcastingFormula: 1 });
    expect(get(r, "intelligence").weight).toBe(1);
    expect(get(r, "intelligence").reasons[0]!.label).toBe("Spellcasting uses Intelligence (0 slots, 0 cantrips at level 3)");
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

const src2 = (featureId: string, name = "Thing") => ({ featureId, name });
const slots = (n: number, level = 3, recovery: "longRest" | "shortRest" = "longRest", featureId = "zz_cast"): ClassFact => ({ kind: "spellSlots", slots: n, recovery, level, source: src2(featureId, "Spellcasting") });
const cantrips = (n: number, level = 3, featureId = "zz_cast"): ClassFact => ({ kind: "cantripsKnown", count: n, level, source: src2(featureId, "Spellcasting") });
const casting = (ability: AbilityKey = "charisma"): ClassFact => ({ kind: "spellcastingAbility", ability, level: 1, source: src2("zz_cast", "Spellcasting") });
const style = (s: "meleeWeapon" | "rangedWeapon" | "finesseOrRanged" | "unarmed", featureId: string | null = "zz_feat", level = 1): ClassFact => ({ kind: "attackStyle", style: s, level, source: { featureId, name: "Zorp Strike" } });
const weight = (facts: ClassFact[], a: AbilityKey, formula?: 1 | 2 | 3) => get(analyseClassAbilities({ facts, savingThrows: [], spellcastingFormula: formula }), a).weight;

describe("spellcasting weight from slots and cantrips", () => {
  const facts = [casting(), slots(5), cantrips(3)];
  it("formula 1: 1 + 0.25 x slots + 0.25 x cantrips", () => expect(weight(facts, "charisma", 1)).toBe(1 + 1.25 + 0.75));
  it("formula 2: 0.5 x effective slots + 0.25 x cantrips", () => expect(weight(facts, "charisma", 2)).toBe(2.5 + 0.75));
  it("formula 3: 1 + 0.25 x effective slots + 0.5 x cantrips", () => expect(weight(facts, "charisma", 3)).toBe(1 + 1.25 + 1.5));
  it("short-rest slots count double in formulas 2 and 3, once in formula 1", () => {
    const pact = [casting(), slots(2, 3, "shortRest"), cantrips(2)];
    expect(weight(pact, "charisma", 1)).toBe(1 + 0.5 + 0.5);
    expect(weight(pact, "charisma", 2)).toBe(2 + 0.5);
    expect(weight(pact, "charisma", 3)).toBe(1 + 1 + 1);
  });
  it("uses the latest level at or below maxLevel, never summing levels", () => {
    const f = [casting(), slots(2, 1), slots(3, 2), slots(6, 3), slots(9, 5), cantrips(3, 1), cantrips(4, 5)];
    expect(weight(f, "charisma", 1)).toBe(1 + 1.5 + 0.75);
    expect(get(analyseClassAbilities({ facts: f, savingThrows: [], maxLevel: 2, spellcastingFormula: 1 }), "charisma").weight).toBe(1 + 0.75 + 0.75);
  });
  it("a class with more slots and cantrips weighs more than one with few, in every formula", () => {
    for (const id of [1, 2, 3] as const) expect(weight([casting(), slots(6), cantrips(3)], "charisma", id)).toBeGreaterThan(weight([casting(), slots(3)], "charisma", id));
  });
  it("counts a subclass's slots and cantrips together with the class's facts", () => {
    const r = analyseClassAbilities({ facts: [], subclassFacts: [casting("intelligence"), slots(2, 3, "longRest", "zz_sub"), cantrips(2, 3, "zz_sub")], savingThrows: [], spellcastingFormula: 1 });
    expect(get(r, "intelligence").weight).toBe(1 + 0.5 + 0.5);
  });
  it("the default formula is the one named in weights.ts", () => {
    expect(weight(facts, "charisma")).toBe(weight(facts, "charisma", SPELLCASTING_FORMULA));
  });
  it("the formula table is described", () => expect(Object.keys(SPELLCASTING_FORMULAS)).toEqual(["1", "2", "3"]));
  it("labels the numbers", () => {
    const r = get(analyseClassAbilities({ facts: [casting(), slots(1), cantrips(1)], savingThrows: [] }), "charisma");
    expect(r.reasons[0]!.label).toBe("Spellcasting uses Charisma (1 slot, 1 cantrip at level 3)");
  });
});

describe("fighting style weights", () => {
  it("splits Fighting Style between Strength and Dexterity", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "fightingStyle", options: [{ name: "Zz Style", effect: "defense" }] })], savingThrows: [] });
    expect(get(r, "strength").weight).toBe(1);
    expect(get(r, "dexterity").weight).toBe(1);
    expect(get(r, "strength").reasons[0]!.label).toBe("Fighting Style: weapon fighting uses Strength or Dexterity");
  });
});

describe("attackStyle ability weights", () => {
  it("melee gives Strength 2; ranged and finesse-or-ranged give Dexterity 2; unarmed splits", () => {
    expect(weight([style("meleeWeapon")], "strength")).toBe(2);
    expect(weight([style("rangedWeapon")], "dexterity")).toBe(2);
    expect(weight([style("finesseOrRanged")], "dexterity")).toBe(2);
    expect(weight([style("unarmed")], "strength")).toBe(1);
    expect(weight([style("unarmed")], "dexterity")).toBe(1);
  });
  it("adds no ability weight when the same feature already has an attack or damage abilityUse", () => {
    const use = (u: "attack" | "damage"): ClassFact => ({ kind: "abilityUse", abilities: ["strength"], mode: "all", use: u, level: 1, source: src2("zz_feat") });
    expect(weight([style("meleeWeapon"), use("damage")], "strength")).toBe(1);
    expect(weight([style("meleeWeapon"), use("attack")], "strength")).toBe(2);
    expect(weight([style("finesseOrRanged"), { kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "damage", level: 1, source: src2("zz_feat") }], "dexterity")).toBe(1);
  });
  it("still counts when the abilityUse is for another use or another feature", () => {
    const other: ClassFact = { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "savingThrow", level: 1, source: src2("zz_feat") };
    const elsewhere: ClassFact = { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "damage", level: 1, source: src2("zz_other") };
    expect(weight([style("meleeWeapon"), other], "strength")).toBe(1 + 2);
    expect(weight([style("meleeWeapon"), elsewhere], "strength")).toBe(1 + 2);
  });
  it("a feature with no id is never treated as double counting", () => {
    const use: ClassFact = { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "damage", level: 1, source: { featureId: null, name: "Zorp Strike" } };
    expect(weight([style("meleeWeapon", null), use], "strength")).toBe(1 + 2);
  });
  it("ignores spellSlots and cantripsKnown as abilities on their own", () => {
    const r = analyseClassAbilities({ facts: [slots(5), cantrips(3)], savingThrows: [] });
    expect(r.reduce((t, e) => t + e.weight, 0)).toBe(1);
  });
});

describe("armour class facts", () => {
  it("describe the shield rule and the restriction", () => {
    expect(describeClassFact(cf({ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed" }))).toMatch(/; a shield still counts$/);
    expect(describeClassFact(cf({ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity"], shield: "notAllowed" }))).toMatch(/; not with a shield$/);
    const r = (shields: "nonMetalOnly" | "forbidden" | "allowed") => describeClassFact(cf({ kind: "armorRestriction", forbiddenArmorIds: ["zz_a"], shields }));
    expect(r("nonMetalOnly")).toBe("Won't wear metal armour; shields must not be metal");
    expect(r("forbidden")).toBe("Won't wear metal armour or use shields");
    expect(r("allowed")).toBe("Won't wear metal armour; shields are fine");
  });
  it("describe martial arts, which is kept out of the rule fact list", () => {
    const f = cf({ kind: "martialArts", dice: [{ level: 1, dice: "1d4" }, { level: 6, dice: "1d6" }], weaponIds: [], simpleMelee: null, bonusUnarmedStrike: true });
    expect(describeClassFact(f)).toBe("Without armour or a shield: Dexterity can be used for unarmed strikes and some weapons, with a damage die of 1d4, 1d6 from level 6; one extra unarmed strike as a bonus action");
    expect(classRuleFacts([f])).toEqual([]);
  });
  it("leave the analysis and the rule fact list unchanged", () => {
    const base = [cf({ kind: "abilityUse", abilities: ["dexterity", "constitution"], mode: "all", use: "armorClass" })];
    const extra = [
      ...base,
      cf({ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed" }),
      cf({ kind: "armorRestriction", forbiddenArmorIds: ["zz_chain-shirt"], shields: "nonMetalOnly" }),
    ];
    expect(analyseClassAbilities({ facts: extra, savingThrows: [] })).toEqual(analyseClassAbilities({ facts: base, savingThrows: [] }));
    expect(analyseHowClassFights({ facts: extra, savingThrows: [] })).toEqual(analyseHowClassFights({ facts: base, savingThrows: [] }));
    expect(classRuleFacts(extra).map((f) => f.kind)).toEqual(["abilityUse"]);
  });
});

describe("analyseHowClassFights", () => {
  const martial = cf({ kind: "weaponTraining", category: "martial" });
  const fs = cf({ kind: "fightingStyle", options: [{ name: "Zz Style", effect: "defense" }] });
  const fight = (facts: ClassFact[], subclassFacts?: ClassFact[], maxLevel?: number) => analyseHowClassFights({ facts, subclassFacts, savingThrows: [], maxLevel });
  it("a caster with plenty of cantrips and slots and no weapon facts fights with spells", () => {
    const r = fight([casting(), slots(6), cantrips(3)]);
    expect(r.mainAttack.style).toBe("spells");
    expect(r.spellcasting).toMatchObject({ role: "main", slots: 6, cantrips: 3, recovery: "longRest" });
    expect(r.mainAttack.reasons.map((x) => x.kind)).toEqual(["cantripsKnown", "spellSlots"]);
  });
  it("a melee class with a few slots is a support caster", () => {
    const r = fight([martial, fs, style("meleeWeapon"), casting(), slots(3, 3)]);
    expect(r.mainAttack.style).toBe("melee weapons");
    expect(r.spellcasting).toMatchObject({ role: "support", slots: 3, cantrips: 0 });
    expect(r.mainAttack.weaponScore).toBe(4);
  });
  it("weapons without an attackStyle fact are just 'weapons'", () => {
    const r = fight([martial, fs, casting(), slots(3, 3)]);
    expect(r.mainAttack.style).toBe("weapons");
    expect(r.spellcasting.role).toBe("support");
  });
  it("a subclass can add casting without taking over the weapon score", () => {
    const r = fight([martial, fs], [casting("intelligence"), slots(2, 3, "longRest", "zz_sub"), cantrips(2, 3, "zz_sub")]);
    expect(r.mainAttack.style).toBe("weapons");
    expect(r.spellcasting).toMatchObject({ role: "support", slots: 2, cantrips: 2 });
  });
  it("weapons win a tie", () => {
    // weapon 2 (one attackStyle); spell 0.5 x 3 + 0.25 x 2 = 2
    expect(fight([style("finesseOrRanged"), casting(), cantrips(3), slots(2)]).mainAttack.style).toBe("ranged or finesse weapons");
  });
  it("names the attack style, keeping the biggest total", () => {
    expect(fight([style("rangedWeapon")]).mainAttack.style).toBe("ranged or finesse weapons");
    expect(fight([style("unarmed")]).mainAttack.style).toBe("unarmed");
    expect(fight([style("meleeWeapon", "a"), style("meleeWeapon", "b", 2), style("unarmed", "c")]).mainAttack.style).toBe("melee weapons");
  });
  it("short-rest slots count double and report their recovery", () => {
    const r = fight([casting(), slots(2, 3, "shortRest"), cantrips(2)]);
    expect(r.spellcasting).toMatchObject({ role: "main", slots: 2, recovery: "shortRest" });
    expect(r.mainAttack.spellScore).toBe(1 + 1);
    expect(fight([casting(), slots(2, 3, "shortRest"), slots(1, 3, "longRest", "zz_sub")]).spellcasting.recovery).toBe("both");
  });
  it("has role none and style weapons when there is nothing", () => {
    const r = fight([]);
    expect(r.spellcasting).toMatchObject({ role: "none", slots: 0, cantrips: 0, recovery: null });
    expect(r.mainAttack.style).toBe("weapons");
  });
  it("ignores facts above maxLevel", () => {
    expect(fight([casting(), slots(6, 5), cantrips(3, 5)]).spellcasting).toMatchObject({ slots: 0, cantrips: 0 });
    expect(fight([casting(), slots(6, 5)], undefined, 5).spellcasting.slots).toBe(6);
  });
  it("explains itself", () => {
    const r = fight([martial, fs, style("meleeWeapon"), casting(), slots(3, 3)]);
    expect(r.mainAttack.reasons.map((x) => x.label)).toContain("Built around melee weapon attacks (Zorp Strike)");
    expect(r.spellcasting.reasons.at(-1)!.label).toContain("Weapons come first");
  });
  it("describes the new facts", () => {
    expect(describeClassFact(slots(1, 2))).toBe("1 spell slot at level 2 (back after a long rest)");
    expect(describeClassFact(slots(2, 3, "shortRest"))).toBe("2 spell slots at level 3 (back after a short rest)");
    expect(describeClassFact(cantrips(1, 1))).toBe("1 cantrip known at level 1");
  });
});

describe("analyseClassAbilities levels and merging", () => {
  const high = cf({ kind: "spellcastingAbility", ability: "charisma", level: 5 });
  it("ignores facts above maxLevel (default 3)", () => {
    expect(get(analyseClassAbilities({ facts: [high], savingThrows: [], spellcastingFormula: 1 }), "charisma").weight).toBe(0);
    expect(get(analyseClassAbilities({ facts: [high], savingThrows: [], maxLevel: 5, spellcastingFormula: 1 }), "charisma").weight).toBe(1);
  });
  it("merges subclass facts and keeps sources on reasons", () => {
    const sub: ClassFact = { kind: "spellcastingAbility", ability: "intelligence", level: 3, source: { featureId: "zz_sub_cast", name: "Spellcasting" } };
    const more: ClassFact = { kind: "cantripsKnown", count: 4, level: 3, source: { featureId: "zz_sub_cast", name: "Spellcasting" } };
    const r = analyseClassAbilities({ facts: [cf({ kind: "armorTraining", armor: "heavy" })], subclassFacts: [sub, more], savingThrows: [], spellcastingFormula: 1 });
    expect(r[0]!.ability).toBe("intelligence");
    expect(r[0]!.reasons[0]!.source).toEqual({ featureId: "zz_sub_cast", name: "Spellcasting" });
  });
  it("sorts by weight, ties by fixed order", () => {
    const r = analyseClassAbilities({ facts: [cf({ kind: "spellcastingAbility", ability: "wisdom" }), cf({ kind: "cantripsKnown", count: 4 }), cf({ kind: "abilityUse", abilities: ["charisma", "strength"], mode: "all", use: "damage" })], savingThrows: [], spellcastingFormula: 1 });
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
  it("lets a subrace replace the parent's increases, fixed and chosen", () => {
    const replaces: SpeciesFact = { kind: "replacesParentAbilityIncreases", source: src() };
    const parent = [inc("constitution", 2), choice];
    const own = [inc("wisdom", 1, "Sub"), { ...choice, count: 1 }, replaces];
    const r = speciesAbilityIncreases(parent, own);
    expect(r.fixed.map((f) => [f.ability, f.amount])).toEqual([["wisdom", 1]]);
    expect(r.choices.map((c) => c.count)).toEqual([1]);
    expect(speciesIncreasesByOwner({ name: "Zorpfolk", facts: parent }, { name: "Zorpkin", facts: own })).toEqual([{ name: "Zorpkin", inc: r }]);
    // Without the fact the two add up, in the same order.
    const both = speciesIncreasesByOwner({ name: "Zorpfolk", facts: parent }, { name: "Zorpkin", facts: own.slice(0, 2) });
    expect(both.map((o) => o.name)).toEqual(["Zorpfolk", "Zorpkin"]);
    expect(both.flatMap((o) => o.inc.choices)).toEqual(speciesAbilityIncreases(parent, own.slice(0, 2)).choices);
  });
  it("describes facts", () => {
    expect(describeSpeciesFact({ kind: "replacesParentAbilityIncreases", source: src() })).toBe("These increases replace the main race's ability score increases.");
    expect(describeSpeciesFact(inc("strength", 2))).toBe("+2 Strength");
    expect(describeSpeciesFact(choice)).toBe("+1 to 2 different abilities of your choice (not Charisma)");
    expect(describeClassFact(cf({ kind: "subclassChoice", level: 3 }))).toBe("Subclass chosen at level 3");
  });
});

describe("race fit", () => {
  const ranking = analyseClassAbilities({ spellcastingFormula: 3, facts: [cf({ kind: "spellcastingAbility", ability: "intelligence" }), { kind: "cantripsKnown", count: 4, level: 1, source: src() }, cf({ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass" })], savingThrows: [] });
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

describe("taglines", () => {
  const tag = { kind: "tagline", text: "A zz description." } as const;
  const base = [cf({ kind: "abilityUse", abilities: ["strength"], mode: "all", use: "attack", level: 1 }), cf({ kind: "attackStyle", style: "meleeWeapon", level: 1 })];
  it("taglineOf returns the first tagline, or null", () => {
    expect(taglineOf([...base, tag, { kind: "tagline", text: "Second." }])).toBe("A zz description.");
    expect(taglineOf(base)).toBeNull();
    expect(taglineOf([])).toBeNull();
    expect(taglineOf(null)).toBeNull();
    expect(taglineOf(undefined)).toBeNull();
    expect(taglineOf([{ kind: "tagline", text: "Race line." }])).toBe("Race line.");
  });
  it("classRuleFacts and speciesRuleFacts drop taglines", () => {
    expect(classRuleFacts([...base, tag])).toEqual(base);
    expect(speciesRuleFacts([tag, { kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: src() }])).toHaveLength(1);
  });
  it("a tagline changes no ranking, reason or fight summary", () => {
    const plain = { facts: base, savingThrows: [] };
    const tagged = { facts: [...base, tag], savingThrows: [], subclassFacts: [tag] };
    expect(analyseClassAbilities(tagged)).toEqual(analyseClassAbilities(plain));
    expect(analyseHowClassFights(tagged)).toEqual(analyseHowClassFights(plain));
    expect(subclassChoiceLevel([tag])).toBeNull();
  });
  it("a tagline does not change race increases", () => {
    const inc = { kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: src() } as const;
    expect(speciesAbilityIncreases([inc, tag])).toEqual(speciesAbilityIncreases([inc]));
  });
});

describe("free-choice increase picks", () => {
  const choice = (count: number, excludes: AbilityKey[] = [], name = "Pick"): IncreaseChoice => ({ count, amount: 1, excludes, source: src(name) });
  it("keeps valid picks in order", () => {
    expect(validateChoicePicks([choice(2)], [["dexterity", "strength"]])).toEqual([["dexterity", "strength"]]);
  });
  it("drops excluded, duplicate and unknown abilities", () => {
    expect(validateChoicePicks([choice(3, ["charisma"])], [["charisma", "dexterity", "dexterity", "luck", "wisdom"]])).toEqual([["dexterity", "wisdom"]]);
  });
  it("drops surplus picks beyond count, counting only valid ones", () => {
    expect(validateChoicePicks([choice(2)], [["strength", "dexterity", "wisdom"]])).toEqual([["strength", "dexterity"]]);
    expect(validateChoicePicks([choice(1, ["strength"])], [["strength", "dexterity", "wisdom"]])).toEqual([["dexterity"]]);
  });
  it("handles several choice groups, missing groups and empty picks", () => {
    const cs = [choice(1, [], "A"), choice(1, ["wisdom"], "B")];
    expect(validateChoicePicks(cs, [["strength"], ["wisdom"]])).toEqual([["strength"], []]);
    expect(validateChoicePicks(cs, [["strength"]])).toEqual([["strength"], []]);
    expect(validateChoicePicks(cs, [])).toEqual([[], []]);
    expect(validateChoicePicks([], [["strength"]])).toEqual([]);
  });
  it("turns valid picks into bonuses with their source", () => {
    const cs = [choice(2, ["charisma"], "A"), choice(1, [], "B")];
    expect(choiceBonuses(cs, [["dexterity", "charisma"], ["dexterity"]])).toEqual([
      { ability: "dexterity", amount: 1, choiceIndex: 0, source: src("A") },
      { ability: "dexterity", amount: 1, choiceIndex: 1, source: src("B") },
    ]);
    expect(choiceBonuses(cs, [])).toEqual([]);
  });
  it("parses and encodes the URL form", () => {
    expect(parseChoicePicks(null)).toEqual([]);
    expect(parseChoicePicks("")).toEqual([]);
    expect(parseChoicePicks("dexterity,constitution;strength")).toEqual([["dexterity", "constitution"], ["strength"]]);
    expect(encodeChoicePicks([["dexterity", "constitution"], ["strength"]])).toBe("dexterity,constitution;strength");
    expect(encodeChoicePicks([[], []])).toBeUndefined();
    expect(encodeChoicePicks([])).toBeUndefined();
    expect(encodeChoicePicks([[], ["strength"]])).toBe(";strength");
  });
});

describe("tool choice wording", () => {
  const src = { featureId: null, name: "Zorp Training" };
  it("describes tool choices with the count written once", () => {
    const two = describeSpeciesFact({ kind: "toolChoice", count: 2, categories: ["artisansTools", "musicalInstrument"], source: src });
    expect(two).toBe("Choose 2 artisan's tools or musical instruments");
    expect(describeSpeciesFact({ kind: "toolChoice", count: 1, categories: ["gamingSet"], source: src })).toBe("Choose 1 gaming set");
  });
  it("describes a choice from a named list", () => {
    const options = [{ name: "Glowsmith's tools", itemId: null }, { name: "Zorp kit", itemId: null }, { name: "Brine set", itemId: null }];
    expect(describeSpeciesFact({ kind: "toolChoiceFromList", count: 1, options, source: src })).toBe("Choose 1 of: Glowsmith's tools, Zorp kit or Brine set");
    expect(describeSpeciesFact({ kind: "toolChoiceFromList", count: 2, options, source: src })).toBe("Choose 2 of: Glowsmith's tools, Zorp kit or Brine set");
  });
});

describe("describing speed, size, darkvision and hit point facts", () => {
  const src = { featureId: null, name: "Zorp Trait" };
  const cSrc = { featureId: "zz_brawler_zorp-hide", name: "Zorp Hide" };
  it("describes species facts", () => {
    expect(describeSpeciesFact({ kind: "speed", feet: 25, source: src })).toBe("Walking speed 25 ft");
    expect(describeSpeciesFact({ kind: "size", size: "small", source: src })).toBe("Small");
    expect(describeSpeciesFact({ kind: "size", size: "medium", source: src })).toBe("Medium");
    expect(describeSpeciesFact({ kind: "darkvision", feet: 60, source: src })).toBe("Darkvision 60 ft");
    expect(describeSpeciesFact({ kind: "hitPointsPerLevel", amount: 1, source: src })).toBe("Hit point maximum +1 per level");
  });
  it("describes class hit points per level", () => {
    expect(describeClassFact({ kind: "hitPointsPerLevel", amount: 1, level: 1, source: cSrc })).toBe("Hit point maximum +1 per level");
    expect(describeClassFact({ kind: "hitPointsPerLevel", amount: 2, level: 3, source: cSrc })).toBe("Hit point maximum +2 per level, from level 3");
  });
});
