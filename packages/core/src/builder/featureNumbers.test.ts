import { describe, expect, it } from "vitest";
import type { FeatureNumber } from "@table-forge/shared";
import { featureNumbers, type FeatureNumberInput } from "./featureNumbers.js";

const mods = { strength: 3, dexterity: 2, constitution: 1, intelligence: 0, wisdom: -1, charisma: -2 };
const input = (more: Partial<FeatureNumberInput> = {}): FeatureNumberInput => ({ level: 1, proficiencyBonus: 2, mods, ancestor: null, ...more });
const one = (n: FeatureNumber, more: Partial<FeatureNumberInput> = {}) => featureNumbers([n], input(more))[0]!;
const dice = [
  { level: 1, dice: "1d6" },
  { level: 5, dice: "2d6" },
];
const ember = { name: "Zz Ember", damageType: "fire" as const, breath: { shape: "cone" as const, lengthFeet: 15, save: "constitution" as const } };

describe("featureNumbers: amounts", () => {
  it("adds the dice step, flat step, ability and level", () => {
    const n: FeatureNumber = { shows: "healing", amount: { dice, flat: [{ level: 1, amount: 2 }, { level: 3, amount: 4 }], ability: "strength", levels: { times: 1 } } };
    expect(one(n)).toMatchObject({ dice: "1d6", total: 6, text: "1d6 + 6", atLeast: null });
    expect(one(n, { level: 4 })).toMatchObject({ dice: "1d6", total: 11, text: "1d6 + 11" });
    expect(one(n, { level: 5 })).toMatchObject({ dice: "2d6", total: 12, text: "2d6 + 12" });
    expect(one(n).shows === "healing" && one(n)).toMatchObject({
      parts: [
        { kind: "dice", dice: "1d6" },
        { kind: "flat", value: 2 },
        { kind: "ability", ability: "strength", value: 3 },
        { kind: "level", value: 1, level: 1, times: 1, half: false },
      ],
    });
  });

  it("writes a penalty with a minus sign, and no + 0", () => {
    expect(one({ shows: "healing", amount: { dice, ability: "wisdom" } })).toMatchObject({ text: "1d6 − 1", total: -1 });
    expect(one({ shows: "healing", amount: { dice, ability: "intelligence" } })).toMatchObject({ text: "1d6", total: 0 });
    expect(one({ shows: "die", amount: { dice } }, { level: 5 })).toMatchObject({ text: "2d6" });
  });

  it("raises to the minimum, and says so only when it did", () => {
    const uses = (ability: "strength" | "charisma"): FeatureNumber => ({ shows: "uses", per: "longRest", amount: { ability, min: 1 } });
    expect(one(uses("charisma"))).toMatchObject({ per: "longRest", total: 1, text: "1", atLeast: 1 });
    expect(one(uses("strength"))).toMatchObject({ total: 3, atLeast: null });
  });

  it("never counts below 0 without a minimum", () => {
    expect(one({ shows: "uses", per: "rest", amount: { flat: [{ level: 1, amount: 1 }], ability: "charisma" } })).toMatchObject({ total: 0, text: "0", atLeast: 0 });
  });

  it("takes times the level, or half of it rounded up", () => {
    const pool: FeatureNumber = { shows: "healingPool", amount: { levels: { times: 5 } } };
    expect(one(pool, { level: 3 })).toMatchObject({ total: 15 });
    const half: FeatureNumber = { shows: "spellSlotLevels", amount: { levels: { half: true } } };
    expect([1, 2, 3, 4, 5].map((level) => (one(half, { level }) as { total: number }).total)).toEqual([1, 1, 2, 2, 3]);
  });

  it("needs ability scores only for numbers that use one", () => {
    expect(one({ shows: "temporaryHitPoints", amount: { ability: "charisma", levels: { times: 1 }, min: 1 } }, { mods: null })).toMatchObject({ total: null, text: null, atLeast: null });
    expect(one({ shows: "healingPool", amount: { levels: { times: 5 } } }, { mods: null })).toMatchObject({ total: 5, text: "5" });
  });
});

describe("featureNumbers: save DCs, checks and the ancestor", () => {
  it("works out a save DC as 8 + proficiency + the modifier", () => {
    expect(one({ shows: "saveDC", save: "wisdom", ability: "strength" }, { proficiencyBonus: 3 })).toEqual({
      shows: "saveDC",
      save: "wisdom",
      total: 14,
      parts: [
        { kind: "base", value: 8 },
        { kind: "proficiency", value: 3, times: 1 },
        { kind: "ability", ability: "strength", value: 3 },
      ],
    });
    expect(one({ shows: "saveDC", save: "wisdom", ability: "charisma" }, { mods: null })).toMatchObject({ total: null });
  });

  it("doubles the proficiency bonus for a check", () => {
    expect(one({ shows: "check", skill: "history" })).toMatchObject({ skill: "history", total: 4 });
    expect(one({ shows: "check", skill: "athletics" })).toMatchObject({ total: 7 });
    expect(one({ shows: "check", skill: "history" }, { mods: null })).toMatchObject({ total: null });
  });

  const breath: FeatureNumber[] = [
    { shows: "damage", amount: { dice }, types: "dragonAncestor" },
    { shows: "saveDC", save: "dragonAncestor", ability: "constitution" },
    { shows: "area" },
    { shows: "resistance" },
  ];

  it("leaves out what only the ancestor gives until one is picked", () => {
    expect(featureNumbers(breath, input())).toMatchObject([
      { shows: "damage", types: [], text: "1d6" },
      { shows: "saveDC", save: null, total: 11 },
    ]);
  });

  it("reads type, save and area from the ancestor", () => {
    expect(featureNumbers(breath, input({ ancestor: ember }))).toMatchObject([
      { types: ["fire"] },
      { save: "constitution" },
      { shows: "area", breath: ember.breath },
      { shows: "resistance", damageType: "fire" },
    ]);
  });

  it("keeps recorded damage types whatever is picked", () => {
    expect(one({ shows: "damage", amount: { dice }, types: ["lightning", "thunder"] }, { ancestor: ember })).toMatchObject({ types: ["lightning", "thunder"] });
  });
});
