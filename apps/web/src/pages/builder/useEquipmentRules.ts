import { useMemo, useState } from "react";
import { normaliseWeaponProperties, type ArmorStats, type EquipmentWeapon, type RollTableData, type ShopItem, type TrinketTable } from "@table-forge/core";
import { getItemSet, getRollTable, listArmor, listItems, listRollTables, listWeapons } from "../../api/rules.js";
import { useApi } from "../../hooks/useApi.js";
import { BUILDER_DOCUMENTS } from "../builderLogic.js";
import type { WeaponCategories } from "../builderSheet.js";

const PAGE_SIZE = 100;

/**
 * Everything loaded so far: entries are added as they arrive and never taken away. So a choice that stops needing some data does not
 * change what is handed on, which would look like data arriving (and stop the sheet glowing for that choice).
 */
function useKeptEntries<V>(loaded: ReadonlyMap<string, V> | null, empty: ReadonlyMap<string, V>): ReadonlyMap<string, V> {
  const [kept, setKept] = useState(empty);
  if (loaded && [...loaded.keys()].some((k) => !kept.has(k))) setKept(new Map([...kept, ...loaded]));
  return kept;
}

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

interface LoadedTables {
  tables: Map<string, RollTableData>;
  failed: Set<string>;
}

/** Each roll table by id. A table that cannot be loaded is listed in `failed` and left out of `tables`. */
async function loadRollTables(ids: readonly string[], signal: AbortSignal): Promise<LoadedTables> {
  const out: LoadedTables = { tables: new Map(), failed: new Set() };
  await Promise.all(
    ids.map(async (id) => {
      try {
        const r = await getRollTable(id, signal);
        out.tables.set(id, { name: r.data.name, dice: r.data.dice, rows: r.data.rows });
      } catch {
        if (signal.aborted) throw new Error("aborted");
        out.failed.add(id);
      }
    }),
  );
  return out;
}

const NO_TABLES: ReadonlyMap<string, RollTableData> = new Map();

/** The given roll tables (empty while loading) and the ids of those that could not be loaded. Nothing is fetched for an empty list. */
export function useRollTables(ids: readonly string[]): { tables: ReadonlyMap<string, RollTableData>; failed: ReadonlySet<string> } {
  const key = [...ids].sort().join(",");
  const state = useApi((s): Promise<LoadedTables> => (key === "" ? Promise.resolve({ tables: new Map(), failed: new Set() }) : loadRollTables(key.split(","), s)), `builder-roll-tables-${key}`);
  const tables = useKeptEntries(state.status === "ok" ? state.data.tables : null, NO_TABLES);
  const failed = useMemo(() => {
    if (key === "") return NO_FAILED;
    if (state.status === "ok") return state.data.failed;
    return state.status === "error" ? new Set(key.split(",")) : NO_FAILED;
  }, [state, key]);
  return useMemo(() => ({ tables, failed }), [tables, failed]);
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
  return useKeptEntries(state.status === "ok" ? state.data : null, NO_ARMOR);
}

const NO_GROUPS: ReadonlyMap<string, readonly { id: string; name: string }[]> = new Map();
const NO_FAILED: ReadonlySet<string> = new Set();

/** The items of the given item-set groups (empty while loading) and the ids of the groups that could not be loaded. Nothing is fetched for an empty list. */
export function useItemGroups(ids: readonly string[]): { groups: ReadonlyMap<string, readonly { id: string; name: string }[]>; failed: ReadonlySet<string> } {
  const key = [...ids].sort().join(",");
  const state = useApi((s): Promise<LoadedGroups> => (key === "" ? Promise.resolve({ groups: new Map(), failed: new Set() }) : loadGroups(key.split(","), s)), `builder-groups-${key}`);
  const groups = useKeptEntries(state.status === "ok" ? state.data.groups : null, NO_GROUPS);
  const failed = useMemo(() => {
    if (key === "") return NO_FAILED;
    if (state.status === "ok") return state.data.failed;
    // The whole request failing (it should not: each group is caught) counts every group as failed.
    return state.status === "error" ? new Set(key.split(",")) : NO_FAILED;
  }, [state, key]);
  return useMemo(() => ({ groups, failed }), [groups, failed]);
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
  // Once loaded the list is kept, also while gold is off again (see `useKeptEntries`).
  const [items, setItems] = useState<readonly ShopItem[] | null>(null);
  if (items === null && state.status === "ok" && state.data !== null) setItems(state.data);
  const failed = enabled && items === null && state.status === "error";
  return useMemo(() => (items !== null ? { items, failed: false } : failed ? { items: null, failed: true } : NO_SHOP), [items, failed]);
}

/**
 * The trinket table of the builder's documents (the first by id when there are several): null when the viewer can see none, "failed" when
 * there is one but it cannot be loaded. A failing list request throws: whether there is a table is then not known.
 */
async function loadTrinketTable(signal: AbortSignal): Promise<RollTableData | "failed" | null> {
  const ids: string[] = [];
  for (const document of BUILDER_DOCUMENTS) {
    for (let page = 1; ; page++) {
      const r = await listRollTables({ category: "trinket", document, page, pageSize: PAGE_SIZE }, signal);
      ids.push(...r.items.map((t) => t.id));
      if (page >= r.totalPages) break;
    }
  }
  const id = ids.sort()[0];
  if (id === undefined) return null;
  try {
    const r = await getRollTable(id, signal);
    return { name: r.data.name, dice: r.data.dice, rows: r.data.rows };
  } catch {
    if (signal.aborted) throw new Error("aborted");
    return "failed";
  }
}

const TRINKET_LOADING: TrinketTable = { status: "loading" };
const TRINKET_NONE: TrinketTable = { status: "none" };
const TRINKET_FAILED: TrinketTable = { status: "failed" };
const TRINKET_LIST_FAILED: TrinketTable = { status: "failed", list: true };

/** The table for the free trinket: fetched only when `enabled`. The answer (a failure too) is kept, so that it never looks like data arriving again. */
export function useTrinketTable(enabled: boolean): TrinketTable {
  const state = useApi((s) => (enabled ? loadTrinketTable(s) : Promise.resolve(undefined)), `builder-trinket-${enabled}`);
  const [kept, setKept] = useState<TrinketTable | null>(null);
  if (kept === null && state.status === "ok" && state.data !== undefined) setKept(state.data === null ? TRINKET_NONE : state.data === "failed" ? TRINKET_FAILED : { status: "loaded", table: state.data });
  if (kept === null && state.status === "error") setKept(TRINKET_LIST_FAILED);
  return kept ?? TRINKET_LOADING;
}
