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

/** The ability score increases of a race: the parent's facts plus the subrace's own, fixed ones summed per ability. */
export function speciesAbilityIncreases(parentFacts: readonly SpeciesFact[] | undefined, subraceFacts?: readonly SpeciesFact[]): SpeciesIncreases {
  const fixed = new Map<AbilityKey, FixedIncrease>();
  const choices: IncreaseChoice[] = [];
  for (const f of [...speciesRuleFacts(parentFacts), ...speciesRuleFacts(subraceFacts)]) {
    if (f.kind === "abilityScoreIncrease") {
      const e = fixed.get(f.ability) ?? { ability: f.ability, amount: 0, sources: [] };
      e.amount += f.amount;
      e.sources.push(f.source);
      fixed.set(f.ability, e);
    } else {
      choices.push({ count: f.count, amount: f.amount, excludes: [...f.excludes], source: f.source });
    }
  }
  return { fixed: ABILITY_ORDER.flatMap((a) => fixed.get(a) ?? []), choices };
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

