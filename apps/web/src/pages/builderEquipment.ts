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

/** `describeEntry`, reading on from "<owner>:" or "or". */
const entryWords = (e: BackgroundEquipmentEntry, data: EquipmentData) => describeEntry(e, data).replace("Roll for ", "roll for ").replace(/^The tool you pick/, "the tool you pick");

/** A set of items is named by its record, which may be plural ("Holy Symbols"): the name is kept as recorded, with no article. */
const oneOf = (s: { label: string; quantity: number }) => `${s.quantity > 1 ? s.quantity : "one"} of: ${s.label}`;

/** What is to be picked (and rolled) in a group with only one option, or null when it asks for nothing. */
function toPick(entries: readonly BackgroundEquipmentEntry[], data: EquipmentData): string | null {
  const picks: string[] = [];
  const sets: string[] = [];
  const rolls: string[] = [];
  for (const e of entries) {
    const s = slotOf(e, data);
    if (s.type === "roll") rolls.push(entryWords(e, data));
    else if (s.type === "pick") (s.of === "group" ? sets : picks).push(s.of === "group" ? oneOf(s) : s.label);
  }
  // The sets come last, so that nothing reads as part of the name after their colon.
  const all = [...picks, ...sets];
  const parts = [...(all.length > 0 ? [`pick ${joinAnd(all)}`] : []), ...rolls];
  return parts.length > 0 ? joinAnd(parts) : null;
}

const every = (entries: readonly BackgroundEquipmentEntry[], data: EquipmentData) => joinAnd(entries.map((e) => entryWords(e, data)));

/** What a group is for, without whose it is: `short` names each option by its first entry, `long` names everything. */
function groupWords({ group }: CheckedGroup, data: EquipmentData): { short: string; long: string } {
  const { options } = group;
  const long = joinOr(options.map((o) => every(o.entries, data)));
  if (options.length === 1) return { short: toPick(options[0]!.entries, data) ?? "your items", long };
  const firsts = options.map((o) => entryWords(o.entries[0]!, data));
  // Two options starting the same way would read "X or X".
  return { short: new Set(firsts).size < firsts.length ? long : joinOr(firsts), long };
}

/**
 * The words naming each group and what it is for, for example "Zorp-knight: Zorp axe or a simple weapon", by group id. No two are the same:
 * where the short words collide every entry is named, and groups that still read alike are numbered.
 */
export function groupTitles(groups: readonly CheckedGroup[], data: EquipmentData): Map<string, string> {
  const titled = (c: CheckedGroup, which: "short" | "long") => `${c.group.ownerName}: ${groupWords(c, data)[which]}`;
  return distinctTitles(groups, (c) => c.group.id, (c) => titled(c, "short"), (c) => titled(c, "long"));
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** A group's question in its own words, for one that is not all weapons, armour or packs. */
export function namedQuestion(c: CheckedGroup, data: EquipmentData): { short: string; long: string } {
  const { options } = c.group;
  if (options.length > 1) {
    const words = groupWords(c, data);
    return { short: `${capital(words.short)}?`, long: `${capital(words.long)}?` };
  }
  const slots = options[0]!.entries.map((e) => slotOf(e, data));
  const picks = slots.filter((s) => s.type === "pick");
  const sets = picks.filter((s) => s.of === "group");
  let ask: string;
  if (picks.length === 0) ask = slots.some((s) => s.type === "tool") ? "Which tool do you want?" : `${capital(every(options[0]!.entries, data))}?`;
  else if (sets.length === 0) ask = `Which ${joinAnd(picks.map((s) => s.label.replace(/^an? /, "")))}?`;
  else ask = `${joinAnd(picks.map((s) => capital(s.label)))}: which ${picks.length > 1 ? "ones" : "one"}?`;
  return { short: ask, long: ask };
}

/** The entries of the option in force. */
const entriesOf = (c: CheckedGroup) => (c.option === null ? [] : c.group.options[c.option]!.entries);

/** Whether an entry asks for a pick or a roll (a tool that follows the background can be changed, so it counts). */
const asksFor = (e: BackgroundEquipmentEntry, data: EquipmentData): boolean => {
  const type = slotOf(e, data).type;
  return type !== "fixed" && type !== "pack";
};

/** Whether a group is something to ask the player: a choice between options, a pick or a roll, or something wrong that has to be seen. */
export const isQuestion = (c: CheckedGroup, data: EquipmentData): boolean => c.group.options.length > 1 || c.problems.length > 0 || c.group.options[0]!.entries.some((e) => asksFor(e, data));

/** What the player gets without choosing anything: the plain items of the groups that have only one option. */
export function alsoGet(groups: readonly CheckedGroup[], data: EquipmentData): string[] {
  return groups.flatMap((c) =>
    // A group with something wrong shows its own items, beside what is wrong.
    c.group.options.length > 1 || (c.problems.length > 0 && !c.group.options[0]!.entries.some((e) => asksFor(e, data))) ? [] : c.group.options[0]!.entries.filter((e) => !asksFor(e, data)).map((e) => describeEntry(e, data)),
  );
}

export type QuestionKind = "weapon" | "armour" | "pack" | "roll" | "other";

function entryKind(e: BackgroundEquipmentEntry, data: EquipmentData): QuestionKind {
  if (e.kind === "anyOf") return e.of === "musicalInstrument" || e.of === "artisansTools" ? "other" : "weapon";
  if (e.kind === "rollOnTable") return "roll";
  if (e.kind !== "item") return "other";
  if (e.ref === "weapons") return "weapon";
  if (e.ref === "armor") return "armour";
  return slotOf(e, data).type === "pack" ? "pack" : "other";
}

/** What a group's question is about, from its recorded entries: of all its options, or (with only one) of what is to be picked. */
export function questionKind(c: CheckedGroup, data: EquipmentData): QuestionKind {
  const { options } = c.group;
  const all = options.flatMap((o) => o.entries);
  const asked = options.length === 1 ? all.filter((e) => asksFor(e, data)) : all;
  const kinds = new Set((asked.length > 0 ? asked : all).map((e) => entryKind(e, data)));
  const only = kinds.size === 1 ? [...kinds][0]! : "other";
  // Choosing between options is never only a roll.
  return only === "roll" && options.length > 1 ? "other" : only;
}

const ORDINALS = ["First", "Second", "Third", "Fourth"];

/** The name of the list for the `n`th pick of an entry: "Martial weapon", "Second martial weapon". */
export function positionLabel(entry: BackgroundEquipmentEntry, slot: { label: string; count: number }, n: number): string {
  // A set of items has one pick, under its record's name as recorded.
  if (entry.kind !== "anyOf") return slot.label;
  const one = describeEntry({ kind: "anyOf", of: entry.of, quantity: 1 }, NO_DATA).replace(/^an? /, "");
  if (slot.count === 1) return one.charAt(0).toUpperCase() + one.slice(1);
  return ORDINALS[n] ? `${ORDINALS[n]} ${one}` : `${one.charAt(0).toUpperCase() + one.slice(1)} ${n + 1}`;
}

/** The words for "any weapon" need no rules data beyond an empty set. */
const NO_DATA: EquipmentData = { weapons: null, packs: new Map(), groups: new Map(), weaponTraining: { categories: [], specific: [] }, armorTraining: [], backgroundTools: [] };

/** The words naming the option in force. */
export const optionText = (c: CheckedGroup, data: EquipmentData): string => joinAnd(entriesOf(c).map((e) => entryWords(e, data)));

type AnyOf = Extract<BackgroundEquipmentEntry, { kind: "anyOf" }>["of"];

/** "a martial weapon", "2 simple weapons". */
const anyOfText = (of: AnyOf, quantity: number, data: EquipmentData): string => describeEntry({ kind: "anyOf", of, quantity }, data);

export interface SlotsLeft {
  /** The selects and rolls still empty, named for that number. */
  label: string;
  count: number;
  /** The words when it is the only thing left, where `label` alone would not read. */
  say?: string;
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
  const sets: string[] = [];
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
    else if (s.type === "pick" && s.of === "group") {
      sets.push(oneOf(s));
      others.push(s.quantity > 1 ? `${s.quantity} × ${s.label}` : s.label);
    } else others.push(s.type === "roll" ? entryWords(e, data) : s.label);
  });
  const names = [...[...kinds].map(([of, n]) => anyOfText(of, n, data)), ...others];
  const of = kinds.size === 1 && others.length === 0 ? [...kinds.keys()][0] : undefined;
  const same = of ? { kind: of, plural: (n: number) => anyOfText(of, n, data) } : {};
  // Among other things a set's name stands alone; on its own it is "Choose one of: ...".
  const say = count === 1 && sets.length === 1 ? { say: `Choose ${sets[0]}` } : {};
  return { label: joinAnd(names), count, ...same, ...say, unnamed: new Set(names).size < names.length, failed };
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
