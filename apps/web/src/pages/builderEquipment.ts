import { GOLD_ORIGIN_OWNER, describeEntry, formatCopper, itemStatLine, joinOr, slotOf, unavailableText, type ArmorStats, type EquipmentData, type CheckedGroup, type EquipmentGroup, type EquipmentItem, type EquipmentWeapon, type TrinketTable, type RollTableData, type ShopItem, type StartingEquipment } from "@table-forge/core";
import type { BackgroundEquipmentEntry, EquipmentItemEntry } from "@table-forge/shared";
import { distinctTitles, joinAnd } from "./builderPicks.js";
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

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** `describeEntry`, reading on from "<owner>:" or "or". */
const entryWords = (e: BackgroundEquipmentEntry, data: EquipmentData) => describeEntry(e, data).replace("Roll for ", "roll for ").replace(/^The tool you pick/, "the tool you pick");

/** What is to be picked (and rolled) in a group with only one option, or null when it asks for nothing. */
function toPick(entries: readonly BackgroundEquipmentEntry[], data: EquipmentData): string | null {
  const picks: string[] = [];
  const rolls: string[] = [];
  for (const e of entries) {
    const s = slotOf(e, data);
    if (s.type === "roll") rolls.push(entryWords(e, data));
    // A set of items is named by its record ("Arcane focus"), so it needs an article; "a martial weapon" already has one.
    else if (s.type === "pick") picks.push(s.of !== "group" ? s.label : s.quantity > 1 ? `${s.quantity} × ${lowerFirst(s.label)}` : `${/^[aeiou]/i.test(s.label) ? "an" : "a"} ${lowerFirst(s.label)}`);
  }
  const parts = [...(picks.length > 0 ? [`pick ${joinAnd(picks)}`] : []), ...rolls];
  return parts.length > 0 ? joinAnd(parts) : null;
}

/**
 * The words naming each group and what it is for, for example "Zorp-knight: Zorp axe or a simple weapon", by group id. No two are the same:
 * where the short words collide every entry is named, and groups that still read alike are numbered.
 */
export function groupTitles(groups: readonly CheckedGroup[], data: EquipmentData): Map<string, string> {
  const every = (entries: readonly BackgroundEquipmentEntry[]) => joinAnd(entries.map((e) => entryWords(e, data)));
  const long = ({ group }: CheckedGroup) => `${group.ownerName}: ${joinOr(group.options.map((o) => every(o.entries)))}`;
  const short = (c: CheckedGroup) => {
    const { options, ownerName } = c.group;
    if (options.length === 1) return `${ownerName}: ${toPick(options[0]!.entries, data) ?? "your items"}`;
    const firsts = options.map((o) => entryWords(o.entries[0]!, data));
    // Two options starting the same way would read "X or X".
    return new Set(firsts).size < firsts.length ? long(c) : `${ownerName}: ${joinOr(firsts)}`;
  };
  return distinctTitles(groups, (c) => c.group.id, short, long);
}

/** The entries of the option in force. */
const entriesOf = (c: CheckedGroup) => (c.option === null ? [] : c.group.options[c.option]!.entries);

/** The words naming the option in force. */
export const optionText = (c: CheckedGroup, data: EquipmentData): string => joinAnd(entriesOf(c).map((e) => entryWords(e, data)));

type AnyOf = Extract<BackgroundEquipmentEntry, { kind: "anyOf" }>["of"];

/** "a martial weapon", "2 simple weapons". */
const anyOfText = (of: AnyOf, quantity: number, data: EquipmentData): string => describeEntry({ kind: "anyOf", of, quantity }, data);

export interface SlotsLeft {
  /** The selects and rolls still empty, named for that number. */
  label: string;
  count: number;
  /** Set when they are all one kind of thing, so that groups asking for the same kind can be added up. */
  kind?: string;
  plural?: (n: number) => string;
  /** Two entries read the same and cannot be added up, so none is named. */
  unnamed: boolean;
  /** A list or table did not load, so there is no control to pick from. */
  failed: boolean;
}

/** What the option in force still has room for: every stored pick or roll takes its place, a bad one too (that is a fix, not a pick). */
export function slotsLeft(c: CheckedGroup, data: EquipmentData): SlotsLeft {
  const kinds = new Map<AnyOf, number>();
  const others: string[] = [];
  let count = 0;
  let failed = false;
  entriesOf(c).forEach((e, index) => {
    const s = slotOf(e, data);
    if (s.type !== "pick" && s.type !== "roll") return;
    const n = (s.type === "pick" ? s.count : 1) - (c.slots.find((x) => x.index === index)?.picks.length ?? 0);
    if (n <= 0) return;
    if (s.failed) {
      failed = true;
      return;
    }
    count += n;
    if (e.kind === "anyOf") kinds.set(e.of, (kinds.get(e.of) ?? 0) + n);
    else others.push(s.type === "roll" ? entryWords(e, data) : toPick([e], data)!.replace(/^pick /, ""));
  });
  const names = [...[...kinds].map(([of, n]) => anyOfText(of, n, data)), ...others];
  const of = kinds.size === 1 && others.length === 0 ? [...kinds.keys()][0] : undefined;
  const same = of ? { kind: of, plural: (n: number) => anyOfText(of, n, data) } : {};
  return { label: joinAnd(names), count, ...same, unnamed: new Set(names).size < names.length, failed };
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
export function equipmentEntries(eq: StartingEquipment, has: { cls: boolean; background: boolean }, data: EquipmentData): SheetEntry[] {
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
    itemStats.push(itemStatLine(i.ref, i.itemId, data));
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
  const named = groupTitles(eq.groups, data);
  const titles = [...waiting.map((c) => named.get(c.group.id)!), ...eq.problems];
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
