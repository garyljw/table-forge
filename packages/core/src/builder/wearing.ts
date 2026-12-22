import type { EquipmentTable } from "@table-forge/shared";
import { armorClass, type ArmorClassInput, type ArmorClassResult, type WornPiece } from "./armorClass.js";
import type { ArmorStats } from "./equipmentStats.js";

/**
 * What the character wears. The player picks the armour and whether the shield is carried, from the armour and shields they own
 * (starting equipment or bought). With no pick, the best combination that raises no warning is used. Pure and tested.
 */

/** The armour and shields among the items, by record. */
export interface Wearables {
  /** Armour (light, medium or heavy), in item order. */
  armors: WornPiece[];
  /** Shields, in item order. Only the first is ever worn (a character carries one). */
  shields: WornPiece[];
  /** Armour-table items whose record is not loaded, so they cannot be worn yet (names, once each). */
  unknown: string[];
}

/** The armour table's items among `items`, split into armour and shields by their record. An item with no record id is not armour the app knows. */
export function wearablesOf(items: readonly { ref: EquipmentTable | null; itemId: string | null; name: string }[], statsOf: (id: string) => ArmorStats | undefined): Wearables {
  const out: Wearables = { armors: [], shields: [], unknown: [] };
  const seen = new Set<string>();
  for (const i of items) {
    if (i.ref !== "armor" || i.itemId === null || seen.has(i.itemId)) continue;
    seen.add(i.itemId);
    const stats = statsOf(i.itemId);
    if (!stats) out.unknown.push(i.name);
    else (stats.category === "shield" ? out.shields : out.armors).push({ id: i.itemId, name: i.name, stats });
  }
  return out;
}

/**
 * The player's picks. `armorId` is a record id, "none" (wears nothing) or null (not chosen); `shield` is null when not chosen.
 * `main` and `off` are what is in each hand: a weapon record id or "none" (empty), absent or null when not chosen (see `hands.ts`).
 */
export interface WearingChoice {
  armorId: string | null;
  shield: boolean | null;
  main?: string | null;
  off?: string | null;
}

export const NO_WEARING_CHOICE: WearingChoice = { armorId: null, shield: null };

const draftId = (raw: string | null | undefined): string | null => {
  const v = (raw ?? "").trim();
  return v === "" || v.length > 200 ? null : v;
};

/** Reads the draft keys `wa`, `ws`, `hm` and `ho`. Anything else is "not chosen". */
export function parseWearing(wa: string | null | undefined, ws: string | null | undefined, hm?: string | null, ho?: string | null): WearingChoice {
  const main = draftId(hm);
  const off = draftId(ho);
  return { armorId: draftId(wa), shield: ws === "1" ? true : ws === "0" ? false : null, ...(main ? { main } : {}), ...(off ? { off } : {}) };
}

/** The draft values for a pick (undefined removes a key). */
export function encodeWearing(c: WearingChoice): { wa: string | undefined; ws: string | undefined; hm: string | undefined; ho: string | undefined } {
  return { wa: c.armorId ?? undefined, ws: c.shield === null ? undefined : c.shield ? "1" : "0", hm: c.main ?? undefined, ho: c.off ?? undefined };
}

export interface Wearing {
  armor: WornPiece | null;
  shield: WornPiece | null;
  /** True when the player picked this (and it is still valid), false when it is the default. */
  armorChosen: boolean;
  shieldChosen: boolean;
  result: ArmorClassResult;
}

const WEIGHT: Record<string, number> = { light: 1, medium: 2, heavy: 3 };

/**
 * What is worn: the player's valid picks, and the best default for what they did not pick. A pick that is not an owned armour (stale or
 * hand-edited) counts as not picked. Best = fewest warnings, then highest Armour Class, then no armour, then lighter armour, then no shield.
 * Combinations whose Armour Class cannot be worked out come last.
 */
export function resolveWearing(choice: WearingChoice, owned: Pick<Wearables, "armors" | "shields">, base: Omit<ArmorClassInput, "armor" | "shield">): Wearing {
  const pickedArmor = choice.armorId === "none" ? "none" : (owned.armors.find((a) => a.id === choice.armorId) ?? null);
  const armorOptions: (WornPiece | null)[] = pickedArmor === "none" ? [null] : pickedArmor ? [pickedArmor] : [null, ...owned.armors];
  const shield = owned.shields[0] ?? null;
  const shieldOptions: (WornPiece | null)[] = !shield ? [null] : choice.shield === true ? [shield] : choice.shield === false ? [null] : [null, shield];
  let best: { armor: WornPiece | null; shield: WornPiece | null; result: ArmorClassResult } | null = null;
  const rank = (c: NonNullable<typeof best>) => [
    c.result.messages.filter((m) => m.kind === "warning").length,
    c.result.total === null ? 1 : 0,
    -(c.result.total ?? 0),
    c.armor ? 1 : 0,
    c.armor?.stats ? (categoryRank(c.armor.stats.category)) : 0,
    c.shield ? 1 : 0,
  ];
  for (const a of armorOptions) {
    for (const s of shieldOptions) {
      const cand = { armor: a, shield: s, result: armorClass({ ...base, armor: a, shield: s }) };
      if (best === null || lexLess(rank(cand), rank(best))) best = cand;
    }
  }
  const chosen = best!;
  return { ...chosen, armorChosen: pickedArmor !== null, shieldChosen: shield !== null && choice.shield !== null };
}

function categoryRank(category: string): number {
  return WEIGHT[category] ?? 0;
}

function lexLess(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}
