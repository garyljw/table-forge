import {
  abilityName,
  analyseClassAbilities,
  analyseHowClassFights,
  rankClassesForRace,
  rankRacesForClass,
  speciesAbilityIncreases,
  type AbilityRankEntry,
  type HowClassFights,
  type RaceFit,
  type SpeciesIncreases,
} from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";

export type ClassOption = BuilderOptionsResponse["classes"][number];
export type SpeciesOption = BuilderOptionsResponse["species"][number];

/** One selectable thing in a list: a record, or a race together with one of its subraces. `fit` is null when it cannot be ranked. */
export interface Choice {
  key: string;
  label: string;
  /** For a race list: the base race id and the subrace id (null for the race on its own). For a class list: class id and subclass id. */
  primary: string;
  secondary: string | null;
  fit: RaceFit | null;
  /** True when the list is being ranked but this record has no facts to rank it by. */
  noFacts?: boolean;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export const baseClasses = (o: BuilderOptionsResponse) => o.classes.filter((c) => c.summary.parentClass === null);
export const subclassesOf = (o: BuilderOptionsResponse, classId: string) => o.classes.filter((c) => c.summary.parentClass?.id === classId);
export const baseSpecies = (o: BuilderOptionsResponse) => o.species.filter((s) => s.summary.parentSpecies === null);
export const subspeciesOf = (o: BuilderOptionsResponse, id: string) => o.species.filter((s) => s.summary.parentSpecies?.id === id);

export function classRanking(cls: ClassOption, sub?: ClassOption | null): AbilityRankEntry[] | null {
  if (cls.facts === null) return null;
  return analyseClassAbilities({ facts: cls.facts, savingThrows: cls.savingThrows, subclassFacts: sub?.facts ?? undefined });
}

export function classFighting(cls: ClassOption, sub?: ClassOption | null): HowClassFights | null {
  if (cls.facts === null) return null;
  return analyseHowClassFights({ facts: cls.facts, savingThrows: cls.savingThrows, subclassFacts: sub?.facts ?? undefined });
}

export function increasesFor(race: SpeciesOption | null, sub: SpeciesOption | null): SpeciesIncreases | null {
  if (!race || race.facts === null) return null;
  if (sub && sub.facts === null) return null;
  return speciesAbilityIncreases(race.facts, sub?.facts ?? undefined);
}

/** Ranked first (best first), then unranked ones in name order. */
function order(ranked: { item: Choice; fit: RaceFit }[], unranked: Choice[]): Choice[] {
  return [...ranked.map((r) => ({ ...r.item, fit: r.fit })), ...unranked.sort((a, b) => a.label.localeCompare(b.label)).map((c) => ({ ...c, noFacts: true }))];
}

/** The race list when a class is picked: each race on its own, plus each race with each subrace. */
export function raceChoicesForClass(o: BuilderOptionsResponse, ranking: AbilityRankEntry[]): Choice[] {
  const candidates: (Choice & { name: string; inc: SpeciesIncreases | null })[] = [];
  for (const race of baseSpecies(o)) {
    const name = race.summary.name;
    candidates.push({ key: race.summary.id, name, label: name, primary: race.summary.id, secondary: null, fit: null, inc: increasesFor(race, null) });
    for (const sub of subspeciesOf(o, race.summary.id)) {
      const label = `${name} — ${sub.summary.name}`;
      candidates.push({ key: `${race.summary.id}/${sub.summary.id}`, name: label, label, primary: race.summary.id, secondary: sub.summary.id, fit: null, inc: increasesFor(race, sub) });
    }
  }
  const ranked = candidates.filter((c) => c.inc !== null);
  const result = rankRacesForClass(ranked, (c) => c.inc!, ranking);
  return order(result.map((r) => ({ item: r.item, fit: r.fit })), candidates.filter((c) => c.inc === null));
}

/** The class list when a race is picked (base classes only; subclasses are ranked in their own picker). */
export function classChoicesForRace(o: BuilderOptionsResponse, inc: SpeciesIncreases): Choice[] {
  const candidates = baseClasses(o).map((c) => ({ key: c.summary.id, name: c.summary.name, label: c.summary.name, primary: c.summary.id, secondary: null as string | null, fit: null as RaceFit | null, cls: c }));
  const ranked = candidates.filter((c) => c.cls.facts !== null);
  const result = rankClassesForRace(ranked, (c) => classRanking(c.cls)!, inc);
  return order(result, candidates.filter((c) => c.cls.facts === null));
}

export function subclassChoicesForRace(o: BuilderOptionsResponse, cls: ClassOption, inc: SpeciesIncreases | null): Choice[] {
  const candidates = subclassesOf(o, cls.summary.id)
    .sort((a, b) => byName(a.summary, b.summary))
    .map((s) => ({ key: s.summary.id, name: s.summary.name, label: s.summary.name, primary: cls.summary.id, secondary: s.summary.id as string | null, fit: null as RaceFit | null, sub: s }));
  if (!inc || cls.facts === null) return candidates;
  const ranked = candidates.filter((c) => c.sub.facts !== null);
  const result = rankClassesForRace(ranked, (c) => classRanking(cls, c.sub)!, inc);
  return order(result, candidates.filter((c) => c.sub.facts === null));
}

export const plainChoices = (items: { id: string; name: string }[]): Choice[] =>
  items.map((i) => ({ key: i.id, label: i.name, primary: i.id, secondary: null, fit: null }));

export const TIER_LABEL: Record<RaceFit["tier"], string | null> = { strong: "Strong fit", good: "Good fit", flexible: "Flexible", none: null };
export { abilityName };
