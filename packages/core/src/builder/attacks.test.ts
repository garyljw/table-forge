import { describe, expect, it } from "vitest";
import type { AbilityKey, ClassFact } from "@table-forge/shared";
import { attackLines, martialArtsOf, normaliseWeaponProperties, type AttackInput, type EquipmentWeapon, type WeaponTrainingResult } from "./index.js";

const MODS = (o: Partial<Record<AbilityKey, number>> = {}): Record<AbilityKey, number> => ({ strength: 3, dexterity: 1, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0, ...o });
const w = (id: string, name: string, o: Partial<EquipmentWeapon> = {}): EquipmentWeapon => ({ id, name, category: "martial", kind: "melee", damageDice: "1d8", damageType: "slashing", properties: [], ...o });
const owned = (rec: EquipmentWeapon) => ({ id: rec.id, name: rec.name, record: rec });
const TRAIN_ALL: WeaponTrainingResult = { categories: [{ category: "simple", sources: [] }, { category: "martial", sources: [] }], specific: [] };
const TRAIN_NONE: WeaponTrainingResult = { categories: [], specific: [] };
const style = (effect: "archery" | "dueling" | "greatWeaponFighting" | "twoWeaponFighting" | "protection" | "defense") => ({ name: "Zorp Style", effect, owner: "Zorper" });
const base = (weapons: AttackInput["weapons"], o: Partial<AttackInput> = {}): AttackInput => ({ mods: MODS(), proficiencyBonus: 2, weapons, training: TRAIN_ALL, fightingStyle: null, martialArts: null, armorWorn: false, shieldCarried: false, ...o });
const line = (rec: EquipmentWeapon, o: Partial<AttackInput> = {}) => attackLines(base([owned(rec)], o)).find((l) => l.weaponId === rec.id)!;

describe("normaliseWeaponProperties", () => {
  it("lowercases, ignores unknown names, dedupes and reads a strict versatile die", () => {
    const r = normaliseWeaponProperties([
      { name: "Finesse", detail: null },
      { name: "TWO-HANDED", detail: null },
      { name: "Versatile", detail: "1d10" },
      { name: "Zorp", detail: null },
      { name: "finesse", detail: null },
    ]);
    expect(r.properties).toEqual(["finesse", "two-handed", "versatile"]);
    expect(r.versatileDice).toBe("1d10");
  });
  it("ignores a versatile detail that is not a plain die", () => {
    expect(normaliseWeaponProperties([{ name: "Versatile", detail: "1d10 slashing" }]).versatileDice).toBeNull();
    expect(normaliseWeaponProperties([{ name: "Versatile", detail: null }]).versatileDice).toBeNull();
  });
  it("copes with no properties", () => {
    expect(normaliseWeaponProperties(undefined)).toEqual({ properties: [], versatileDice: null });
  });
});

describe("ability and bonus", () => {
  it("a melee weapon uses Strength plus proficiency", () => {
    const l = line(w("zz_sword", "Zorp sword"));
    expect(l.bonus).toBe(5);
    expect(l.damage).toBe("1d8+3 slashing");
    expect(l.bonusParts.map((p) => [p.label, p.value])).toEqual([["Strength", 3], ["Proficiency", 2]]);
    expect(l.damageParts.map((p) => [p.label, p.value])).toEqual([["Strength", 3]]);
  });
  it("a ranged weapon uses Dexterity", () => {
    const l = line(w("zz_bow", "Zorp bow", { kind: "ranged", damageDice: "1d6", damageType: "piercing", properties: ["ammunition"], range: { normalFeet: 80, longFeet: 320 } }), { mods: MODS({ strength: 3, dexterity: 4 }) });
    expect(l.bonus).toBe(6);
    expect(l.damage).toBe("1d6+4 piercing");
    expect(l.notes).toEqual(["range 80/320 ft", "ammunition"]);
  });
  it("finesse takes Dexterity when it is higher, and says so", () => {
    const l = line(w("zz_rapier", "Zorp rapier", { properties: ["finesse"] }), { mods: MODS({ strength: 1, dexterity: 4 }) });
    expect(l.bonus).toBe(6);
    expect(l.bonusParts[0]).toMatchObject({ label: "Dexterity", value: 4 });
    expect(l.bonusParts[0]!.detail).toMatch(/finesse/);
    expect(l.damage).toBe("1d8+4 slashing");
  });
  it("finesse takes Strength when it is higher, and on a tie", () => {
    const f = w("zz_rapier", "Zorp rapier", { properties: ["finesse"] });
    expect(line(f, { mods: MODS({ strength: 3, dexterity: 1 }) }).bonusParts[0]).toMatchObject({ label: "Strength", value: 3 });
    expect(line(f, { mods: MODS({ strength: 2, dexterity: 2 }) }).bonusParts[0]).toMatchObject({ label: "Strength" });
  });
  it("a thrown melee weapon uses its melee ability, with a thrown range note", () => {
    const l = line(w("zz_spear", "Zorp spear", { damageDice: "1d6", properties: ["thrown"], range: { normalFeet: 20, longFeet: 60 } }), { mods: MODS({ strength: 2, dexterity: 4 }) });
    expect(l.bonusParts[0]).toMatchObject({ label: "Strength", value: 2 });
    expect(l.notes).toContain("thrown 20/60 ft");
  });
  it("a negative modifier still applies", () => {
    const l = line(w("zz_club", "Zorp club", { damageDice: "1d4" }), { mods: MODS({ strength: -1 }) });
    expect(l.bonus).toBe(1);
    expect(l.damage).toBe("1d4-1 slashing");
  });
  it("a zero modifier adds nothing to the dice", () => {
    expect(line(w("zz_club", "Zorp club"), { mods: MODS({ strength: 0 }) }).damage).toBe("1d8 slashing");
  });
  it("no ability scores: no bonus and no damage figure", () => {
    const l = line(w("zz_sword", "Zorp sword"), { mods: null });
    expect(l.bonus).toBeNull();
    expect(l.damage).toBeNull();
    expect(l.recorded).toBe(true);
  });
});

describe("training", () => {
  it("trained by category adds proficiency; untrained does not and says so", () => {
    expect(line(w("zz_sword", "Zorp sword", { category: "martial" }), { training: { categories: [{ category: "martial", sources: [] }], specific: [] } }).bonus).toBe(5);
    const u = line(w("zz_sword", "Zorp sword", { category: "martial" }), { training: { categories: [{ category: "simple", sources: [] }], specific: [] } });
    expect(u.bonus).toBe(3);
    expect(u.notes).toContain("Not trained: no proficiency bonus");
    expect(u.bonusParts.map((p) => p.label)).toEqual(["Strength"]);
  });
  it("trained by a specific weapon id", () => {
    const t: WeaponTrainingResult = { categories: [], specific: [{ weaponId: "zz_sword", name: "Zorp sword", sources: [], coveredBy: null }] };
    expect(line(w("zz_sword", "Zorp sword"), { training: t }).bonus).toBe(5);
    expect(line(w("zz_other", "Zorp other"), { training: t }).bonus).toBe(3);
  });
  it("a specific training with no id matches by name ignoring case", () => {
    const t: WeaponTrainingResult = { categories: [], specific: [{ weaponId: null, name: "zorp SWORD", sources: [], coveredBy: null }] };
    expect(line(w("zz_sword", "Zorp sword"), { training: t }).bonus).toBe(5);
  });
  it("untrained weapons still show", () => {
    expect(line(w("zz_sword", "Zorp sword"), { training: TRAIN_NONE }).damage).toBe("1d8+3 slashing");
  });
});

describe("fighting styles", () => {
  const bow = w("zz_bow", "Zorp bow", { kind: "ranged", damageDice: "1d6", damageType: "piercing", properties: ["ammunition"], range: { normalFeet: 80, longFeet: 320 } });
  it("Archery adds 2 to hit with ranged weapons only", () => {
    const l = line(bow, { fightingStyle: style("archery"), mods: MODS({ dexterity: 3 }) });
    expect(l.bonus).toBe(7);
    expect(l.bonusParts.at(-1)).toMatchObject({ value: 2, from: "feature", owner: "Zorper" });
    expect(l.damage).toBe("1d6+3 piercing");
  });
  it("Archery does not apply to a thrown melee weapon or a melee weapon", () => {
    const spear = w("zz_spear", "Zorp spear", { properties: ["thrown"], range: { normalFeet: 20, longFeet: 60 } });
    expect(line(spear, { fightingStyle: style("archery") }).bonus).toBe(5);
    expect(line(w("zz_sword", "Zorp sword"), { fightingStyle: style("archery") }).bonus).toBe(5);
  });
  it("Dueling adds 2 damage to a melee weapon that is not two-handed, with a note", () => {
    const l = line(w("zz_sword", "Zorp sword"), { fightingStyle: style("dueling") });
    expect(l.damage).toBe("1d8+5 slashing");
    expect(l.notes).toEqual([]);
    expect(l.damageParts.at(-1)).toMatchObject({ value: 2, from: "feature" });
    expect(l.bonus).toBe(5);
  });
  it("Dueling does not apply to two-handed or ranged weapons", () => {
    const gs = w("zz_great", "Zorp greatsword", { damageDice: "2d6", properties: ["heavy", "two-handed"] });
    expect(line(gs, { fightingStyle: style("dueling") }).damage).toBe("2d6+3 slashing");
    expect(line(bow, { fightingStyle: style("dueling") }).damage).toBe("1d6+1 piercing");
  });
  it("versatile shows both figures; Dueling does not touch the two-handed one", () => {
    const sword = w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: "1d10" });
    expect(line(sword).damage).toBe("1d8+3 slashing (1d10+3 two-handed)");
    expect(line(sword, { fightingStyle: style("dueling") }).damage).toBe("1d8+5 slashing (1d10+3 two-handed)");
    expect(line(sword).twoHandedDice).toBe("1d10");
  });
  it("versatile without a recorded die shows only the one-handed figure", () => {
    expect(line(w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: null })).damage).toBe("1d8+3 slashing");
  });
  it("Great Weapon Fighting is a note on two-handed and versatile melee weapons, with no number change", () => {
    const gs = w("zz_great", "Zorp greatsword", { damageDice: "2d6", properties: ["two-handed"] });
    const vs = w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: "1d10" });
    const g = line(gs, { fightingStyle: style("greatWeaponFighting") });
    expect(g.notes).toContain("Reroll 1s and 2s on damage");
    expect(g.damage).toBe("2d6+3 slashing");
    expect(line(vs, { fightingStyle: style("greatWeaponFighting") }).notes).toContain("Reroll 1s and 2s on damage (two hands)");
    expect(line(w("zz_dagger", "Zorp dagger"), { fightingStyle: style("greatWeaponFighting") }).notes).toEqual([]);
    expect(line(bow, { fightingStyle: style("greatWeaponFighting") }).notes.join()).not.toMatch(/Reroll/);
  });
  it("Two-Weapon Fighting changes nothing on a weapon that is not the off-hand attack, and adds no note", () => {
    const dagger = w("zz_dagger", "Zorp dagger", { damageDice: "1d4", properties: ["light", "finesse"] });
    const l = line(dagger, { fightingStyle: style("twoWeaponFighting") });
    expect(l.notes).toEqual([]);
    expect(l.damage).toBe("1d4+3 slashing");
  });
  it("Protection and Defense change nothing on attacks", () => {
    const a = line(w("zz_sword", "Zorp sword"));
    expect(line(w("zz_sword", "Zorp sword"), { fightingStyle: style("protection") })).toEqual(a);
    expect(line(w("zz_sword", "Zorp sword"), { fightingStyle: style("defense") })).toEqual(a);
  });
});

describe("damage forms", () => {
  it("flat damage adds the modifier", () => {
    const blow = w("zz_blow", "Zorp blowgun", { kind: "ranged", damageDice: "1", damageType: "piercing" });
    expect(line(blow, { mods: MODS({ dexterity: 2 }) }).damage).toBe("3 piercing");
    expect(line(blow, { mods: MODS({ dexterity: -3 }) }).damage).toBe("0 piercing");
  });
  it("no damage (0 or empty) is Special with no breakdown", () => {
    for (const dice of ["0", "", "  "]) {
      const l = line(w("zz_net", "Zorp net", { damageDice: dice, damageType: null, kind: "ranged", properties: ["special", "thrown"], range: { normalFeet: 5, longFeet: 15 } }));
      expect(l.damage).toBe("Special");
      expect(l.damageParts).toEqual([]);
      expect(l.notes).toContain("special rules");
    }
  });
  it("unreadable dice are Not recorded (null), never guessed", () => {
    const l = line(w("zz_odd", "Zorp odd", { damageDice: "d8+" }));
    expect(l.damage).toBeNull();
    expect(l.bonus).toBe(5);
  });
  it("a missing damage type just leaves the type out", () => {
    expect(line(w("zz_odd", "Zorp odd", { damageType: null })).damage).toBe("1d8+3");
  });
  it("reach, loading and heavy get short notes", () => {
    const l = line(w("zz_pike", "Zorp pike", { properties: ["heavy", "reach", "two-handed"] }));
    expect(l.notes).toEqual(["reach", "heavy"]);
    expect(line(w("zz_xbow", "Zorp crossbow", { kind: "ranged", properties: ["loading", "ammunition"] })).notes).toEqual(["ammunition", "loading"]);
  });
});

describe("lines", () => {
  it("one line per distinct weapon, then the unarmed strike", () => {
    const a = owned(w("zz_a", "A"));
    const lines = attackLines(base([a, a, owned(w("zz_b", "B"))]));
    expect(lines.map((l) => l.name)).toEqual(["Unarmed strike", "A", "B"]);
  });
  it("a weapon whose record is not loaded is not recorded", () => {
    const lines = attackLines(base([{ id: "zz_gone", name: "Gone", record: null }]));
    expect(lines[1]).toMatchObject({ name: "Gone", weaponId: "zz_gone", bonus: null, damage: null, recorded: false });
  });
  it("the unarmed strike is Strength plus proficiency, 1 + Strength bludgeoning, even untrained", () => {
    const l = attackLines(base([], { training: TRAIN_NONE }))[0]!;
    expect(l).toMatchObject({ name: "Unarmed strike", weaponId: null, bonus: 5, damage: "4 bludgeoning" });
    expect(l.bonusParts.map((p) => p.label)).toEqual(["Strength", "Proficiency"]);
  });
  it("the unarmed strike with a negative Strength modifier", () => {
    expect(attackLines(base([], { mods: MODS({ strength: -1 }) }))[0]).toMatchObject({ bonus: 1, damage: "0 bludgeoning" });
  });
  it("the unarmed strike has no figures before the scores are set", () => {
    expect(attackLines(base([], { mods: null }))[0]).toMatchObject({ bonus: null, damage: null, recorded: true });
  });
  it("without a martial arts feature the unarmed strike is the plain one", () => {
    expect(attackLines(base([], { fightingStyle: null }))[0]!.damage).toBe("4 bludgeoning");
  });
});

describe("review fixes", () => {
  it("unreadable properties (null) still give a line, as plain melee or ranged, with a note", () => {
    const l = line(w("zz_blade", "Zorp blade", { properties: null }));
    expect(l.recorded).toBe(true);
    expect(l.bonus).toBe(5);
    expect(l.damage).toBe("1d8+3 slashing");
    expect(l.notes).toContain("Weapon properties not recorded: finesse, versatile and thrown can't be checked.");
    const r = line(w("zz_bow", "Zorp bow", { kind: "ranged", properties: null }));
    expect(r.bonus).toBe(3);
  });
  it("an empty property list is not the same as unreadable", () => {
    expect(line(w("zz_blade", "Zorp blade")).notes.join()).not.toContain("not recorded");
  });
  it("flat damage never goes below 0", () => {
    const l = line(w("zz_pin", "Zorp pin", { damageDice: "1", damageType: "piercing" }), { mods: MODS({ strength: -2 }) });
    expect(l.damage).toBe("0 piercing");
    expect(l.notes).toContain("Damage is never below 0");
    const unarmed = attackLines(base([], { mods: MODS({ strength: -2 }) }))[0]!;
    expect(unarmed.damage).toBe("0 bludgeoning");
    expect(unarmed.notes).toContain("Damage is never below 0");
  });
  it("dice damage that can go below 0 gets the note, once, for either figure", () => {
    const one = line(w("zz_twig", "Zorp twig", { damageDice: "1d4" }), { mods: MODS({ strength: -3 }) });
    expect(one.damage).toBe("1d4-3 slashing");
    expect(one.notes.filter((n) => n === "Damage is never below 0")).toHaveLength(1);
    const two = line(w("zz_staff", "Zorp staff", { damageDice: "2d4", versatileDice: "1d4", properties: ["versatile"] }), { mods: MODS({ strength: -2 }) });
    expect(two.damage).toBe("2d4-2 slashing (1d4-2 two-handed)");
    expect(two.notes.filter((n) => n === "Damage is never below 0")).toHaveLength(1);
    expect(line(w("zz_ok", "Zorp ok", { damageDice: "1d8" }), { mods: MODS({ strength: -1 }) }).notes).not.toContain("Damage is never below 0");
    expect(line(w("zz_ok2", "Zorp ok2", { damageDice: "1d4" }), { mods: MODS({ strength: -1 }) }).notes).not.toContain("Damage is never below 0");
  });
  it("dice damage keeps its negative modifier", () => {
    expect(line(w("zz_dirk", "Zorp dirk", { damageDice: "1d6" }), { mods: MODS({ strength: -1 }) }).damage).toBe("1d6-1 slashing");
  });
  it("a versatile weapon whose die is not a plain die notes that two-handed damage is not recorded", () => {
    const l = line(w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: null }));
    expect(l.notes).toContain("Two-handed damage not recorded.");
    expect(l.damage).toBe("1d8+3 slashing");
    expect(line(w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: "1d10" })).notes).not.toContain("Two-handed damage not recorded.");
  });
});

describe("martial arts", () => {
  const src = { featureId: null, name: "Zorp Fists" };
  const fact = (o: Partial<Extract<ClassFact, { kind: "martialArts" }>> = {}): ClassFact => ({
    kind: "martialArts",
    dice: [{ level: 1, dice: "1d4" }, { level: 5, dice: "1d6" }, { level: 11, dice: "1d8" }, { level: 17, dice: "1d10" }],
    weaponIds: ["zz_shortblade"],
    simpleMelee: { exceptProperties: ["two-handed", "heavy"] },
    bonusUnarmedStrike: true,
    level: 1,
    source: src,
    ...o,
  });
  const at = (level: number, f: ClassFact = fact()) => martialArtsOf({ cls: { name: "Zorper", facts: [f] }, level });
  const DEX = MODS({ strength: 0, dexterity: 3 });
  const with_ = (o: Partial<AttackInput> = {}) => ({ martialArts: at(1), mods: DEX, ...o });
  const unarmed = (o: Partial<AttackInput> = {}) => attackLines(base([], with_(o)))[0]!;
  const mline = (rec: EquipmentWeapon, o: Partial<AttackInput> = {}) => line(rec, with_(o));
  const club = w("zz_club", "Zorp club", { category: "simple", damageDice: "1d4", damageType: "bludgeoning" });
  const staff = w("zz_staff", "Zorp staff", { category: "simple", damageDice: "1d6", damageType: "bludgeoning", properties: ["versatile"], versatileDice: "1d8" });

  it("picks the die for the level, and nothing before the feature is gained", () => {
    expect([1, 4, 5, 10, 11, 16, 17, 20].map((l) => at(l)!.die)).toEqual(["1d4", "1d4", "1d6", "1d6", "1d8", "1d8", "1d10", "1d10"]);
    const late = fact({ level: 2, dice: [{ level: 2, dice: "1d4" }] });
    expect(at(1, late)).toBeNull();
    expect(at(2, late)).not.toBeNull();
    expect(martialArtsOf({ subclass: { name: "Zz", facts: [fact()] }, level: 1 })).not.toBeNull();
    expect(martialArtsOf({ cls: { name: "Zz", facts: [] }, level: 1 })).toBeNull();
  });

  it("the unarmed strike takes Dexterity and the die", () => {
    const u = unarmed();
    expect(u).toMatchObject({ bonus: 5, damage: "1d4+3 bludgeoning", dice: "1d4" });
    expect(u.bonusParts[0]).toMatchObject({ label: "Dexterity", value: 3 });
    expect(u.bonusParts[0]!.detail).toBe("Zorp Fists: your higher of Strength and Dexterity");
    expect(u.martialArts).toEqual({ name: "Zorp Fists", dexterity: true, replacedDice: "1", replacedTwoHandedDice: null });
    expect(u.notes.join()).toMatch(/extra unarmed strike/);
  });
  it("keeps Strength when it is higher, and on a tie", () => {
    expect(unarmed({ mods: MODS({ strength: 4, dexterity: 1 }) })).toMatchObject({ bonus: 6, damage: "1d4+4 bludgeoning" });
    const tie = unarmed({ mods: MODS({ strength: 2, dexterity: 2 }) });
    expect(tie.bonusParts[0]!.label).toBe("Strength");
    expect(tie.martialArts!.dexterity).toBe(false);
    expect(mline(club, { mods: MODS({ strength: 2, dexterity: 2 }) }).bonusParts[0]!.label).toBe("Strength");
  });
  it("the die replaces the weapon's own only when it is better", () => {
    expect(mline(w("zz_stick", "Zorp stick", { category: "simple", damageDice: "1d2" }))).toMatchObject({ dice: "1d4", damage: "1d4+3 slashing" });
    const equal = mline(club);
    expect(equal.damage).toBe("1d4+3 bludgeoning");
    expect(equal.martialArts).toMatchObject({ dexterity: true, replacedDice: null });
    expect(mline(w("zz_mace", "Zorp mace", { category: "simple", damageDice: "1d6" })).dice).toBe("1d6");
    expect(mline(club, { martialArts: at(11) })).toMatchObject({ dice: "1d8", martialArts: { replacedDice: "1d4" } });
  });
  it("compares the one-handed and two-handed dice separately", () => {
    expect(mline(staff).damage).toBe("1d6+3 bludgeoning (1d8+3 two-handed)");
    const l = mline(staff, { martialArts: at(11) });
    expect(l.damage).toBe("1d8+3 bludgeoning (1d8+3 two-handed)");
    expect(l.martialArts).toMatchObject({ replacedDice: "1d6", replacedTwoHandedDice: null });
    expect(mline(staff, { martialArts: at(17) }).martialArts).toMatchObject({ replacedDice: "1d6", replacedTwoHandedDice: "1d8" });
  });
  it("covers a named weapon that is martial", () => {
    const blade = w("zz_shortblade", "Zorp shortblade", { damageDice: "1d6", damageType: "piercing", properties: ["finesse", "light"] });
    const l = mline(blade);
    expect(l.bonus).toBe(5);
    expect(l.bonusParts[0]!.detail).toMatch(/finesse/);
    expect(l.martialArts).toBeNull();
    expect(mline(blade, { martialArts: at(11) }).martialArts).toMatchObject({ dexterity: false, replacedDice: "1d6" });
  });
  it("leaves other weapons exactly as they were", () => {
    const others = [
      w("zz_big", "Big", { category: "simple", properties: ["two-handed"] }),
      w("zz_hvy", "Heavy", { category: "simple", properties: ["heavy"] }),
      w("zz_sword", "Sword"),
      w("zz_sling", "Sling", { category: "simple", kind: "ranged", damageDice: "1d2" }),
      w("zz_odd", "Unknown", { category: "simple", damageDice: "1d2", properties: null }),
    ];
    for (const rec of others) {
      for (const armorWorn of [false, true]) expect(mline(rec, { armorWorn })).toEqual(line(rec, { mods: DEX }));
    }
    expect(mline(others[4]!).notes.join()).toMatch(/not recorded/);
  });
  it("a damage-less weapon stays Special", () => {
    expect(mline(w("zz_net", "Net", { category: "simple", damageDice: "0" })).damage).toBe("Special");
  });
  it.each([
    [{ armorWorn: true }, "Zorp Fists is off: you're wearing armour"],
    [{ shieldCarried: true }, "Zorp Fists is off: you're carrying a shield"],
    [{ armorWorn: true, shieldCarried: true }, "Zorp Fists is off: you're wearing armour and carrying a shield"],
  ])("is off with %j", (worn, note) => {
    const u = unarmed(worn);
    expect(u).toMatchObject({ bonus: 2, damage: "1 bludgeoning", martialArts: null });
    expect(u.notes).toEqual([note]);
    const c = mline(club, worn);
    expect(c).toMatchObject({ bonus: 2, damage: "1d4 bludgeoning", martialArts: null });
    expect(c.notes).toContain(note);
  });
  it("has no figures before the scores are set", () => {
    expect(unarmed({ mods: null })).toMatchObject({ bonus: null, damage: null, martialArts: null });
    expect(mline(club, { mods: null })).toMatchObject({ bonus: null, damage: null });
  });
});

describe("what is in each hand", () => {
  const dagger = w("zz_dagger", "Zorp dagger", { category: "simple", damageDice: "1d4", damageType: "piercing", properties: ["light", "finesse"] });
  const short = w("zz_short", "Zorp shortblade", { damageDice: "1d6", damageType: "piercing", properties: ["light", "finesse"] });
  const sword = w("zz_sword", "Zorp sword", { properties: ["versatile"], versatileDice: "1d10" });
  const great = w("zz_great", "Zorp greatsword", { damageDice: "2d6", properties: ["heavy", "two-handed"] });
  const hold = (weapons: EquipmentWeapon[], main: string | null, off: string | null, o: Partial<AttackInput> = {}) => attackLines(base(weapons.map(owned), { held: { main, off }, ...o }));
  const offLine = (mods: Partial<Record<AbilityKey, number>>, o: Partial<AttackInput> = {}) => hold([short, dagger], "zz_short", "zz_dagger", { mods: MODS(mods), ...o })[1]!;
  const BONUS = "Bonus action, after you attack with your main hand";

  it("orders the lines: main, off, unarmed strike, then carried", () => {
    const lines = hold([sword, short, dagger], "zz_short", "zz_dagger");
    expect(lines.map((l) => [l.name, l.hand])).toEqual([["Zorp shortblade", "main"], ["Zorp dagger", "off"], ["Unarmed strike", null], ["Zorp sword", "carried"]]);
  });

  it("says nowhere for a weapon while the hands are not known", () => {
    for (const held of [null, undefined]) expect(attackLines(base([owned(sword)], { held })).map((l) => l.hand)).toEqual([null, null]);
    expect(hold([sword], null, null)[1]!.hand).toBe("carried");
  });
  it("leaves a positive modifier out of the off-hand damage, but not out of the attack bonus", () => {
    const l = offLine({ strength: 1, dexterity: 3 });
    expect(l).toMatchObject({ bonus: 5, damage: "1d4 piercing", damageParts: [], bonusAttack: { ability: "dexterity", modifier: "leftOut", styleName: null } });
    expect(l.notes).toContain(BONUS);
  });
  it("adds nothing with a zero modifier", () => {
    expect(offLine({ strength: 0, dexterity: 0 })).toMatchObject({ damage: "1d4 piercing", bonusAttack: { modifier: "leftOut" } });
  });
  it("keeps a negative modifier, with or without the style", () => {
    for (const fightingStyle of [null, style("twoWeaponFighting")]) {
      expect(offLine({ strength: -1, dexterity: -1 }, { fightingStyle })).toMatchObject({ damage: "1d4-1 piercing", bonusAttack: { modifier: "negative" } });
    }
  });
  it("adds the modifier with the Two-Weapon Fighting style, naming it", () => {
    const l = offLine({ strength: 1, dexterity: 3 }, { fightingStyle: style("twoWeaponFighting") });
    expect(l).toMatchObject({ bonus: 5, damage: "1d4+3 piercing", bonusAttack: { modifier: "style", styleName: "Zorp Style" } });
    expect(l.damageParts.map((p) => p.value)).toEqual([3]);
  });
  it("accepts a second copy of the same weapon, and lists no carried line for it", () => {
    const lines = attackLines(base([{ ...owned(dagger), quantity: 2 }], { held: { main: "zz_dagger", off: "zz_dagger" } }));
    expect(lines.map((l) => l.hand)).toEqual(["main", "off", null]);
    expect(lines[1]!.notes).toContain(BONUS);
  });
  it("lists a carried line for a spare of the off-hand weapon, but not for a weapon whose only copy is held", () => {
    const lines = attackLines(base([owned(short), { ...owned(dagger), quantity: 2 }], { held: { main: "zz_short", off: "zz_dagger" } }));
    expect(lines.map((l) => [l.weaponId, l.hand])).toEqual([["zz_short", "main"], ["zz_dagger", "off"], [null, null], ["zz_dagger", "carried"]]);
  });
  it("gives no bonus action attack unless both weapons are light melee", () => {
    const [main, off] = hold([sword, dagger], "zz_sword", "zz_dagger", { mods: MODS({ strength: 3 }) });
    expect(off).toMatchObject({ damage: "1d4+3 piercing", bonusAttack: null });
    expect(off!.notes).toContain("No bonus action attack: each hand needs a light melee weapon");
    expect(main!.damage).toBe("1d8+3 slashing");
  });
  it("Dueling applies only when the weapon is the only one held, in one hand", () => {
    const o = { fightingStyle: style("dueling") };
    expect(hold([sword], "zz_sword", null, o)[0]!.damage).toBe("1d8+5 slashing (1d10+3 two-handed)");
    expect(hold([sword], "zz_sword", null, { ...o, shieldCarried: true })[0]!.damage).toBe("1d8+5 slashing");
    for (const l of hold([short, dagger], "zz_short", "zz_dagger", o).slice(0, 2)) expect(l.damageParts.map((p) => p.from)).not.toContain("feature");
    expect(hold([dagger], null, "zz_dagger", o)[0]!.damage).toBe("1d4+5 piercing");
  });
  it("shows the two-handed figure only when the off hand is empty", () => {
    expect(hold([sword], "zz_sword", null)[0]!.damage).toBe("1d8+3 slashing (1d10+3 two-handed)");
    expect(hold([sword], "zz_sword", null, { shieldCarried: true })[0]).toMatchObject({ damage: "1d8+3 slashing", twoHandedDice: null });
    expect(hold([sword, dagger], "zz_sword", "zz_dagger")[0]!.damage).toBe("1d8+3 slashing");
    expect(hold([sword], "zz_sword", null, { shieldCarried: true, fightingStyle: style("greatWeaponFighting") })[0]!.notes.join()).not.toContain("Reroll");
  });
  it("works a carried two-handed weapon out normally and says what to put away", () => {
    const shield = hold([sword, great], "zz_sword", null, { shieldCarried: true })[2]!;
    expect(shield).toMatchObject({ hand: "carried", damage: "2d6+3 slashing" });
    expect(shield.notes).toContain("Needs both hands: put away your shield first");
    const offHand = hold([short, dagger, great], "zz_short", "zz_dagger")[3]!;
    expect(offHand.notes).toContain("Needs both hands: put away your Zorp dagger first");
    expect(hold([sword, great], "zz_sword", null)[2]!.notes.join()).not.toContain("Needs both hands");
  });
  it("turns martial arts off when a held weapon is not covered, and works out a carried weapon as if swapped in", () => {
    const feature = martialArtsOf({ cls: { name: "Zorper", facts: [{ kind: "martialArts", dice: [{ level: 1, dice: "1d4" }], weaponIds: [], simpleMelee: { exceptProperties: ["two-handed"] }, bonusUnarmedStrike: true, level: 1, source: { featureId: null, name: "Zorp Fists" } }] }, level: 1 });
    const club = w("zz_club", "Zorp club", { category: "simple", damageDice: "1d4", damageType: "bludgeoning" });
    const o = { martialArts: feature, mods: MODS({ strength: 0, dexterity: 3 }) };
    const [main, unarmed, carried] = hold([great, club], "zz_great", null, o);
    expect(unarmed).toMatchObject({ damage: "1 bludgeoning", martialArts: null });
    expect(unarmed!.notes).toEqual(["Zorp Fists is off: you're holding your Zorp greatsword"]);
    expect(main!.notes.join()).not.toContain("Zorp Fists");
    expect(carried).toMatchObject({ name: "Zorp club", damage: "1d4+3 bludgeoning" });
    expect(hold([great], "zz_great", null, { ...o, armorWorn: true })[1]!.notes).toEqual(["Zorp Fists is off: you're wearing armour and holding your Zorp greatsword"]);
  });
});
