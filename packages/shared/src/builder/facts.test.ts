import { describe, expect, it } from "vitest";
import { BuilderOptionsResponse } from "./options.js";
import { BackgroundFact, ClassFact, FeatureUse, PackFact, RecordFacts, SkillKey, SpeciesFact } from "./facts.js";

const src = { featureId: "zz_mystic_spellcasting", name: "Spellcasting" };
const classFacts = [
  { kind: "spellcastingAbility", ability: "wisdom", level: 1, source: src },
  { kind: "spellSlots", slots: 5, recovery: "longRest", level: 3, source: src },
  { kind: "cantripsKnown", count: 3, level: 1, source: src },
  { kind: "attackStyle", style: "meleeWeapon", level: 2, source: src },
  { kind: "armorTraining", armor: "heavy", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "weaponTraining", category: "martial", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "weaponTrainingSpecific", weaponId: null, name: "Glaive of Zorp", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "abilityUse", abilities: ["dexterity", "constitution"], mode: "all", use: "armorClass", level: 1, source: src },
  { kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level: 1, source: src },
  { kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed", level: 1, source: src },
  { kind: "armorRestriction", forbiddenArmorIds: ["zz_chain-shirt"], shields: "nonMetalOnly", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "subclassChoice", level: 3, source: src },
];
describe("ClassFact", () => {
  it.each(classFacts)("accepts $kind", (fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(true);
  });
  it.each([
    { ...classFacts[0], ability: "luck" },
    { ...classFacts[1], recovery: "never" },
    { ...classFacts[1], slots: -1 },
    { ...classFacts[1], slots: 1.5 },
    { ...classFacts[1], slots: undefined },
    { ...classFacts[2], count: -1 },
    { ...classFacts[3], style: "magic" },
    { ...classFacts[3], style: undefined },
    { ...classFacts[0], level: 0 },
    { ...classFacts[0], level: 21 },
    { ...classFacts[4], armor: "plate" },
    { ...classFacts[5], category: "exotic" },
    { ...classFacts[7], abilities: [] },
    { ...classFacts[8], options: [] },
    { ...classFacts[8], options: undefined },
    { ...classFacts[8], options: [{ name: "Zz", effect: "magic" }] },
    { ...classFacts[8], options: Array.from({ length: 11 }, (_, i) => ({ name: `Zz ${i}`, effect: "archery" })) },
    { ...classFacts[9], base: 9 },
    { ...classFacts[9], base: 21 },
    { ...classFacts[9], abilities: ["strength", "dexterity", "wisdom"] },
    { ...classFacts[9], shield: "maybe" },
    { ...classFacts[10], forbiddenArmorIds: [] },
    { ...classFacts[10], shields: "metalOnly" },
    { ...classFacts[7], use: "vibes" },
    { ...classFacts[7], mode: "some" },
    { ...classFacts[0], source: { featureId: null, name: "" } },
    { kind: "madeUp", level: 1, source: src },
  ])("rejects %j", (fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(false);
  });
});

describe("SpeciesFact", () => {
  it("accepts a fixed increase and a choice", () => {
    expect(SpeciesFact.safeParse({ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: src }).success).toBe(true);
    expect(SpeciesFact.safeParse({ kind: "abilityScoreChoice", count: 2, amount: 1, excludes: ["charisma"], source: src }).success).toBe(true);
  });
  it("accepts heavyArmorNoSpeedPenalty, at most once per species record", () => {
    const fact = { kind: "heavyArmorNoSpeedPenalty", source: src };
    expect(SpeciesFact.safeParse(fact).success).toBe(true);
    const rf = (facts: unknown[]) => RecordFacts.safeParse({ table: "species", recordId: "zz_folk", documentKey: "zz-doc", facts });
    expect(rf([fact]).success).toBe(true);
    expect(rf([fact, fact]).success).toBe(false);
  });
  it("accepts replacesParentAbilityIncreases, at most once per species record", () => {
    const fact = { kind: "replacesParentAbilityIncreases", source: src };
    expect(SpeciesFact.safeParse(fact).success).toBe(true);
    const rf = (facts: unknown[]) => RecordFacts.safeParse({ table: "species", recordId: "zz_folk", documentKey: "zz-doc", facts });
    expect(rf([fact]).success).toBe(true);
    expect(rf([fact, fact]).success).toBe(false);
  });
  it.each([
    { kind: "abilityScoreIncrease", ability: "strength", amount: 3, source: src },
    { kind: "abilityScoreIncrease", ability: "strength", amount: 0, source: src },
    { kind: "abilityScoreChoice", count: 0, amount: 1, excludes: [], source: src },
    { kind: "abilityScoreChoice", count: 2, amount: 1, source: src },
  ])("rejects %j", (fact) => {
    expect(SpeciesFact.safeParse(fact).success).toBe(false);
  });
});

describe("species training facts", () => {
  it("accepts armour and specific weapon training", () => {
    expect(SpeciesFact.safeParse({ kind: "armorTraining", armor: "medium", source: src }).success).toBe(true);
    expect(SpeciesFact.safeParse({ kind: "weaponTrainingSpecific", weaponId: "zz_zorp-axe", name: "Zorp axe", source: src }).success).toBe(true);
    expect(SpeciesFact.safeParse({ kind: "weaponTrainingSpecific", weaponId: null, name: "Zorp hammer", source: src }).success).toBe(true);
  });
  it.each([
    { kind: "armorTraining", armor: "plate", source: src },
    { kind: "armorTraining", armor: "light" },
    { kind: "weaponTrainingSpecific", name: "Zorp axe", source: src },
    { kind: "weaponTrainingSpecific", weaponId: "", name: "Zorp axe", source: src },
    { kind: "weaponTrainingSpecific", weaponId: null, name: "", source: src },
  ])("rejects %j", (fact) => {
    expect(SpeciesFact.safeParse(fact).success).toBe(false);
  });
});

describe("tagline fact", () => {
  const ok = { kind: "tagline", text: "A sturdy fighter who wins by hitting hard." };
  it("is accepted on class and species facts", () => {
    expect(ClassFact.safeParse(ok).success).toBe(true);
    expect(SpeciesFact.safeParse(ok).success).toBe(true);
  });
  it("trims the text", () => {
    expect(ClassFact.parse({ kind: "tagline", text: "  Hi there  " })).toEqual({ kind: "tagline", text: "Hi there" });
  });
  it.each([
    { kind: "tagline", text: "" },
    { kind: "tagline", text: "   " },
    { kind: "tagline", text: "x".repeat(141) },
    { kind: "tagline" },
  ])("rejects %j", (fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(false);
    expect(SpeciesFact.safeParse(fact).success).toBe(false);
  });
  it("accepts exactly 140 characters", () => {
    expect(ClassFact.safeParse({ kind: "tagline", text: "x".repeat(140) }).success).toBe(true);
  });
});

describe("goodFor fact", () => {
  const ok = { kind: "goodFor", items: ["Sneaking past zz guards", "Finding zz shelter"] };
  it("is accepted on background facts only", () => {
    expect(BackgroundFact.safeParse(ok).success).toBe(true);
    expect(ClassFact.safeParse(ok).success).toBe(false);
    expect(SpeciesFact.safeParse(ok).success).toBe(false);
  });
  it("trims items and accepts 1 to 4 of up to 60 characters", () => {
    expect(BackgroundFact.parse({ kind: "goodFor", items: ["  Hi  "] })).toEqual({ kind: "goodFor", items: ["Hi"] });
    expect(BackgroundFact.safeParse({ kind: "goodFor", items: ["a", "b", "c", "d"] }).success).toBe(true);
    expect(BackgroundFact.safeParse({ kind: "goodFor", items: ["x".repeat(60)] }).success).toBe(true);
  });
  it.each([
    { kind: "goodFor", items: [] },
    { kind: "goodFor", items: ["a", "b", "c", "d", "e"] },
    { kind: "goodFor", items: ["x".repeat(61)] },
    { kind: "goodFor", items: ["  "] },
    { kind: "goodFor" },
  ])("rejects %j", (fact) => {
    expect(BackgroundFact.safeParse(fact).success).toBe(false);
  });
});

const speciesFacts = [{ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: src }];

describe("RecordFacts: armour class and fighting style facts", () => {
  const file = (facts: unknown[]) => RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts }).success;
  it("rejects duplicate option names, two unarmoredArmorClass and two armorRestriction", () => {
    expect(file([{ ...classFacts[8], options: [{ name: "Zz A", effect: "archery" }, { name: "Zz A", effect: "defense" }] }])).toBe(false);
    expect(file([classFacts[9], classFacts[9]])).toBe(false);
    expect(file([classFacts[10], classFacts[10]])).toBe(false);
  });
  it("rejects two fightingStyle facts and duplicate effects", () => {
    expect(file([classFacts[8], classFacts[8]])).toBe(false);
    expect(file([{ ...classFacts[8], options: [{ name: "Zz A", effect: "archery" }, { name: "Zz B", effect: "archery" }] }])).toBe(false);
  });
  it("rejects duplicate abilities and duplicate armour ids", () => {
    expect(file([{ ...classFacts[9], abilities: ["dexterity", "dexterity"] }])).toBe(false);
    expect(file([{ ...classFacts[10], forbiddenArmorIds: ["zz_a", "zz_a"] }])).toBe(false);
  });
  it("accepts one of each", () => {
    expect(file([classFacts[8], classFacts[9], classFacts[10]])).toBe(true);
  });
});

describe("RecordFacts", () => {
  it("accepts a classes file and a species file", () => {
    expect(RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: classFacts }).success).toBe(true);
    expect(RecordFacts.safeParse({ table: "species", recordId: "zz_gnorf", documentKey: "zz-book", facts: speciesFacts }).success).toBe(true);
    expect(RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: [] }).success).toBe(true);
  });
  it.each([
    { table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: speciesFacts },
    { table: "species", recordId: "zz_gnorf", documentKey: "zz-book", facts: classFacts },
    { table: "monsters", recordId: "zz_x", documentKey: "zz-book", facts: [] },
    { table: "classes", recordId: "", documentKey: "zz-book", facts: [] },
    { table: "classes", recordId: "zz_mystic", facts: [] },
    { table: "classes", recordId: "zz_mystic", documentKey: "zz-book" },
  ])("rejects %j", (file) => {
    expect(RecordFacts.safeParse(file).success).toBe(false);
  });
});

describe("BuilderOptionsResponse", () => {
  const classSummary = { id: "zz_mystic", documentKey: "zz-book", name: "Mystic", parentClass: null, hitDice: "D8", casterType: null };
  const speciesSummary = { id: "zz_gnorf", documentKey: "zz-book", name: "Gnorf", parentSpecies: null };
  it("accepts facts or null", () => {
    const ok = BuilderOptionsResponse.safeParse({
      classes: [{ summary: classSummary, savingThrows: ["Wisdom"], primaryAbilities: ["Wisdom"], primaryAbilitiesJoin: null, facts: classFacts }],
      species: [{ summary: speciesSummary, facts: null }],
      backgrounds: [{ summary: { id: "zz_wanderer", documentKey: "zz-book", name: "Wanderer" }, facts: null }],
      packs: [{ summary: { id: "zz_pack", documentKey: "zz-book", name: "Zorp Pack", itemCount: 2 }, facts: null }],
    });
    expect(ok.success).toBe(true);
  });
  it("accepts only and or or as the join, or null", () => {
    const withJoin = (primaryAbilitiesJoin: unknown) => BuilderOptionsResponse.safeParse({ classes: [{ summary: classSummary, savingThrows: [], primaryAbilities: ["A", "B"], primaryAbilitiesJoin, facts: null }], species: [], backgrounds: [], packs: [] }).success;
    expect([withJoin("and"), withJoin("or"), withJoin(null)]).toEqual([true, true, true]);
    expect([withJoin("xor"), withJoin(undefined)]).toEqual([false, false]);
  });
  it("rejects a missing facts key and mismatched facts", () => {
    expect(BuilderOptionsResponse.safeParse({ classes: [{ summary: classSummary, savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null }], species: [], backgrounds: [] }).success).toBe(false);
    expect(BuilderOptionsResponse.safeParse({ classes: [], species: [{ summary: speciesSummary, facts: classFacts }], backgrounds: [] }).success).toBe(false);
  });
});

describe("BackgroundFact", () => {
  const bsrc = { featureId: null, name: "Skill Proficiencies" };
  const good = [
    { kind: "skillProficiency", skill: "sleightOfHand", source: bsrc },
    { kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, source: bsrc },
    { kind: "toolProficiency", name: "Glowsmith's tools", itemId: "zz_glowsmith-tools", source: bsrc },
    { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: bsrc },
    { kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], source: bsrc },
    { kind: "languageChoice", count: 2, source: bsrc },
    { kind: "language", name: "Zorpish", source: bsrc },
    { kind: "tagline", text: "A zz wanderer of the glow roads." },
  ];
  it.each(good)("accepts $kind", (fact) => {
    expect(BackgroundFact.safeParse(fact).success).toBe(true);
  });
  it.each([
    { kind: "skillProficiency", skill: "luck", source: bsrc },
    { kind: "skillProficiency", skill: "sleight_of_hand", source: bsrc },
    { kind: "toolProficiency", name: "", itemId: null, source: bsrc },
    { kind: "toolProficiency", name: "x".repeat(81), itemId: null, source: bsrc },
    { kind: "toolProficiency", name: "Tools", source: bsrc },
    { kind: "toolChoice", count: 0, categories: ["gamingSet"], source: bsrc },
    { kind: "toolChoice", count: 5, categories: ["gamingSet"], source: bsrc },
    { kind: "toolChoice", count: 1.5, categories: ["gamingSet"], source: bsrc },
    { kind: "toolChoice", count: 1, categories: ["weapons"], source: bsrc },
    { kind: "toolChoice", count: 1, categories: [], source: bsrc },
    { kind: "toolChoice", count: 1, category: "gamingSet", source: bsrc },
    { kind: "language", name: "", source: bsrc },
    { kind: "languageChoice", count: 0, source: bsrc },
    { kind: "languageChoice", count: 5, source: bsrc },
    { kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: bsrc },
  ])("rejects %j", (fact) => {
    expect(BackgroundFact.safeParse(fact).success).toBe(false);
  });
  it("has the 18 skills", () => {
    expect(SkillKey.options).toHaveLength(18);
  });
  it("is a RecordFacts table, and the options response carries backgrounds", () => {
    const rf = { table: "backgrounds", recordId: "zz_wanderer", documentKey: "zz-doc", facts: good };
    expect(RecordFacts.safeParse(rf).success).toBe(true);
    expect(RecordFacts.safeParse({ ...rf, facts: [{ kind: "spellSlots" }] }).success).toBe(false);
    const summary = { id: "zz_wanderer", documentKey: "zz-doc", name: "Wanderer" };
    expect(BuilderOptionsResponse.safeParse({ classes: [], species: [], backgrounds: [{ summary, facts: null }, { summary, facts: good }], packs: [] }).success).toBe(true);
    expect(BuilderOptionsResponse.safeParse({ classes: [], species: [] }).success).toBe(false);
  });
});

describe("skill, tool and language facts", () => {
  const cs = { level: 1, source: { featureId: null, name: "Proficiencies" } };
  const ss = { featureId: null, name: "Zorp Training" };
  const classGood = [
    { kind: "savingThrowProficiency", ability: "strength", ...cs },
    { kind: "skillProficiency", skill: "perception", ...cs },
    { kind: "skillChoice", count: 2, from: ["arcana", "history", "nature"], expertise: true, ...cs },
    { kind: "skillChoice", count: 3, from: "any", expertise: false, ...cs },
    { kind: "expertiseChoice", count: 2, includeThievesTools: true, ...cs },
    { kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, ...cs },
    { kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], ...cs },
    { kind: "language", name: "Zorpish", ...cs },
    { kind: "languageChoice", count: 1, ...cs },
  ];
  const speciesGood = [
    { kind: "skillProficiency", skill: "stealth", source: ss },
    { kind: "skillChoice", count: 1, from: ["stealth", "survival"], expertise: false, source: ss },
    { kind: "toolProficiency", name: "Zorp kit", itemId: "zz_zorp-kit", source: ss },
    { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: ss },
    {
      kind: "toolChoiceFromList",
      count: 1,
      options: [
        { name: "Glowsmith's tools", itemId: null },
        { name: "Zorp kit", itemId: null },
        { name: "Brine set", itemId: null },
      ],
      source: ss,
    },
    { kind: "language", name: "Zorpish", source: ss },
    { kind: "languageChoice", count: 1, source: ss },
  ];
  it.each(classGood)("class accepts $kind", (f) => expect(ClassFact.safeParse(f).success).toBe(true));
  it.each(speciesGood)("species accepts $kind", (f) => expect(SpeciesFact.safeParse(f).success).toBe(true));
  it.each([
    { kind: "skillChoice", count: 2, from: [], expertise: false, ...cs },
    { kind: "skillChoice", count: 2, from: ["arcana"], expertise: false, ...cs },
    { kind: "skillChoice", count: 0, from: "any", expertise: false, ...cs },
    { kind: "skillChoice", count: 2, from: ["arcana", "luck"], expertise: false, ...cs },
    { kind: "skillChoice", count: 2, from: "any", ...cs },
    { kind: "toolChoice", count: 1, categories: [], ...cs },
    { kind: "language", name: "", ...cs },
    { kind: "expertiseChoice", count: 5, includeThievesTools: false, ...cs },
    { kind: "languageChoice", count: 0, ...cs },
    { kind: "savingThrowProficiency", ability: "strength", source: cs.source },
    { kind: "skillProficiency", skill: "perception", level: 1 },
  ])("class rejects %j", (f) => expect(ClassFact.safeParse(f).success).toBe(false));
  it.each([
    { kind: "toolChoiceFromList", count: 1, options: [{ name: "Zorp kit", itemId: null }], source: ss },
    { kind: "skillChoice", count: 2, from: [], expertise: false, source: ss },
    { kind: "toolChoice", count: 1, categories: [], source: ss },
    { kind: "language", name: "", source: ss },
    { kind: "savingThrowProficiency", ability: "strength", ...cs },
    { kind: "expertiseChoice", count: 1, includeThievesTools: false, source: ss },
  ])("species rejects %j", (f) => expect(SpeciesFact.safeParse(f).success).toBe(false));
  it("rejects a class-only kind in a species list", () => {
    const rf = { table: "species", recordId: "zz_glow-folk", documentKey: "zz-doc", facts: [{ kind: "savingThrowProficiency", ability: "strength", source: ss }] };
    expect(RecordFacts.safeParse(rf).success).toBe(false);
    expect(RecordFacts.safeParse({ ...rf, facts: speciesGood }).success).toBe(true);
  });
});

describe("speed, size, darkvision and hitPointsPerLevel facts", () => {
  const src = { featureId: null, name: "Zorp Trait" };
  const cSrc = { featureId: "zz_brawler_zorp-hide", name: "Zorp Hide" };
  it.each([
    { kind: "speed", feet: 25, source: src },
    { kind: "speed", feet: 35, source: src },
    { kind: "size", size: "small", source: src },
    { kind: "size", size: "medium", source: src },
    { kind: "darkvision", feet: 60, source: src },
    { kind: "darkvision", feet: 120, source: src },
    { kind: "hitPointsPerLevel", amount: 1, source: src },
  ])("species accepts %j", (f) => expect(SpeciesFact.safeParse(f).success).toBe(true));
  it("class accepts hitPointsPerLevel", () => {
    expect(ClassFact.safeParse({ kind: "hitPointsPerLevel", amount: 1, level: 1, source: cSrc }).success).toBe(true);
  });
  it.each([
    { kind: "speed", feet: 32, source: src },
    { kind: "speed", feet: 0, source: src },
    { kind: "speed", feet: 125, source: src },
    { kind: "speed", feet: 30 },
    { kind: "size", size: "large", source: src },
    { kind: "size", size: "medium" },
    { kind: "darkvision", feet: 62, source: src },
    { kind: "darkvision", feet: 305, source: src },
    { kind: "darkvision", feet: 60 },
    { kind: "hitPointsPerLevel", amount: 0, source: src },
    { kind: "hitPointsPerLevel", amount: 6, source: src },
    { kind: "hitPointsPerLevel", amount: 1 },
  ])("species rejects %j", (f) => expect(SpeciesFact.safeParse(f).success).toBe(false));
  it.each([
    { kind: "hitPointsPerLevel", amount: 0, level: 1, source: cSrc },
    { kind: "hitPointsPerLevel", amount: 1, source: cSrc },
    { kind: "hitPointsPerLevel", amount: 1, level: 1 },
    { kind: "speed", feet: 30, level: 1, source: cSrc },
  ])("class rejects %j", (f) => expect(ClassFact.safeParse(f).success).toBe(false));
});

describe("RecordFacts: one speed, size and darkvision per species record", () => {
  const src = { featureId: null, name: "Zorp Trait" };
  const rec = (facts: unknown[]) => ({ table: "species", recordId: "zz_gnorf", documentKey: "zz-book", facts });
  const speed = { kind: "speed", feet: 30, source: src };
  const size = { kind: "size", size: "small", source: src };
  const dv = { kind: "darkvision", feet: 60, source: src };
  it("accepts one of each", () => expect(RecordFacts.safeParse(rec([speed, size, dv])).success).toBe(true));
  it("rejects a duplicate speed", () => expect(RecordFacts.safeParse(rec([speed, { ...speed, feet: 25 }])).success).toBe(false));
  it("rejects a duplicate size", () => expect(RecordFacts.safeParse(rec([size, size])).success).toBe(false));
  it("rejects a duplicate darkvision", () => expect(RecordFacts.safeParse(rec([dv, { ...dv, feet: 120 }])).success).toBe(false));
});

describe("starting equipment facts", () => {
  const eq = { featureId: null, name: "Equipment" };
  const item = (over: object = {}) => ({ kind: "item", ref: "weapons", itemId: "zz_zorp-axe", name: "Zorp axe", quantity: 2, ...over });
  const any = (over: object = {}) => ({ kind: "anyOf", of: "simpleWeapon", quantity: 1, ...over });
  const classEq = (options: unknown[]) => ({ kind: "startingEquipment", options, level: 1, source: eq });
  const bgEq = (options: unknown[]) => ({ kind: "startingEquipment", options, source: eq });

  it.each([
    classEq([{ entries: [item()] }, { entries: [any()] }]),
    classEq([{ entries: [item({ ref: "item_sets", itemId: "zz_zorp-pack", name: "Zorp pack", quantity: 1 }), item({ itemId: null, ref: "items", name: "Glow pebble" })] }]),
    classEq([{ entries: [item()] }, { entries: [item({ name: "Zorp mace" })], ifProficient: true }]),
    classEq([{ entries: [any({ of: "martialMeleeWeapon", quantity: 2 })] }]),
    { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: eq },
  ])("class accepts %j", (f) => expect(ClassFact.safeParse(f).success).toBe(true));

  it.each([
    classEq([]),
    classEq([{ entries: [] }]),
    classEq([{ entries: [item({ quantity: 0 })] }]),
    classEq([{ entries: [item({ quantity: -1 })] }]),
    classEq([{ entries: [item({ quantity: 1.5 })] }]),
    classEq([{ entries: [item({ ref: "spells" })] }]),
    classEq([{ entries: [item({ itemId: "" })] }]),
    classEq([{ entries: [item({ name: "" })] }]),
    classEq([{ entries: [any({ of: "anything" })] }]),
    classEq([{ entries: [{ kind: "mystery", quantity: 1 }] }]),
    classEq([{ entries: [{ kind: "followsToolChoice", pick: 0 }] }]),
    classEq([{ entries: [item()], ifProficient: false }]),
    { ...classEq([{ entries: [item()] }]), level: undefined },
    { kind: "startingWealth", dice: 0, sides: 4, multiplier: 10, level: 1, source: eq },
    { kind: "startingWealth", dice: 4, sides: 1, multiplier: 10, level: 1, source: eq },
    { kind: "startingWealth", dice: 4, sides: 4, multiplier: 0, level: 1, source: eq },
    { kind: "startingWealth", dice: 4, sides: 4, multiplier: -10, level: 1, source: eq },
  ])("class rejects %j", (f) => expect(ClassFact.safeParse(f).success).toBe(false));

  it.each([
    bgEq([{ entries: [item({ ref: "items", itemId: "zz_shovel", name: "Shovel", quantity: 1 }), { kind: "followsToolChoice", pick: 0 }, any({ of: "musicalInstrument" })] }]),
    bgEq([{ entries: [item({ itemId: null })] }, { entries: [item({ itemId: null, name: "Zorp token" })] }]),
    { kind: "pouchGold", gp: 15, source: eq },
    { kind: "pouchGold", gp: 0, source: eq },
  ])("background accepts %j", (f) => expect(BackgroundFact.safeParse(f).success).toBe(true));

  it.each([
    bgEq([]),
    bgEq([{ entries: [{ kind: "followsToolChoice", pick: -1 }] }]),
    bgEq([{ entries: [{ kind: "followsToolChoice" }] }]),
    bgEq([{ entries: [item({ quantity: 0 })] }]),
    { kind: "pouchGold", gp: -1, source: eq },
    { kind: "pouchGold", gp: 1.5, source: eq },
    { kind: "pouchGold", gp: 15 },
    { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: eq },
  ])("background rejects %j", (f) => expect(BackgroundFact.safeParse(f).success).toBe(false));

  it("pack facts accept specific items and reject the rest", () => {
    const ok = { kind: "packContents", entries: [item({ ref: "items", quantity: 10 })], source: { featureId: null, name: "Contents" } };
    expect(PackFact.safeParse(ok).success).toBe(true);
    expect(PackFact.safeParse({ ...ok, entries: [] }).success).toBe(false);
    expect(PackFact.safeParse({ ...ok, entries: [any()] }).success).toBe(false);
    expect(PackFact.safeParse({ ...ok, entries: [item({ quantity: 0 })] }).success).toBe(false);
    expect(PackFact.safeParse({ ...ok, kind: "tagline" }).success).toBe(false);
    expect(PackFact.safeParse({ ...ok, source: undefined }).success).toBe(false);
  });

  it("a pack price is optional, positive and to the copper", () => {
    const ok = { kind: "packContents", entries: [item({ ref: "items" })], source: { featureId: null, name: "Contents" } };
    for (const costGp of [7, 0.05, 100000]) expect(PackFact.safeParse({ ...ok, costGp }).success).toBe(true);
    for (const costGp of [0, -1, 0.001, 100001, "7", null]) expect(PackFact.safeParse({ ...ok, costGp }).success).toBe(false);
    expect(PackFact.parse(ok)).not.toHaveProperty("costGp");
  });

  it("a roll on a table is a background entry only", () => {
    const roll = { kind: "rollOnTable", tableId: "zz_oddments", name: "Oddment", quantity: 1 };
    expect(BackgroundFact.safeParse(bgEq([{ entries: [roll] }])).success).toBe(true);
    expect(ClassFact.safeParse(classEq([{ entries: [roll] }])).success).toBe(false);
    for (const bad of [{ tableId: "Bad Id" }, { name: "" }, { quantity: 0 }]) expect(BackgroundFact.safeParse(bgEq([{ entries: [{ ...roll, ...bad }] }])).success).toBe(false);
  });

  describe("RecordFacts", () => {
    const wealth = { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: eq };
    const rec = (table: string, facts: unknown[]) => ({ table, recordId: "zz_thing", documentKey: "zz-book", facts });
    const pack = { kind: "packContents", entries: [item({ ref: "items" })], source: { featureId: null, name: "Contents" } };
    const toolChoice = { kind: "toolChoice", count: 1, categories: ["musicalInstrument"], source: eq };
    const follows = (pick: number) => bgEq([{ entries: [{ kind: "followsToolChoice", pick }] }]);
    it("accepts one starting wealth per class and rejects two", () => {
      expect(RecordFacts.safeParse(rec("classes", [wealth, classEq([{ entries: [item()] }]), classEq([{ entries: [any()] }])])).success).toBe(true);
      expect(RecordFacts.safeParse(rec("classes", [wealth, { ...wealth, dice: 5 }])).success).toBe(false);
    });
    it("accepts one packContents per item set and rejects two", () => {
      expect(RecordFacts.safeParse(rec("item_sets", [pack])).success).toBe(true);
      expect(RecordFacts.safeParse(rec("item_sets", [pack, pack])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("item_sets", [])).success).toBe(true);
    });
    it("keeps each table's kinds apart", () => {
      expect(RecordFacts.safeParse(rec("item_sets", [wealth])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("classes", [pack])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("backgrounds", [pack])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("species", [pack])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("zz_table", [])).success).toBe(false);
    });
    it("accepts one pouchGold per background and rejects two", () => {
      const gold = { kind: "pouchGold", gp: 10, source: eq };
      expect(RecordFacts.safeParse(rec("backgrounds", [gold])).success).toBe(true);
      expect(RecordFacts.safeParse(rec("backgrounds", [gold, { ...gold, gp: 5 }])).success).toBe(false);
    });
    it("needs a tool pick for an entry that follows the tool choice", () => {
      expect(RecordFacts.safeParse(rec("backgrounds", [toolChoice, follows(0)])).success).toBe(true);
      expect(RecordFacts.safeParse(rec("backgrounds", [toolChoice, follows(1)])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("backgrounds", [follows(0)])).success).toBe(false);
      expect(RecordFacts.safeParse(rec("backgrounds", [{ ...toolChoice, count: 2 }, follows(1)])).success).toBe(true);
    });
  });
});

describe("martialArts fact", () => {
  const fact = {
    kind: "martialArts",
    dice: [{ level: 1, dice: "1d4" }, { level: 6, dice: "1d6" }],
    weaponIds: ["zz_blade"],
    simpleMelee: { exceptProperties: ["two-handed", "heavy"] },
    bonusUnarmedStrike: true,
    level: 1,
    source: src,
  };
  const file = (facts: unknown[]) => RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts }).success;
  it("accepts a valid fact, with or without named weapons and simple melee", () => {
    expect(file([fact])).toBe(true);
    expect(file([{ ...fact, weaponIds: [], simpleMelee: null }])).toBe(true);
  });
  it.each([
    { dice: [] },
    { dice: [{ level: 1, dice: "1d4" }, { level: 1, dice: "1d6" }] },
    { dice: [{ level: 6, dice: "1d6" }, { level: 1, dice: "1d4" }] },
    { dice: [{ level: 2, dice: "1d4" }] },
    { dice: [{ level: 1, dice: "d4" }] },
    { dice: [{ level: 1, dice: "4" }] },
    { weaponIds: ["zz_blade", "zz_blade"] },
    { simpleMelee: { exceptProperties: ["heavy", "heavy"] } },
    { simpleMelee: { exceptProperties: ["finesse"] } },
    { bonusUnarmedStrike: undefined },
  ])("rejects %j", (bad) => {
    expect(file([{ ...fact, ...bad }])).toBe(false);
  });
  it("rejects two per record", () => {
    expect(file([fact, fact])).toBe(false);
  });
});

describe("feature fact", () => {
  const trait = { featureId: null, name: "Zorp Compass" };
  const classFeature = { kind: "feature", use: "turn", summary: "Push yourself to do one more thing.", level: 1, source: src };
  const otherFeature = { kind: "feature", use: "always", summary: "You can tell which way is north.", source: trait };
  const file = (table: string, facts: unknown[]) => RecordFacts.safeParse({ table, recordId: "zz_thing", documentKey: "zz-book", facts }).success;

  it("has three uses", () => {
    expect(FeatureUse.options).toEqual(["turn", "trigger", "always"]);
  });
  it("is accepted on classes (with a level), species and backgrounds", () => {
    expect(ClassFact.safeParse(classFeature).success).toBe(true);
    expect(SpeciesFact.safeParse(otherFeature).success).toBe(true);
    expect(BackgroundFact.safeParse(otherFeature).success).toBe(true);
    expect(ClassFact.safeParse({ ...classFeature, level: undefined }).success).toBe(false);
    expect(PackFact.safeParse(otherFeature).success).toBe(false);
  });
  it("trims the summary and limits it to 1 to 140 characters", () => {
    expect(SpeciesFact.parse({ ...otherFeature, summary: "  Zorp.  " })).toMatchObject({ summary: "Zorp." });
    expect(SpeciesFact.safeParse({ ...otherFeature, summary: "z".repeat(140) }).success).toBe(true);
    for (const summary of ["", "   ", "z".repeat(141), undefined]) expect(SpeciesFact.safeParse({ ...otherFeature, summary }).success).toBe(false);
    expect(SpeciesFact.safeParse({ ...otherFeature, use: "bonus" }).success).toBe(false);
  });
  it("allows one per source per record", () => {
    expect(file("classes", [classFeature, { ...classFeature, source: { featureId: "zz_other", name: "Spellcasting" } }])).toBe(true);
    expect(file("classes", [classFeature, { ...classFeature, use: "always" }])).toBe(false);
    expect(file("species", [otherFeature, { ...otherFeature, source: { featureId: null, name: "Zorp Nose" } }])).toBe(true);
    expect(file("species", [otherFeature, otherFeature])).toBe(false);
    expect(file("backgrounds", [otherFeature, otherFeature])).toBe(false);
  });
});
