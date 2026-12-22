import type { ClassFact } from "@table-forge/shared";
import type { FactSet } from "./proficiency.js";

/**
 * The martial arts feature the character has at their level, from the raw class and subclass facts (`martialArts` is in
 * NON_RULE_KINDS, so `ruleFactsOf` / `classRuleFacts` drop it). Whether it applies (armour, shield) and to which weapons
 * is decided by `attackLines`.
 */

export interface MartialArts {
  /** The feature's name as recorded, for the wording. */
  name: string;
  /** The martial arts die at the character's level ("1d4"). */
  die: string;
  weaponIds: readonly string[];
  simpleMelee: { exceptProperties: readonly string[] } | null;
  bonusUnarmedStrike: boolean;
}

export function martialArtsOf(input: { cls?: FactSet<ClassFact> | null; subclass?: FactSet<ClassFact> | null; level: number }): MartialArts | null {
  for (const set of [input.cls, input.subclass]) {
    for (const f of set?.facts ?? []) {
      if (f.kind !== "martialArts" || f.level > input.level) continue;
      const step = f.dice.filter((d) => d.level <= input.level).at(-1);
      if (!step) continue;
      return { name: f.source.name, die: step.dice, weaponIds: f.weaponIds, simpleMelee: f.simpleMelee, bonusUnarmedStrike: f.bonusUnarmedStrike };
    }
  }
  return null;
}
