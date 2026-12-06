import { describe, expect, it } from "vitest";
import { BuilderOptionsResponse } from "./options.js";
import { ClassFact, RecordFacts, SpeciesFact } from "./facts.js";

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
  { kind: "fightingStyle", level: 1, source: src },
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
  it.each([
    { kind: "abilityScoreIncrease", ability: "strength", amount: 3, source: src },
    { kind: "abilityScoreIncrease", ability: "strength", amount: 0, source: src },
    { kind: "abilityScoreChoice", count: 0, amount: 1, excludes: [], source: src },
    { kind: "abilityScoreChoice", count: 2, amount: 1, source: src },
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

const speciesFacts = [{ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: src }];

describe("RecordFacts", () => {
  it("accepts a classes file and a species file", () => {
    expect(RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: classFacts }).success).toBe(true);
    expect(RecordFacts.safeParse({ table: "species", recordId: "zz_gnorf", documentKey: "zz-book", facts: speciesFacts }).success).toBe(true);
    expect(RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: [] }).success).toBe(true);
  });
  it.each([
    { table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts: speciesFacts },
    { table: "species", recordId: "zz_gnorf", documentKey: "zz-book", facts: classFacts },
    { table: "spells", recordId: "zz_x", documentKey: "zz-book", facts: [] },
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
      classes: [{ summary: classSummary, savingThrows: ["Wisdom"], facts: classFacts }],
      species: [{ summary: speciesSummary, facts: null }],
    });
    expect(ok.success).toBe(true);
  });
  it("rejects a missing facts key and mismatched facts", () => {
    expect(BuilderOptionsResponse.safeParse({ classes: [{ summary: classSummary, savingThrows: [] }], species: [] }).success).toBe(false);
    expect(BuilderOptionsResponse.safeParse({ classes: [], species: [{ summary: speciesSummary, facts: classFacts }] }).success).toBe(false);
  });
});
