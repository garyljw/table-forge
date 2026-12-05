import type { AbilityUseKind } from "@table-forge/shared";

/**
 * The ONLY place ability weights live. Weights belong to a KIND of fact and are the same for every class:
 * never add a per-class entry, and never tune a number to make one class come out right (that would be copying a book table).
 */
export const ABILITY_WEIGHTS = {
  /** Spellcasting ability: the weight comes from the formula below (`SPELLCASTING_FORMULAS`), not a constant. */
  /**
   * An `attackStyle` fact: meleeWeapon gives Strength, rangedWeapon and finesseOrRanged give Dexterity, unarmed splits between both.
   * The weight is the same as an `attack` use. If the same feature already has an `abilityUse` fact for attack or damage, the attackStyle adds no ability weight.
   */
  attackStyle: 2,
  /** Fighting Style: the weight is split equally between Strength and Dexterity (every option shapes weapon fighting). */
  fightingStyle: 2,
  /**
   * An `abilityUse` fact, by what it is used for. Mode "all": each listed ability gets the full weight.
   * Mode "either": the weight is split equally between the listed abilities.
   */
  abilityUse: {
    armorClass: 2,
    attack: 2,
    saveDC: 2,
    damage: 1,
    featureUses: 1,
    savingThrow: 1,
    hitPoints: 1,
    abilityCheck: 0.5,
  } satisfies Record<AbilityUseKind, number>,
  /** Heavy armour training: Strength. */
  heavyArmour: { strength: 1 },
  /** Light armour training, when the class has neither medium nor heavy: Dexterity. */
  lightArmourOnly: { dexterity: 1 },
  /** Medium armour training, when the class has no heavy: Dexterity. */
  mediumArmourOnly: { dexterity: 0.5 },
  /** Martial weapon training: the weight is split between Strength and Dexterity. */
  martialWeapons: 1,
  /** Each saving throw proficiency (from `ClassDetail.savingThrows`). */
  savingThrowProficiency: 0.5,
  /** Every class needs hit points: Constitution. */
  hitPoints: 1,
} as const;

/** How many spell slots and cantrips a class has at the level being looked at (summed over the class and subclass). */
export interface SpellcastingNumbers {
  longRestSlots: number;
  shortRestSlots: number;
  cantrips: number;
}

/** Slots that come back on a short rest count this many times when "effective slots" are used (you can spend them again within a day). */
export const SHORT_REST_SLOT_MULTIPLIER = 2;
const effectiveSlots = (n: SpellcastingNumbers) => n.longRestSlots + SHORT_REST_SLOT_MULTIPLIER * n.shortRestSlots;

export type SpellcastingFormulaId = 1 | 2 | 3;

/**
 * Candidate formulas for the spellcasting ability's weight. Every one is per kind of fact: they read only slots and cantrips, never a class name.
 *  1. `1 + 0.25 x slots + 0.25 x cantrips`: a flat 1 for casting at all, then a little for each slot and cantrip. Short-rest slots count once.
 *  2. `0.5 x effectiveSlots + 0.25 x cantrips`: no flat part; slots drive it and short-rest slots count double. A class with no recorded numbers gets 0.
 *  3. `1 + 0.25 x effectiveSlots + 0.5 x cantrips`: a flat 1 (Charisma, Wisdom and so on still set the save DC and the roleplay), slots count a
 *     quarter each (short-rest slots double), and cantrips count double a slot because a cantrip is cast every turn and never runs out.
 *     It fits "caster at heart versus support caster": a class with many cantrips and slots rises well above a class with a few slots and no cantrips.
 */
export const SPELLCASTING_FORMULAS: Record<SpellcastingFormulaId, { describe: string; weight: (n: SpellcastingNumbers) => number }> = {
  1: { describe: "1 + 0.25 x slots + 0.25 x cantrips", weight: (n) => 1 + 0.25 * (n.longRestSlots + n.shortRestSlots) + 0.25 * n.cantrips },
  2: { describe: "0.5 x effective slots + 0.25 x cantrips", weight: (n) => 0.5 * effectiveSlots(n) + 0.25 * n.cantrips },
  3: { describe: "1 + 0.25 x effective slots + 0.5 x cantrips", weight: (n) => 1 + 0.25 * effectiveSlots(n) + 0.5 * n.cantrips },
};

/** The formula the app uses. Change this number to switch; tests and the check script can also pass `spellcastingFormula` to the analysis. */
export const SPELLCASTING_FORMULA: SpellcastingFormulaId = 2;

/**
 * "How the class fights": a weapon score is compared with a spell score, per kind of fact and the same for every class.
 * Weapons win ties (a class has to cast clearly more than it fights to be called a caster at heart).
 */
export const MAIN_ATTACK_WEIGHTS = {
  /** Each `attackStyle` fact. */
  attackStyle: 2,
  /** The Fighting Style feature (every option shapes weapon fighting). */
  fightingStyle: 1,
  /** Martial weapon training. */
  martialWeapons: 1,
  /** Each cantrip known (cast every turn). */
  perCantrip: 0.5,
  /** Each effective spell slot (short-rest slots count `SHORT_REST_SLOT_MULTIPLIER` times). */
  perEffectiveSlot: 0.25,
} as const;
