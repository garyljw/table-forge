import {
  ABILITY_ORDER,
  abilityName,
  analyseClassAbilities,
  backgroundRuleFacts,
  skillName,
  analyseHowClassFights,
  rankBackgroundsForScores,
  choiceBonuses,
  rankClassesForRace,
  rankRacesForClass,
  speciesAbilityIncreases,
  subclassChoiceLevel,
  goodForOf,
  taglineOf,
  FIGHTING_STYLE_TEXT,
  type FeatureChoice, type FightingStyleChoice,
  type AbilityRankEntry,
  type ChoicePicks,
  type HowClassFights,
  type RaceFit,
  type SpeciesIncreases,
} from "@table-forge/core";
import { joinList } from "../format.js";
import type { FeatureChoiceOption, AbilityKey, BackgroundFact, BuilderOptionsResponse, ClassFact, SpeciesFact } from "@table-forge/shared";
import { BUILDER_DOCUMENTS } from "@table-forge/shared";

export type ClassOption = BuilderOptionsResponse["classes"][number];
export type SpeciesOption = BuilderOptionsResponse["species"][number];
export type BackgroundOption = BuilderOptionsResponse["backgrounds"][number];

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

/** TEMPORARY: the character builder only offers records from these documents. Widen this list to offer more books. */
export { BUILDER_DOCUMENTS };
const allowed = (r: { summary: { documentKey: string } }) => BUILDER_DOCUMENTS.includes(r.summary.documentKey);

/** The backgrounds the builder offers: those from `BUILDER_DOCUMENTS`, in the order the server sent them. */
export const allowedBackgrounds = (o: BuilderOptionsResponse) => o.backgrounds.filter(allowed);
export const baseClasses = (o: BuilderOptionsResponse) => o.classes.filter((c) => c.summary.parentClass === null && allowed(c));
export const subclassesOf = (o: BuilderOptionsResponse, classId: string) => o.classes.filter((c) => c.summary.parentClass?.id === classId && allowed(c));
/** True when the class chooses its subclass at level 1, so a level 1 character of it already has one. Read from the recorded facts only. */
export const subclassAtLevel1 = (cls: ClassOption): boolean => subclassChoiceLevel(cls.facts ?? undefined) === 1;
export const baseSpecies = (o: BuilderOptionsResponse) => o.species.filter((s) => s.summary.parentSpecies === null && allowed(s));
export const subspeciesOf = (o: BuilderOptionsResponse, id: string) => o.species.filter((s) => s.summary.parentSpecies?.id === id && allowed(s));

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

export const TIER_LABEL: Record<RaceFit["tier"], string | null> = { strong: "★ Great match", good: "Good match", flexible: "Flexible", none: null };
export { abilityName };

/** Short chips for a race, from its recorded increases only. Empty when nothing is recorded. */
export function raceChips(inc: SpeciesIncreases | null): string[] {
  if (!inc) return [];
  return [...inc.fixed.map((f) => `+${f.amount} ${abilityName(f.ability)}`), ...inc.choices.map((c) => `Flexible: +${c.amount} ×${c.count}`)];
}

/** Short chips for a class (or a subclass when `base` is false), from recorded facts only. */
export function classChips(cls: ClassOption, fighting: HowClassFights | null, base = true): string[] {
  const chips: string[] = [];
  if (base && cls.summary.hitDice) chips.push(cls.summary.hitDice.toLowerCase());
  if (fighting) {
    const style = fighting.mainAttack.style;
    if (style !== "spells") chips.push(style.charAt(0).toUpperCase() + style.slice(1));
    chips.push(fighting.spellcasting.role === "none" ? "No spells" : "Spells");
  }
  if (base && cls.primaryAbilities.length > 0) {
    chips.push(`Main: ${joinList(cls.primaryAbilities.map((s) => { const k = s.toLowerCase() as AbilityKey; return ABILITY_ORDER.includes(k) ? abilityName(k) : s; }), cls.primaryAbilitiesJoin)}`);
  }
  return chips;
}

/** What a card needs of a fit: a race fit, or a background fit (which has no `flexible`). */
export type CardFit = Pick<RaceFit, "score" | "tier" | "reasons">;

/** A card in a choice grid. `tagline` is the record's recorded one-line description, when it has one. */
export interface Card {
  /** "Just <race>": the race on its own, listed ahead of its subraces. */
  alone?: boolean;
  key: string;
  name: string;
  chips: string[];
  fit: CardFit | null;
  /** When the fit comes from a race with a subrace: the subrace's name. */
  fitFrom?: string;
  noFacts: boolean;
  tagline?: string;
  /** A dragon option's damage type, shown after its name in a sheet's picker. */
  note?: string;
  /** A background's recorded "Good for" tips, when it has them. */
  goodFor?: string[];
  primary: string;
  secondary: string | null;
}

/** The record's recorded tagline, or undefined (so the card shows nothing). */
const tagOf = (o: { facts: readonly (ClassFact | SpeciesFact | BackgroundFact)[] | null }): string | undefined => taglineOf(o.facts) ?? undefined;

/** Short chips for a background: its fixed skills, from recorded facts only. Empty when nothing is recorded. */
export function backgroundChips(bg: BackgroundOption): string[] {
  return backgroundRuleFacts(bg.facts).flatMap((f) => (f.kind === "skillProficiency" ? [skillName(f.skill)] : []));
}

/** The six final ability modifiers, or null when no ranking is possible. */
export type FinalModifiers = Record<AbilityKey, number>;

/** What moves a save number. The sheet gives the answer, never the fixed number it starts from. */
export const saveGoesUp = (ability: AbilityKey) => `Your number goes up as your proficiency bonus and ${abilityName(ability)} do.`;

/** What a class calls its subclass ("domain", "patron"): the last word of the feature that asks for one, else "subclass". */
export function subclassWord(cls: ClassOption | null): string {
  const fact = cls?.facts?.find((f) => f.kind === "subclassChoice");
  return fact?.source.name.trim().split(/\s+/).pop()?.toLowerCase() || "subclass";
}

/** What these subclasses do for spells at `level`: `gives` some (free or to pick), only `adds` to the list to choose from, or neither. */
export function subclassSpells(subs: readonly ClassOption[], level: number): "gives" | "adds" | null {
  const kinds = new Set(subs.flatMap((s) => (s.facts ?? []).flatMap((f) => ("level" in f && f.level > level ? [] : [f.kind]))));
  return kinds.has("spellGrant") || kinds.has("spellChoice") ? "gives" : kinds.has("spellListAdditions") ? "adds" : null;
}

/**
 * Whether to rank backgrounds, and the hint to show when not. Ranking needs a class and final modifiers that are not all the same
 * (all equal says nothing about which skills suit). `untouched` is true while the scores are still the starting ones.
 */
export function backgroundMatchState(hasClass: boolean, modifiers: FinalModifiers | null, untouched = false): { modifiers: FinalModifiers | null; hint: string | null } {
  if (!hasClass) return { modifiers: null, hint: "Pick a class to see which backgrounds suit it." };
  const values = modifiers ? ABILITY_ORDER.map((a) => modifiers[a]) : [];
  if (!modifiers || untouched) return { modifiers: null, hint: "Set your ability scores to see which backgrounds suit them." };
  if (values.every((v) => v === values[0])) return { modifiers: null, hint: "Your ability scores are all level, so every background suits them equally." };
  return { modifiers, hint: null };
}

/**
 * The background cards. Without `modifiers`: records with facts first, then those without ("Details not recorded yet"), each group by name.
 * With them: best fit for the final ability modifiers first (see `rankBackgroundsForScores`), records without facts last.
 */
export function backgroundCards(o: BuilderOptionsResponse, modifiers: FinalModifiers | null = null): Card[] {
  const bgs = allowedBackgrounds(o).sort((a, b) => byName(a.summary, b.summary));
  const toCard = (b: BackgroundOption, fit: CardFit | null): Card => ({ key: b.summary.id, name: b.summary.name, chips: backgroundChips(b), fit, noFacts: b.facts === null, primary: b.summary.id, secondary: null, tagline: tagOf(b), goodFor: goodForOf(b.facts) ?? undefined });
  if (!modifiers) return plainOrdered(bgs.map((b) => toCard(b, null)));
  const withFacts = bgs.filter((b) => b.facts !== null);
  const ranked = rankBackgroundsForScores(withFacts.map((b) => ({ name: b.summary.name, b })), (x) => x.b.facts, modifiers);
  return [...ranked.map((r) => toCard(r.item.b, r.fit)), ...bgs.filter((b) => b.facts === null).map((b) => toCard(b, null))];
}

export function splitRecommended(cards: Card[]): { recommended: Card[]; others: Card[] } {
  const recommended = cards.filter((c) => c.fit && c.fit.tier !== "none");
  const rest = cards.filter((c) => !(c.fit && c.fit.tier !== "none"));
  return { recommended, others: [...rest.filter((c) => !c.noFacts), ...rest.filter((c) => c.noFacts)] };
}

const plainOrdered = (cards: Card[]): Card[] => [...cards.filter((c) => !c.noFacts), ...cards.filter((c) => c.noFacts)];

export function raceCards(o: BuilderOptionsResponse, ranking: AbilityRankEntry[] | null, race: SpeciesOption | null): { base: Card[]; subs: Card[] } {
  const bases = baseSpecies(o);
  if (!ranking) {
    const base = bases.map((s) => {
      const inc = increasesFor(s, null);
      return { key: s.summary.id, name: s.summary.name, chips: raceChips(inc), fit: null, noFacts: inc === null, primary: s.summary.id, secondary: null, tagline: tagOf(s) } as Card;
    });
    const subs = race
      ? subspeciesOf(o, race.summary.id).map((s) => {
          const inc = increasesFor(race, s);
          return { key: s.summary.id, name: s.summary.name, chips: raceChips(inc), fit: null, noFacts: inc === null, primary: race.summary.id, secondary: s.summary.id, tagline: tagOf(s) } as Card;
        })
      : [];
    return { base: plainOrdered(base), subs: plainOrdered(subs) };
  }
  const combos = raceChoicesForClass(o, ranking);
  const seen = new Set<string>();
  const base: Card[] = [];
  for (const c of combos) {
    if (seen.has(c.primary)) continue;
    seen.add(c.primary);
    const r = bases.find((s) => s.summary.id === c.primary)!;
    const sub = c.secondary ? subspeciesOf(o, c.primary).find((s) => s.summary.id === c.secondary) : null;
    base.push({
      key: c.primary,
      name: r.summary.name,
      chips: raceChips(increasesFor(r, null)),
      fit: r.facts !== null ? c.fit : null,
      fitFrom: r.facts !== null ? sub?.summary.name : undefined,
      noFacts: r.facts === null || (c.noFacts === true && !c.fit),
      primary: c.primary,
      secondary: null,
      tagline: tagOf(r),
    });
  }
  const subs: Card[] = race
    ? combos
        .filter((c) => c.primary === race.summary.id && c.secondary !== null)
        .map((c) => {
          const sub = subspeciesOf(o, race.summary.id).find((s) => s.summary.id === c.secondary)!;
          return { key: sub.summary.id, name: sub.summary.name, chips: raceChips(increasesFor(race, sub)), fit: c.fit, noFacts: c.noFacts === true, primary: race.summary.id, secondary: sub.summary.id, tagline: tagOf(sub) };
        })
    : [];
  return { base, subs };
}

/** The race-on-its-own option for the subrace step. */
export function aloneCard(o: BuilderOptionsResponse, ranking: AbilityRankEntry[] | null, race: SpeciesOption): Card {
  const inc = increasesFor(race, null);
  const fit = ranking && inc ? raceChoicesForClass(o, ranking).find((c) => c.primary === race.summary.id && c.secondary === null)?.fit ?? null : null;
  return { key: "__alone__", alone: true, name: `Just ${race.summary.name}`, chips: raceChips(inc), fit, noFacts: inc === null, primary: race.summary.id, secondary: null, tagline: tagOf(race) };
}

export function classCards(o: BuilderOptionsResponse, inc: SpeciesIncreases | null, cls: ClassOption | null): { base: Card[]; subs: Card[] } {
  const baseChoices = inc ? classChoicesForRace(o, inc) : plainChoices(baseClasses(o).map((c) => ({ id: c.summary.id, name: c.summary.name })));
  const base = baseChoices.map((c) => {
    const k = baseClasses(o).find((x) => x.summary.id === c.primary)!;
    return { key: c.key, name: c.label, chips: classChips(k, classFighting(k)), fit: c.fit, noFacts: k.facts === null, primary: c.primary, secondary: null, tagline: tagOf(k) } as Card;
  });
  const subs = cls
    ? subclassChoicesForRace(o, cls, inc).map((c) => {
        const s = subclassesOf(o, cls.summary.id).find((x) => x.summary.id === c.secondary)!;
        return { key: c.key, name: c.label, chips: classChips(s, classFighting(cls, s), false), fit: c.fit, noFacts: s.facts === null, primary: cls.summary.id, secondary: c.secondary, tagline: tagOf(s) } as Card;
      })
    : [];
  return { base: inc ? base : plainOrdered(base), subs: inc && cls?.facts ? subs : plainOrdered(subs) };
}

const TIERS: Record<RaceFit["tier"], number> = { strong: 0, good: 1, flexible: 2, none: 3 };
/** The subrace cards plus the race on its own, best fit first (race on its own first when nothing is ranked). */
export function withAlone(subs: Card[], alone: Card): Card[] {
  const all = [alone, ...subs];
  const rank = (c: Card) => (c.noFacts ? 5 : c.fit ? TIERS[c.fit.tier] : 4);
  return all.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || (b.c.fit?.score ?? 0) - (a.c.fit?.score ?? 0) || a.i - b.i).map((x) => x.c);
}

export interface AbilityTotal {
  ability: AbilityKey;
  /** The score from the chosen method, or null when it has none yet. */
  base: number | null;
  /** The race's recorded fixed increase plus any valid free-choice increase (0 when none). */
  bonus: number;
  /** The part of `bonus` that came from the player's free choices. */
  chosen: number;
  /** Base plus bonus, or null when there is no base yet. */
  total: number | null;
  modifier: number | null;
}

/** The six scores in sheet order: the base score plus the fixed increases plus the valid free-choice picks (invalid picks are ignored). */
export function abilityTotals(bases: readonly (number | null)[], inc: SpeciesIncreases | null, picks: ChoicePicks = []): AbilityTotal[] {
  const chosenBonuses = inc ? choiceBonuses(inc.choices, picks) : [];
  return ABILITY_ORDER.map((ability, i) => {
    const fixed = inc ? inc.fixed.filter((f) => f.ability === ability).reduce((sum, f) => sum + f.amount, 0) : 0;
    const chosen = chosenBonuses.filter((c) => c.ability === ability).reduce((sum, c) => sum + c.amount, 0);
    const bonus = fixed + chosen;
    const base = bases[i] ?? null;
    if (base === null) return { ability, base: null, bonus, chosen, total: null, modifier: null };
    const total = base + bonus;
    return { ability, base, bonus, chosen, total, modifier: Math.floor((total - 10) / 2) };
  });
}

/** "+2", "+0" or "\u22121" (a true minus sign). */
export const formatModifier = (n: number): string => (n < 0 ? `\u2212${-n}` : `+${n}`);

/** Small numbers in words, for how many kinds or names an option asks for (at most four). */
export const NUMBER_WORD = ["no", "one", "two", "three", "four"] as const;

/** "Fire damage · 15-foot cone", from an option's recorded fields; undefined when it has neither. */
export function featureOptionLine(o: FeatureChoiceOption): string | undefined {
  const damage = o.damageType && `${o.damageType[0]!.toUpperCase()}${o.damageType.slice(1)} damage`;
  const breath = o.breath && `${o.breath.lengthFeet}-foot ${o.breath.shape}`;
  return [damage, breath].filter(Boolean).join(" · ") || undefined;
}

/** One card per option of a feature choice. `secondary` is the name stored in the draft; `note` is what a list of bare names adds. */
export function featureCards(choice: FeatureChoice): Card[] {
  const asks = (n: number) => (choice.choice === "favoredEnemy" ? `You choose ${NUMBER_WORD[n]} kind${n === 1 ? "" : "s"}` : undefined);
  return choice.options.map((o) => ({
    key: o.name,
    name: o.name,
    chips: [],
    fit: null,
    noFacts: false,
    tagline: featureOptionLine(o) ?? (o.asksNames ? asks(o.asksNames) : undefined),
    ...(o.damageType ? { note: o.damageType } : {}),
    primary: choice.id,
    secondary: o.name,
  }));
}

/** One card per Fighting Style the class offers: its name and our own one-line summary of what it does. `secondary` is the name stored in the draft. */
export function fightingStyleCards(classId: string, choice: FightingStyleChoice): Card[] {
  return choice.options.map((o) => ({ key: o.name, name: o.name, chips: [], fit: null, noFacts: false, tagline: FIGHTING_STYLE_TEXT[o.effect], primary: classId, secondary: o.name }));
}
