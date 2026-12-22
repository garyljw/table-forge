import type { AbilityKey } from "@table-forge/shared";
import { attackLines, type AttackLine, type AttackPart, type EquipmentWeapon, type FightingStylePick, type MartialArts, type StartingEquipment, type WeaponTrainingResult } from "@table-forge/core";
import { formatModifier } from "./builderLogic.js";
import type { SheetEntry, SourceTag } from "./builderSheet.js";

/** The sheet entries for the Attacks box, one per line (each weapon the character owns, then the unarmed strike). Wording and tags only: the maths is in core `attackLines`. */

export const ATTACK_KEY_PREFIX = "attack.";
export const UNARMED_KEY = `${ATTACK_KEY_PREFIX}unarmed`;
export const NOT_RECORDED = "Not recorded.";

const addTag = (tags: SourceTag[], t: SourceTag) => void (tags.some((x) => x.text === t.text && x.step === t.step) || tags.push(t));

/** "Strength +3 + proficiency +2" (a negative part reads "− Strength 1"-style: "+ Strength −1"). */
function sumText(parts: readonly AttackPart[]): string {
  return parts.map((p, i) => `${i === 0 ? "" : "+ "}${p.from === "proficiency" ? "proficiency" : p.label} ${formatModifier(p.value)}`).join(" ");
}

/** "1d8 + Strength 3 + Dueling 2" (a negative part reads "− Strength 1"). */
function damageSumText(dice: string, parts: readonly AttackPart[]): string {
  return parts.reduce((s, p) => (p.value < 0 ? `${s} − ${p.label} ${-p.value}` : `${s} + ${p.label} ${p.value}`), dice);
}

/** " = −1, at least 0 → 0" when flat damage is floored at 0 (so the breakdown still adds up), else " = 3". */
function damageResultText(dice: string, parts: readonly AttackPart[], damage: string): string {
  const flat = /^\d+$/.test(dice) ? Number(dice) + parts.reduce((n, p) => n + p.value, 0) : null;
  return flat !== null && flat < 0 ? ` = ${formatModifier(flat)}, at least 0 → ${damage}` : ` = ${damage}`;
}

function explainLine(l: AttackLine, scoresMissing: boolean): string {
  if (!l.recorded) return `${l.name}: its record is not available, so its attack and damage are not recorded.`;
  if (scoresMissing) return `${l.name}: needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step.`;
  const bits: string[] = [];
  const from = (replaced: string | null | undefined, used: string) => (replaced ? ` (${used} from ${l.martialArts!.name}, instead of ${replaced})` : "");
  const detail = l.bonusParts.find((p) => p.detail)?.detail;
  if (l.bonus !== null) bits.push(`${l.name}: ${sumText(l.bonusParts)} = ${formatModifier(l.bonus)}${detail ? ` (${detail})` : ""}`);
  if (l.damage === "Special") bits.push("damage: special (see the weapon's rules)");
  else if (l.damage === null) bits.push(`damage: ${NOT_RECORDED}`);
  else if (l.dice) bits.push(`damage ${damageSumText(l.dice, l.damageParts)}${damageResultText(l.dice, l.damageParts, l.damage)}${from(l.martialArts?.replacedDice, l.dice)}`);
  if (l.twoHandedDice) bits.push(`two-handed: ${damageSumText(l.twoHandedDice, l.damageParts.filter((p) => p.from === "ability"))}${from(l.martialArts?.replacedTwoHandedDice, l.twoHandedDice)}`);
  const text = bits.join("; ");
  return `${text}.${l.notes.length > 0 ? ` ${l.notes.map((n) => (n.endsWith(".") ? n : `${n}.`)).join(" ")}` : ""}`;
}

function tagsFor(l: AttackLine, weaponStep: boolean): SourceTag[] {
  const tags: SourceTag[] = [];
  if (weaponStep) addTag(tags, { text: l.name, step: "equipment" });
  for (const p of [...l.bonusParts, ...l.damageParts]) {
    if (p.from === "ability") addTag(tags, { text: p.owner, step: "abilities" });
    else if (p.from === "feature") addTag(tags, { text: p.label, step: "class" });
  }
  if (l.martialArts) addTag(tags, { text: l.martialArts.name, step: "class" });
  return tags;
}

export interface AttackEnv {
  mods: Record<AbilityKey, number> | null;
  proficiencyBonus: number;
  equipment: StartingEquipment;
  weapons: readonly EquipmentWeapon[] | null;
  /** True when the weapon records could not be loaded: owned weapons then show as not recorded rather than waiting. */
  weaponsFailed: boolean;
  training: WeaponTrainingResult;
  fightingStyle: FightingStylePick | null;
  martialArts: MartialArts | null;
  armorWorn: boolean;
  shieldCarried: boolean;
}

/** One sheet entry per attack line. `text` is "+5 · 1d8+3 slashing" (or "—" before the scores are set, "Not recorded." for a weapon with no record). */
export function attackEntries(env: AttackEnv): SheetEntry[] {
  const records = new Map((env.weapons ?? []).map((w) => [w.id, w] as const));
  const weapons = env.equipment.items.flatMap((i) => (i.ref === "weapons" && i.itemId !== null ? [{ id: i.itemId, name: i.name, record: records.get(i.itemId) ?? null }] : []));
  // The weapon list is still loading: no weapon lines yet (the unarmed strike does not need it).
  const lines = attackLines({
    mods: env.mods,
    proficiencyBonus: env.proficiencyBonus,
    weapons: env.weapons === null && !env.weaponsFailed ? [] : weapons,
    training: env.training,
    fightingStyle: env.fightingStyle,
    martialArts: env.martialArts,
    armorWorn: env.armorWorn,
    shieldCarried: env.shieldCarried,
  });
  return lines.map((l): SheetEntry => {
    const scoresMissing = l.recorded && l.bonus === null;
    const text = !l.recorded ? NOT_RECORDED : scoresMissing ? "—" : `${formatModifier(l.bonus!)} · ${l.damage ?? NOT_RECORDED}`;
    return {
      key: l.weaponId === null ? UNARMED_KEY : `${ATTACK_KEY_PREFIX}weapon.${l.weaponId}`,
      label: l.name,
      kind: "text",
      text,
      tags: tagsFor(l, l.weaponId !== null),
      explain: explainLine(l, scoresMissing),
      attack: { bonus: l.bonus === null ? null : formatModifier(l.bonus), damage: l.damage, notes: l.notes, state: !l.recorded ? "unrecorded" : scoresMissing ? "scores" : "ok" },
    };
  });
}
