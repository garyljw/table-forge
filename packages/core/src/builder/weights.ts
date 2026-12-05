import type { AbilityUseKind } from "@table-forge/shared";

/**
 * The ONLY place ability weights live. Weights belong to a KIND of fact and are the same for every class:
 * never add a per-class entry, and never tune a number to make one class come out right (that would be copying a book table).
 */
export const ABILITY_WEIGHTS = {
  /** Spellcasting ability: this ability gets the full weight. */
  spellcastingAbility: 3,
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
