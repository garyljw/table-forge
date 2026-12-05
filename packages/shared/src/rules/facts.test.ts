import { describe, expect, it } from "vitest";
import { ClassDetailResponse, SpeciesDetailResponse } from "./api.js";
import { ClassDetail } from "./class.js";
import { ClassFact, SpeciesFact } from "./facts.js";
import { Species } from "./species.js";

const src = { featureId: "zz_mystic_spellcasting", name: "Spellcasting" };
const document = { key: "zz-book", name: "Invented Book", displayName: "Invented Book", publisher: "Nobody", author: null, gameSystem: "5e-2014", licenses: [], attribution: "Invented.", copyrightNotice: null, url: "https://example.com/", publicationDate: null, origin: "private", visibility: "private" };

const classFacts = [
  { kind: "spellcastingAbility", ability: "wisdom", level: 1, source: src },
  { kind: "armorTraining", armor: "heavy", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "weaponTraining", category: "martial", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "weaponTrainingSpecific", weaponId: null, name: "Glaive of Zorp", level: 1, source: { featureId: null, name: "Proficiencies" } },
  { kind: "abilityUse", abilities: ["dexterity", "constitution"], mode: "all", use: "armorClass", level: 1, source: src },
  { kind: "subclassChoice", level: 3, source: src },
];
const classRecord = {
  id: "zz_mystic", documentKey: "zz-book", name: "Mystic", parentClass: null, hitDice: "D8", casterType: "FULL",
  description: "", hitPoints: null, savingThrows: [], primaryAbilities: [], proficiencies: null, startingEquipment: null, features: [], table: [],
};
const speciesRecord = { id: "zz_gnorf", documentKey: "zz-book", name: "Gnorf", parentSpecies: null, description: "", traits: [] };

describe("ClassFact", () => {
  it.each(classFacts)("accepts $kind", (fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(true);
  });
  it.each([
    { ...classFacts[0], ability: "luck" },
    { ...classFacts[0], level: 0 },
    { ...classFacts[0], level: 21 },
    { ...classFacts[1], armor: "plate" },
    { ...classFacts[2], category: "exotic" },
    { ...classFacts[4], abilities: [] },
    { ...classFacts[4], use: "vibes" },
    { ...classFacts[4], mode: "some" },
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

describe("records with facts", () => {
  it("still parses records without facts", () => {
    expect(ClassDetail.parse(classRecord).facts).toBeUndefined();
    expect(Species.parse(speciesRecord).facts).toBeUndefined();
  });
  it("keeps facts through the detail response schemas", () => {
    const speciesFacts = [{ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: src }];
    const c = ClassDetailResponse.parse({ data: { ...classRecord, facts: classFacts }, document, subclasses: [] });
    expect(c.data.facts).toHaveLength(classFacts.length);
    const s = SpeciesDetailResponse.parse({ data: { ...speciesRecord, facts: speciesFacts }, document, subspecies: [] });
    expect(s.data.facts).toEqual(speciesFacts);
  });
});
