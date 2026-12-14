import type { AbilityKey, BackgroundFact, SkillKey } from "@table-forge/shared";
import { abilityName } from "./describe.js";
import { skillName } from "./background.js";
import type { FitTier } from "./species.js";

/** The ability each skill uses (the standard 5e skill list). */
export const SKILL_ABILITY: Record<SkillKey, AbilityKey> = {
  athletics: "strength",
  acrobatics: "dexterity",
  sleightOfHand: "dexterity",
  stealth: "dexterity",
  arcana: "intelligence",
  history: "intelligence",
  investigation: "intelligence",
  nature: "intelligence",
  religion: "intelligence",
  animalHandling: "wisdom",
  insight: "wisdom",
  medicine: "wisdom",
  perception: "wisdom",
  survival: "wisdom",
  deception: "charisma",
  intimidation: "charisma",
  performance: "charisma",
  persuasion: "charisma",
};

export interface BackgroundFit {
  /** The sum of the modifiers of the background's skills. */
  score: number;
  tier: FitTier;
  reasons: string[];
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/**
 * How well a background's skills suit the character's final ability modifiers.
 * Only `skillProficiency` facts count. Strong: every skill's modifier is +2 or more.
 * Good: at least one is +2 or more, or every one is +1 or more. Otherwise none.
 */
export function backgroundFitForScores(facts: readonly BackgroundFact[] | null | undefined, modifiers: Readonly<Record<AbilityKey, number>>): BackgroundFit {
  const skills = (facts ?? []).flatMap((f) => (f.kind === "skillProficiency" ? [f.skill] : []));
  if (skills.length === 0) return { score: 0, tier: "none", reasons: [] };
  const mods = skills.map((s) => modifiers[SKILL_ABILITY[s]]);
  const score = mods.reduce((a, b) => a + b, 0);
  const tier: FitTier = mods.every((m) => m >= 2) ? "strong" : mods.some((m) => m >= 2) || mods.every((m) => m >= 1) ? "good" : "none";
  const reasons = skills.map((s, i) => `${skillName(s)} uses ${abilityName(SKILL_ABILITY[s])}, where you have ${signed(mods[i]!)}.`);
  return { score, tier, reasons };
}

const TIER_ORDER: Record<FitTier, number> = { strong: 0, good: 1, flexible: 2, none: 3 };

/** Sort backgrounds best fit first: tier, then score (high first), then name. */
export function rankBackgroundsForScores<T extends { name: string }>(
  items: readonly T[],
  factsOf: (item: T) => readonly BackgroundFact[] | null | undefined,
  modifiers: Readonly<Record<AbilityKey, number>>,
): { item: T; fit: BackgroundFit }[] {
  return items
    .map((item) => ({ item, fit: backgroundFitForScores(factsOf(item), modifiers) }))
    .sort((a, b) => TIER_ORDER[a.fit.tier] - TIER_ORDER[b.fit.tier] || b.fit.score - a.fit.score || a.item.name.localeCompare(b.item.name));
}
