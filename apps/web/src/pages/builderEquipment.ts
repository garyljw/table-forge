import { GOLD_ORIGIN_OWNER, formatCopper, itemStatLine, unavailableText, type ArmorStats, type EquipmentData, type CheckedGroup, type EquipmentGroup, type EquipmentItem, type EquipmentWeapon, type TrinketTable, type RollTableData, type ShopItem, type StartingEquipment } from "@table-forge/core";
import type { EquipmentItemEntry } from "@table-forge/shared";
import type { SheetEntry, SourceTag } from "./builderSheet.js";

/** The rules data the Equipment step needs besides the picked records: the weapons and armour the viewer can see, the packs and the item-set groups. */
export interface EquipmentEnv {
  /** Null while the weapons are not loaded. */
  weapons: readonly EquipmentWeapon[] | null;
  armors: ReadonlyMap<string, ArmorStats>;
  /** The item sets that are equipment packs (with contents recorded), by id. */
  packs: ReadonlyMap<string, readonly EquipmentItemEntry[]>;
  /** The items of the item-set groups loaded so far, by group id. */
  groups: ReadonlyMap<string, readonly { id: string; name: string }[]>;
  /** What could not be loaded: the weapons, and the item-set groups by id. A failed group is never in `groups`. */
  failed: { weapons: boolean; groups: ReadonlySet<string>; rollTables?: ReadonlySet<string> };
  /** The roll tables loaded so far, by id (only those the background's equipment names). */
  rollTables?: ReadonlyMap<string, RollTableData>;
  /** The table for the free trinket; not there counts as still loading. */
  trinket?: TrinketTable;
  /** The item list for the shop ("gold instead"): null until loaded (it is fetched only once gold is taken), and whether loading failed. */
  shop: { items: readonly ShopItem[] | null; failed: boolean };
}

export const NO_EQUIPMENT_ENV: EquipmentEnv = { weapons: null, armors: new Map(), packs: new Map(), groups: new Map(), failed: { weapons: false, groups: new Set() }, shop: { items: null, failed: false } };

/** The ids of the item sets the picked groups name that are not packs: each is a group to load (an arcane focus, a holy symbol). */
export function itemSetGroupIds(groups: readonly EquipmentGroup[], packs: ReadonlyMap<string, unknown>): string[] {
  const ids = new Set<string>();
  for (const g of groups) for (const o of g.options) for (const e of o.entries) if (e.kind === "item" && e.ref === "item_sets" && e.itemId !== null && !packs.has(e.itemId)) ids.add(e.itemId);
  return [...ids].sort();
}

/** The ids of the roll tables the background's equipment groups name. */
export function rollTableIds(groups: readonly EquipmentGroup[]): string[] {
  const ids = new Set<string>();
  for (const g of groups) if (g.role === "background") for (const o of g.options) for (const e of o.entries) if (e.kind === "rollOnTable") ids.add(e.tableId);
  return [...ids].sort();
}

/** The words naming a group and where it comes from, for example "Zorp-knight: choose one". */
export function groupTitle(c: CheckedGroup): string {
  return c.group.options.length > 1 ? `${c.group.ownerName}: choose one` : `${c.group.ownerName}: make your picks`;
}

/** "3 × Zorp rope", or just the name for one. */
export const itemText = (i: Pick<EquipmentItem, "name" | "quantity">): string => (i.quantity > 1 ? `${i.quantity} × ${i.name}` : i.name);

/** The same for an entry of a pack's contents. */
export const contentText = (e: EquipmentItemEntry): string => itemText(e);

/** One sentence for each thing wrong with a group's stored picks. */
export function problemTexts(c: CheckedGroup): string[] {
  return c.problems.map((p) => {
    switch (p.reason) {
      case "noSuchOption":
        return "The saved choice is not one of the options any more — choose again.";
      case "notAllowed":
        return `${unavailableText({ available: false, missing: p.missing })}, so this option cannot be used — choose another.`;
      case "badRoll":
        return p.dice ? `Your saved roll of ${p.value} does not fit ${p.dice}. Roll or type it in again.` : "Your saved roll could not be read. Roll or type it in again.";
      case "notAnOption": {
        const label = c.slots.find((s) => s.index === p.slot)?.picks.find((x) => x.value === p.value)?.label ?? p.value;
        return `${label} is not one of the choices any more — pick another.`;
      }
    }
  });
}

const ROLE_STEP = { class: "class", background: "background", gold: "equipment", free: "equipment" } as const;

/**
 * The sheet's Equipment box and its "still to choose" note. `has` says whether a class and a background are picked, for the empty wording.
 * Items are listed in order, then the pouch gold; a pack carries its contents (null when none are recorded).
 */
export function equipmentEntries(eq: StartingEquipment, has: { cls: boolean; background: boolean }, data?: Pick<EquipmentData, "weapons" | "armorStatsOf">): SheetEntry[] {
  const items: string[] = [];
  const itemTags: SourceTag[][] = [];
  const itemDim: boolean[] = [];
  const itemContents: (string[] | null)[] = [];
  const itemStats: (string | null)[] = [];
  const from: string[] = [];
  for (const i of eq.items) {
    const text = itemText(i);
    items.push(text);
    itemTags.push([{ text: i.origin.owner, step: ROLE_STEP[i.origin.role] }]);
    itemDim.push(i.pending);
    itemContents.push(i.pack && i.contents ? i.contents.map(contentText) : null);
    itemStats.push(data ? itemStatLine(i.ref, i.itemId, data) : null);
    const rolled = i.rolled
      ? `; rolled ${i.rolled.number}${i.rolled.table ? ` on the ${i.rolled.table} table` : i.rolled.failed ? "; the table could not be loaded" : "; the table is still loading"}`
      : "";
    from.push(`${text} (${i.origin.role === "gold" || i.origin.role === "free" ? i.origin.feature : `${i.origin.owner}, ${i.origin.feature}`}${rolled}${i.followsBackground ? "; the tool from your Background pick" : ""}${i.pending ? "; not picked yet" : ""})`);
  }
  for (const g of eq.gold) {
    const text = formatCopper(g.cp);
    items.push(text);
    itemTags.push([{ text: g.origin.owner, step: ROLE_STEP[g.origin.role] }]);
    itemDim.push(false);
    itemContents.push(null);
    itemStats.push(null);
    from.push(`${text} (${g.origin.role === "gold" ? `left over; ${g.origin.feature}` : `${g.origin.owner}, ${g.origin.feature}`})`);
  }
  const tags: SourceTag[] = [];
  for (const t of itemTags.flat()) if (!tags.some((x) => x.text === t.text && x.step === t.step)) tags.push(t);
  const none = !has.cls && !has.background ? "Your starting equipment comes from your class and background. Pick them to see it." : "No equipment yet. Choose in the Equipment step.";
  const main: SheetEntry = {
    key: "equipment",
    label: "Equipment",
    kind: "text",
    text: items.length > 0 ? items.join(", ") : "—",
    items,
    itemTags,
    itemDim,
    itemContents,
    itemStats,
    tags,
    explain: items.length > 0 ? `Equipment: ${from.join("; ")}.` : none,
  };
  const waiting = eq.groups.filter((c) => !c.complete);
  // In gold mode there are no groups; what is left to fix (gold not set, over budget, an item gone) is listed instead.
  const titles = [...waiting.map(groupTitle), ...eq.problems];
  const pending: SheetEntry = {
    key: "equipmentChoices",
    label: "Equipment to choose",
    kind: "text",
    text: titles.length > 0 ? titles.join("; ") : "—",
    items: titles,
    itemTags: [...waiting.map((c) => [{ text: c.group.ownerName, step: ROLE_STEP[c.group.role] }]), ...eq.problems.map(() => [{ text: GOLD_ORIGIN_OWNER, step: "equipment" as const }])],
    tags: [],
    explain: titles.length > 0 ? `Still to choose: ${titles.join("; ")}. Pick them in the Equipment step.` : "No equipment choices are waiting.",
  };
  return [main, pending];
}
