import type { BackgroundFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { describeEntry, encodeEquipmentPicks, optionPick, parseEquipmentPicks, slotOf, startingEquipment, type EquipmentData, type EquipmentPicks } from "./equipment.js";
import { parseTypedRoll, rollFits, rollOnDice, rowText, type RollTableData } from "./tableRoll.js";

const TABLE: RollTableData = { name: "Zorp oddments", dice: "d100", rows: [{ min: 1, max: 50, cells: ["A zorp thimble"] }, { min: 51, max: 100, cells: ["A zorp whistle", "extra"] }] };
const entry = { kind: "rollOnTable", tableId: "zz_oddments", name: "Oddment", quantity: 1 } as const;
const facts: BackgroundFact[] = [
  { kind: "startingEquipment", options: [{ entries: [{ kind: "item", ref: "items", itemId: null, name: "Zorp charm", quantity: 1 }] }, { entries: [entry] }], source: { featureId: null, name: "Equipment" } },
];
const sources = { background: { id: "zz_sailor", name: "Zorp-sailor", facts } };
const data = (over: Partial<EquipmentData> = {}): EquipmentData => ({ weapons: [], packs: new Map(), groups: new Map(), weaponTraining: { categories: [], specific: [] }, armorTraining: [], backgroundTools: [], rollTables: new Map([["zz_oddments", TABLE]]), ...over });
const picks = (value?: string): EquipmentPicks => ({ "zz_sailor#0": { option: 1, subs: value === undefined ? [] : [{ slot: 0, value, at: 0 }] } });
const run = (p: EquipmentPicks, d = data()) => startingEquipment(sources, d, p, 1);

describe("rolling on a table", () => {
  it("reads rows, checks numbers and rolls the table's own die", () => {
    expect(rowText(TABLE, 50)).toBe("A zorp thimble");
    expect(rowText(TABLE, 101)).toBeNull();
    for (const ok of ["1", "100"]) expect(rollFits(ok, TABLE)).toBe(true);
    for (const bad of ["0", "101", "07", "x", "1.5", ""]) expect(rollFits(bad, TABLE)).toBe(false);
    expect(parseTypedRoll("d100", " 37 ")).toBe(37);
    for (const bad of ["0", "101", "-1", "1e1", ""]) expect(parseTypedRoll("d100", bad)).toBeNull();
    const asked: number[] = [];
    expect(rollOnDice("2d6", (s) => (asked.push(s), 4))).toBe(8);
    expect(asked).toEqual([6, 6]);
  });
  it("makes a roll slot, worded from the entry's own label", () => {
    expect(slotOf(entry, data())).toMatchObject({ type: "roll", label: "Oddment", table: TABLE, failed: false });
    expect(describeEntry(entry, data())).toBe("Roll for an oddment");
    expect(describeEntry({ ...entry, name: "Keepsake" }, data())).toBe("Roll for a keepsake");
  });
  it("is not complete until rolled, then gives the row's text", () => {
    const before = run(picks());
    expect(before.complete).toBe(false);
    expect(before.items).toEqual([]);
    const after = run(picks("51"));
    expect(after.complete).toBe(true);
    expect(after.items).toMatchObject([{ name: "A zorp whistle", quantity: 1, ref: null, itemId: null, rolled: { number: 51, table: "Zorp oddments", failed: false } }]);
  });
  it("keeps the number and names no row while the table loads or after it failed", () => {
    for (const failed of [false, true]) {
      const d = data({ rollTables: new Map(), loadFailed: { weapons: false, groups: new Set(), rollTables: new Set(failed ? ["zz_oddments"] : []) } });
      expect(slotOf(entry, d)).toMatchObject({ table: null, failed });
      expect(run(picks("51"), d).items).toMatchObject([{ name: "Oddment (rolled 51)", rolled: { number: 51, table: null, failed } }]);
      expect(run(picks(), d).complete).toBe(false);
    }
  });
  it("flags a number the die cannot give and keeps it", () => {
    const r = run(picks("101"));
    expect(r.complete).toBe(false);
    expect(r.items).toEqual([]);
    expect(r.groups[0]!.problems).toEqual([{ reason: "badRoll", slot: 0, value: "101", dice: "d100" }]);
    expect(r.groups[0]!.slots[0]!.picks).toMatchObject([{ value: "101", valid: false }]);
    expect(run(picks("zz"), data({ rollTables: new Map() })).groups[0]!.problems).toMatchObject([{ reason: "badRoll", dice: null }]);
  });
  it("stores only the number, and older picks still mean the same option", () => {
    const text = encodeEquipmentPicks(picks("37"));
    expect(parseEquipmentPicks(text)).toEqual(picks("37"));
    expect(decodeURIComponent(text)).toContain("0.0:37");
    expect(run(parseEquipmentPicks("zz_sailor%230=0")).items).toMatchObject([{ name: "Zorp charm" }]);
  });
  it("counts a row with no text, under the entry's label", () => {
    const blank: RollTableData = { ...TABLE, rows: [{ min: 1, max: 100, cells: [""] }] };
    expect(rollFits("37", blank)).toBe(true);
    const r = run(picks("37"), data({ rollTables: new Map([["zz_oddments", blank]]) }));
    expect(r.complete).toBe(true);
    expect(r.items).toMatchObject([{ name: "Oddment (rolled 37)" }]);
  });
  it("keeps a roll while the choice is put back or another option is chosen", () => {
    const rolled = run(picks("37")).groups[0]!;
    for (const next of [null, 0]) {
      const pick = optionPick(rolled, next, data());
      expect(pick).toEqual({ option: next, subs: [{ slot: 0, value: "37", at: 0 }] });
      const stored = parseEquipmentPicks(encodeEquipmentPicks({ "zz_sailor#0": pick }));
      const away = run(stored);
      expect(away.groups[0]!.problems).toEqual([]);
      expect(away.complete).toBe(next === 0);
      expect(away.items.map((i) => i.name)).toEqual(next === 0 ? ["Zorp charm"] : []);
      expect(optionPick(away.groups[0]!, 1, data())).toEqual(picks("37")["zz_sailor#0"]);
    }
  });
  it("drops a roll rather than let another entry's pick read it", () => {
    const withWeapon: BackgroundFact[] = [{ kind: "startingEquipment", options: [{ entries: [{ kind: "anyOf", of: "simpleWeapon", quantity: 1 }] }, { entries: [entry] }], source: { featureId: null, name: "Equipment" } }];
    const r = startingEquipment({ background: { ...sources.background, facts: withWeapon } }, data(), picks("37"), 1);
    expect(optionPick(r.groups[0]!, 0, data())).toEqual({ option: 0, subs: [] });
  });
});
