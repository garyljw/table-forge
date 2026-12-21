import { useMemo } from "react";
import { normaliseWeaponProperties, type ArmorStats, type EquipmentWeapon, type ShopItem } from "@table-forge/core";
import { getItemSet, listArmor, listItems, listWeapons } from "../../api/rules.js";
import { useApi } from "../../hooks/useApi.js";
import { BUILDER_DOCUMENTS } from "../builderLogic.js";
import type { WeaponCategories } from "../builderSheet.js";

const PAGE_SIZE = 100;

/** Every weapon of the builder's documents. Pages are fetched until all are read. */
async function loadWeapons(signal: AbortSignal): Promise<EquipmentWeapon[]> {
  const out: EquipmentWeapon[] = [];
  for (const document of BUILDER_DOCUMENTS) {
    for (let page = 1; ; page++) {
      const r = await listWeapons({ document, page, pageSize: PAGE_SIZE }, signal);
      for (const w of r.items) {
        const p = normaliseWeaponProperties(w.properties);
        out.push({ id: w.id, name: w.name, category: w.category, kind: w.kind, damageDice: w.damageDice, damageType: w.damageType, properties: w.properties === null ? null : p.properties, versatileDice: p.versatileDice, range: w.range ?? null });
      }
      if (page >= r.totalPages) break;
    }
  }
  return out;
}

/** Every armour record's category, AC stats, Strength requirement and Stealth penalty by id, from the builder's documents. */
async function loadArmor(signal: AbortSignal): Promise<Map<string, ArmorStats>> {
  const out = new Map<string, ArmorStats>();
  for (const document of BUILDER_DOCUMENTS) {
    for (let page = 1; ; page++) {
      const r = await listArmor({ document, page, pageSize: PAGE_SIZE }, signal);
      for (const a of r.items) out.set(a.id, { category: a.category, acBase: a.acBase, addsDexModifier: a.addsDexModifier, dexModifierCap: a.dexModifierCap, strengthRequired: a.strengthRequired, stealthDisadvantage: a.stealthDisadvantage });
      if (page >= r.totalPages) break;
    }
  }
  return out;
}

interface LoadedGroups {
  groups: Map<string, readonly { id: string; name: string }[]>;
  /** Ids of the groups whose request failed. They are never put in `groups` (not even as an empty list). */
  failed: Set<string>;
}

/** The items of each item-set group, by group id. A group that cannot be loaded is listed in `failed` and left out of `groups`. */
async function loadGroups(ids: readonly string[], signal: AbortSignal): Promise<LoadedGroups> {
  const out: LoadedGroups = { groups: new Map(), failed: new Set() };
  await Promise.all(
    ids.map(async (id) => {
      try {
        const r = await getItemSet(id, signal);
        out.groups.set(id, r.data.items.map((i) => ({ id: i.id, name: i.name })));
      } catch {
        if (signal.aborted) throw new Error("aborted");
        out.failed.add(id);
      }
    }),
  );
  return out;
}

/** The weapons the viewer can see (null while they load or if loading fails), and whether loading failed. */
export function useWeapons(): { weapons: readonly EquipmentWeapon[] | null; failed: boolean } {
  const state = useApi(loadWeapons, "builder-weapons");
  return useMemo(() => ({ weapons: state.status === "ok" ? state.data : null, failed: state.status === "error" }), [state]);
}

/** Each weapon's category by id, for the "already have" marks. */
export function weaponCategoriesOf(weapons: readonly EquipmentWeapon[] | null): WeaponCategories {
  return new Map((weapons ?? []).map((w) => [w.id, w.category]));
}

const NO_ARMOR: ReadonlyMap<string, ArmorStats> = new Map();

/** The armour categories and AC stats by id, once loaded and only when `enabled` (nothing is fetched until then). */
export function useArmorCategories(enabled: boolean): ReadonlyMap<string, ArmorStats> {
  const state = useApi((s) => (enabled ? loadArmor(s) : Promise.resolve(NO_ARMOR as Map<string, ArmorStats>)), `builder-armor-${enabled}`);
  return state.status === "ok" ? state.data : NO_ARMOR;
}

const NO_GROUPS: ReadonlyMap<string, readonly { id: string; name: string }[]> = new Map();
const NO_FAILED: ReadonlySet<string> = new Set();

/** The items of the given item-set groups (empty while loading) and the ids of the groups that could not be loaded. Nothing is fetched for an empty list. */
export function useItemGroups(ids: readonly string[]): { groups: ReadonlyMap<string, readonly { id: string; name: string }[]>; failed: ReadonlySet<string> } {
  const key = [...ids].sort().join(",");
  const state = useApi((s): Promise<LoadedGroups> => (key === "" ? Promise.resolve({ groups: new Map(), failed: new Set() }) : loadGroups(key.split(","), s)), `builder-groups-${key}`);
  return useMemo(() => {
    // Nothing to load: the same empty values every time (so "data arrived" never fires for an empty list).
    if (key === "") return { groups: NO_GROUPS, failed: NO_FAILED };
    if (state.status === "ok") return { groups: state.data.groups, failed: state.data.failed };
    // The whole request failing (it should not: each group is caught) counts every group as failed.
    if (state.status === "error") return { groups: NO_GROUPS, failed: new Set(key.split(",")) };
    return { groups: NO_GROUPS, failed: NO_FAILED };
  }, [state, key]);
}

/** Every item of the item list from the builder's documents (weapons and armour included; each carries the id of its own weapon or armour record, which can differ from the item id). */
async function loadShopItems(signal: AbortSignal): Promise<ShopItem[]> {
  const out: ShopItem[] = [];
  for (const document of BUILDER_DOCUMENTS) {
    for (let page = 1; ; page++) {
      const r = await listItems({ document, page, pageSize: PAGE_SIZE }, signal);
      for (const i of r.items) out.push({ id: i.id, name: i.name, category: i.category, costGp: i.costGp, weaponId: i.weaponId, armorId: i.armorId });
      if (page >= r.totalPages) break;
    }
  }
  return out;
}

const NO_SHOP: { items: readonly ShopItem[] | null; failed: boolean } = { items: null, failed: false };

/** The item list for the shop: fetched only when `enabled` (gold mode is on), null until it arrives. */
export function useShopItems(enabled: boolean): { items: readonly ShopItem[] | null; failed: boolean } {
  const state = useApi((s) => (enabled ? loadShopItems(s) : Promise.resolve(null)), `builder-shop-${enabled}`);
  return useMemo(() => {
    if (!enabled) return NO_SHOP;
    if (state.status === "ok") return { items: state.data, failed: false };
    return state.status === "error" ? { items: null, failed: true } : NO_SHOP;
  }, [state, enabled]);
}
