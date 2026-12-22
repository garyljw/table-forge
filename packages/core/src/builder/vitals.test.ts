import { describe, expect, it } from "vitest";
import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { hitDieSides, hitPointBonuses, hitPoints, heavyArmorNoSpeedPenalty, passivePerception, skillTotals, speciesTraits, type Modifiers, initiative } from "./index.js";

const s = (name: string) => ({ featureId: null, name });
const set = <F>(name: string, facts: F[] | null) => ({ name, facts });

describe("hitDieSides", () => {
  it("reads the forms a record uses", () => {
    expect(hitDieSides("1d10")).toBe(10);
    expect(hitDieSides("d8")).toBe(8);
    expect(hitDieSides(" D12 ")).toBe(12);
    expect(hitDieSides("1D6")).toBe(6);
  });
  it("gives null for anything else", () => {
    for (const bad of [null, undefined, "", "d7", "2d8", "d", "10", "d10 hit", "d20", "1d"]) expect(hitDieSides(bad)).toBeNull();
  });
});

describe("speciesTraits", () => {
  const folk: SpeciesFact[] = [
    { kind: "speed", feet: 30, source: s("Speed") },
    { kind: "size", size: "medium", source: s("Size") },
    { kind: "darkvision", feet: 60, source: s("Darkvision") },
  ];
  it("reads the race's traits", () => {
    const t = speciesTraits(set("Zzfolk", folk), null);
    expect(t.speed).toEqual({ value: 30, from: "race", sourceName: "Zzfolk", replaced: null });
    expect(t.size).toMatchObject({ value: "medium", from: "race" });
    expect(t.darkvision).toMatchObject({ value: 60, from: "race" });
  });
  it("lets a subrace's speed replace the race's (a woodland-style subrace)", () => {
    const t = speciesTraits(set("Zzfolk", folk), set("Grove Zzfolk", [{ kind: "speed", feet: 35, source: s("Fleet") }]));
    expect(t.speed).toEqual({ value: 35, from: "subrace", sourceName: "Grove Zzfolk", replaced: { value: 30, sourceName: "Zzfolk" } });
    expect(t.size).toMatchObject({ from: "race" });
  });
  it("lets a subrace's darkvision replace the race's (a deep-dweller-style subrace)", () => {
    const t = speciesTraits(set("Zzfolk", folk), set("Deep Zzfolk", [{ kind: "darkvision", feet: 120, source: s("Superior") }]));
    expect(t.darkvision).toMatchObject({ value: 120, from: "subrace", replaced: { value: 60 } });
  });
  it("gives a subrace trait even when the race records none", () => {
    expect(speciesTraits(set("Zzfolk", null), set("Kin", [{ kind: "speed", feet: 25, source: s("Speed") }])).speed).toMatchObject({ value: 25, from: "subrace", replaced: null });
  });
  it("gives null for missing records or missing facts", () => {
    expect(speciesTraits(null, null)).toEqual({ speed: null, size: null, darkvision: null });
    expect(speciesTraits(undefined, set("Kin", null))).toEqual({ speed: null, size: null, darkvision: null });
    expect(speciesTraits(set("Zzfolk", []), null).speed).toBeNull();
  });
});

describe("hitPointBonuses", () => {
  const stout: SpeciesFact = { kind: "hitPointsPerLevel", amount: 1, source: s("Stout") };
  const hide: ClassFact = { kind: "hitPointsPerLevel", amount: 1, level: 1, source: s("Zorp Hide") };
  const late: ClassFact = { kind: "hitPointsPerLevel", amount: 2, level: 3, source: s("Late Hide") };
  it("adds a species trait for every character level", () => {
    expect(hitPointBonuses({ subrace: set("Hill Zzfolk", [stout]) }, 1)).toEqual([{ total: 1, perLevel: 1, from: "subrace", owner: "Hill Zzfolk", feature: "Stout" }]);
    expect(hitPointBonuses({ race: set("Zzfolk", [stout]) }, 4)[0]).toMatchObject({ total: 4, from: "race" });
  });
  it("adds a level 1 subclass feature (a draconic-style bonus)", () => {
    expect(hitPointBonuses({ subclass: set("Scale line", [hide]) }, 1)).toEqual([{ total: 1, perLevel: 1, from: "subclass", owner: "Scale line", feature: "Zorp Hide" }]);
  });
  it("does not apply a level 3 class fact at level 1 or 2, and counts from its own level", () => {
    expect(hitPointBonuses({ cls: set("Brawler", [late]) }, 1)).toEqual([]);
    expect(hitPointBonuses({ cls: set("Brawler", [late]) }, 2)).toEqual([]);
    expect(hitPointBonuses({ cls: set("Brawler", [late]) }, 3)[0]).toMatchObject({ total: 2 });
    expect(hitPointBonuses({ cls: set("Brawler", [late]) }, 5)[0]).toMatchObject({ total: 6 });
  });
  it("is empty with nothing recorded", () => {
    expect(hitPointBonuses({}, 1)).toEqual([]);
    expect(hitPointBonuses({ race: set("Zzfolk", null), cls: set("Brawler", []) }, 1)).toEqual([]);
  });
});

describe("hitPoints", () => {
  it("is the full die plus Constitution at level 1", () => {
    expect(hitPoints({ sides: 10, level: 1, conMod: 2 })).toEqual({ total: 12, die: 10, constitution: 2, bonuses: [], hitDice: "1d10" });
  });
  it("adds the bonuses at level 1", () => {
    const bonuses = [{ total: 1, perLevel: 1, from: "subrace" as const, owner: "Hill Zzfolk", feature: "Stout" }];
    expect(hitPoints({ sides: 8, level: 1, conMod: 2, bonuses }).total).toBe(11);
  });
  it("uses the fixed average for each level after the first", () => {
    // d8: 8 + 2 at level 1, then (4 + 1 + 2) per extra level.
    const r = hitPoints({ sides: 8, level: 3, conMod: 2 });
    expect(r).toMatchObject({ total: 10 + 7 + 7, die: 8 + 5 + 5, constitution: 6, hitDice: "3d8" });
  });
  it("never gives less than 1 hit point for a level, however low Constitution is", () => {
    expect(hitPoints({ sides: 6, level: 1, conMod: -5 })).toMatchObject({ total: 1, die: 6, constitution: -5 });
    // Level 2: 1 + max(1, 4 - 5) = 2.
    expect(hitPoints({ sides: 6, level: 2, conMod: -5 })).toMatchObject({ total: 2, die: 10, constitution: -8 });
  });
  it("includes bonus totals", () => {
    const bonuses = [{ total: 3, perLevel: 1, from: "race" as const, owner: "Zzfolk", feature: "Stout" }];
    expect(hitPoints({ sides: 12, level: 3, conMod: 0, bonuses }).total).toBe(12 + 7 + 7 + 3);
  });
});

describe("passivePerception", () => {
  const mods: Modifiers = { strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 1, charisma: 0 };
  it("is 10 plus the Perception total, proficiency included", () => {
    const skills = skillTotals(mods, { background: { name: "Wayfarer", facts: [{ kind: "skillProficiency", skill: "perception", source: s("Skills") }] } }, 1);
    expect(passivePerception(skills)).toBe(13);
    expect(passivePerception(skillTotals(mods, {}, 1))).toBe(11);
  });
  it("is null before the skills are worked out", () => {
    expect(passivePerception(null)).toBeNull();
    expect(passivePerception([])).toBeNull();
  });
});

describe("heavyArmorNoSpeedPenalty", () => {
  const fact: SpeciesFact = { kind: "heavyArmorNoSpeedPenalty", source: s("Zorp Stride") };
  it("is found on the race, and a subrace inherits it", () => {
    expect(heavyArmorNoSpeedPenalty(set("Zzfolk", [fact]), null)).toEqual({ sourceName: "Zzfolk" });
    expect(heavyArmorNoSpeedPenalty(set("Zzfolk", [fact]), set("Kin", []))).toEqual({ sourceName: "Zzfolk" });
    expect(heavyArmorNoSpeedPenalty(null, set("Kin", [fact]))).toEqual({ sourceName: "Kin" });
  });
  it("is null without the fact, or without records", () => {
    expect(heavyArmorNoSpeedPenalty(set("Zzfolk", [{ kind: "speed", feet: 30, source: s("Speed") }]), null)).toBeNull();
    expect(heavyArmorNoSpeedPenalty(set("Zzfolk", null), undefined)).toBeNull();
    expect(heavyArmorNoSpeedPenalty(null, null)).toBeNull();
  });
});

describe("initiative", () => {
  it("is the Dexterity modifier, and nothing while the scores are not set", () => {
    expect(initiative({ strength: 3, dexterity: -1, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 })).toBe(-1);
    expect(initiative(null)).toBeNull();
  });
});
