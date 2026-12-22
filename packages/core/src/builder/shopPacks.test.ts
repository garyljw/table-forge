import type { ClassFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { encodeBasket, goldEquipment, packBasketId, packShopItems, parseBasket, parseTypedGp, priceBasket, shopGroupOf, typedGpHelp, SHOP_GROUPS, isBuyable, type ShopItem } from "./gold.js";

const contents = [{ kind: "item", ref: "items", itemId: null, name: "Zorp rope", quantity: 2 }] as const;
const set = (id: string, name: string, costGp?: number) => ({ summary: { id, name }, facts: [{ kind: "packContents", ...(costGp === undefined ? {} : { costGp }), entries: [...contents] }] });
const PACKS = packShopItems([set("zz_kit", "Zorp kit", 7), set("zz_old", "Old kit"), { summary: { id: "zz_group", name: "Zorp group" }, facts: null }]);
// An ordinary item with the same id as the item set.
const ITEM: ShopItem = { id: "zz_kit", name: "Zorp box", category: "adventuring-gear", costGp: 1, weaponId: null, armorId: null };
const ITEMS = [...PACKS, ITEM];
const src = { featureId: null, name: "Starting Wealth" };
const wealth: ClassFact = { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: src };
const sources = { cls: { id: "zz_c", name: "Zorp", facts: [wealth] } };
const buy = (basket: string, total = 11) => goldEquipment({ sources, level: 1, roll: { kind: "typed", total }, basket: parseBasket(basket), items: ITEMS })!;

describe("equipment packs in the shop", () => {
  it("lists packs with contents, first; one without a price is not sold", () => {
    expect(PACKS.map((p) => [p.name, p.costGp, isBuyable(p)])).toEqual([["Zorp kit", 7, true], ["Old kit", 0, false]]);
    expect(shopGroupOf(PACKS[0]!.category)).toBe("packs");
    expect(SHOP_GROUPS[0]).toEqual({ id: "packs", label: "Equipment packs" });
  });
  it("keeps a pack and an item with the same id apart in the basket", () => {
    const basket = [{ itemId: packBasketId("zz_kit"), quantity: 2 }, { itemId: "zz_kit", quantity: 1 }];
    expect(parseBasket(encodeBasket(basket))).toEqual(basket);
    expect(priceBasket(basket, ITEMS, 10000)!.spentCp).toBe(1500);
    const g = buy(encodeBasket(basket));
    expect(g.items).toMatchObject([
      { name: "Zorp kit", quantity: 2, pack: true, ref: "item_sets", itemId: "zz_kit", contents, origin: { owner: "Bought" } },
      { name: "Zorp box", quantity: 1, pack: false },
    ]);
    expect(g.complete).toBe(true);
  });
  it("counts a pack against the gold and keeps it when over budget", () => {
    const g = buy("pack.zz_kit:20", 4);
    expect(g.shop!.over).toBe(true);
    expect(g.problems.join(" ")).toContain("100 gp more than your gold");
    expect(g.items).toHaveLength(1);
  });
  it("marks a pack that is gone or lost its price", () => {
    expect(buy("pack.zz_missing:1").problems).toEqual(["zz_missing is not in the item list any more. Take it out of what you are buying."]);
    expect(buy("pack.zz_old:1").problems).toEqual(["Old kit has no price any more. Take it out of what you are buying."]);
  });
});

describe("typing the gold amount", () => {
  const w = { dice: 5, sides: 4, multiplier: 10 };
  it("takes only amounts the dice can make, and gives the total they stand for", () => {
    expect(parseTypedGp(w, " 110 ")).toBe(11);
    expect(parseTypedGp(w, "50")).toBe(5);
    expect(parseTypedGp(w, "200")).toBe(20);
    for (const bad of ["40", "210", "115", "11", "", "-50", "1e2", "50.0"]) expect(parseTypedGp(w, bad)).toBeNull();
  });
  it("handles a multiplier of 1", () => {
    const one = { dice: 4, sides: 4, multiplier: 1 };
    expect(parseTypedGp(one, "11")).toBe(11);
    expect(parseTypedGp(one, "17")).toBeNull();
    expect(typedGpHelp(one)).toBe("Type a whole number from 4 to 16 gp.");
  });
  it("names the range and step", () => {
    expect(typedGpHelp(w)).toBe("Type an amount from 50 to 200 gp, in tens.");
    expect(typedGpHelp({ ...w, multiplier: 25 })).toBe("Type an amount from 125 to 500 gp, in steps of 25.");
  });
});
