import { describe, expect, it } from "vitest";
import { attackEntries, UNARMED_KEY, type AttackEnv } from "./builderAttacks.js";

const env = (strength: number): AttackEnv => ({
  mods: { strength, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 },
  proficiencyBonus: 2,
  equipment: { groups: [], items: [], gold: [], progress: { picked: 0, total: 0 }, complete: true } as never,
  weapons: [],
  weaponsFailed: false,
  training: { categories: [], specific: [] },
  fightingStyle: null,
});

describe("attack damage breakdown", () => {
  it("shows the floor at 0 so the sum adds up", () => {
    const e = attackEntries(env(-2)).find((x) => x.key === UNARMED_KEY)!;
    expect(e.explain).toContain("damage 1 − Strength 2 = −1, at least 0 → 0 bludgeoning");
  });
  it("is plain when not floored", () => {
    const e = attackEntries(env(3)).find((x) => x.key === UNARMED_KEY)!;
    expect(e.explain).toContain("damage 1 + Strength 3 = 4 bludgeoning");
  });
});
