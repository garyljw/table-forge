import type { AbilityKey, BackgroundFact, ClassFact, SkillKey, SpeciesFact } from "@table-forge/shared";
import { SkillKey as SkillKeySchema } from "@table-forge/shared";
import { ABILITY_ORDER } from "./describe.js";
import { SKILL_ABILITY } from "./backgroundFit.js";
import { isNonRuleFact } from "./factKinds.js";

/**
 * Proficiency bonus, saving throws and skill totals. Numbers only: showing "+2" or "−1" is the caller's job.
 * Built only from recorded facts (never from rules prose). Level 1 to 20; the builder only offers level 1 for now.
 */

/** The six ability modifiers. */
export type Modifiers = Readonly<Record<AbilityKey, number>>;

/** The standard proficiency bonus by character level: 1-4 +2, 5-8 +3, 9-12 +4, 13-16 +5, 17-20 +6. Throws a RangeError for anything but a whole level 1 to 20. */
export function proficiencyBonus(level: number): number {
  if (!Number.isInteger(level) || level < 1 || level > 20) throw new RangeError(`Level must be a whole number from 1 to 20, not ${level}`);
  return 2 + Math.floor((level - 1) / 4);
}

export interface SaveResult {
  ability: AbilityKey;
  modifier: number;
  proficient: boolean;
  /** The modifier plus the proficiency bonus when proficient. */
  total: number;
  /** The feature or section the proficiency was read from (for example "Proficiencies"), or null when not proficient. */
  source: string | null;
}

/**
 * The six saving throws, in ability order. Proficiency comes only from `savingThrowProficiency` facts of the BASE class
 * (pass the base class's facts, not a subclass's) at or below `level`. No class facts: nobody is proficient.
 */
export function savingThrows(mods: Modifiers, classFacts: readonly ClassFact[] | null | undefined, level: number): SaveResult[] {
  const bonus = proficiencyBonus(level);
  const given = new Map<AbilityKey, string>();
  for (const f of classFacts ?? []) {
    if (f.kind === "savingThrowProficiency" && f.level <= level && !given.has(f.ability)) given.set(f.ability, f.source.name);
  }
  return ABILITY_ORDER.map((ability) => {
    const source = given.get(ability) ?? null;
    const modifier = mods[ability];
    return { ability, modifier, proficient: source !== null, total: modifier + (source !== null ? bonus : 0), source };
  });
}

/** Which kind of record a proficiency comes from. */
export type GrantFrom = "class" | "species" | "background";

/** One record's facts, with the record's name (for example "Fighter", or a subrace). */
export interface FactSet<F> {
  name: string;
  facts: readonly F[] | null | undefined;
}

/** Everything that can give skills: the background, the species (race and subrace), and the class (class and level-1 subclass). */
export interface ProficiencySources {
  background?: FactSet<BackgroundFact> | null;
  species?: readonly FactSet<SpeciesFact>[];
  classes?: readonly FactSet<ClassFact>[];
}

/** One fixed grant of a skill. */
export interface SkillGrant {
  from: GrantFrom;
  /** The record's name. */
  owner: string;
  /** The feature, trait or section the grant was read from. */
  feature: string;
}

export interface SkillResult {
  skill: SkillKey;
  ability: AbilityKey;
  modifier: number;
  proficient: boolean;
  total: number;
  /** Every grant of this skill: fixed ones, then picked ones. A skill granted twice is proficient once; all grants are listed. */
  sources: SkillGrant[];
  /** True when proficient and a pick gave expertise: the proficiency bonus counts twice. */
  expert: boolean;
  /** The picks that gave expertise (empty unless `expert`). */
  expertiseSources: SkillGrant[];
}

/** A skill the player picked (or chose expertise in), with the choice it came from. */
export interface PickedSkillGrant extends SkillGrant {
  skill: SkillKey;
}

/** Picks to add to the fixed grants: skills that give proficiency, and skills that get expertise (which only counts for a skill the character is proficient in). */
export interface SkillPicks {
  skills?: readonly PickedSkillGrant[];
  expertise?: readonly PickedSkillGrant[];
}

/** The fixed skill grants (no choices) at or below `level`, in the order: background, species, class. */
function fixedGrants(src: ProficiencySources, level: number): Map<SkillKey, SkillGrant[]> {
  const out = new Map<SkillKey, SkillGrant[]>();
  const add = (skill: SkillKey, g: SkillGrant) => out.set(skill, [...(out.get(skill) ?? []), g]);
  for (const f of src.background?.facts ?? []) {
    if (f.kind === "skillProficiency") add(f.skill, { from: "background", owner: src.background!.name, feature: f.source.name });
  }
  for (const set of src.species ?? []) {
    for (const f of set.facts ?? []) if (f.kind === "skillProficiency") add(f.skill, { from: "species", owner: set.name, feature: f.source.name });
  }
  for (const set of src.classes ?? []) {
    for (const f of set.facts ?? []) if (f.kind === "skillProficiency" && f.level <= level) add(f.skill, { from: "class", owner: set.name, feature: f.source.name });
  }
  return out;
}

/** All 18 skills in A-Z order of their key, with modifier, proficiency and total. Fixed grants plus any `picks`; expertise doubles the bonus of a proficient skill. */
export function skillTotals(mods: Modifiers, sources: ProficiencySources, level: number, picks: SkillPicks = {}): SkillResult[] {
  const bonus = proficiencyBonus(level);
  const grants = fixedGrants(sources, level);
  return [...SkillKeySchema.options].sort().map((skill) => {
    const list: SkillGrant[] = [...(grants.get(skill) ?? [])];
    for (const p of picks.skills ?? []) if (p.skill === skill) list.push({ from: p.from, owner: p.owner, feature: p.feature });
    const ability = SKILL_ABILITY[skill];
    const modifier = mods[ability];
    const proficient = list.length > 0;
    const expertiseSources = proficient ? (picks.expertise ?? []).filter((p) => p.skill === skill).map((p) => ({ from: p.from, owner: p.owner, feature: p.feature })) : [];
    const expert = expertiseSources.length > 0;
    return { skill, ability, modifier, proficient, total: modifier + (proficient ? bonus : 0) + (expert ? bonus : 0), sources: list, expert, expertiseSources };
  });
}

/** A skill or expertise choice the player has not made yet. */
export interface PendingChoice {
  /** "skill" is a choice of proficiencies; "expertise" is a choice of skills to double the bonus of. */
  kind: "skill" | "expertise";
  from: GrantFrom;
  owner: string;
  feature: string;
  count: number;
  /** The skills to choose from, or "any". Always "any" for a plain expertise choice (it is from skills already proficient in). */
  options: readonly SkillKey[] | "any";
  /** An expertise choice may include thieves' tools. */
  includeThievesTools: boolean;
}

/** The skill and expertise choices not yet made, from `skillChoice` facts (class, subclass, species) and `expertiseChoice` facts (class), at or below `level`. Background has none. */
export function pendingSkillChoices(sources: ProficiencySources, level: number): PendingChoice[] {
  const out: PendingChoice[] = [];
  for (const set of sources.species ?? []) {
    for (const f of set.facts ?? []) {
      if (f.kind === "skillChoice") out.push({ kind: f.expertise ? "expertise" : "skill", from: "species", owner: set.name, feature: f.source.name, count: f.count, options: f.from, includeThievesTools: false });
    }
  }
  for (const set of sources.classes ?? []) {
    for (const f of set.facts ?? []) {
      if (isNonRuleFact(f) || f.level > level) continue;
      if (f.kind === "skillChoice") out.push({ kind: f.expertise ? "expertise" : "skill", from: "class", owner: set.name, feature: f.source.name, count: f.count, options: f.from, includeThievesTools: false });
      else if (f.kind === "expertiseChoice") out.push({ kind: "expertise", from: "class", owner: set.name, feature: f.source.name, count: f.count, options: "any", includeThievesTools: f.includeThievesTools });
    }
  }
  return out;
}
