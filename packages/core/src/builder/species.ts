import type { AbilityKey, FactSource, SpeciesFact } from "@table-forge/shared";
import { abilityName, ABILITY_ORDER } from "./describe.js";
import type { AbilityRankEntry } from "./analysis.js";
import { speciesRuleFacts } from "./tagline.js";

export interface FixedIncrease {
  ability: AbilityKey;
  /** Summed over the parent and subrace. */
  amount: number;
  sources: FactSource[];
}
export interface IncreaseChoice {
  count: number;
  amount: number;
  excludes: AbilityKey[];
  source: FactSource;
}
export interface SpeciesIncreases {
  fixed: FixedIncrease[];
  choices: IncreaseChoice[];
}

const replacesParent = (subraceFacts: readonly SpeciesFact[] | null | undefined): boolean => speciesRuleFacts(subraceFacts).some((f) => f.kind === "replacesParentAbilityIncreases");

/**
 * The increases of the race and the subrace apart, each with its record's name, for naming where a bonus came from. A race whose increases
 * the subrace replaces is left out. The choices, read in order, are those of `speciesAbilityIncreases`, so their indexes line up.
 */
export function speciesIncreasesByOwner(
  race: { name: string; facts: readonly SpeciesFact[] | null | undefined } | null,
  subrace: { name: string; facts: readonly SpeciesFact[] | null | undefined } | null,
): { name: string; inc: SpeciesIncreases }[] {
  return [replacesParent(subrace?.facts) ? null : race, subrace].flatMap((r) => (r?.facts ? [{ name: r.name, inc: speciesAbilityIncreases(r.facts) }] : []));
}

/**
 * The ability score increases of a race: the parent's facts plus the subrace's own, fixed ones summed per ability. A subrace with
 * `replacesParentAbilityIncreases` counts alone.
 */
export function speciesAbilityIncreases(parentFacts: readonly SpeciesFact[] | undefined, subraceFacts?: readonly SpeciesFact[]): SpeciesIncreases {
  const fixed = new Map<AbilityKey, FixedIncrease>();
  const choices: IncreaseChoice[] = [];
  for (const f of [...(replacesParent(subraceFacts) ? [] : speciesRuleFacts(parentFacts)), ...speciesRuleFacts(subraceFacts)]) {
    if (f.kind === "abilityScoreIncrease") {
      const e = fixed.get(f.ability) ?? { ability: f.ability, amount: 0, sources: [] };
      e.amount += f.amount;
      e.sources.push(f.source);
      fixed.set(f.ability, e);
    } else if (f.kind === "abilityScoreChoice") {
      choices.push({ count: f.count, amount: f.amount, excludes: [...f.excludes], source: f.source });
    }
  }
  return { fixed: ABILITY_ORDER.flatMap((a) => fixed.get(a) ?? []), choices };
}

/** The player's picks for each free-choice increase, in order: one list of ability names per choice. */
export type ChoicePicks = readonly (readonly string[])[];

export interface ChoiceBonus {
  ability: AbilityKey;
  amount: number;
  /** Index into the `choices` list the bonus came from. */
  choiceIndex: number;
  source: FactSource;
}

/**
 * Keep only valid picks, per choice and in order: known abilities, not excluded, no repeats within a choice,
 * and no more than `count`. Missing groups give an empty list; extra groups are dropped.
 */
export function validateChoicePicks(choices: readonly IncreaseChoice[], picks: ChoicePicks): AbilityKey[][] {
  return choices.map((choice, i) => {
    const valid: AbilityKey[] = [];
    for (const raw of picks[i] ?? []) {
      if (valid.length >= choice.count) break;
      const ability = ABILITY_ORDER.find((a) => a === raw);
      if (ability === undefined || choice.excludes.includes(ability) || valid.includes(ability)) continue;
      valid.push(ability);
    }
    return valid;
  });
}

/** The bonuses the valid picks give, each with the choice it came from (so the sheet can name it). */
export function choiceBonuses(choices: readonly IncreaseChoice[], picks: ChoicePicks): ChoiceBonus[] {
  return validateChoicePicks(choices, picks).flatMap((abilities, i) =>
    abilities.map((ability) => ({ ability, amount: choices[i]!.amount, choiceIndex: i, source: choices[i]!.source })),
  );
}

/** "dexterity,constitution" per choice, groups separated by ";". Absent or blank gives no picks. */
export function parseChoicePicks(raw: string | null | undefined): string[][] {
  if (!raw) return [];
  return raw.split(";").map((g) => g.split(",").filter((x) => x !== ""));
}

/** The inverse of `parseChoicePicks`; undefined when nothing is picked (so the URL parameter is removed). */
export function encodeChoicePicks(picks: ChoicePicks): string | undefined {
  return picks.every((g) => g.length === 0) ? undefined : picks.map((g) => g.join(",")).join(";");
}

export type FitTier = "strong" | "good" | "flexible" | "none";
export interface RaceFit {
  score: number;
  tier: FitTier;
  /** True when the race also has a free choice of increases. */
  flexible: boolean;
  reasons: string[];
}

/** How well a race's increases suit a class, given the class's ability ranking (from `analyseClassAbilities`). */
export function raceFitForClass(ranking: readonly AbilityRankEntry[], increases: SpeciesIncreases): RaceFit {
  const rank = new Map(ranking.map((e, i) => [e.ability, { index: i, weight: e.weight }]));
  let score = 0;
  let hitsTop = false;
  let hitsSecond = false;
  const reasons: string[] = [];
  for (const inc of increases.fixed) {
    const r = rank.get(inc.ability);
    if (!r) continue;
    score += inc.amount * r.weight;
    const name = abilityName(inc.ability);
    if (r.index === 0) {
      hitsTop = true;
      reasons.push(`+${inc.amount} ${name}: ${name} is this class's top ability`);
    } else if (r.index === 1) {
      hitsSecond = true;
      reasons.push(`+${inc.amount} ${name}: ${name} is this class's second ability`);
    } else if (r.weight > 0) {
      reasons.push(`+${inc.amount} ${name}: ${name} counts for this class`);
    }
  }
  const flexible = increases.choices.length > 0;
  if (flexible) reasons.push("Free choice of increases: can be put where this class needs them");
  const tier: FitTier = hitsTop ? "strong" : hitsSecond ? "good" : flexible ? "flexible" : "none";
  return { score, tier, flexible, reasons };
}

const TIER_ORDER: Record<FitTier, number> = { strong: 0, good: 1, flexible: 2, none: 3 };

function byFit(a: { fit: RaceFit; name: string }, b: { fit: RaceFit; name: string }): number {
  return TIER_ORDER[a.fit.tier] - TIER_ORDER[b.fit.tier] || b.fit.score - a.fit.score || a.name.localeCompare(b.name);
}

/** Sort races best fit first for a class. Tier order strong, good, flexible, none; then score (high first); then name. */
export function rankRacesForClass<T extends { name: string }>(
  races: readonly T[],
  increasesOf: (race: T) => SpeciesIncreases,
  ranking: readonly AbilityRankEntry[],
): { item: T; fit: RaceFit }[] {
  return races.map((item) => ({ item, fit: raceFitForClass(ranking, increasesOf(item)) })).sort((a, b) => byFit({ fit: a.fit, name: a.item.name }, { fit: b.fit, name: b.item.name }));
}

/** Sort classes best fit first for a race, in the same order. */
export function rankClassesForRace<T extends { name: string }>(
  classes: readonly T[],
  rankingOf: (cls: T) => readonly AbilityRankEntry[],
  increases: SpeciesIncreases,
): { item: T; fit: RaceFit }[] {
  return classes.map((item) => ({ item, fit: raceFitForClass(rankingOf(item), increases) })).sort((a, b) => byFit({ fit: a.fit, name: a.item.name }, { fit: b.fit, name: b.item.name }));
}

