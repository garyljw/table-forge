import type { AbilityKey, BreathWeapon, DamageType, FeatureAmount, FeatureChoiceOption, FeatureNumber, SkillKey } from "@table-forge/shared";
import { SKILL_ABILITY } from "./backgroundFit.js";
import type { Modifiers } from "./proficiency.js";

/**
 * A feature's own numbers for one character (a feature fact's `numbers`): each value with the parts of its sum. Numbers only,
 * apart from the "1d10 + 1" of a roll; the wording is the caller's job.
 */

export type FeatureNumberPart =
  | { kind: "dice"; dice: string }
  | { kind: "flat"; value: number }
  /** `value` is null while the ability has no score. */
  | { kind: "ability"; ability: AbilityKey; value: number | null }
  | { kind: "level"; value: number; level: number; times: number | null; half: boolean }
  /** `times` is 2 when the proficiency bonus is counted twice. */
  | { kind: "proficiency"; value: number; times: 1 | 2 }
  | { kind: "base"; value: number };

/** The features' numbers that are an amount: dice, a plain number, or both. */
export type AmountKind = Extract<FeatureNumber, { amount: unknown }>["shows"];

export interface AmountResult {
  shows: Exclude<AmountKind, "damage" | "uses">;
  /** The roll, or null when it is a plain number. */
  dice: string | null;
  /** Everything added to the roll (or the whole number); null while it needs an ability score. */
  total: number | null;
  /** "1d10 + 1", "1d6", "3"; null while it needs an ability score. */
  text: string | null;
  parts: FeatureNumberPart[];
  /** The least it can be, when that raised the number; otherwise null. */
  atLeast: number | null;
}

export type FeatureNumberResult =
  | AmountResult
  | (Omit<AmountResult, "shows"> & { shows: "uses"; per: "rest" | "longRest" })
  /** `types` is empty when none is recorded, or the ancestor that decides it is not picked. */
  | (Omit<AmountResult, "shows"> & { shows: "damage"; types: readonly DamageType[] })
  /** `save` is null while the ancestor that decides it is not picked. */
  | { shows: "saveDC"; save: AbilityKey | null; total: number | null; parts: FeatureNumberPart[] }
  | { shows: "check"; skill: SkillKey; total: number | null; parts: FeatureNumberPart[] }
  | { shows: "area"; breath: BreathWeapon }
  | { shows: "resistance"; damageType: DamageType };

export interface FeatureNumberInput {
  /** The character's level (the builder has single-class characters, so it is the class level too). */
  level: number;
  proficiencyBonus: number;
  /** The final ability modifiers, or null while any ability has no score. */
  mods: Modifiers | null;
  /** The picked dragon ancestor, or null. */
  ancestor: FeatureChoiceOption | null;
}

const stepAt = <T extends { level: number }>(steps: readonly T[] | undefined, level: number): T | undefined => steps?.filter((s) => s.level <= level).at(-1);

/** "1d10 + 1", "1d10 − 1", "1d10"; without dice, the number itself. */
function amountText(dice: string | null, total: number): string {
  if (dice === null) return String(total);
  if (total === 0) return dice;
  return `${dice} ${total < 0 ? "−" : "+"} ${Math.abs(total)}`;
}

function amountOf(amount: FeatureAmount, input: FeatureNumberInput): Omit<AmountResult, "shows"> {
  const { level, mods } = input;
  const parts: FeatureNumberPart[] = [];
  const dice = stepAt(amount.dice, level)?.dice ?? null;
  if (dice !== null) parts.push({ kind: "dice", dice });
  let total = 0;
  const flat = stepAt(amount.flat, level);
  if (flat) {
    total += flat.amount;
    parts.push({ kind: "flat", value: flat.amount });
  }
  let unknown = false;
  if (amount.ability) {
    const value = mods ? mods[amount.ability] : null;
    if (value === null) unknown = true;
    else total += value;
    parts.push({ kind: "ability", ability: amount.ability, value });
  }
  if (amount.levels) {
    const half = "half" in amount.levels;
    const times = "times" in amount.levels ? amount.levels.times : null;
    const value = half ? Math.ceil(level / 2) : level * times!;
    total += value;
    parts.push({ kind: "level", value, level, times, half });
  }
  if (unknown) return { dice, total: null, text: null, parts, atLeast: null };
  // A plain number is never below 0; a roll keeps its penalty ("1d10 − 1").
  const least = amount.min ?? (dice === null ? 0 : null);
  const raised = least !== null && total < least;
  if (raised) total = least;
  return { dice, total, text: amountText(dice, total), parts, atLeast: raised ? least : null };
}

/** The numbers of one feature, in recorded order. `area` and `resistance` are left out until the dragon ancestor is picked. */
export function featureNumbers(numbers: readonly FeatureNumber[], input: FeatureNumberInput): FeatureNumberResult[] {
  const { proficiencyBonus, mods, ancestor } = input;
  return numbers.flatMap((n): FeatureNumberResult[] => {
    switch (n.shows) {
      case "uses":
        return [{ shows: n.shows, per: n.per, ...amountOf(n.amount, input) }];
      case "damage": {
        const types = n.types === "dragonAncestor" ? (ancestor?.damageType ? [ancestor.damageType] : []) : (n.types ?? []);
        return [{ shows: n.shows, types, ...amountOf(n.amount, input) }];
      }
      case "saveDC": {
        const value = mods ? mods[n.ability] : null;
        const parts: FeatureNumberPart[] = [
          { kind: "base", value: 8 },
          { kind: "proficiency", value: proficiencyBonus, times: 1 },
          { kind: "ability", ability: n.ability, value },
        ];
        const save = n.save === "dragonAncestor" ? (ancestor?.breath?.save ?? null) : n.save;
        return [{ shows: n.shows, save, total: value === null ? null : 8 + proficiencyBonus + value, parts }];
      }
      case "check": {
        const ability = SKILL_ABILITY[n.skill];
        const value = mods ? mods[ability] : null;
        const parts: FeatureNumberPart[] = [
          { kind: "ability", ability, value },
          { kind: "proficiency", value: proficiencyBonus * 2, times: 2 },
        ];
        return [{ shows: n.shows, skill: n.skill, total: value === null ? null : value + proficiencyBonus * 2, parts }];
      }
      case "area":
        return ancestor?.breath ? [{ shows: n.shows, breath: ancestor.breath }] : [];
      case "resistance":
        return ancestor?.damageType ? [{ shows: n.shows, damageType: ancestor.damageType }] : [];
      default:
        return [{ shows: n.shows, ...amountOf(n.amount, input) }];
    }
  });
}
