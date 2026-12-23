import { describe, expect, it } from "vitest";
import { equipmentGroups, startingEquipment, type EquipmentData } from "@table-forge/core";
import { equipmentEntries, groupTitles, itemSetGroupIds, itemText, problemTexts } from "./builderEquipment.js";

const src = { featureId: null, name: "Equipment" };
const item = (name: string, quantity = 1, ref: "items" | "item_sets" | "weapons" = "items", itemId: string | null = null) => ({ kind: "item" as const, ref, itemId, name, quantity });
const DATA: EquipmentData = {
  weapons: [{ id: "zz_zorp-axe", name: "Zorp axe", category: "martial", kind: "melee" }],
  packs: new Map([["zz_zorp-pack", [item("Glowing pebble", 10)]]]),
  groups: new Map(),
  weaponTraining: { categories: [], specific: [] },
  armorTraining: [],
  backgroundTools: [],
};
const cls = (options: object[]) => ({ id: "zz_knight", name: "Zorp-knight", facts: [{ kind: "startingEquipment" as const, options: options as never, level: 1, source: src }] });

describe("builder equipment helpers", () => {
  it("lists the item sets that are groups to load, not the packs", () => {
    const groups = equipmentGroups({ cls: cls([{ entries: [item("Zorp pack", 1, "item_sets", "zz_zorp-pack"), item("Zorp focus", 1, "item_sets", "zz_focus"), item("Zorp focus", 1, "item_sets", "zz_focus"), item("Loose", 1, "item_sets", null)] }]) }, 1);
    expect(itemSetGroupIds(groups, DATA.packs)).toEqual(["zz_focus"]);
  });

  it("words quantities", () => {
    expect(itemText({ name: "Zorp rope", quantity: 1 })).toBe("Zorp rope");
    expect(itemText({ name: "Zorp rope", quantity: 3 })).toBe("3 × Zorp rope");
  });

  const titlesOf = (...groups: object[][]) => {
    const eq = startingEquipment({ cls: { id: "zz_knight", name: "Zorp-knight", facts: groups.map((options) => ({ kind: "startingEquipment" as const, options: options as never, level: 1, source: src })) } }, DATA, {}, 1);
    return [...groupTitles(eq.groups, DATA).values()];
  };
  const opt = (...entries: object[]) => ({ entries });
  const anyOf = (of: string, quantity = 1) => ({ kind: "anyOf", of, quantity });

  it("names a choice group by the first entry of each option", () => {
    expect(titlesOf([opt(item("Zorp axe"), item("Zorp rope")), opt(anyOf("simpleWeapon"))])).toEqual(["Zorp-knight: Zorp axe or a simple weapon"]);
    expect(titlesOf([opt(item("A")), opt(item("B", 2)), opt(item("C"))])).toEqual(["Zorp-knight: A, 2 × B or C"]);
  });

  it("names every entry where the short names collide, and numbers groups that are the same", () => {
    expect(titlesOf([opt(item("A"), item("C")), opt(item("B"))], [opt(item("A"), item("D")), opt(item("B"))])).toEqual(["Zorp-knight: A and C or B", "Zorp-knight: A and D or B"]);
    expect(titlesOf([opt(item("A")), opt(item("B"))], [opt(item("A")), opt(item("B"))])).toEqual(["Zorp-knight: A or B (1 of 2)", "Zorp-knight: A or B (2 of 2)"]);
    expect(titlesOf([opt(item("A"), item("C")), opt(item("A"), item("D"))])).toEqual(["Zorp-knight: A and C or A and D"]);
  });

  it("names a group with one option by what is to be picked", () => {
    expect(titlesOf([opt(anyOf("musicalInstrument"))])).toEqual(["Zorp-knight: pick a musical instrument"]);
    expect(titlesOf([opt(anyOf("martialWeapon", 2), item("Orb focus", 1, "item_sets", "zz_focus"), item("Rope"))])).toEqual(["Zorp-knight: pick 2 martial weapons and one of: Orb focus"]);
    expect(titlesOf([opt(item("Zorp Orbs", 1, "item_sets", "zz_orbs"))])).toEqual(["Zorp-knight: pick one of: Zorp Orbs"]);
    expect(titlesOf([opt(item("Zorp Orbs", 2, "item_sets", "zz_orbs"))])).toEqual(["Zorp-knight: pick 2 of: Zorp Orbs"]);
    expect(titlesOf([opt({ kind: "rollOnTable", tableId: "zz_t", name: "Oddment", quantity: 1 })])).toEqual(["Zorp-knight: roll for an oddment"]);
    expect(titlesOf([opt(item("A"))])).toEqual(["Zorp-knight: your items"]);
  });

  it("words each kind of problem, naming a flagged pick", () => {
    const eq = startingEquipment(
      { cls: cls([{ entries: [item("Zorp axe", 1, "weapons", "zz_zorp-axe")], ifProficient: true }, { entries: [{ kind: "anyOf", of: "martialWeapon", quantity: 1 }] }]) },
      DATA,
      { "zz_knight#0": { option: 1, subs: [{ slot: 0, value: "zz_gone" }] } },
      1,
    );
    expect(problemTexts(eq.groups[0]!)).toEqual(["zz_gone is not one of the choices any more — pick another."]);
    const bad = startingEquipment({ cls: cls([{ entries: [item("Zorp axe", 1, "weapons", "zz_zorp-axe")], ifProficient: true }, { entries: [item("B")] }]) }, DATA, { "zz_knight#0": { option: 0, subs: [] } }, 1);
    expect(problemTexts(bad.groups[0]!)).toEqual(["Needs training in martial weapons, so this option cannot be used — choose another."]);
    const gone = startingEquipment({ cls: cls([{ entries: [item("A")] }, { entries: [item("B")] }]) }, DATA, { "zz_knight#0": { option: 4, subs: [] } }, 1);
    expect(problemTexts(gone.groups[0]!)).toEqual(["The saved choice is not one of the options any more — choose again."]);
  });

  it("builds the sheet entries: items with tags and pack contents, gold last, and what is still to choose", () => {
    const sources = {
      cls: cls([{ entries: [item("Zorp pack", 1, "item_sets", "zz_zorp-pack")] }, { entries: [item("A")] }, { entries: [item("B")] }]),
      background: { id: "zz_hermit", name: "Zorp-hermit", facts: [{ kind: "pouchGold" as const, gp: 15, source: src }] },
    };
    const [main, pending] = equipmentEntries(startingEquipment(sources, DATA, { "zz_knight#0": { option: 0, subs: [] } }, 1), { cls: true, background: true }, DATA);
    expect(main!.items).toEqual(["Zorp pack", "15 gp"]);
    expect(main!.itemContents).toEqual([["10 × Glowing pebble"], null]);
    expect(main!.itemTags).toEqual([[{ text: "Zorp-knight", step: "class" }], [{ text: "Zorp-hermit", step: "background" }]]);
    expect(pending!.items).toEqual([]);
    const [none] = equipmentEntries(startingEquipment({}, DATA, {}, 1), { cls: false, background: false }, DATA);
    expect(none!.text).toBe("—");
    expect(none!.explain).toContain("Pick them to see it");
  });
});
