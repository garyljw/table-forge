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
    equipment: { groups: [], items: [{ ref: "weapons", itemId: "zz_club", name: "Zorp club", quantity: 1, origin: { role: "class", owner: "Zorp-brawler", feature: "Equipment" } }], gold: [], progress: { picked: 0, total: 0 }, complete: true } as never,
    weapons: [{ id: "zz_club", name: "Zorp club", category: "simple", kind: "melee", damageDice: "1d4", damageType: "bludgeoning", properties: [] }],
  };

  it("explains the unarmed strike and a weapon whose die was replaced", () => {
    const [unarmed, club] = attackEntries(martial);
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

describe("sheet keys", () => {
  it("gives the off-hand line a key of its own for each weapon, in main, off, unarmed, carried order", () => {
    const rec = (id: string) => ({ id, name: id, category: "simple" as const, kind: "melee" as const, damageDice: "1d4", damageType: "slashing", properties: ["light"] });
    const item = (id: string) => ({ ref: "weapons", itemId: id, name: id, quantity: 1, origin: { role: "class", owner: "Zorp", feature: "Equipment" } });
    const keys = (off: string) =>
      attackEntries({ ...env(0), equipment: { items: ["zz_a", "zz_b", "zz_c"].map(item) } as never, weapons: ["zz_a", "zz_b", "zz_c"].map(rec), held: { main: "zz_a", off } }).map((e) => e.key);
    expect(keys("zz_b")).toEqual(["attack.weapon.zz_a", "attack.offhand.zz_b", UNARMED_KEY, "attack.weapon.zz_c"]);
    expect(keys("zz_c")).toEqual(["attack.weapon.zz_a", "attack.offhand.zz_c", UNARMED_KEY, "attack.weapon.zz_b"]);
  });
});

describe("which step each attack came from", () => {
  const rec = { id: "zz_zorp-blade", name: "Zorp blade", category: "martial" as const, kind: "melee" as const, damageDice: "1d8", damageType: "slashing", properties: [] };
  const held = (role: string) => ({ ref: "weapons", itemId: rec.id, name: rec.name, quantity: 1, origin: { role, owner: "Zorp", feature: "Equipment" } });
  const lines = (role: string, training: AttackEnv["training"]) => attackEntries({ ...env(2), equipment: { items: [held(role)] } as never, weapons: [rec], training });
  const bladeOf = (all: ReturnType<typeof lines>) => all.find((e) => e.label === rec.name)!;
  const race = { role: "race" as const, owner: "Zorpfolk", feature: "Zorp Training" };
  const byRace: AttackEnv["training"] = { categories: [], specific: [{ weaponId: rec.id, name: rec.name, sources: [race], coveredBy: null }] };

  it("takes the step from the training record and from where the weapon was got", () => {
    const blade = bladeOf(lines("background", byRace));
    expect(blade!.tags).toContainEqual({ text: "Zorp blade", step: "background" });
    expect(blade!.tags).toContainEqual({ text: "Zorpfolk", step: "race" });
    expect(blade!.tags.some((t) => t.step === "equipment" || t.step === "class")).toBe(false);
    expect(blade!.parts!.find((p) => p.label === "trained with it")!.step).toBe("race");
  });
  it("uses the class for a whole category the class trains, and Equipment for a bought weapon", () => {
    const training: AttackEnv["training"] = { categories: [{ category: "martial", sources: [{ role: "class", owner: "Zorp-ranger", feature: "Proficiencies" }] }], specific: [] };
    const blade = bladeOf(lines("gold", training));
    expect(blade!.parts!.find((p) => p.label === "trained with it")!.step).toBe("class");
    expect(blade!.tags).toContainEqual({ text: "Zorp blade", step: "equipment" });
  });
  it("gives no step to what no record gave: an unarmed strike's proficiency", () => {
    const unarmed = lines("class", byRace).find((e) => e.key === UNARMED_KEY)!;
    expect(unarmed.parts!.find((p) => p.label === "trained with it")!.step).toBeUndefined();
    expect(unarmed.tags.some((t) => t.step === "race" || t.step === "class")).toBe(false);
  });
});

describe("an item with no id", () => {
  it("is never taken to be where the unarmed strike came from", () => {
    const loose = { ref: "weapons", itemId: null, name: "Zorp oddment", quantity: 1, origin: { role: "background", owner: "Zorp", feature: "Equipment" } };
    const unarmed = attackEntries({ ...env(2), equipment: { items: [loose] } as never }).find((e) => e.key === UNARMED_KEY)!;
    expect(unarmed.tags.some((t) => t.step === "background")).toBe(false);
  });
});

describe("whether any weapon is owned", () => {
  const trinket = { ref: null, itemId: null, name: "Zorp bauble", quantity: 1, origin: { role: "free", owner: "Zorp", feature: "Trinket" } };
  const unarmed = (items: object[], weapons: AttackEnv["weapons"]) => attackEntries({ ...env(2), equipment: { items } as never, weapons }).find((e) => e.key === UNARMED_KEY)!;

  it("says none while only other things are owned", () => {
    expect(unarmed([trinket], []).noWeapons).toBe(true);
    expect(unarmed([trinket], null).noWeapons).toBe(true);
  });

  it("says not once a weapon is owned, even before the weapon list loads", () => {
    const blade = { ref: "weapons", itemId: "zz_blade", name: "Zorp blade", quantity: 1, origin: { role: "gold", owner: "Zorp", feature: "Equipment" } };
    expect(unarmed([blade], null).noWeapons).toBe(false);
  });
});
