import type { ClassFact, FightingStyleEffect } from "@table-forge/shared";
import type { FactSet } from "./proficiency.js";

/**
 * The Fighting Style choice. The class's `fightingStyle` fact lists the styles it offers; the player's pick is not a fact, it is part of the
 * character. A pick is stored by the style's NAME (so it still means the same style if the fact's list is reordered) and only counts while a
 * style of that name is offered at the character's level.
 */

export interface FightingStyleOption {
  name: string;
  effect: FightingStyleEffect;
}

export interface FightingStyleChoice {
  /** The class's name. */
  owner: string;
  /** The fact's own source name (for example "Fighting Style"). */
  feature: string;
  options: readonly FightingStyleOption[];
}

/** The styles the class offers at `level` (the fact's `level` is when the class gains the feature), or null when it has none yet. */
export function fightingStyleChoice(cls: FactSet<ClassFact> | null | undefined, level: number): FightingStyleChoice | null {
  for (const f of cls?.facts ?? []) {
    if (f.kind === "fightingStyle" && f.level <= level) return { owner: cls!.name, feature: f.source.name, options: f.options };
  }
  return null;
}

/** The offered style the pick names, or null (no pick, or a name that is not offered: a stale draft). */
export function pickedFightingStyle(choice: FightingStyleChoice | null, pickedName: string | null | undefined): FightingStyleOption | null {
  if (!choice || !pickedName) return null;
  return choice.options.find((o) => o.name === pickedName) ?? null;
}

/** A short plain-English line for each effect. These are our own summaries, not rules text. */
export const FIGHTING_STYLE_TEXT: Record<FightingStyleEffect, string> = {
  archery: "+2 to hit with ranged weapons",
  defense: "+1 AC while wearing armour",
  dueling: "+2 damage with a one-handed melee weapon and no other weapon",
  greatWeaponFighting: "Reroll 1s and 2s on damage with two-handed melee weapons",
  protection: "Use your reaction and shield to protect an ally",
  twoWeaponFighting: "Add your ability modifier to the second attack's damage",
};
