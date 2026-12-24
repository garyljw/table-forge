import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { describeClassFact, describeSpeciesFact } from "./describe.js";
import { ruleFactsOf } from "./factKinds.js";
import type { Modifiers } from "./proficiency.js";
import { spellcastingOf } from "./spellcasting.js";

// All classes, races and spells are invented.
const source = { featureId: "zz_spellcasting", name: "Spellcasting" };
const trait = { featureId: null, name: "Zorp Magic" };
const mods: Modifiers = { strength: 0, dexterity: 1, constitution: 2, intelligence: 3, wisdom: 2, charisma: -1 };
const rec = <F>(id: string, facts: F[]) => ({ id, name: id.toUpperCase(), facts });

const ability = (a: "intelligence" | "wisdom" | "charisma", level = 1): ClassFact => ({ kind: "spellcastingAbility", ability: a, level, source });
const cantrips = (count: number, level = 1): ClassFact => ({ kind: "cantripsKnown", count, level, source });
const slots = (n: number, level = 1, recovery: "shortRest" | "longRest" = "longRest"): ClassFact => ({ kind: "spellSlots", slots: n, recovery, level, source });
const known = (count: number, level: number): ClassFact => ({ kind: "spellsKnown", count, level, source });

const preparer = rec<ClassFact>("zz_cleric", [ability("wisdom"), cantrips(3), slots(2), { kind: "spellsPrepared", ability: "wisdom", levels: "full", level: 1, source }]);

describe("spellcastingOf", () => {
  it("works out a preparing class, with the parts of each sum", () => {
    const s = spellcastingOf({ cls: preparer }, 1, mods);
    expect(s).toMatchObject({ casts: true, ability: "wisdom", cantripsKnown: 3, cantripsToChoose: 3, spellsKnown: null, spellbook: null, slots: { count: 2, recovery: "longRest" } });
    expect(s.spellsPrepared).toEqual({ ability: "wisdom", count: 3, parts: [{ kind: "ability", value: 2 }, { kind: "level", value: 1 }] });
    expect(s.numbers?.saveDC).toEqual({ total: 12, parts: [{ kind: "base", value: 8 }, { kind: "proficiency", value: 2 }, { kind: "ability", value: 2 }] });
    expect(s.numbers?.attack.total).toBe(4);
  });

  it("leaves what needs the scores null without them", () => {
    const s = spellcastingOf({ cls: preparer }, 1, null);
    expect(s.spellsPrepared?.count).toBeNull();
    expect(s.numbers?.saveDC.total).toBeNull();
    expect(s.numbers?.attack.total).toBeNull();
    expect(s.cantripsToChoose).toBe(3);
  });

  it("never prepares fewer than one, and halves the level rounding down", () => {
    const half = rec<ClassFact>("zz_warden", [ability("charisma", 2), slots(2, 2), { kind: "spellsPrepared", ability: "charisma", levels: "half", level: 2, source }]);
    expect(spellcastingOf({ cls: half }, 3, mods).spellsPrepared?.count).toBe(1);
    expect(spellcastingOf({ cls: half }, 3, { ...mods, charisma: 2 }).spellsPrepared?.count).toBe(3);
  });

  it("counts a class that casts from a later level as not casting before it", () => {
    const late = rec<ClassFact>("zz_tracker", [ability("wisdom", 2), slots(2, 2), known(2, 2), known(3, 3)]);
    expect(spellcastingOf({ cls: late }, 1, mods)).toMatchObject({ casts: false, ability: null, numbers: null, slots: null, spellsKnown: null, cantripsKnown: 0 });
    expect(spellcastingOf({ cls: late }, 2, mods).spellsKnown).toBe(2);
    expect(spellcastingOf({ cls: late }, 3, mods).spellsKnown).toBe(3);
  });

  it("totals the spellbook and reports short rest slots", () => {
    const scholar = rec<ClassFact>("zz_scholar", [ability("intelligence"), slots(1, 1, "shortRest"), { kind: "spellbook", count: 6, level: 1, source }]);
    expect(spellcastingOf({ cls: scholar }, 1, mods)).toMatchObject({ spellbook: 6, slots: { count: 1, recovery: "shortRest" } });
  });

  it("returns free spells, list additions and picks with where each comes from", () => {
    const sub = rec<ClassFact>("zz_order", [
      { kind: "spellGrant", spellIds: ["zz_a", "zz_b"], prepared: "always", level: 1, source },
      { kind: "spellListAdditions", spellIds: ["zz_c"], level: 1, source },
      { kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 1, level: 1, source },
      { kind: "spellGrant", spellIds: ["zz_later"], prepared: "always", level: 3, source },
    ]);
    const s = spellcastingOf({ cls: preparer, subclass: sub }, 1, mods);
    expect(s.free.map((f) => f.spellId)).toEqual(["zz_a", "zz_b"]);
    expect(s.free[0]).toEqual({ spellId: "zz_a", prepared: "always", ability: "wisdom", ownerName: "ZZ_ORDER", ownerRole: "subclass", sourceName: "Spellcasting" });
    expect(s.extraListSpells).toEqual([{ spellId: "zz_c", ownerName: "ZZ_ORDER", ownerRole: "subclass", sourceName: "Spellcasting" }]);
    expect(s.choices).toMatchObject([{ id: "zz_order#2", list: "zorpist", spellLevel: 0, count: 1, ability: "wisdom" }]);
    expect(s.otherNumbers).toEqual([]);
  });

  it("takes a granted cantrip the class count includes off the picks", () => {
    const trickster = rec<ClassFact>("zz_trickster", [ability("intelligence", 3), cantrips(3, 3), { kind: "spellsKnown", count: 3, list: "zorpist", level: 3, source }, { kind: "spellGrant", spellIds: ["zz_hand"], prepared: "cantrip", includedInCount: true, level: 3, source }]);
    expect(spellcastingOf({ subclass: trickster }, 3, mods)).toMatchObject({ casts: true, list: "zorpist", cantripsKnown: 3, cantripsToChoose: 2 });
  });

  it("returns race magic for a character whose class does not cast, with its own ability and numbers", () => {
    const race = rec<SpeciesFact>("zz_folk", [{ kind: "spellGrant", spellIds: ["zz_glow"], prepared: "cantrip", ability: "charisma", source: trait }]);
    const subrace = rec<SpeciesFact>("zz_tall-folk", [{ kind: "speed", feet: 30, source: trait }, { kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 1, ability: "intelligence", source: trait }]);
    const s = spellcastingOf({ cls: rec<ClassFact>("zz_brawler", []), race, subrace }, 1, mods);
    expect(s.casts).toBe(false);
    expect(s.free).toMatchObject([{ spellId: "zz_glow", ability: "charisma", ownerRole: "race", sourceName: "Zorp Magic" }]);
    expect(s.choices).toMatchObject([{ id: "zz_tall-folk#1", ability: "intelligence", ownerRole: "subrace" }]);
    expect(s.otherNumbers.map((n) => [n.ability, n.saveDC.total, n.attack.total])).toEqual([["charisma", 9, 1], ["intelligence", 13, 5]]);
  });

  it("gives nothing without records", () => {
    expect(spellcastingOf({}, 1, null)).toMatchObject({ casts: false, free: [], choices: [], cantripsToChoose: 0 });
  });
});

describe("spell facts elsewhere", () => {
  const all: ClassFact[] = [
    known(1, 1),
    { kind: "spellsPrepared", ability: "wisdom", levels: "half", level: 2, source },
    { kind: "spellbook", count: 1, level: 1, source },
    { kind: "spellListAdditions", spellIds: ["zz_a"], level: 1, source },
    { kind: "spellGrant", spellIds: ["zz_a"], prepared: "always", level: 1, source },
    { kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 2, level: 1, source },
  ];

  it("are not listed as rules, and can still be described", () => {
    expect(ruleFactsOf(all)).toEqual([]);
    expect(all.map(describeClassFact).every((t) => t.length > 0)).toBe(true);
    expect(describeClassFact(all[5]!)).toBe("Choose 2 cantrips from the zorpist list");
    expect(describeSpeciesFact({ kind: "spellChoice", list: "zorpist", spellLevel: 1, count: 1, source: trait })).toBe("Choose 1 level 1 spell from the zorpist list");
  });
});
