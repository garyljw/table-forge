import type { AbilityKey } from "@table-forge/shared";
import { abilityName, attackLines, type AttackLine, type OwnedWeapon, type AttackPart, type EquipmentWeapon, type FightingStylePick, type MartialArts, type StartingEquipment, type TrainingRole, type WeaponTrainingResult } from "@table-forge/core";
import { formatModifier } from "./builderLogic.js";
import type { SheetEntry, SourceTag } from "./builderSheet.js";
import type { StepId } from "./builderSteps.js";
import { originStepsOf } from "./builderOrigins.js";

/**
 * The sheet entries for the Attacks box, one per line (the main hand, the off hand, the unarmed strike, then the other weapons owned).
 * Wording and tags only: the maths is in core `attackLines`.
 */

export const ATTACK_KEY_PREFIX = "attack.";
export const UNARMED_KEY = `${ATTACK_KEY_PREFIX}unarmed`;
/** The off-hand line has one key per weapon, so another weapon there is never compared with the previous one's figures. */
export const offHandKey = (weaponId: string) => `${ATTACK_KEY_PREFIX}offhand.${weaponId}`;
export const NOT_RECORDED = "Not recorded.";

/** Every weapon among the items, once each, with its quantity summed over every entry and its record (null while not loaded). */
export function ownedWeaponsOf(equipment: StartingEquipment, records: readonly EquipmentWeapon[] | null): OwnedWeapon[] {
  const byId = new Map((records ?? []).map((w) => [w.id, w] as const));
  const out = new Map<string, OwnedWeapon>();
  for (const i of equipment.items) {
    if (i.ref !== "weapons" || i.itemId === null) continue;
    const seen = out.get(i.itemId);
    if (seen) seen.quantity += i.quantity;
    else out.set(i.itemId, { id: i.itemId, name: i.name, quantity: i.quantity, record: byId.get(i.itemId) ?? null });
  }
  return [...out.values()];
}

/** Why the ability modifier is or is not in a bonus action attack's damage. */
function bonusAttackText(b: NonNullable<AttackLine["bonusAttack"]>): string {
  const ability = abilityName(b.ability);
  if (b.modifier === "style") return `${ability} is added to this damage because of ${b.styleName}.`;
  if (b.modifier === "negative") return `${ability} is added to this damage because it is a penalty, which always counts.`;
  return `This bonus attack doesn't add ${ability} to its damage.`;
}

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
  if (l.bonus !== null) bits.push(`${l.name}${l.hand === "off" ? " (off hand)" : ""}: ${sumText(l.bonusParts)} = ${formatModifier(l.bonus)}${detail ? ` (${detail})` : ""}`);
  if (l.damage === "Special") bits.push("damage: special (see the weapon's rules)");
  else if (l.damage === null) bits.push(`damage: ${NOT_RECORDED}`);
  else if (l.dice) bits.push(`damage ${damageSumText(l.dice, l.damageParts)}${damageResultText(l.dice, l.damageParts, l.damage)}${from(l.martialArts?.replacedDice, l.dice)}`);
  if (l.twoHandedDice) bits.push(`two-handed: ${damageSumText(l.twoHandedDice, l.damageParts.filter((p) => p.from === "ability"))}${from(l.martialArts?.replacedTwoHandedDice, l.twoHandedDice)}`);
  const text = bits.join("; ");
  return `${text}.${l.bonusAttack ? ` ${bonusAttackText(l.bonusAttack)}` : ""}${l.notes.length > 0 ? ` ${l.notes.map((n) => (n.endsWith(".") ? n : `${n}.`)).join(" ")}` : ""}`;
}

const TRAINING_STEP: Record<TrainingRole, StepId> = { class: "class", subclass: "class", race: "race", subrace: "race" };
/** The records that give training with this weapon, by its whole category or by name; empty when the weapon's record is not known. */
function trainingOf(training: WeaponTrainingResult, w: EquipmentWeapon | undefined) {
  if (!w) return [];
  const name = w.name.trim().toLowerCase();
  return [
    ...training.categories.filter((c) => c.category === w.category).flatMap((c) => c.sources),
    ...training.specific.filter((x) => (x.weaponId !== null ? x.weaponId === w.id : x.name.trim().toLowerCase() === name)).flatMap((x) => x.sources),
  ];
}

function tagsFor(l: AttackLine, origins: readonly StepId[], trainedBy: ReturnType<typeof trainingOf>): SourceTag[] {
  const tags: SourceTag[] = [];
  for (const step of origins) addTag(tags, { text: l.name, step });
  if (l.bonusParts.some((p) => p.from === "proficiency")) for (const s of trainedBy) addTag(tags, { text: s.owner, step: TRAINING_STEP[s.role] });
  for (const p of [...l.bonusParts, ...l.damageParts]) {
    if (p.from === "ability") addTag(tags, { text: p.owner, step: "abilities" });
    else if (p.from === "feature") addTag(tags, { text: p.label, step: "class" });
  }
  if (l.martialArts) addTag(tags, { text: l.martialArts.name, step: "class" });
  if (l.bonusAttack?.styleName) addTag(tags, { text: l.bonusAttack.styleName, step: "class" });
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
  /** The weapon ids in each hand; absent or null when nothing is held. */
  held?: { main: string | null; off: string | null } | null;
}

/** One sheet entry per attack line. `text` is "+5 · 1d8+3 slashing" (or "—" before the scores are set, "Not recorded." for a weapon with no record). */
export function attackEntries(env: AttackEnv): SheetEntry[] {
  // The weapon list is still loading: no weapon lines yet (the unarmed strike does not need it).
  const lines = attackLines({
    mods: env.mods,
    proficiencyBonus: env.proficiencyBonus,
    weapons: env.weapons === null && !env.weaponsFailed ? [] : ownedWeaponsOf(env.equipment, env.weapons),
    training: env.training,
    fightingStyle: env.fightingStyle,
    martialArts: env.martialArts,
    armorWorn: env.armorWorn,
    shieldCarried: env.shieldCarried,
    held: env.held ?? null,
  });
  const records = new Map((env.weapons ?? []).map((w) => [w.id, w] as const));
  return lines.map((l): SheetEntry => {
    // The unarmed strike is no item, so it has no origin (an item with no id must not match it).
    const origins = l.weaponId === null ? [] : originStepsOf(env.equipment.items, "weapons", l.weaponId);
    const trainedBy = trainingOf(env.training, l.weaponId === null ? undefined : records.get(l.weaponId));
    // The unarmed strike is everyone's, so no step gave its proficiency.
    const trainedStep = trainedBy[0] ? TRAINING_STEP[trainedBy[0].role] : undefined;
    const scoresMissing = l.recorded && l.bonus === null;
    const text = !l.recorded ? NOT_RECORDED : scoresMissing ? "—" : `${formatModifier(l.bonus!)} · ${l.damage ?? NOT_RECORDED}`;
    return {
      key: l.weaponId === null ? UNARMED_KEY : l.hand === "off" ? offHandKey(l.weaponId) : `${ATTACK_KEY_PREFIX}weapon.${l.weaponId}`,
      label: l.name,
      kind: "text",
      text,
      tags: tagsFor(l, origins, trainedBy),
      explain: explainLine(l, scoresMissing),
      // The parts of the attack bonus (to hit); the damage sum is in `explain`.
      // On the unarmed strike (always there): whether any weapon is owned at all, loaded or not.
      noWeapons: l.weaponId === null ? ownedWeaponsOf(env.equipment, env.weapons).length === 0 : undefined,
      parts: l.bonus === null ? undefined : l.bonusParts.map((p) => ({ value: formatModifier(p.value), label: p.from === "proficiency" ? "trained with it" : p.label, step: p.from === "ability" ? ("abilities" as const) : p.from === "proficiency" ? trainedStep : ("class" as const) })),
      attack: { bonus: l.bonus === null ? null : formatModifier(l.bonus), damage: l.damage, notes: l.notes, hand: l.hand, state: !l.recorded ? "unrecorded" : scoresMissing ? "scores" : "ok" },
    };
  });
}
