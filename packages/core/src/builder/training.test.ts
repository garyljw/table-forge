import { describe, expect, it } from "vitest";
import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { armorTraining, describeSpeciesFact, weaponTraining } from "./index.js";

const s = (name: string) => ({ featureId: null, name });
const set = <F>(name: string, facts: F[] | null) => ({ name, facts });
const cArmor = (armor: "light" | "medium" | "heavy" | "shields", level = 1, name = "Proficiencies"): ClassFact => ({ kind: "armorTraining", armor, level, source: s(name) });
const cCat = (category: "simple" | "martial", level = 1): ClassFact => ({ kind: "weaponTraining", category, level, source: s("Proficiencies") });
const sArmor = (armor: "light" | "medium" | "heavy" | "shields", name = "Zorp Armor Training"): SpeciesFact => ({ kind: "armorTraining", armor, source: s(name) });
const sWeapon = (weaponId: string | null, name: string, trait = "Zorp Weapon Training"): SpeciesFact => ({ kind: "weaponTrainingSpecific", weaponId, name, source: s(trait) });
const CATS: Record<string, "simple" | "martial"> = { "zz_zorp-axe": "martial", "zz_brine-staff": "simple" };
const lookup = (id: string) => CATS[id] ?? null;

describe("armorTraining", () => {
  it("is empty with nothing picked", () => {
    expect(armorTraining({}, 1)).toEqual([]);
    expect(armorTraining({ cls: set("Zzbrawler", null), race: set("Zzfolk", null) }, 1)).toEqual([]);
  });
  it("orders categories light, medium, heavy, shields whatever order they are recorded in", () => {
    const r = armorTraining({ cls: set("Zzbrawler", [cArmor("shields"), cArmor("medium"), cArmor("light")]) }, 1);
    expect(r.map((a) => a.armor)).toEqual(["light", "medium", "shields"]);
  });
  it("lists a category once with both sources when class and race both grant it", () => {
    const r = armorTraining({ cls: set("Zzbrawler", [cArmor("light"), cArmor("medium")]), race: set("Zzfolk", []), subrace: set("Hill Zzfolk", [sArmor("medium"), sArmor("heavy")]) }, 1);
    expect(r.map((a) => a.armor)).toEqual(["light", "medium", "heavy"]);
    expect(r[1]!.sources).toEqual([
      { role: "class", owner: "Zzbrawler", feature: "Proficiencies" },
      { role: "subrace", owner: "Hill Zzfolk", feature: "Zorp Armor Training" },
    ]);
    expect(r[2]!.sources).toHaveLength(1);
  });
  it("does not list the same source twice", () => {
    expect(armorTraining({ cls: set("Zzbrawler", [cArmor("light"), cArmor("light")]) }, 1)[0]!.sources).toHaveLength(1);
  });
  it("adds heavy armour from a subclass at the level it applies, and not before", () => {
    const src = { cls: set("Zzbrawler", [cArmor("light")]), subclass: set("Ironclad", [cArmor("heavy", 3, "Iron Training")]) };
    expect(armorTraining(src, 2).map((a) => a.armor)).toEqual(["light"]);
    const at3 = armorTraining(src, 3);
    expect(at3.map((a) => a.armor)).toEqual(["light", "heavy"]);
    expect(at3[1]!.sources).toEqual([{ role: "subclass", owner: "Ironclad", feature: "Iron Training" }]);
  });
  it("ignores weapon facts and other kinds", () => {
    const facts: SpeciesFact[] = [{ kind: "speed", feet: 30, source: s("Speed") }, sWeapon(null, "Zorp axe")];
    expect(armorTraining({ race: set("Zzfolk", facts) }, 1)).toEqual([]);
  });
});

describe("weaponTraining", () => {
  it("is empty with nothing picked", () => {
    expect(weaponTraining({}, 1, lookup)).toEqual({ categories: [], specific: [] });
  });
  it("lists simple then martial with their sources", () => {
    const r = weaponTraining({ cls: set("Zzbrawler", [cCat("martial"), cCat("simple")]) }, 1, lookup);
    expect(r.categories.map((c) => c.category)).toEqual(["simple", "martial"]);
    expect(r.categories[0]!.sources).toEqual([{ role: "class", owner: "Zzbrawler", feature: "Proficiencies" }]);
  });
  it("marks a specific weapon covered by the whole category the character has", () => {
    const r = weaponTraining({ cls: set("Zzbrawler", [cCat("martial")]), race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe"), sWeapon("zz_brine-staff", "Brine staff")]) }, 1, lookup);
    expect(r.specific.map((w) => [w.name, w.coveredBy])).toEqual([["Zorp axe", "martial"], ["Brine staff", null]]);
  });
  it("does not cover a weapon when the character lacks that category", () => {
    const r = weaponTraining({ cls: set("Zzmage", []), race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe")]) }, 1, lookup);
    expect(r.specific[0]!.coveredBy).toBeNull();
    const simpleOnly = weaponTraining({ cls: set("Zzmage", [cCat("simple")]), race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe")]) }, 1, lookup);
    expect(simpleOnly.specific[0]!.coveredBy).toBeNull();
  });
  it("never covers a weapon with no id or one the lookup does not know", () => {
    const r = weaponTraining({ cls: set("Zzbrawler", [cCat("martial"), cCat("simple")]), race: set("Zzfolk", [sWeapon(null, "Zorp hammer"), sWeapon("zz_unknown", "Mystery blade")]) }, 1, lookup);
    expect(r.specific.map((w) => w.coveredBy)).toEqual([null, null]);
    expect(weaponTraining({ cls: set("Zzbrawler", [cCat("martial")]), race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe")]) }, 1, () => undefined).specific[0]!.coveredBy).toBeNull();
  });
  it("merges the same weapon by id, with both sources", () => {
    const r = weaponTraining({ race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe")]), subrace: set("Hill Zzfolk", [sWeapon("zz_zorp-axe", "Zorp Axe", "Hill Training")]) }, 1, lookup);
    expect(r.specific).toHaveLength(1);
    expect(r.specific[0]!.name).toBe("Zorp axe");
    expect(r.specific[0]!.sources.map((x) => x.owner)).toEqual(["Zzfolk", "Hill Zzfolk"]);
  });
  it("merges weapons with no id by name, ignoring case, but keeps different ids apart", () => {
    const r = weaponTraining({ race: set("Zzfolk", [sWeapon(null, "Zorp hammer"), sWeapon("zz_a", "Same name")]), subrace: set("Hill", [sWeapon(null, "ZORP HAMMER"), sWeapon("zz_b", "Same name")]) }, 1, lookup);
    expect(r.specific.map((w) => w.name)).toEqual(["Zorp hammer", "Same name", "Same name"]);
    expect(r.specific[0]!.sources).toHaveLength(2);
  });
  it("merges a fact with an id and one without for the same weapon name, in either order, keeping the id", () => {
    const withId = sWeapon("zz_zorp-axe", "Zorp axe");
    const noId = sWeapon(null, "zorp AXE", "Other Training");
    for (const [a, b] of [[withId, noId], [noId, withId]]) {
      const r = weaponTraining({ race: set("Zzfolk", [a!]), subrace: set("Hill", [b!]) }, 1, lookup);
      expect(r.specific).toHaveLength(1);
      expect(r.specific[0]!.weaponId).toBe("zz_zorp-axe");
      expect(r.specific[0]!.sources).toHaveLength(2);
    }
  });
  it("filters class and subclass facts by level, but not species facts", () => {
    const src = { cls: set("Zzbrawler", [cCat("simple")]), subclass: set("Ironclad", [cCat("martial", 3)]), race: set("Zzfolk", [sWeapon(null, "Zorp hammer")]) };
    expect(weaponTraining(src, 1, lookup).categories.map((c) => c.category)).toEqual(["simple"]);
    expect(weaponTraining(src, 3, lookup).categories.map((c) => c.category)).toEqual(["simple", "martial"]);
    expect(weaponTraining(src, 1, lookup).specific).toHaveLength(1);
  });
  it("works with no class picked (race only)", () => {
    const r = weaponTraining({ race: set("Zzfolk", [sWeapon("zz_zorp-axe", "Zorp axe")]) }, 1, lookup);
    expect(r.categories).toEqual([]);
    expect(r.specific[0]!.coveredBy).toBeNull();
  });
});

describe("describeSpeciesFact", () => {
  it("words the training facts", () => {
    expect(describeSpeciesFact(sArmor("medium"))).toBe("Medium armour training");
    expect(describeSpeciesFact(sArmor("shields"))).toBe("Shield training");
    expect(describeSpeciesFact(sWeapon(null, "Zorp axe"))).toBe("Weapon training: Zorp axe");
  });
});
