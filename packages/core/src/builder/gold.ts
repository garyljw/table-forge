import type { ClassFact, EquipmentItemEntry, EquipmentTable } from "@table-forge/shared";
import type { DieRoller } from "./abilityScores.js";
import type { EquipmentItem, EquipmentOrigin, EquipmentSources, PouchGold, StartingEquipment } from "./equipment.js";
import type { ChoiceSource } from "./choices.js";

/**
 * "Gold instead": the player takes the class's starting wealth in place of BOTH the class's and the background's equipment (pouch gold
 * included), then buys from the item list. Pure maths and bookkeeping, built only from the class's `startingWealth` fact and the items'
 * structured `costGp`. Money is worked out in copper pieces (whole numbers), so 0.1 gp is exactly 10 cp and nothing drifts.
 */

// ---------------------------------------------------------------- wealth

/** The class's starting wealth: `dice` dice of `sides` sides, times `multiplier`, in gp. */
export interface Wealth {
  dice: number;
  sides: number;
  multiplier: number;
  /** The class and the fact's own source name. */
  owner: string;
  feature: string;
}

/** The class's `startingWealth` fact at or below `level`, or null when the class has none (or no class is picked). */
export function wealthOf(cls: ChoiceSource<ClassFact> | null | undefined, level: number): Wealth | null {
  for (const f of cls?.facts ?? []) if (f.kind === "startingWealth" && f.level <= level) return { dice: f.dice, sides: f.sides, multiplier: f.multiplier, owner: cls!.name, feature: f.source.name };
  return null;
}

/** "4d4 × 10" */
export const wealthDice = (w: Pick<Wealth, "dice" | "sides" | "multiplier">): string => `${w.dice}d${w.sides} × ${w.multiplier}`;

/** "4d4 × 10 gp" */
export const wealthText = (w: Pick<Wealth, "dice" | "sides" | "multiplier">): string => `${wealthDice(w)} gp`;

/** The lowest and highest the dice can total (before the multiplier), and the gold that makes. */
export function wealthRange(w: Pick<Wealth, "dice" | "sides" | "multiplier">): { minTotal: number; maxTotal: number; minGp: number; maxGp: number } {
  const minTotal = w.dice;
  const maxTotal = w.dice * w.sides;
  return { minTotal, maxTotal, minGp: minTotal * w.multiplier, maxGp: maxTotal * w.multiplier };
}

/** How the gold was set: the dice rolled in the app (each die shown), or the total of a real roll typed in. */
export type GoldRoll = { kind: "rolled"; dice: readonly number[] } | { kind: "typed"; total: number };

/** Rolls the wealth dice with the given (injectable) die roller. */
export function rollWealth(w: Pick<Wealth, "dice" | "sides">, rollDie: DieRoller): GoldRoll {
  return { kind: "rolled", dice: Array.from({ length: w.dice }, () => rollDie(w.sides)) };
}

/** A whole number from the lowest to the highest total the dice can make. */
export function isValidTypedTotal(w: Pick<Wealth, "dice" | "sides">, n: number): boolean {
  return Number.isInteger(n) && n >= w.dice && n <= w.dice * w.sides;
}

/** Reads text the player typed: a whole number in range, or null. */
export function parseTypedTotal(w: Pick<Wealth, "dice" | "sides">, text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  return isValidTypedTotal(w, n) ? n : null;
}

/** Reads an amount of gold the player typed: a whole number of gp the dice can make. Gives the dice total it stands for, or null. */
export function parseTypedGp(w: Pick<Wealth, "dice" | "sides" | "multiplier">, text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  const gp = Number(t);
  if (gp % w.multiplier !== 0) return null;
  const total = gp / w.multiplier;
  return isValidTypedTotal(w, total) ? total : null;
}

const STEP_WORDS: Record<number, string> = { 2: "in twos", 5: "in fives", 10: "in tens", 100: "in hundreds", 1000: "in thousands" };

/** What to say when a typed amount cannot be made by the dice. */
export function typedGpHelp(w: Pick<Wealth, "dice" | "sides" | "multiplier">): string {
  const { minGp, maxGp } = wealthRange(w);
  if (w.multiplier === 1) return `Type a whole number from ${minGp} to ${maxGp} gp.`;
  return `Type an amount from ${minGp} to ${maxGp} gp, ${STEP_WORDS[w.multiplier] ?? `in steps of ${w.multiplier}`}.`;
}

/** The roll checked against the wealth now in force (the class may have changed since it was made). */
export type CheckedRoll =
  | { ok: true; total: number; gp: number; cp: number }
  | { ok: false; reason: "none" | "doesNotFit" };

export function checkGoldRoll(w: Pick<Wealth, "dice" | "sides" | "multiplier">, roll: GoldRoll | null): CheckedRoll {
  if (roll === null) return { ok: false, reason: "none" };
  const total = roll.kind === "typed" ? roll.total : roll.dice.reduce((a, b) => a + b, 0);
  const fits = roll.kind === "typed" ? isValidTypedTotal(w, roll.total) : roll.dice.length === w.dice && roll.dice.every((d) => Number.isInteger(d) && d >= 1 && d <= w.sides);
  if (!fits) return { ok: false, reason: "doesNotFit" };
  const gp = total * w.multiplier;
  return { ok: true, total, gp, cp: gp * 100 };
}

/** "rolled 4d4 × 10 = 110 gp", or "typed in: 110 gp". */
export function rollText(w: Pick<Wealth, "dice" | "sides" | "multiplier">, roll: GoldRoll, gp: number): string {
  return roll.kind === "rolled" ? `rolled ${wealthDice(w)} = ${gp} gp` : `typed in: ${gp} gp`;
}

const MAX_DICE = 10;

/** Draft text for the roll: `r.3.1.4.2` (the dice) or `t.11` (the typed total). A missing roll gives "". */
export function encodeGoldRoll(roll: GoldRoll | null): string {
  if (roll === null) return "";
  return roll.kind === "rolled" ? `r.${roll.dice.join(".")}` : `t.${roll.total}`;
}

/** Reads `encodeGoldRoll` text. Anything unreadable gives null; it never throws. Whether it fits the class is `checkGoldRoll`'s job. */
export function parseGoldRoll(raw: string | null | undefined): GoldRoll | null {
  if (typeof raw !== "string") return null;
  const m = /^([rt])((?:\.\d{1,6}){1,10})$/.exec(raw);
  if (!m) return null;
  const nums = m[2]!.slice(1).split(".").map(Number);
  if (m[1] === "t") return nums.length === 1 ? { kind: "typed", total: nums[0]! } : null;
  return nums.length <= MAX_DICE ? { kind: "rolled", dice: nums } : null;
}

// ---------------------------------------------------------------- the basket

/** One line of what the player is buying. */
export interface BasketLine {
  itemId: string;
  quantity: number;
}

export const MAX_BASKET_LINES = 200;
export const MAX_QUANTITY = 99;

/** Draft text: `id:qty,id:qty` (ids are lowercase slugs, so they hold neither ":" nor ","). */
export function encodeBasket(basket: readonly BasketLine[]): string {
  return basket.filter((l) => l.quantity > 0).map((l) => `${l.itemId}:${l.quantity}`).join(",");
}

/** Reads `encodeBasket` text. Unreadable parts are skipped, a repeated id adds up, and it never throws. */
export function parseBasket(raw: string | null | undefined): BasketLine[] {
  if (typeof raw !== "string" || raw === "") return [];
  const out: BasketLine[] = [];
  for (const part of raw.split(",").slice(0, MAX_BASKET_LINES)) {
    const m = /^((?:pack\.)?[a-z0-9][a-z0-9_-]{0,199}):(\d{1,3})$/.exec(part);
    if (!m) continue;
    const quantity = Math.min(Number(m[2]), MAX_QUANTITY);
    if (quantity < 1) continue;
    const same = out.find((l) => l.itemId === m[1]);
    if (same) same.quantity = Math.min(same.quantity + quantity, MAX_QUANTITY);
    else out.push({ itemId: m[1]!, quantity });
  }
  return out;
}

/** The basket with one item's quantity set (0 removes the line). Other lines keep their order; a new line goes last. */
export function withQuantity(basket: readonly BasketLine[], itemId: string, quantity: number): BasketLine[] {
  const q = Math.max(0, Math.min(MAX_QUANTITY, Math.floor(quantity)));
  const has = basket.some((l) => l.itemId === itemId);
  if (!has) return q > 0 ? [...basket, { itemId, quantity: q }] : [...basket];
  return basket.flatMap((l) => (l.itemId !== itemId ? [l] : q > 0 ? [{ itemId, quantity: q }] : []));
}

// ---------------------------------------------------------------- the shop

/** What the shop needs to know about an item of the item list. */
export interface ShopItem {
  id: string;
  name: string;
  /** The item list's category key (`weapon`, `armor`, `shield`, `adventuring-gear`, ...). */
  category: string;
  costGp: number;
  /** The weapon record this item is, from the item's own link (its id can differ from the item's). Null when it is not a weapon. */
  weaponId: string | null;
  /** The armour or shield record this item is, from the item's own link (its id can differ from the item's). Null when it is not armour. */
  armorId: string | null;
  /** Set for an equipment pack: the item set's id and what is inside. Its `id` is then `packBasketId(itemSetId)`. */
  pack?: { itemSetId: string; contents: readonly EquipmentItemEntry[] };
}

/**
 * A pack's id in the shop and the basket. Item sets and items are separate tables, so their ids could be the same; a record id cannot
 * hold a ".", so this prefix can never be mistaken for an item.
 */
const PACK_PREFIX = "pack.";
export const packBasketId = (itemSetId: string): string => `${PACK_PREFIX}${itemSetId}`;

/** The shop's rows for the packs that have contents recorded (from `BuilderOptionsResponse.packs`). One with no price gets 0, so it is not sold. */
export function packShopItems(
  sets: readonly { summary: { id: string; name: string }; facts: readonly { kind: string; costGp?: number; entries?: readonly EquipmentItemEntry[] }[] | null }[],
): ShopItem[] {
  const out: ShopItem[] = [];
  for (const s of sets) {
    const f = s.facts?.find((x) => x.kind === "packContents");
    if (f?.entries) out.push({ id: packBasketId(s.summary.id), name: s.summary.name, category: "equipment-pack", costGp: f.costGp ?? 0, weaponId: null, armorId: null, pack: { itemSetId: s.summary.id, contents: f.entries } });
  }
  return out;
}

/** What to call a basket line whose item is not in the list any more. */
export const basketName = (itemId: string): string => (itemId.startsWith(PACK_PREFIX) ? itemId.slice(PACK_PREFIX.length) : itemId);

/** Whole copper pieces from a gp price (0.1 gp is 10 cp). */
export const gpToCopper = (gp: number): number => Math.round(gp * 100);

/** "47 gp 5 sp", "5 sp 3 cp", "0 gp". Negative amounts get a minus sign. */
export function formatCopper(cp: number): string {
  const sign = cp < 0 ? "-" : "";
  const n = Math.abs(Math.round(cp));
  const gp = Math.floor(n / 100);
  const sp = Math.floor((n % 100) / 10);
  const c = n % 10;
  const parts = [gp > 0 ? `${gp} gp` : "", sp > 0 ? `${sp} sp` : "", c > 0 ? `${c} cp` : ""].filter(Boolean);
  return parts.length === 0 ? "0 gp" : `${sign}${parts.join(" ")}`;
}

/**
 * The table and record id of an item's own weapon or armour record, for the stat line and for wearing. Follows the item's structured
 * `armorId` / `weaponId` links (the record id is not always the item's id); an item with neither falls back to its category and own id.
 * The link is trusted as it stands: one that points outside the loaded builder documents simply shows no stat line and cannot be worn.
 */
export function shopRecord(item: Pick<ShopItem, "id" | "category" | "weaponId" | "armorId">): { ref: EquipmentTable; itemId: string } {
  if (item.armorId !== null) return { ref: "armor", itemId: item.armorId };
  if (item.weaponId !== null) return { ref: "weapons", itemId: item.weaponId };
  return { ref: shopTable(item.category), itemId: item.id };
}

/** The table an item list category belongs to, for the stat line when an item has no record link. */
export function shopTable(category: string): EquipmentTable {
  if (category === "weapon") return "weapons";
  if (category === "armor" || category === "shield") return "armor";
  return "items";
}

export type ShopGroup = "packs" | "weapons" | "armour" | "gear" | "tools" | "other";

/** Shop groups in display order, with their words. */
export const SHOP_GROUPS: readonly { id: ShopGroup; label: string }[] = [
  { id: "packs", label: "Equipment packs" },
  { id: "weapons", label: "Weapons" },
  { id: "armour", label: "Armour and shields" },
  { id: "gear", label: "Adventuring gear" },
  { id: "tools", label: "Tools" },
  { id: "other", label: "Other" },
];

/** Which shop group an item list category belongs to (anything unlisted is "other"). */
export function shopGroupOf(category: string): ShopGroup {
  if (category === "equipment-pack") return "packs";
  if (category === "weapon" || category === "ammunition") return "weapons";
  if (category === "armor" || category === "shield") return "armour";
  if (category === "adventuring-gear") return "gear";
  if (category === "tools") return "tools";
  return "other";
}

/** Items the shop can sell: those with a listed price. */
export const isBuyable = (i: Pick<ShopItem, "costGp">): boolean => gpToCopper(i.costGp) > 0;

export interface ShopLine {
  itemId: string;
  quantity: number;
  /** The item's name; null when the item is no longer in the list. */
  name: string | null;
  category: string | null;
  weaponId: string | null;
  armorId: string | null;
  unitCp: number;
  lineCp: number;
  pack?: ShopItem["pack"];
}

export interface Shop {
  lines: ShopLine[];
  spentCp: number;
  /** Gold left in copper; negative when the basket costs more than the gold. */
  leftCp: number;
  over: boolean;
  /** Basket lines whose item is not in the item list (or has no price) any more. They stay in the basket and cost nothing here. */
  gone: ShopLine[];
}

/**
 * The basket priced against the item list and the gold. Nothing is dropped: an item missing from the list is a `gone` line (kept, costing
 * nothing) for the player to remove; a basket over budget is `over` (kept) for the player to trim.
 * Null while the item list is not loaded and the basket has something in it (nothing can be priced yet).
 */
export function priceBasket(basket: readonly BasketLine[], items: readonly ShopItem[] | null, budgetCp: number): Shop | null {
  if (items === null && basket.length > 0) return null;
  const byId = new Map((items ?? []).map((i) => [i.id, i] as const));
  const lines: ShopLine[] = basket.map((l) => {
    const item = byId.get(l.itemId);
    const unitCp = item && isBuyable(item) ? gpToCopper(item.costGp) : 0;
    return { itemId: l.itemId, quantity: l.quantity, ...(item?.pack ? { pack: item.pack } : {}), name: item?.name ?? null, category: item?.category ?? null, weaponId: item?.weaponId ?? null, armorId: item?.armorId ?? null, unitCp, lineCp: unitCp * l.quantity };
  });
  const spentCp = lines.reduce((a, l) => a + l.lineCp, 0);
  return { lines, spentCp, leftCp: budgetCp - spentCp, over: spentCp > budgetCp, gone: lines.filter((l) => l.name === null || l.unitCp === 0) };
}

/** Whether one more of an item fits in what is left. */
export const canAfford = (shop: Pick<Shop, "leftCp">, item: Pick<ShopItem, "costGp">): boolean => isBuyable(item) && gpToCopper(item.costGp) <= shop.leftCp;

// ---------------------------------------------------------------- the result

/** Where bought items, the gold left over and the step's problems are tagged from (one tag for the whole purchase). */
export const GOLD_ORIGIN_OWNER = "Bought";

export interface GoldInputs {
  sources: EquipmentSources;
  level: number;
  roll: GoldRoll | null;
  basket: readonly BasketLine[];
  /** The item list, or null while it is not loaded. */
  items: readonly ShopItem[] | null;
  /** True when loading the item list failed (then `items` stays null). */
  itemsFailed?: boolean;
}

/**
 * The starting equipment when the player takes gold: no class or background groups, no pouch gold, the bought items and the gold left.
 * Same shape as `startingEquipment`, so the sheet shows it the same way. Null when the class has no recorded wealth (gold cannot be taken).
 * `complete` is true when the gold is set and the basket is sound (not over budget, nothing gone); buying itself is optional.
 */
export function goldEquipment(i: GoldInputs): StartingEquipment | null {
  const wealth = wealthOf(i.sources.cls, i.level);
  if (!wealth) return null;
  const checked = checkGoldRoll(wealth, i.roll);
  const problems: string[] = [];
  if (!checked.ok) {
    problems.push(checked.reason === "doesNotFit" ? `Your saved gold roll does not fit ${wealthText(wealth)} (the class may have changed). Roll or type it in again.` : "Roll or type in your starting gold.");
    return { groups: [], items: [], gold: [], progress: { picked: 0, total: 1 }, complete: false, mode: "gold", shop: null, wealth, problems };
  }
  const source = rollText(wealth, i.roll!, checked.gp);
  const origin: EquipmentOrigin = { role: "gold", owner: GOLD_ORIGIN_OWNER, feature: `Bought with starting gold (${source})` };
  const shop = priceBasket(i.basket, i.items, checked.cp);
  const items: EquipmentItem[] = [];
  if (shop) {
    for (const l of shop.lines) {
      if (l.name === null || l.unitCp === 0) continue;
      if (l.pack) {
        items.push({ name: l.name, quantity: l.quantity, ref: "item_sets", itemId: l.pack.itemSetId, origin, pack: true, contents: l.pack.contents, pending: false });
        continue;
      }
      const rec = shopRecord({ id: l.itemId, category: l.category!, weaponId: l.weaponId, armorId: l.armorId });
      items.push({ name: l.name, quantity: l.quantity, ref: rec.ref, itemId: rec.itemId, origin, pack: false, contents: null, pending: false });
    }
    for (const g of shop.gone) problems.push(g.name === null ? `${basketName(g.itemId)} is not in the item list any more. Take it out of what you are buying.` : `${g.name} has no price any more. Take it out of what you are buying.`);
    if (shop.over) problems.push(`You are buying ${formatCopper(-shop.leftCp)} more than your gold. Take something out.`);
  } else if (i.basket.length > 0) {
    // The bought items cannot be shown or priced without the item list: say so, rather than quietly losing them.
    problems.push(i.itemsFailed ? "The item list could not be loaded. Reload the page to try again." : "The item list is still loading");
  }
  const gold: PouchGold[] = shop ? [{ gp: Math.floor(Math.max(0, shop.leftCp) / 100), cp: Math.max(0, shop.leftCp), origin: { role: "gold", owner: GOLD_ORIGIN_OWNER, feature: origin.feature } }] : [];
  const complete = shop !== null && problems.length === 0;
  return { groups: [], items, gold, progress: { picked: 1, total: 1 }, complete, mode: "gold", shop, wealth, problems };
}
