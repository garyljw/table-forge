import { describe, expect, it } from "vitest";
import { equipmentGroups, startingEquipment, type EquipmentData } from "@table-forge/core";
import { equipmentEntries, groupTitle, itemSetGroupIds, itemText, problemTexts } from "./builderEquipment.js";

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

  it("words quantities and group titles", () => {
    expect(itemText({ name: "Zorp rope", quantity: 1 })).toBe("Zorp rope");
    expect(itemText({ name: "Zorp rope", quantity: 3 })).toBe("3 × Zorp rope");
    const one = startingEquipment({ cls: cls([{ entries: [item("A")] }]) }, DATA, {}, 1).groups[0]!;
    const two = startingEquipment({ cls: cls([{ entries: [item("A")] }, { entries: [item("B")] }]) }, DATA, {}, 1).groups[0]!;
    expect(groupTitle(one)).toBe("Zorp-knight: make your picks");
    expect(groupTitle(two)).toBe("Zorp-knight: choose one");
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
    const [main, pending] = equipmentEntries(startingEquipment(sources, DATA, { "zz_knight#0": { option: 0, subs: [] } }, 1), { cls: true, background: true });
    expect(main!.items).toEqual(["Zorp pack", "15 gp"]);
    expect(main!.itemContents).toEqual([["10 × Glowing pebble"], null]);
    expect(main!.itemTags).toEqual([[{ text: "Zorp-knight", step: "class" }], [{ text: "Zorp-hermit", step: "background" }]]);
    expect(pending!.items).toEqual([]);
    const [none] = equipmentEntries(startingEquipment({}, DATA, {}, 1), { cls: false, background: false });
    expect(none!.text).toBe("—");
    expect(none!.explain).toContain("Pick them to see it");
  });
});
