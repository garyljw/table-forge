import { describe, expect, it } from "vitest";
import { startingEquipment, type EquipmentData, type StartingEquipment } from "./equipment.js";
import { withFreeTrinket, type TrinketTable } from "./freeTrinket.js";
import { goldEquipment } from "./gold.js";
import type { RollTableData } from "./tableRoll.js";

const TABLE: RollTableData = { name: "Zorp oddments", dice: "d100", rows: [{ min: 1, max: 50, cells: ["A zorp thimble"] }, { min: 51, max: 100, cells: [""] }] };
const LOADED: TrinketTable = { status: "loaded", table: TABLE };
const DATA: EquipmentData = { weapons: [], armorCategoryOf: () => undefined, armorStatsOf: () => undefined, packs: new Map(), groups: new Map(), weaponTraining: { categories: [], specific: [] }, armorTraining: [], backgroundTools: [] };
const source = { featureId: null, name: "Zorp source" };
const cls = { id: "zz_c", name: "Zorp-class", facts: [{ kind: "startingEquipment" as const, options: [{ entries: [{ kind: "item" as const, ref: "items" as const, itemId: null, name: "Zorp rope", quantity: 1 }] }, { entries: [] }], level: 1, source }, { kind: "startingWealth" as const, dice: 4, sides: 4, multiplier: 10, level: 1, source }] };
const base = (): StartingEquipment => startingEquipment({ cls, background: null }, DATA, {}, 1);

describe("withFreeTrinket", () => {
  it("adds the row's words as an item of its own, without touching progress, completion or problems", () => {
    const before = base();
    const after = withFreeTrinket(before, "37", LOADED);
    expect(after.items.map((i) => i.name)).toEqual(["A zorp thimble"]);
    expect(after.items[0]).toMatchObject({ quantity: 1, pending: false, origin: { role: "free", owner: "Free trinket" }, rolled: { number: 37, table: "Zorp oddments", failed: false } });
    expect(after.progress).toEqual(before.progress);
    expect(after.complete).toBe(false);
    expect(after.problems).toEqual(before.problems);
    expect(before.items).toEqual([]);
  });

  it("adds nothing without a roll, without a table, or for a number that does not fit", () => {
    const eq = base();
    expect(withFreeTrinket(eq, null, LOADED)).toBe(eq);
    expect(withFreeTrinket(eq, "37", { status: "none" })).toBe(eq);
    for (const bad of ["0", "101", "abc", "3.5", ""]) expect(withFreeTrinket(eq, bad, LOADED).items).toEqual([]);
  });

  it("uses a plain name while the table is loading or when it failed, or when the row has no words", () => {
    expect(withFreeTrinket(base(), "12", { status: "loading" }).items[0]).toMatchObject({ name: "Trinket (rolled 12)", rolled: { table: null, failed: false } });
    expect(withFreeTrinket(base(), "12", { status: "failed" }).items[0]).toMatchObject({ name: "Trinket (rolled 12)", rolled: { table: null, failed: true } });
    expect(withFreeTrinket(base(), "60", LOADED).items[0]!.name).toBe("Trinket (rolled 60)");
  });

  it("is added on top of gold without spending any", () => {
    const gold = goldEquipment({ sources: { cls, background: null }, level: 1, roll: { kind: "typed", total: 10 }, basket: [], items: [] })!;
    const after = withFreeTrinket(gold, "37", LOADED);
    expect(after.items.map((i) => i.name)).toEqual(["A zorp thimble"]);
    expect(after.gold).toEqual(gold.gold);
    expect(after.shop).toBe(gold.shop);
    expect(after.complete).toBe(gold.complete);
  });
});
