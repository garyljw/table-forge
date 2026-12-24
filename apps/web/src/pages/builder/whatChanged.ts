/**
 * What a choice changed, in the order the coach's foot says it. Only entries the sheet shows and washes are counted (not Fights with,
 * Best abilities, the subclass, the background's lines or the choices still to make), so "marked on the sheet" holds for every one.
 */
import { formatModifier } from "../builderLogic.js";
import { ABILITY_ORDER } from "@table-forge/core";
import { FIGHTING_STYLE_KEY } from "../builderArmor.js";
import { ATTACK_KEY_PREFIX, UNARMED_KEY } from "../builderAttacks.js";
import { changedNumbers } from "../builderFeatureNumbers.js";
import { FEATURE_KEY_PREFIX } from "../builderFeatures.js";
import { isPrepared, isRepeatedCantrip, SPELL_KEY_PREFIX } from "../builderSpells.js";
import { NONE, abilityKey, diffEntry, diffItems, type SheetEntry, type SheetModel } from "../builderSheet.js";

export interface ChangeLine {
  key: string;
  /** The name and its new value. */
  bold: string;
  /** What it is for, or what happened; may be empty. */
  note: string;
}

const LISTS = [
  ["armor", "Armour training"],
  ["weapons", "Weapon training"],
  ["tools", "Tools"],
  ["languages", "Languages"],
  ["equipment", "Equipment"],
] as const;
/** How many of a list's new items are named. */
const NAMED = 2;
const namesOf = (names: string[]) => (names.length > NAMED ? `${names.slice(0, NAMED).join(", ")} and ${names.length - NAMED} more` : names.join(", "));

export function whatChanged(before: SheetModel, after: SheetModel): ChangeLine[] {
  const out: ChangeLine[] = [];
  const say = (key: string, bold: string, note = "") => void out.push({ key, bold, note });
  /** The entry, when the value on show is new and not blank. */
  const moved = (key: string): SheetEntry | null => {
    const e = after[key];
    if (!e || e.text === NONE) return null;
    const c = diffEntry(before[key], e);
    return c.from === c.to ? null : e;
  };
  const value = (key: string, note = "") => {
    const e = moved(key);
    if (e) say(key, `${e.label} ${e.text}`, note);
  };
  const attack = (e: SheetEntry) => {
    const a = e.attack;
    if (!a || a.state !== "ok" || !moved(e.key)) return;
    // A saving throw cantrip has a number to beat, not one to hit with.
    const toHit = a.bonus?.startsWith("DC ") ? [] : ["to hit"];
    say(e.key, `${e.label}${a.hand === "off" ? " (off hand)" : ""} ${a.bonus}`, [...toHit, ...(a.damage === null ? [] : [a.damage])].join(", "));
  };
  const entries = Object.values(after);
  const skills = entries.filter((e) => e.key.startsWith("skill."));
  const saves = ABILITY_ORDER.flatMap((a) => after[`save.${a}`] ?? []);
  const nameOf = (e: SheetEntry) => (e.key.startsWith("save.") ? `${e.short} save` : (e.short ?? e.label));
  const withValue = (e: SheetEntry) => (e.text === NONE ? nameOf(e) : `${nameOf(e)} ${e.text}`);
  const gained = (e: SheetEntry) => (e.expert && !before[e.key]?.expert ? "now expert" : e.proficient && !before[e.key]?.proficient ? "now trained" : null);
  const lost = (e: SheetEntry) => (before[e.key]?.proficient && !e.proficient) || (before[e.key]?.expert && !e.expert);
  /** A total that moved for another reason than training gained (or only lost). */
  const movedOnly = (e: SheetEntry) => {
    if (!gained(e) && !lost(e) && moved(e.key)) say(e.key, withValue(e));
  };

  value("armorClass", "to be hit");
  value("hp", "before you fall");
  value("speed", "a turn");
  value("initiative", "to act first");
  if (after.darkvision?.text !== "None") value("darkvision", "in the dark");
  for (const e of entries) if (e.key.startsWith(ATTACK_KEY_PREFIX) && e.key !== UNARMED_KEY && !isRepeatedCantrip(before, after, e.key)) attack(e);
  value(FIGHTING_STYLE_KEY);
  // A feature that only fills the Fighting Style panel has no line of its own, so it is not counted.
  const features = Object.values(after).filter((e) => e.key.startsWith(FEATURE_KEY_PREFIX) && !before[e.key] && !e.feature?.inStylePanel);
  if (features.length > 0) say("features", "Features", namesOf(features.map((e) => e.label)));
  /** A feature's numbers that are new on a line that was already there. One still waiting for scores is not news. */
  const numbersOf = (e: SheetEntry) => {
    const was = before[e.key]?.feature;
    return was && e.feature ? changedNumbers(was.numbers, e.feature.numbers?.filter((n) => !n.unknown), false) : [];
  };
  // One line for a feature: a changed pick takes its numbers with it.
  const picked = new Set<string>();
  for (const e of Object.values(after)) {
    if (!e.feature?.pick || !before[e.key] || before[e.key]!.feature?.pick === e.feature.pick) continue;
    picked.add(e.key);
    say(e.key, `${e.label}: ${[e.feature.pick, ...numbersOf(e)].join(", ")}`);
  }
  for (const e of [...skills, ...saves]) {
    const note = gained(e);
    if (note) say(e.key, withValue(e), note);
  }
  // Magic: the spells gained, then those already there that were prepared or unprepared, else what there now is to choose.
  const spells = entries.filter((e) => e.key.startsWith(SPELL_KEY_PREFIX));
  const magicLines = (
    [
      ["spells", "Spells", spells.filter((e) => !before[e.key])],
      ["spells.prepared", "Prepared", spells.filter((e) => before[e.key] && !isPrepared(before[e.key]!) && isPrepared(e))],
      ["spells.unprepared", "No longer prepared", spells.filter((e) => before[e.key] && isPrepared(before[e.key]!) && !isPrepared(e))],
    ] as const
  ).filter(([, , of]) => of.length > 0);
  for (const [key, label, of] of magicLines) say(key, label, namesOf(of.map((e) => e.label)));
  if (magicLines.length === 0) {
    const magic = moved("spells");
    if (magic) say("spells", "Spells", magic.text);
  }
  value("passivePerception", "to notice things");
  for (const a of ABILITY_ORDER) {
    const e = moved(abilityKey(a));
    if (e && typeof e.modifier === "number") say(e.key, `${e.label} ${e.text}`, `modifier ${formatModifier(e.modifier)}`);
  }
  for (const e of [...skills, ...saves]) movedOnly(e);
  for (const e of entries) {
    const numbers = picked.has(e.key) ? [] : numbersOf(e);
    if (numbers.length > 0) say(e.key, `${e.label}: ${numbers.join(", ")}`);
  }
  value("hitDice");
  for (const [key, label] of LISTS) {
    const e = after[key];
    if (!e?.items) continue;
    // Something shown dimmed is already covered (or not picked yet), so it is not a gain.
    const { added } = diffItems(before[key]?.items ?? [], e.items);
    const names = e.items.filter((_, i) => added.has(i) && !e.itemDim?.[i]);
    if (names.length === 0) continue;
    say(key, label, namesOf(names));
  }
  value("size");
  const unarmed = after[UNARMED_KEY];
  if (unarmed) attack(unarmed);
  return out;
}
