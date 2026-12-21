import { describe, expect, it } from "vitest";
import type { BackgroundFact, ClassFact } from "@table-forge/shared";
import {
  canAfford,
  checkGoldRoll,
  dieRollerFromUint32,
  encodeBasket,
  encodeGoldRoll,
  formatCopper,
  GOLD_ORIGIN_OWNER,
  goldEquipment,
  gpToCopper,
  isValidTypedTotal,
  parseBasket,
  parseGoldRoll,
  parseTypedTotal,
  priceBasket,
  rollText,
  rollWealth,
  shopGroupOf,
  shopTable,
  startingEquipment,
  wealthOf,
  wealthRange,
  wealthText,
  withQuantity,
  type EquipmentData,
  type ShopItem,
} from "./index.js";

const src = { featureId: null, name: "Starting Wealth" };
const wealthFact = (dice = 4, sides = 4, multiplier = 10): ClassFact => ({ kind: "startingWealth", dice, sides, multiplier, level: 1, source: src });
const cls = (facts: ClassFact[]) => ({ id: "zz_knight", name: "Zorp-knight", facts });
const bgFacts: BackgroundFact[] = [
  { kind: "startingEquipment", options: [{ entries: [{ kind: "item", ref: "items", itemId: null, name: "Zorp shovel", quantity: 1 }] }], source: { featureId: null, name: "Equipment" } },
  { kind: "pouchGold", gp: 15, source: { featureId: null, name: "Equipment" } },
];
const background = { id: "zz_hermit", name: "Zorp-hermit", facts: bgFacts };

const ITEMS: ShopItem[] = [
  { id: "zz_zorp-axe", name: "Zorp axe", category: "weapon", costGp: 10, weaponId: "zz_zorp-axe", armorId: null },
  { id: "zz_zorp-mail", name: "Zorp mail", category: "armor", costGp: 50, weaponId: null, armorId: "zz_zorp-mail" },
  { id: "zz_glow-rope", name: "Glow rope", category: "adventuring-gear", costGp: 0.1, weaponId: null, armorId: null },
  { id: "zz_glow-pebble", name: "Glow pebble", category: "adventuring-gear", costGp: 0.05, weaponId: null, armorId: null },
  { id: "zz_quilted-armor", name: "Quilted armor", category: "armor", costGp: 5, weaponId: null, armorId: "zz_quilted" },
  { id: "zz_zorp-blade-item", name: "Zorp blade", category: "weapon", costGp: 8, weaponId: "zz_zorp-blade", armorId: null },
  { id: "zz_free-thing", name: "Free thing", category: "adventuring-gear", costGp: 0, weaponId: null, armorId: null },
];

/** A die source that returns the given faces (1-based) in order. */
const seeded = (faces: number[]) => {
  let i = 0;
  return dieRollerFromUint32(() => (faces[i++] ?? 1) - 1);
};

describe("wealth", () => {
  it("reads the class's startingWealth fact", () => {
    expect(wealthOf(cls([wealthFact()]), 1)).toEqual({ dice: 4, sides: 4, multiplier: 10, owner: "Zorp-knight", feature: "Starting Wealth" });
  });
  it("is null with no class, no fact, or a fact above the level", () => {
    expect(wealthOf(null, 1)).toBeNull();
    expect(wealthOf(cls([]), 1)).toBeNull();
    expect(wealthOf(cls([{ kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 3, source: src }]), 1)).toBeNull();
  });
  it("words and ranges", () => {
    expect(wealthText({ dice: 4, sides: 4, multiplier: 10 })).toBe("4d4 × 10 gp");
    expect(wealthRange({ dice: 4, sides: 4, multiplier: 10 })).toEqual({ minTotal: 4, maxTotal: 16, minGp: 40, maxGp: 160 });
  });
});

describe("rolling and typing", () => {
  it("rolls each die from the injectable source and keeps them", () => {
    const roll = rollWealth({ dice: 4, sides: 4 }, seeded([3, 1, 4, 2]));
    expect(roll).toEqual({ kind: "rolled", dice: [3, 1, 4, 2] });
    const w = { dice: 4, sides: 4, multiplier: 10 };
    expect(checkGoldRoll(w, roll)).toEqual({ ok: true, total: 10, gp: 100, cp: 10000 });
    expect(rollText(w, roll, 100)).toBe("rolled 4d4 × 10 = 100 gp");
  });
  it("validates a typed total to the range", () => {
    const w = { dice: 4, sides: 4 };
    expect(isValidTypedTotal(w, 3)).toBe(false);
    expect(isValidTypedTotal(w, 4)).toBe(true);
    expect(isValidTypedTotal(w, 16)).toBe(true);
    expect(isValidTypedTotal(w, 17)).toBe(false);
    expect(isValidTypedTotal(w, 10.5)).toBe(false);
    expect(parseTypedTotal(w, " 11 ")).toBe(11);
    for (const bad of ["", "abc", "3", "17", "1e1", "-5", "10.5"]) expect(parseTypedTotal(w, bad)).toBeNull();
    expect(rollText({ ...w, multiplier: 10 }, { kind: "typed", total: 11 }, 110)).toBe("typed in: 4d4 × 10 = 110 gp");
  });
  it("flags a saved roll that no longer fits the class", () => {
    const five = { dice: 5, sides: 4, multiplier: 10 };
    expect(checkGoldRoll(five, { kind: "rolled", dice: [1, 2, 3, 4] })).toEqual({ ok: false, reason: "doesNotFit" });
    expect(checkGoldRoll(five, { kind: "rolled", dice: [1, 2, 3, 4, 5] })).toEqual({ ok: false, reason: "doesNotFit" });
    expect(checkGoldRoll({ dice: 2, sides: 4, multiplier: 10 }, { kind: "typed", total: 9 })).toEqual({ ok: false, reason: "doesNotFit" });
    expect(checkGoldRoll(five, null)).toEqual({ ok: false, reason: "none" });
  });
  it("round-trips the draft text and survives rubbish", () => {
    for (const r of [{ kind: "rolled", dice: [3, 1, 4, 2] }, { kind: "typed", total: 11 }] as const) expect(parseGoldRoll(encodeGoldRoll(r))).toEqual(r);
    expect(encodeGoldRoll(null)).toBe("");
    for (const bad of [null, undefined, "", "x.1", "r", "r.", "t.1.2", "r.1.2.3.4.5.6.7.8.9.10.11", "r.a", "<script>"]) expect(parseGoldRoll(bad)).toBeNull();
  });
});

describe("money in copper", () => {
  it("has no floating-point drift", () => {
    expect(gpToCopper(0.1)).toBe(10);
    expect(gpToCopper(0.07)).toBe(7);
    expect(gpToCopper(1.15)).toBe(115);
    expect(gpToCopper(0.29)).toBe(29);
  });
  it("shows gold, silver and copper", () => {
    expect(formatCopper(4750)).toBe("47 gp 5 sp");
    expect(formatCopper(1500)).toBe("15 gp");
    expect(formatCopper(10)).toBe("1 sp");
    expect(formatCopper(123)).toBe("1 gp 2 sp 3 cp");
    expect(formatCopper(5)).toBe("5 cp");
    expect(formatCopper(0)).toBe("0 gp");
    expect(formatCopper(-250)).toBe("-2 gp 5 sp");
  });
  it("adds many small prices exactly", () => {
    const shop = priceBasket([{ itemId: "zz_glow-rope", quantity: 3 }, { itemId: "zz_glow-pebble", quantity: 7 }], ITEMS, 1000)!;
    // 3 x 10 cp + 7 x 5 cp = 65 cp.
    expect(shop.spentCp).toBe(65);
    expect(shop.leftCp).toBe(935);
    expect(formatCopper(shop.leftCp)).toBe("9 gp 3 sp 5 cp");
  });
});

describe("the basket", () => {
  it("round-trips, merges repeated ids, caps quantities and skips rubbish", () => {
    const b = [{ itemId: "zz_zorp-axe", quantity: 2 }, { itemId: "zz_glow-rope", quantity: 10 }];
    expect(parseBasket(encodeBasket(b))).toEqual(b);
    expect(parseBasket("zz_a:1,zz_a:2")).toEqual([{ itemId: "zz_a", quantity: 3 }]);
    expect(parseBasket("zz_a:500")).toEqual([{ itemId: "zz_a", quantity: 99 }]);
    expect(parseBasket("zz_a:0,Bad Id:3,zz_b,:4,zz_c:x,zz_d:2")).toEqual([{ itemId: "zz_d", quantity: 2 }]);
    expect(parseBasket(null)).toEqual([]);
  });
  it("sets, adds and removes lines", () => {
    let b = withQuantity([], "zz_a", 2);
    b = withQuantity(b, "zz_b", 1);
    b = withQuantity(b, "zz_a", 3);
    expect(b).toEqual([{ itemId: "zz_a", quantity: 3 }, { itemId: "zz_b", quantity: 1 }]);
    expect(withQuantity(b, "zz_a", 0)).toEqual([{ itemId: "zz_b", quantity: 1 }]);
    expect(withQuantity(b, "zz_c", 0)).toEqual(b);
    expect(withQuantity(b, "zz_a", 500)[0]!.quantity).toBe(99);
  });
});

describe("the shop", () => {
  it("prices lines, totals them and says what is left", () => {
    const shop = priceBasket([{ itemId: "zz_zorp-axe", quantity: 2 }, { itemId: "zz_zorp-mail", quantity: 1 }], ITEMS, gpToCopper(110))!;
    expect(shop.lines.map((l) => l.lineCp)).toEqual([2000, 5000]);
    expect(shop.spentCp).toBe(7000);
    expect(shop.leftCp).toBe(4000);
    expect(shop.over).toBe(false);
    expect(shop.gone).toEqual([]);
  });
  it("cannot price while the item list is loading, unless the basket is empty", () => {
    expect(priceBasket([{ itemId: "zz_zorp-axe", quantity: 1 }], null, 1000)).toBeNull();
    expect(priceBasket([], null, 1000)?.leftCp).toBe(1000);
  });
  it("checks that one more fits, and an unpriced item never does", () => {
    const shop = { leftCp: 1000 };
    expect(canAfford(shop, { costGp: 10 })).toBe(true);
    expect(canAfford(shop, { costGp: 10.01 })).toBe(false);
    expect(canAfford(shop, { costGp: 0 })).toBe(false);
  });
  it("groups categories for the shop", () => {
    expect(["weapon", "ammunition", "armor", "shield", "adventuring-gear", "tools", "mount", "poison"].map(shopGroupOf)).toEqual(["weapons", "weapons", "armour", "armour", "gear", "tools", "other", "other"]);
  });
  it("sends weapons and armour to their own tables", () => {
    expect([shopTable("weapon"), shopTable("armor"), shopTable("shield"), shopTable("adventuring-gear")]).toEqual(["weapons", "armor", "armor", "items"]);
  });
});

describe("gold instead of equipment", () => {
  const sources = { cls: cls([wealthFact()]), background };
  const roll = { kind: "rolled", dice: [3, 3, 3, 3] } as const; // 12 x 10 = 120 gp

  it("replaces the class and background items AND the pouch gold", () => {
    const withGear = startingEquipment(sources, { weapons: [], packs: new Map(), groups: new Map(), weaponTraining: { categories: [], specific: [] }, armorTraining: [], backgroundTools: [] } as EquipmentData, {}, 1);
    expect(withGear.items.length).toBeGreaterThan(0);
    expect(withGear.gold.map((g) => g.gp)).toEqual([15]);
    const gold = goldEquipment({ sources, level: 1, roll, basket: [], items: ITEMS })!;
    expect(gold.mode).toBe("gold");
    expect(gold.groups).toEqual([]);
    expect(gold.items).toEqual([]);
    // Exactly the rolled gold: no 15 gp from the background on top.
    expect(gold.gold).toHaveLength(1);
    expect(gold.gold[0]!.cp).toBe(12000);
    expect(gold.gold[0]!.gp).toBe(120);
  });
  it("a bought item uses the id of its own armour or weapon record, not its own id", () => {
    const gold = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_quilted-armor", quantity: 1 }, { itemId: "zz_zorp-blade-item", quantity: 1 }], items: ITEMS })!;
    expect(gold.items.map((i) => [i.name, i.ref, i.itemId])).toEqual([
      ["Quilted armor", "armor", "zz_quilted"],
      ["Zorp blade", "weapons", "zz_zorp-blade"],
    ]);
  });
  it("lists what is bought, tagged Bought, with the leftover gold", () => {
    const gold = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_zorp-axe", quantity: 2 }, { itemId: "zz_glow-rope", quantity: 3 }], items: ITEMS })!;
    expect(gold.items.map((i) => [i.name, i.quantity, i.ref, i.itemId, i.origin.role, i.origin.owner])).toEqual([
      ["Zorp axe", 2, "weapons", "zz_zorp-axe", "gold", "Bought"],
      ["Glow rope", 3, "items", "zz_glow-rope", "gold", "Bought"],
    ]);
    expect(gold.items[0]!.origin.feature).toBe("Bought with starting gold (rolled 4d4 × 10 = 120 gp)");
    // 120 gp - 20 gp - 3 sp = 99 gp 7 sp.
    expect(gold.gold[0]!.cp).toBe(9970);
    expect(formatCopper(gold.gold[0]!.cp)).toBe("99 gp 7 sp");
    expect(gold.complete).toBe(true);
    expect(gold.problems).toEqual([]);
  });
  it("is done once the gold is set; buying is optional", () => {
    expect(goldEquipment({ sources, level: 1, roll: null, basket: [], items: null })).toMatchObject({ complete: false, mode: "gold", problems: ["Roll or type in your starting gold."] });
    expect(goldEquipment({ sources, level: 1, roll: { kind: "typed", total: 11 }, basket: [], items: null })).toMatchObject({ complete: true });
  });
  it("is null for a class with no recorded wealth", () => {
    expect(goldEquipment({ sources: { cls: cls([]), background }, level: 1, roll, basket: [], items: ITEMS })).toBeNull();
  });
  it("marks a basket that became too expensive instead of dropping it", () => {
    const basket = [{ itemId: "zz_zorp-mail", quantity: 2 }]; // 100 gp
    // A smaller wealth (the class changed): 2d4 x 10 = at most 80 gp, typed 6 -> 60 gp.
    const small = { cls: cls([wealthFact(2, 4, 10)]), background };
    const g = goldEquipment({ sources: small, level: 1, roll: { kind: "typed", total: 6 }, basket, items: ITEMS })!;
    expect(g.shop!.over).toBe(true);
    expect(g.shop!.leftCp).toBe(-4000);
    expect(g.complete).toBe(false);
    expect(g.problems.join(" ")).toContain("40 gp more than your gold");
    // Still listed (nothing silently dropped), with no negative gold shown.
    expect(g.items.map((i) => [i.name, i.quantity])).toEqual([["Zorp mail", 2]]);
    expect(g.gold[0]!.cp).toBe(0);
  });
  it("marks an item that left the list, and keeps it in the basket", () => {
    const g = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_vanished", quantity: 1 }, { itemId: "zz_free-thing", quantity: 1 }], items: ITEMS })!;
    expect(g.shop!.gone.map((l) => l.itemId)).toEqual(["zz_vanished", "zz_free-thing"]);
    expect(g.items).toEqual([]);
    expect(g.complete).toBe(false);
    expect(g.problems).toHaveLength(2);
  });
  it("says a priced-at-zero item has no price any more, and a missing one is not in the list", () => {
    const g = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_vanished", quantity: 1 }, { itemId: "zz_free-thing", quantity: 1 }], items: ITEMS })!;
    expect(g.problems[0]).toContain("zz_vanished is not in the item list any more");
    expect(g.problems[1]).toContain("Free thing has no price any more");
    expect(g.problems[1]).not.toContain("item list");
  });
  it("tags the bought items, the leftover gold and the problems with one shared tag", () => {
    const g = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_zorp-axe", quantity: 1 }], items: ITEMS })!;
    expect(g.items[0]!.origin.owner).toBe(GOLD_ORIGIN_OWNER);
    expect(g.gold[0]!.origin.owner).toBe(GOLD_ORIGIN_OWNER);
  });
  it("reports a problem while the item list loads, and when it failed, instead of losing the basket quietly", () => {
    const basket = [{ itemId: "zz_zorp-axe", quantity: 1 }];
    const loading = goldEquipment({ sources, level: 1, roll, basket, items: null })!;
    expect(loading.complete).toBe(false);
    expect(loading.problems).toEqual(["The item list is still loading"]);
    const failed = goldEquipment({ sources, level: 1, roll, basket, items: null, itemsFailed: true })!;
    expect(failed.complete).toBe(false);
    expect(failed.problems).toEqual(["The item list could not be loaded. Reload the page to try again."]);
    // An empty basket needs no item list.
    expect(goldEquipment({ sources, level: 1, roll, basket: [], items: null, itemsFailed: true })!.problems).toEqual([]);
  });
  it("flags a saved roll that does not fit the class any more", () => {
    const five = { cls: cls([wealthFact(5, 4, 10)]), background };
    const g = goldEquipment({ sources: five, level: 1, roll, basket: [{ itemId: "zz_zorp-axe", quantity: 1 }], items: ITEMS })!;
    expect(g.complete).toBe(false);
    expect(g.problems[0]).toContain("does not fit 5d4 × 10 gp");
  });
  it("waits for the item list when something is in the basket", () => {
    const g = goldEquipment({ sources, level: 1, roll, basket: [{ itemId: "zz_zorp-axe", quantity: 1 }], items: null })!;
    expect(g.shop).toBeNull();
    expect(g.complete).toBe(false);
    expect(g.items).toEqual([]);
  });
});
