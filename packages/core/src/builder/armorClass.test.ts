import { describe, expect, it } from "vitest";
import type { AbilityKey, ClassFact } from "@table-forge/shared";
import { armorClass, formulaText, type ArmorClassInput, type ArmorStats, type WornPiece } from "./index.js";

const src = (name = "Feature") => ({ featureId: null, name });
const MODS = (o: Partial<Record<AbilityKey, number>> = {}): Record<AbilityKey, number> => ({ strength: 0, dexterity: 2, constitution: 3, intelligence: 0, wisdom: 0, charisma: 0, ...o });
const stats = (category: ArmorStats["category"], acBase: number, addsDexModifier: boolean, dexModifierCap: number | null, extra: Partial<ArmorStats> = {}): ArmorStats => ({ category, acBase, addsDexModifier, dexModifierCap, ...extra });
const piece = (id: string, name: string, s: ArmorStats | null): WornPiece => ({ id, name, stats: s });

const LEATHER = piece("zz_leather", "Zorp leather", stats("light", 11, true, null));
const SCALE = piece("zz_scale", "Zorp scale", stats("medium", 14, true, 2, { stealthDisadvantage: true }));
const PLATE = piece("zz_plate", "Zorp plate", stats("heavy", 18, false, null, { strengthRequired: 15, stealthDisadvantage: true }));
const MAIL = piece("zz_mail", "Zorp mail", stats("heavy", 16, false, null, { strengthRequired: 13 }));
const BUCKLER = piece("zz_buckler", "Zorp buckler", stats("shield", 2, false, null));

const unarmored = (base: number, abilities: AbilityKey[], shield: "allowed" | "notAllowed" = "allowed", name = "Zorp Defense", level = 1): ClassFact => ({ kind: "unarmoredArmorClass", base, abilities, shield, level, source: src(name) });
const restriction = (forbiddenArmorIds: string[], shields: "nonMetalOnly" | "forbidden" | "allowed" = "allowed", level = 1): ClassFact => ({ kind: "armorRestriction", forbiddenArmorIds, shields, level, source: src("Proficiencies") });
const set = (name: string, facts: ClassFact[]) => ({ name, facts });
const ALL = [{ armor: "light" as const }, { armor: "medium" as const }, { armor: "heavy" as const }, { armor: "shields" as const }];

const base = (o: Partial<ArmorClassInput> = {}): ArmorClassInput => ({ mods: MODS(), strength: 16, armor: null, shield: null, training: ALL, level: 1, fightingStyle: null, ...o });
const texts = (r: ReturnType<typeof armorClass>, kind?: "warning" | "note") => r.messages.filter((m) => !kind || m.kind === kind).map((m) => m.text);

describe("armour categories", () => {
  it("wears nothing: 10 plus Dexterity", () => {
    const r = armorClass(base());
    expect(r.total).toBe(12);
    expect(r.basis).toBe("No armour");
    expect(formulaText(r.parts)).toBe("Base 10 + Dexterity 2");
    expect(r.messages).toEqual([]);
  });
  it("light armour adds the whole Dexterity modifier", () => {
    const r = armorClass(base({ armor: LEATHER, mods: MODS({ dexterity: 4 }) }));
    expect(r.total).toBe(15);
    expect(r.basis).toBeNull();
    expect(formulaText(r.parts)).toBe("Zorp leather 11 + Dexterity 4");
  });
  it("medium armour caps the Dexterity modifier at the record's cap", () => {
    expect(armorClass(base({ armor: SCALE, mods: MODS({ dexterity: 4 }) })).total).toBe(16);
    expect(armorClass(base({ armor: SCALE, mods: MODS({ dexterity: 1 }) })).total).toBe(15);
    expect(formulaText(armorClass(base({ armor: SCALE, mods: MODS({ dexterity: 4 }) })).parts)).toBe("Zorp scale 14 + Dexterity (max 2) 2");
  });
  it("a negative Dexterity modifier lowers light and medium armour", () => {
    expect(armorClass(base({ armor: LEATHER, mods: MODS({ dexterity: -1 }) })).total).toBe(10);
    expect(formulaText(armorClass(base({ armor: LEATHER, mods: MODS({ dexterity: -1 }) })).parts)).toBe("Zorp leather 11 − Dexterity 1");
    expect(armorClass(base({ armor: SCALE, mods: MODS({ dexterity: -1 }) })).total).toBe(13);
  });
  it("heavy armour ignores Dexterity", () => {
    const r = armorClass(base({ armor: MAIL, mods: MODS({ dexterity: 5 }) }));
    expect(r.total).toBe(16);
    expect(r.parts.map((p) => p.label)).toEqual(["Zorp mail"]);
  });
  it("a cap of 0 means no Dexterity part at all", () => {
    const r = armorClass(base({ armor: piece("zz_x", "Zorp x", stats("medium", 15, true, 0)) }));
    expect(r.total).toBe(15);
    expect(r.parts).toHaveLength(1);
  });
  it("a shield adds its bonus, with or without armour", () => {
    expect(armorClass(base({ shield: BUCKLER })).total).toBe(14);
    const r = armorClass(base({ armor: MAIL, shield: BUCKLER }));
    expect(r.total).toBe(18);
    expect(formulaText(r.parts)).toBe("Zorp mail 16 + Zorp buckler 2");
  });
  it("tags each part with where it came from", () => {
    const r = armorClass(base({ armor: SCALE, shield: BUCKLER }));
    expect(r.parts.map((p) => [p.from, p.owner])).toEqual([["armor", "Zorp scale"], ["ability", "Dexterity"], ["shield", "Zorp buckler"]]);
  });
});

describe("unarmoured formulas", () => {
  const cls = set("Zzbrawler", [unarmored(10, ["dexterity", "constitution"])]);
  it("takes the best of 10 + Dex and each formula", () => {
    const r = armorClass(base({ cls }));
    expect(r.total).toBe(15);
    expect(r.basis).toBe("Zorp Defense");
    expect(formulaText(r.parts)).toBe("Base 10 + Dexterity 2 + Constitution 3");
    expect(r.parts[0]).toMatchObject({ from: "feature", owner: "Zzbrawler" });
  });
  it("keeps the plain 10 + Dex when it is better or equal", () => {
    expect(armorClass(base({ cls, mods: MODS({ constitution: 0 }) })).basis).toBe("No armour");
    expect(armorClass(base({ cls, mods: MODS({ constitution: -2 }) })).total).toBe(12);
  });
  it("picks the best among a class and a subclass formula", () => {
    const sub = set("Zzsub", [unarmored(13, ["dexterity"], "allowed", "Zorp Scales")]);
    const r = armorClass(base({ cls, subclass: sub, mods: MODS({ dexterity: 1, constitution: 0 }) }));
    expect(r.total).toBe(14);
    expect(r.basis).toBe("Zorp Scales");
    expect(formulaText(r.parts)).toBe("Base 13 + Dexterity 1");
    expect(r.parts[0]!.owner).toBe("Zzsub");
  });
  it("a formula with no ability is just its base", () => {
    expect(armorClass(base({ cls: set("Zz", [unarmored(14, [])]) })).total).toBe(14);
  });
  it("a shield adds 2 when the formula allows it", () => {
    expect(armorClass(base({ cls, shield: BUCKLER })).total).toBe(17);
  });
  it("a shield switches off a formula that does not allow one, and the plain 10 + Dex is used", () => {
    const noShield = set("Zzmonk", [unarmored(10, ["dexterity", "constitution"], "notAllowed", "Zorp Unarmored")]);
    const r = armorClass(base({ cls: noShield, shield: BUCKLER }));
    expect(r.total).toBe(14);
    expect(r.basis).toBe("No armour");
    expect(texts(r, "note")).toContain("Zorp Unarmored would give 15 without the shield.");
  });
  it("ignores a formula gained at a higher level than the character's", () => {
    expect(armorClass(base({ cls: set("Zz", [unarmored(10, ["constitution"], "allowed", "Late", 3)]) })).total).toBe(12);
    expect(armorClass(base({ cls: set("Zz", [unarmored(10, ["dexterity", "constitution"], "allowed", "Late", 3)]), level: 3 })).total).toBe(15);
  });
  it("wearing armour switches the formula off and notes what it would have given", () => {
    const r = armorClass(base({ cls, armor: LEATHER }));
    expect(r.total).toBe(13);
    expect(texts(r, "note")).toEqual(["Zorp Defense would give 15 without armour."]);
  });
  it("does not note a formula that would not be higher", () => {
    expect(texts(armorClass(base({ cls, armor: PLATE })), "note").some((t) => t.includes("would give"))).toBe(false);
  });
  it("counts the shield in the 'without armour' figure when the formula allows it", () => {
    const r = armorClass(base({ cls, armor: LEATHER, shield: BUCKLER }));
    expect(texts(r, "note")).toContain("Zorp Defense would give 17 without armour.");
  });
  it("names both when armour and a shield are worn with a formula that allows neither", () => {
    const noShield = set("Zzmonk", [unarmored(10, ["dexterity", "constitution"], "notAllowed", "Zorp Unarmored")]);
    expect(texts(armorClass(base({ cls: noShield, armor: LEATHER, shield: BUCKLER, mods: MODS({ constitution: 6 }) })), "note")).toContain("Zorp Unarmored would give 18 without armour or the shield.");
  });
  it("reads the facts raw: a record's other facts do not matter", () => {
    expect(armorClass(base({ cls: set("Zz", [{ kind: "tagline", text: "x" } as ClassFact, unarmored(10, ["constitution"])]) })).total).toBe(13);
  });
});

describe("Defense fighting style", () => {
  const defense = { name: "Zz Guarding", effect: "defense" as const, owner: "Zzfighter" };
  it("adds 1 while wearing armour", () => {
    const r = armorClass(base({ armor: MAIL, shield: BUCKLER, fightingStyle: defense }));
    expect(r.total).toBe(19);
    expect(formulaText(r.parts)).toBe("Zorp mail 16 + Zorp buckler 2 + Zz Guarding 1");
    expect(r.parts[2]).toMatchObject({ from: "feature", owner: "Zzfighter" });
  });
  it("adds nothing with no armour, or with a shield alone", () => {
    expect(armorClass(base({ fightingStyle: defense })).total).toBe(12);
    expect(armorClass(base({ shield: BUCKLER, fightingStyle: defense })).total).toBe(14);
  });
  it("other styles change nothing", () => {
    expect(armorClass(base({ armor: MAIL, fightingStyle: { name: "Zz Shooting", effect: "archery", owner: "Zz" } })).total).toBe(16);
  });
});

describe("warnings", () => {
  it("warns about armour the character is not trained in, by category", () => {
    const r = armorClass(base({ armor: PLATE, training: [{ armor: "light" }] }));
    expect(texts(r, "warning")).toContain("Not trained in heavy armour: disadvantage on Strength and Dexterity checks, saves and attacks, and no spellcasting.");
    expect(texts(armorClass(base({ armor: LEATHER, training: [] })), "warning")).toEqual(["Not trained in light armour: disadvantage on Strength and Dexterity checks, saves and attacks, and no spellcasting."]);
    expect(texts(armorClass(base({ armor: SCALE, training: [{ armor: "light" }] })), "warning")[0]).toContain("Not trained in medium armour");
  });
  it("still works the Armour Class out when untrained (a warning, never a block)", () => {
    expect(armorClass(base({ armor: PLATE, training: [] })).total).toBe(18);
  });
  it("warns about an untrained shield", () => {
    const r = armorClass(base({ shield: BUCKLER, training: [{ armor: "light" }] }));
    expect(texts(r, "warning")).toEqual(["Not trained with shields: disadvantage on Strength and Dexterity checks, saves and attacks, and no spellcasting."]);
    expect(armorClass(base({ shield: BUCKLER })).messages).toEqual([]);
  });
  it("warns when Strength is below the requirement, and not at or above it", () => {
    expect(texts(armorClass(base({ armor: PLATE, strength: 14 })), "warning")).toEqual(["Too heavy: needs Strength 15, speed −10 ft."]);
    expect(armorClass(base({ armor: PLATE, strength: 14 })).speedPenalty).toEqual({ feet: 10, needs: 15, armor: "Zorp plate" });
    expect(armorClass(base({ armor: PLATE, strength: 15 })).speedPenalty).toBeNull();
    expect(armorClass(base({ armor: PLATE, strength: null })).speedPenalty).toBeNull();
    expect(texts(armorClass(base({ armor: PLATE, strength: 15 })), "warning")).toEqual([]);
    expect(texts(armorClass(base({ armor: LEATHER, strength: 3 })), "warning")).toEqual([]);
  });
  it("makes it a note, with no speed penalty, when a species fact waives it", () => {
    const r = armorClass(base({ armor: PLATE, strength: 14, noSpeedPenalty: true }));
    expect(texts(r, "warning")).toEqual([]);
    expect(texts(r, "note")).toContain("Needs Strength 15, but your speed isn't reduced.");
    expect(r.speedPenalty).toBeNull();
  });
  it("says nothing about Strength while the score is unknown", () => {
    expect(texts(armorClass(base({ armor: PLATE, strength: null })), "warning")).toEqual([]);
  });
  it("notes Stealth disadvantage as a note, not a warning", () => {
    const r = armorClass(base({ armor: SCALE }));
    expect(texts(r, "warning")).toEqual([]);
    expect(texts(r, "note")).toEqual(["Disadvantage on Stealth checks."]);
  });
  it("warns when the class will not wear that armour", () => {
    const cls = set("Zzdruid", [restriction(["zz_scale", "zz_mail"], "nonMetalOnly")]);
    expect(texts(armorClass(base({ cls, armor: SCALE })), "warning")).toEqual(["Zzdruids won't wear metal armour (Zorp scale is metal)."]);
    expect(texts(armorClass(base({ cls, armor: LEATHER })), "warning")).toEqual([]);
  });
  it("reads a subclass's restriction too, and ignores one of a higher level", () => {
    expect(texts(armorClass(base({ subclass: set("Zzsub", [restriction(["zz_leather"])]), armor: LEATHER })), "warning")).toHaveLength(1);
    expect(texts(armorClass(base({ cls: set("Zz", [restriction(["zz_leather"], "allowed", 5)]), armor: LEATHER })), "warning")).toEqual([]);
  });
  it("notes a shield for a class that may use only non-metal ones", () => {
    const r = armorClass(base({ cls: set("Zzdruid", [restriction(["zz_mail"], "nonMetalOnly")]), shield: BUCKLER }));
    expect(texts(r, "note")).toEqual(["Make sure the shield isn't metal."]);
    expect(texts(r, "warning")).toEqual([]);
  });
  it("warns about a shield for a class that may use none", () => {
    expect(texts(armorClass(base({ cls: set("Zzmystic", [restriction(["zz_mail"], "forbidden")]), shield: BUCKLER })), "warning")).toEqual(["Zzmystics won't use shields."]);
  });
  it("puts warnings before notes", () => {
    const r = armorClass(base({ armor: PLATE, training: [], strength: 10 }));
    expect(r.messages.map((m) => m.kind)).toEqual(["warning", "warning", "note"]);
  });
  it("says nothing for a restriction when the piece is not worn", () => {
    expect(armorClass(base({ cls: set("Zz", [restriction(["zz_mail"], "forbidden")]) })).messages).toEqual([]);
  });
});

describe("what is not recorded", () => {
  it("has no Armour Class while an ability has no score", () => {
    const r = armorClass(base({ mods: null }));
    expect(r).toMatchObject({ total: null, missing: "scores", parts: [] });
  });
  it("still warns about training while scores are missing", () => {
    expect(texts(armorClass(base({ mods: null, armor: PLATE, training: [] })), "warning")).toHaveLength(1);
  });
  it("is not recorded for armour whose record is not loaded, with a note and no guess", () => {
    const r = armorClass(base({ armor: piece("zz_odd", "Zorp odd", null) }));
    expect(r).toMatchObject({ total: null, missing: "armor", parts: [] });
    expect(texts(r, "note")).toEqual(["Zorp odd: its Armour Class is not recorded."]);
  });
  it("is not recorded for a shield whose record is not loaded", () => {
    const r = armorClass(base({ shield: piece("zz_odd", "Zorp odd shield", null) }));
    expect(r).toMatchObject({ total: null, missing: "shield" });
    expect(texts(r, "warning")).toEqual([]);
  });
});
