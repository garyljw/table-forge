import type { BackgroundEquipmentEntry, BackgroundFact, ClassFact, EquipmentItemEntry, EquipmentKind, EquipmentTable, ToolCategory } from "@table-forge/shared";
import { encodePicks, parsePicks, type ChoiceSource } from "./choices.js";
import { TOOLS_BY_CATEGORY } from "./srdLists.js";
import { type ArmorStats, weaponDetailLine } from "./equipmentStats.js";
import { rollFits, rowText, type RollTableData } from "./tableRoll.js";
import type { Shop, Wealth } from "./gold.js";
import { joinOr } from "./tools.js";
import type { ArmorTraining, WeaponCategory, WeaponTrainingResult } from "./training.js";

/**
 * Starting equipment: the class's and the background's choice groups, the player's picks, and the items that result.
 * Pure and built only from recorded facts (never from rules prose). Names are the records' names; wording for the screen is the caller's job.
 *
 * Everything the player ends up with comes out of ONE function, `startingEquipment`. A later "gold instead" choice replaces its
 * result (it does not change how groups, picks or items are worked out), so that is the seam to bypass.
 */

export type EquipmentRole = "class" | "background";

/** Where an item or a gold amount came from: the class or background, its name, and the fact's own source name. */
export interface EquipmentOrigin {
  /** "gold" is for what the player buys with starting gold (see `gold.ts`). */
  role: EquipmentRole | "gold" | "free";
  owner: string;
  feature: string;
}

/** One weapon the player can pick, from the weapon records they can see. */
export interface EquipmentWeapon {
  id: string;
  name: string;
  category: WeaponCategory;
  kind: "melee" | "ranged";
  /** Damage, for the stat line beside the name (optional: a weapon without it just shows no stats). */
  damageDice?: string;
  damageType?: string | null;
  /** Normalised property keys (see `normaliseWeaponProperties`), for the attack lines. Null when the weapon's properties could not be read (not recorded). */
  properties?: readonly string[] | null;
  /** The two-handed die of a versatile weapon ("1d10"), when recorded as a plain die. */
  versatileDice?: string | null;
  /** Ammunition or thrown range in feet. */
  range?: { normalFeet: number; longFeet: number } | null;
}

/** What the starting equipment needs to know besides the facts. */
export interface EquipmentData {
  /** The visible weapons, or null while they are not loaded (weapon picks then cannot be listed or checked). */
  weapons: readonly EquipmentWeapon[] | null;
  /** An armour record's category, when known. Unknown armour never blocks an option (see `optionAvailability`). */
  armorCategoryOf?: (armorId: string) => "light" | "medium" | "heavy" | "shield" | null | undefined;
  /** An armour record's stats, when known, for the stat line beside its name. */
  armorStatsOf?: (armorId: string) => ArmorStats | undefined;
  /** The item sets that are equipment packs (they have `packContents` facts), by id, with their contents. */
  packs: ReadonlyMap<string, readonly EquipmentItemEntry[]>;
  /** For each item set that is a group of alternatives (an arcane focus, a holy symbol), its items. An id that is missing is not loaded yet. */
  groups: ReadonlyMap<string, readonly { id: string; name: string }[]>;
  /** What failed to load (so a missing list is "could not be loaded", not "still loading"): the weapons, and the ids of item-set groups. */
  loadFailed?: { weapons: boolean; groups: ReadonlySet<string>; rollTables?: ReadonlySet<string> };
  /** The roll tables that `rollOnTable` entries name, by id. An id that is missing is not loaded yet (or failed). */
  rollTables?: ReadonlyMap<string, RollTableData>;
  weaponTraining: WeaponTrainingResult;
  armorTraining: readonly ArmorTraining[];
  /** The tool picked for each of the background's tool picks, in order (null when not picked yet), with the categories it is picked from. */
  backgroundTools: readonly { name: string | null; categories: readonly ToolCategory[] }[];
}

/** The packs of `BuilderOptionsResponse.packs` that have contents recorded, as `EquipmentData.packs` wants them. */
export function packContentsById(sets: readonly { summary: { id: string }; facts: readonly { kind: string; entries?: readonly EquipmentItemEntry[] }[] | null }[]): Map<string, readonly EquipmentItemEntry[]> {
  const out = new Map<string, readonly EquipmentItemEntry[]>();
  for (const s of sets) {
    const f = s.facts?.find((x) => x.kind === "packContents");
    if (f?.entries) out.set(s.summary.id, f.entries);
  }
  return out;
}

/** The tool picks of a background in order, each with its pick (valid picks only; null for one not made). `picksOf` gives the valid picks of a fact index. */
export function backgroundToolPicks(
  background: ChoiceSource<BackgroundFact> | null | undefined,
  picksOf: (factIndex: number) => readonly string[],
): { name: string | null; categories: readonly ToolCategory[] }[] {
  const out: { name: string | null; categories: readonly ToolCategory[] }[] = [];
  (background?.facts ?? []).forEach((f, index) => {
    if (f.kind !== "toolChoice") return;
    const picks = picksOf(index);
    for (let i = 0; i < f.count; i++) out.push({ name: picks[i] ?? null, categories: f.categories });
  });
  return out;
}

// ---------------------------------------------------------------- groups

export interface EquipmentOption {
  entries: readonly BackgroundEquipmentEntry[];
  /** True when the book allows this option only for a character proficient with what it names. */
  ifProficient: boolean;
}

/** One choice group (one starting-equipment fact). A group with one option needs no choice. */
export interface EquipmentGroup {
  /** `${recordId}#${factIndex}`, stable. */
  id: string;
  role: EquipmentRole;
  ownerName: string;
  /** The fact's own source name (for example "Equipment"). */
  sourceName: string;
  options: readonly EquipmentOption[];
}

export interface EquipmentSources {
  cls?: ChoiceSource<ClassFact> | null;
  background?: ChoiceSource<BackgroundFact> | null;
}

/** Every choice group of the class (facts at or below `level`), then the background, in order. */
export function equipmentGroups(sources: EquipmentSources, level: number): EquipmentGroup[] {
  const out: EquipmentGroup[] = [];
  (sources.cls?.facts ?? []).forEach((f, index) => {
    if (f.kind !== "startingEquipment" || f.level > level) return;
    out.push({ id: `${sources.cls!.id}#${index}`, role: "class", ownerName: sources.cls!.name, sourceName: f.source.name, options: f.options.map((o) => ({ entries: o.entries, ifProficient: o.ifProficient === true })) });
  });
  (sources.background?.facts ?? []).forEach((f, index) => {
    if (f.kind !== "startingEquipment") return;
    out.push({ id: `${sources.background!.id}#${index}`, role: "background", ownerName: sources.background!.name, sourceName: f.source.name, options: f.options.map((o) => ({ entries: o.entries, ifProficient: false })) });
  });
  return out;
}

/** The gold the background gives with its equipment (`pouchGold`), with where it came from. */
export interface PouchGold {
  /** Whole gold pieces. */
  gp: number;
  /** The same amount in copper pieces (so silver and copper show properly: 0.1 gp is 10 cp). */
  cp: number;
  origin: EquipmentOrigin;
}

export function pouchGold(background: ChoiceSource<BackgroundFact> | null | undefined): PouchGold[] {
  const out: PouchGold[] = [];
  for (const f of background?.facts ?? []) if (f.kind === "pouchGold") out.push({ gp: f.gp, cp: f.gp * 100, origin: { role: "background", owner: background!.name, feature: f.source.name } });
  return out;
}

// ---------------------------------------------------------------- slots

export interface SubOption {
  /** What is stored in the draft: a record id, or a tool name. */
  value: string;
  label: string;
  /** A short stat line to show beside the label (a weapon's damage), when known. It is display only and never stored. */
  stats?: string;
}

/** What one entry of an option is, once the data is known. */
export type Slot =
  /** A plain item (also an item with no record). */
  | { type: "fixed"; name: string; quantity: number; ref: EquipmentTable; itemId: string | null }
  /** An equipment pack: one line that opens to its contents (null when no contents are recorded). */
  | { type: "pack"; name: string; quantity: number; itemId: string; contents: readonly EquipmentItemEntry[] | null }
  /** The player picks `count` of `options` (null while the list is not loaded, or when it could not be: see `failed`). `of` says what kind of record the values are. */
  | { type: "pick"; of: "weapon" | "tool" | "group"; label: string; count: number; quantity: number; options: readonly SubOption[] | null; failed: boolean }
  /** An item that is the tool picked in the Background step; the player may override it with another pick (at most one). */
  | { type: "tool"; pick: number; background: string | null; label: string; options: readonly SubOption[] }
  /** One random result from a roll table. The stored pick is the number rolled; `table` is null while it loads, or when it could not be (see `failed`). */
  | { type: "roll"; tableId: string; label: string; quantity: number; table: RollTableData | null; failed: boolean };

/** "Roll for a trinket", from the entry's own label. */
export function rollLabel(label: string): string {
  const word = label.toLowerCase();
  return `Roll for ${/^[aeiou]/.test(word) ? "an" : "a"} ${word}`;
}

const KIND: Record<EquipmentKind, { one: string; many: string }> = {
  simpleWeapon: { one: "simple weapon", many: "simple weapons" },
  simpleMeleeWeapon: { one: "simple melee weapon", many: "simple melee weapons" },
  martialWeapon: { one: "martial weapon", many: "martial weapons" },
  martialMeleeWeapon: { one: "martial melee weapon", many: "martial melee weapons" },
  musicalInstrument: { one: "musical instrument", many: "musical instruments" },
  artisansTools: { one: "type of artisan's tools", many: "types of artisan's tools" },
};

const kindOptions = (of: EquipmentKind, data: EquipmentData): SubOption[] | null => {
  if (of === "musicalInstrument") return TOOLS_BY_CATEGORY.musicalInstrument.map((n) => ({ value: n, label: n }));
  if (of === "artisansTools") return TOOLS_BY_CATEGORY.artisansTools.map((n) => ({ value: n, label: n }));
  if (data.weapons === null) return null;
  const category: WeaponCategory = of.startsWith("martial") ? "martial" : "simple";
  const melee = of.endsWith("MeleeWeapon");
  return data.weapons.filter((w) => w.category === category && (!melee || w.kind === "melee")).map((w) => {
    const stats = weaponDetailLine(w);
    return stats ? { value: w.id, label: w.name, stats } : { value: w.id, label: w.name };
  });
};

const toolOptions = (categories: readonly ToolCategory[]): SubOption[] => [...new Set(categories.flatMap((c) => TOOLS_BY_CATEGORY[c]))].map((n) => ({ value: n, label: n }));

/** The slot for one entry. An item set that is not a recorded pack and has two or more items is a group to pick one item from; any other item set stays a plain line. */
export function slotOf(entry: BackgroundEquipmentEntry, data: EquipmentData): Slot {
  if (entry.kind === "anyOf") {
    const of = entry.of === "musicalInstrument" || entry.of === "artisansTools" ? "tool" : "weapon";
    return { type: "pick", of, label: entry.quantity === 1 ? `a ${KIND[entry.of].one}` : `${entry.quantity} ${KIND[entry.of].many}`, count: entry.quantity, quantity: 1, options: kindOptions(entry.of, data), failed: of === "weapon" && data.weapons === null && data.loadFailed?.weapons === true };
  }
  if (entry.kind === "followsToolChoice") {
    const tool = data.backgroundTools[entry.pick];
    return { type: "tool", pick: entry.pick, background: tool?.name ?? null, label: tool?.name ?? "The tool you pick in the Background step", options: toolOptions(tool?.categories ?? []) };
  }
  if (entry.kind === "rollOnTable") {
    const table = data.rollTables?.get(entry.tableId) ?? null;
    return { type: "roll", tableId: entry.tableId, label: entry.name, quantity: entry.quantity, table, failed: table === null && data.loadFailed?.rollTables?.has(entry.tableId) === true };
  }
  if (entry.ref === "item_sets" && entry.itemId !== null) {
    const contents = data.packs.get(entry.itemId);
    if (contents) return { type: "pack", name: entry.name, quantity: entry.quantity, itemId: entry.itemId, contents };
    const items = data.groups.get(entry.itemId);
    // Unknown (still loading): wait for the list. Known but with fewer than two items: nothing to choose between, so a plain line.
    // A group that failed to load is never treated as empty: the pick stays unmade (`failed`) so the player sees why.
    if (items === undefined) return { type: "pick", of: "group", label: entry.name, count: 1, quantity: entry.quantity, options: null, failed: data.loadFailed?.groups.has(entry.itemId) === true };
    if (items.length >= 2) return { type: "pick", of: "group", label: entry.name, count: 1, quantity: entry.quantity, options: items.map((i) => ({ value: i.id, label: i.name })), failed: false };
  }
  return { type: "fixed", name: entry.name, quantity: entry.quantity, ref: entry.ref, itemId: entry.itemId };
}

/** Words for an entry on an option button: "2 × Zorp axe", "a martial weapon", "Your tool". */
export function describeEntry(entry: BackgroundEquipmentEntry, data: EquipmentData): string {
  const s = slotOf(entry, data);
  switch (s.type) {
    case "fixed":
    case "pack":
      return s.quantity > 1 ? `${s.quantity} × ${s.name}` : s.name;
    case "pick":
      return s.of === "group" && s.quantity > 1 ? `${s.quantity} × ${s.label}` : s.label;
    case "tool":
      return s.label;
    case "roll":
      return s.quantity > 1 ? `${s.quantity} × ${rollLabel(s.label)}` : rollLabel(s.label);
  }
}

// ---------------------------------------------------------------- picks

/** The player's pick for one group: the option (null for none yet) and the sub-picks, each for one entry (slot) of the option. */
export interface EquipmentPick {
  option: number | null;
  /** `at` is the position of the pick within its entry (which select it was made in). Without it (older drafts) the picks fill the positions in order. */
  subs: { slot: number; value: string; at?: number }[];
}
export type EquipmentPicks = Record<string, EquipmentPick>;

/** Draft text: `groupId=<option>,<slot>[.<position>]:<value>,...;...`, using the same percent-encoded form as the other picks. A group with nothing picked is left out. */
export function encodeEquipmentPicks(picks: EquipmentPicks): string {
  const map: Record<string, string[]> = {};
  for (const [id, p] of Object.entries(picks)) {
    if (p.option === null && p.subs.length === 0) continue;
    map[id] = [...(p.option === null ? [] : [String(p.option)]), ...p.subs.map((s) => `${s.slot}${s.at === undefined ? "" : `.${s.at}`}:${s.value}`)];
  }
  return encodePicks(map);
}

/** Reads `encodeEquipmentPicks` text. Anything unreadable is skipped, and it never throws. */
export function parseEquipmentPicks(raw: string | null | undefined): EquipmentPicks {
  const out: EquipmentPicks = {};
  for (const [id, values] of Object.entries(parsePicks(raw))) {
    let option: number | null = null;
    const subs: EquipmentPick["subs"] = [];
    values.forEach((v, i) => {
      if (i === 0 && /^\d{1,3}$/.test(v)) {
        option = Number(v);
        return;
      }
      const m = /^(\d{1,3})(?:\.(\d{1,2}))?:(.+)$/.exec(v);
      if (m) subs.push(m[2] === undefined ? { slot: Number(m[1]), value: m[3]! } : { slot: Number(m[1]), value: m[3]!, at: Number(m[2]) });
    });
    out[id] = { option, subs };
  }
  return out;
}

/** Drops picks whose group no longer exists (the class or background changed). This is the only removal. */
export function pruneEquipmentOrphans(groups: readonly EquipmentGroup[], picks: EquipmentPicks): EquipmentPicks {
  const ids = new Set(groups.map((g) => g.id));
  return Object.fromEntries(Object.entries(picks).filter(([id]) => ids.has(id)));
}

// ---------------------------------------------------------------- availability

/** Whether an option may be chosen. `missing` names the training it needs and the character lacks (for example "martial weapons"). */
export interface Availability {
  available: boolean;
  missing: string[];
}

const ARMOR_WORDS = { light: "light armour", medium: "medium armour", heavy: "heavy armour", shields: "shields" } as const;

/**
 * An option marked `ifProficient` is only available when the character is trained in everything it names: a weapon (its category, or that
 * weapon on its own), "any weapon of a category" (the category), armour (its category). When what an entry needs cannot be told (a weapon or
 * armour record that is not loaded or has no id, or an item that is not a weapon or armour), that entry does not block the option.
 */
export function optionAvailability(option: EquipmentOption, data: EquipmentData): Availability {
  if (!option.ifProficient) return { available: true, missing: [] };
  const missing: string[] = [];
  const need = (text: string) => void (missing.includes(text) || missing.push(text));
  const hasWeaponCategory = (c: WeaponCategory) => data.weaponTraining.categories.some((x) => x.category === c);
  for (const e of option.entries) {
    if (e.kind === "anyOf") {
      if (e.of === "musicalInstrument" || e.of === "artisansTools") continue;
      const c: WeaponCategory = e.of.startsWith("martial") ? "martial" : "simple";
      if (!hasWeaponCategory(c)) need(`${c} weapons`);
    } else if (e.kind === "item" && e.itemId !== null && e.ref === "weapons") {
      const category = data.weapons?.find((w) => w.id === e.itemId)?.category;
      if (category && !hasWeaponCategory(category) && !data.weaponTraining.specific.some((w) => w.weaponId === e.itemId)) need(`${category} weapons`);
    } else if (e.kind === "item" && e.itemId !== null && e.ref === "armor") {
      const c = data.armorCategoryOf?.(e.itemId);
      const key = c === "shield" ? "shields" : c;
      if (key && !data.armorTraining.some((a) => a.armor === key)) need(ARMOR_WORDS[key]);
    }
  }
  return { available: missing.length === 0, missing };
}

/** "Needs training in martial weapons" (the one wording of the reason an option is not available). */
export const unavailableText = (a: Availability): string => `Needs training in ${joinOr(a.missing)}`;

// ---------------------------------------------------------------- checking

export type EquipmentProblem =
  /** The stored option number is not an option of the group any more. */
  | { reason: "noSuchOption"; option: number }
  /** The chosen option needs training the character does not have (any more). */
  | { reason: "notAllowed"; option: number; missing: string[] }
  /** A stored sub-pick is not one of the entry's choices (any more). */
  | { reason: "notAnOption"; slot: number; value: string }
  /** A stored roll is not a number the table's die can give (`dice` is null when the value is not a number at all). */
  | { reason: "badRoll"; slot: number; value: string; dice: string | null };

/** The sub-picks of one entry of the chosen option, as stored, each marked valid or not. */
export interface CheckedSlot {
  index: number;
  slot: Slot;
  /** How many picks the entry asks for (0 for an entry that needs none; for a tool that follows the background, an override is optional). */
  needed: number;
  /** The picks as stored (at most `needed`, in position order), each with its position (`at`, which select it belongs to) and its label (the value itself when it is not a listed choice). */
  picks: { value: string; label: string; valid: boolean; at: number }[];
}

export interface CheckedGroup {
  group: EquipmentGroup;
  /** The option in force: the picked one, or the only one when the group has just one; null when none is chosen yet or the stored one does not exist. */
  option: number | null;
  /** Whether each option may be chosen. */
  availability: Availability[];
  /** The entries of the chosen option (empty when none). */
  slots: CheckedSlot[];
  problems: EquipmentProblem[];
  /** Stored table rolls that the chosen option does not use (another option's, kept so that coming back shows the same result). They give nothing. */
  kept: EquipmentPick["subs"];
  /** Picks still to make in the chosen option. */
  missing: number;
  /** True when an allowed option is chosen, with every pick made and none flagged. */
  complete: boolean;
}

/**
 * Checks every group against the picks. Nothing is removed for being invalid: a pick that is no longer allowed or no longer a choice is
 * flagged in `problems` (and gives no item) so the player can fix it. Picks beyond what an entry asks for are ignored. The one exception:
 * in a group with one option, picks saved under another option number belonged to another option and are dropped.
 */
export function checkEquipment(groups: readonly EquipmentGroup[], picks: EquipmentPicks, data: EquipmentData): Record<string, CheckedGroup> {
  const out: Record<string, CheckedGroup> = {};
  for (const group of groups) {
    const saved = picks[group.id];
    // With one option there is nothing to choose, so it is in force whatever number was stored. Picks saved under another number
    // belonged to another option: they are dropped, so that an old roll is never read against a new table.
    const one = group.options.length === 1;
    const stored = one && saved && saved.option !== null && saved.option !== 0 ? undefined : saved;
    const availability = group.options.map((o) => optionAvailability(o, data));
    const problems: EquipmentProblem[] = [];
    let option: number | null = one ? 0 : (stored?.option ?? null);
    if (option !== null && (option < 0 || option >= group.options.length)) {
      problems.push({ reason: "noSuchOption", option });
      option = null;
    }
    const slots: CheckedSlot[] = [];
    let missing = 0;
    if (option !== null) {
      const a = availability[option]!;
      if (!a.available) problems.push({ reason: "notAllowed", option, missing: a.missing });
      group.options[option]!.entries.forEach((entry, index) => {
        const slot = slotOf(entry, data);
        const needed = slot.type === "pick" ? slot.count : slot.type === "tool" || slot.type === "roll" ? 1 : 0;
        const optionList = slot.type === "pick" || slot.type === "tool" ? slot.options : null;
        // Each pick keeps its position; a pick without one (an older draft) takes the first free position. A second pick for a position is ignored.
        const mine = (stored?.subs ?? []).filter((s) => s.slot === index);
        const atPos = new Map<number, string>();
        for (const s of mine) if (s.at !== undefined && s.at < needed && !atPos.has(s.at)) atPos.set(s.at, s.value);
        const free = Array.from({ length: needed }, (_, k) => k).filter((k) => !atPos.has(k));
        for (const s of mine) if (s.at === undefined) {
          const k = free.shift();
          if (k === undefined) break;
          atPos.set(k, s.value);
        }
        const picked = [...atPos.entries()].sort((a, b) => a[0] - b[0]).map(([at, value]) => {
          const s = { value };
          if (slot.type === "roll") {
            // A table that is not loaded cannot judge a number, so a number stands for now; anything else is never a roll.
            const valid = rollFits(s.value, slot.table);
            if (!valid) problems.push({ reason: "badRoll", slot: index, value: s.value, dice: slot.table?.dice ?? null });
            return { value: s.value, label: s.value, valid, at };
          }
          // A list that is not loaded cannot judge a value, so the value stands for now.
          const found = optionList?.find((o) => o.value === s.value);
          const valid = optionList === null || found !== undefined;
          if (!valid) problems.push({ reason: "notAnOption", slot: index, value: s.value });
          return { value: s.value, label: found?.label ?? s.value, valid, at };
        });
        // A tool that follows the background needs no pick of its own.
        if (slot.type === "pick" || slot.type === "roll") missing += Math.max(0, needed - picked.filter((p) => p.valid).length);
        slots.push({ index, slot, needed: slot.type === "tool" ? 1 : needed, picks: picked });
      });
    }
    const kept = (stored?.subs ?? []).filter(
      (s) => rollTableAt(group, s.slot) !== null && rollFits(s.value, null) && (option === null || !needsPick(group.options[option]!.entries[s.slot], data)),
    );
    out[group.id] = { group, option, availability, slots, problems, kept, missing, complete: option !== null && problems.length === 0 && missing === 0 };
  }
  return out;
}

// ---------------------------------------------------------------- changing option

/** The one table rolled on at this position by any option of the group, or null when none does, or options disagree (a number could then be misread). */
function rollTableAt(group: EquipmentGroup, slot: number): string | null {
  const ids = new Set(group.options.flatMap((o) => { const e = o.entries[slot]; return e?.kind === "rollOnTable" ? [e.tableId] : []; }));
  return ids.size === 1 ? [...ids][0]! : null;
}

/** Whether an entry takes a pick of its own (no entry at all takes none). */
function needsPick(entry: BackgroundEquipmentEntry | undefined, data: EquipmentData): boolean {
  if (!entry) return false;
  const type = slotOf(entry, data).type;
  return type !== "fixed" && type !== "pack";
}

/**
 * The pick after choosing option `next` (null: putting the choice back). Other sub-picks start again, but a table roll is kept wherever it
 * cannot be taken for another entry's pick: where the new option rolls on that table, or needs no pick at that position.
 */
export function optionPick(c: CheckedGroup, next: number | null, data: EquipmentData): EquipmentPick {
  const rolls = [...c.kept, ...c.slots.filter((s) => s.slot.type === "roll").flatMap((s) => s.picks.map((p) => ({ slot: s.index, value: p.value, at: p.at })))];
  const subs = rolls.filter((s) => {
    const table = rollTableAt(c.group, s.slot);
    if (table === null) return false;
    const entry = next === null ? undefined : c.group.options[next]?.entries[s.slot];
    return (entry?.kind === "rollOnTable" && entry.tableId === table) || !needsPick(entry, data);
  });
  return { option: next, subs };
}

// ---------------------------------------------------------------- result

/** One thing the character starts with. */
export interface EquipmentItem {
  name: string;
  quantity: number;
  /** The rules table the item is in, when known. */
  ref: EquipmentTable | null;
  itemId: string | null;
  origin: EquipmentOrigin;
  /** True for an equipment pack. */
  pack: boolean;
  /** A pack's contents; null when none are recorded, or for an item that is not a pack. */
  contents: readonly EquipmentItemEntry[] | null;
  /** True for the tool that follows the Background step's pick when nothing is picked there yet. */
  pending: boolean;
  /** For a rolled item: the number, the table's name (null while it is not loaded) and whether loading it failed. */
  rolled?: { number: number; table: string | null; failed: boolean };
  /** For the tool that follows the Background step's pick: true while it is the background's own pick, false when overridden in this step. */
  followsBackground?: boolean;
}

export interface StartingEquipment {
  groups: CheckedGroup[];
  /** The items of every group that has a valid option, in group order. A group with a problem gives only its valid parts (never a not-allowed option). */
  items: EquipmentItem[];
  gold: PouchGold[];
  /** Groups complete, of all groups. */
  progress: { picked: number; total: number };
  /** True when there is at least one group, or none at all, and every group is complete. */
  complete: boolean;
  /** "equipment" for the class and background packages; "gold" when the player took gold instead (`gold.ts`, which fills the fields below). */
  mode: "equipment" | "gold";
  /** Gold mode: the basket priced against the gold (null when not in gold mode, or while the item list loads). */
  shop: Shop | null;
  /** Gold mode: the class's starting wealth. */
  wealth: Wealth | null;
  /** Gold mode: what the player has to fix (gold not set, over budget, an item gone). Empty in equipment mode. */
  problems: string[];
}

/** The one place the starting equipment is worked out. */
export function startingEquipment(sources: EquipmentSources, data: EquipmentData, picks: EquipmentPicks, level: number): StartingEquipment {
  const groups = equipmentGroups(sources, level);
  const checked = checkEquipment(groups, picks, data);
  const list = groups.map((g) => checked[g.id]!);
  const items: EquipmentItem[] = [];
  const add = (item: EquipmentItem) => {
    const same = items.find((x) => x.name === item.name && x.origin.role === item.origin.role && x.origin.owner === item.origin.owner && x.pack === item.pack && x.pending === item.pending);
    if (same) same.quantity += item.quantity;
    else items.push(item);
  };
  for (const c of list) {
    if (c.option === null || !c.availability[c.option]!.available) continue;
    const origin: EquipmentOrigin = { role: c.group.role, owner: c.group.ownerName, feature: c.group.sourceName };
    const base = { origin, pack: false, contents: null, pending: false } as const;
    for (const s of c.slots) {
      const slot = s.slot;
      if (slot.type === "fixed") add({ ...base, name: slot.name, quantity: slot.quantity, ref: slot.ref, itemId: slot.itemId });
      else if (slot.type === "pack") add({ ...base, name: slot.name, quantity: slot.quantity, ref: "item_sets", itemId: slot.itemId, pack: true, contents: slot.contents });
      else if (slot.type === "pick") {
        // Only a weapon pick has a known table. The items of an item-set group (and tools) carry no table, so they have neither `ref` nor `itemId`.
        for (const p of s.picks.filter((x) => x.valid)) add({ ...base, name: p.label, quantity: slot.quantity, ref: slot.of === "weapon" ? "weapons" : null, itemId: slot.of === "weapon" ? p.value : null });
      } else if (slot.type === "roll") {
        const pick = s.picks.find((x) => x.valid);
        if (!pick) continue;
        const number = Number(pick.value);
        // The name is the row's own text; until the table is there it is just the entry's label with the number.
        const text = slot.table ? rowText(slot.table, number) : null;
        add({ ...base, name: text ?? `${slot.label} (rolled ${number})`, quantity: slot.quantity, ref: null, itemId: null, rolled: { number, table: slot.table?.name ?? null, failed: slot.failed } });
      } else {
        const override = s.picks.find((x) => x.valid);
        if (override) add({ ...base, name: override.label, quantity: 1, ref: null, itemId: null, followsBackground: false });
        else if (slot.background !== null) add({ ...base, name: slot.background, quantity: 1, ref: null, itemId: null, followsBackground: true });
        else add({ ...base, name: slot.label, quantity: 1, ref: null, itemId: null, pending: true, followsBackground: true });
      }
    }
  }
  const picked = list.filter((c) => c.complete).length;
  return { groups: list, items, gold: pouchGold(sources.background), progress: { picked, total: list.length }, complete: picked === list.length, mode: "equipment", shop: null, wealth: null, problems: [] };
}
