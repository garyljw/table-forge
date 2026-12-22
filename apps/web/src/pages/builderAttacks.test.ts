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
  martialArts: null,
  armorWorn: false,
  shieldCarried: false,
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

describe("attacks with a martial arts feature", () => {
  const martial: AttackEnv = {
    ...env(0),
    mods: { strength: 0, dexterity: 3, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 },
    martialArts: { name: "Zorp Fists", die: "1d6", weaponIds: [], simpleMelee: { exceptProperties: [] }, bonusUnarmedStrike: true },
    equipment: { groups: [], items: [{ ref: "weapons", itemId: "zz_club", name: "Zorp club", quantity: 1 }], gold: [], progress: { picked: 0, total: 0 }, complete: true } as never,
    weapons: [{ id: "zz_club", name: "Zorp club", category: "simple", kind: "melee", damageDice: "1d4", damageType: "bludgeoning", properties: [] }],
  };

  it("explains the unarmed strike and a weapon whose die was replaced", () => {
    const [club, unarmed] = attackEntries(martial);
    expect(unarmed!.explain).toBe(
      "Unarmed strike: Dexterity +3 + proficiency +2 = +5 (Zorp Fists: your higher of Strength and Dexterity); damage 1d6 + Dexterity 3 = 1d6+3 bludgeoning (1d6 from Zorp Fists, instead of 1). One extra unarmed strike as a bonus action after you take the Attack action with this or a Zorp Fists weapon.",
    );
    expect(club!.explain).toContain("damage 1d6 + Dexterity 3 = 1d6+3 bludgeoning (1d6 from Zorp Fists, instead of 1d4).");
  });
  it("tags the feature only when it changed something", () => {
    const tag = { text: "Zorp Fists", step: "class" };
    for (const e of attackEntries(martial)) expect(e.tags).toContainEqual(tag);
    for (const e of attackEntries({ ...martial, armorWorn: true })) expect(e.tags).not.toContainEqual(tag);
  });
});
