import type { AbilityKey } from "@table-forge/shared";
import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import type { FactSet, SkillResult } from "./proficiency.js";

/**
 * Hit points, hit dice, speed, size, darkvision and passive Perception. Numbers and names only: wording is the caller's job.
 * Built only from recorded facts and structured record fields (never from rules prose). Level 1 to 20; the builder only offers level 1 for now.
 */

export type HitDieSides = 6 | 8 | 10 | 12;

/** The sides of a hit die from a class record's `hitDice` ("1d10", "d10", "D10", with spaces around), or null for anything else. */
export function hitDieSides(hitDice: string | null | undefined): HitDieSides | null {
  const m = /^(?:1)?d(6|8|10|12)$/.exec((hitDice ?? "").trim().toLowerCase());
  return m ? (Number(m[1]) as HitDieSides) : null;
}

/** A species trait that the most specific record decided: the subrace's, else the race's. */
export interface SpeciesTrait<T> {
  value: T;
  from: "race" | "subrace";
  /** The name of the record it was read from (the subrace or the race). */
  sourceName: string;
  /** What the subrace's trait replaced, when it did. */
  replaced: { value: T; sourceName: string } | null;
}

export interface SpeciesTraits {
  /** Walking speed in feet. */
  speed: SpeciesTrait<number> | null;
  size: SpeciesTrait<"small" | "medium"> | null;
  /** Darkvision range in feet. */
  darkvision: SpeciesTrait<number> | null;
}

/** Speed, size and darkvision from the race and subrace facts (either may be missing). A subrace's fact replaces the race's. */
export function speciesTraits(race: FactSet<SpeciesFact> | null | undefined, subrace: FactSet<SpeciesFact> | null | undefined): SpeciesTraits {
  function pick<T>(read: (f: SpeciesFact) => T | undefined): SpeciesTrait<T> | null {
    const of = (set: FactSet<SpeciesFact> | null | undefined) => {
      for (const f of set?.facts ?? []) {
        const v = read(f);
        if (v !== undefined) return v;
      }
      return undefined;
    };
    const r = of(race);
    const s = of(subrace);
    if (s !== undefined) return { value: s, from: "subrace", sourceName: subrace!.name, replaced: r !== undefined ? { value: r, sourceName: race!.name } : null };
    if (r !== undefined) return { value: r, from: "race", sourceName: race!.name, replaced: null };
    return null;
  }
  return {
    speed: pick((f) => (f.kind === "speed" ? f.feet : undefined)),
    size: pick((f) => (f.kind === "size" ? f.size : undefined)),
    darkvision: pick((f) => (f.kind === "darkvision" ? f.feet : undefined)),
  };
}

/** The record that says heavy armour never slows the character (a `heavyArmorNoSpeedPenalty` fact on the race or subrace), or null. */
export function heavyArmorNoSpeedPenalty(race: FactSet<SpeciesFact> | null | undefined, subrace: FactSet<SpeciesFact> | null | undefined): { sourceName: string } | null {
  for (const set of [subrace, race]) if (set?.facts?.some((f) => f.kind === "heavyArmorNoSpeedPenalty")) return { sourceName: set.name };
  return null;
}

/** Extra hit points from a trait or feature that adds some per level. */
export interface HpBonus {
  /** The total added at the character's level. */
  total: number;
  /** Added for each level it applies to. */
  perLevel: number;
  from: "race" | "subrace" | "class" | "subclass";
  /** The record's name (for example the subrace or subclass). */
  owner: string;
  /** The trait or feature as printed. */
  feature: string;
}

export interface HpBonusSources {
  race?: FactSet<SpeciesFact> | null;
  subrace?: FactSet<SpeciesFact> | null;
  cls?: FactSet<ClassFact> | null;
  subclass?: FactSet<ClassFact> | null;
}

/**
 * Every `hitPointsPerLevel` fact that adds hit points at `level`. A species trait applies to every character level; a class or subclass
 * feature applies to each level in the class from the level the fact says (so a level 3 feature adds nothing at level 1, and 2 at level 4).
 */
export function hitPointBonuses(src: HpBonusSources, level: number): HpBonus[] {
  const out: HpBonus[] = [];
  const species = [["race", src.race], ["subrace", src.subrace]] as const;
  for (const [from, set] of species) {
    for (const f of set?.facts ?? []) if (f.kind === "hitPointsPerLevel") out.push({ total: f.amount * level, perLevel: f.amount, from, owner: set!.name, feature: f.source.name });
  }
  const classes = [["class", src.cls], ["subclass", src.subclass]] as const;
  for (const [from, set] of classes) {
    for (const f of set?.facts ?? []) {
      if (f.kind !== "hitPointsPerLevel" || f.level > level) continue;
      out.push({ total: f.amount * (level - f.level + 1), perLevel: f.amount, from, owner: set!.name, feature: f.source.name });
    }
  }
  return out;
}

export interface HitPoints {
  total: number;
  /** What the hit die gives: the full die at level 1, then the fixed average (half the die plus one) for each level after. */
  die: number;
  /** What Constitution adds (or takes away) over all levels, after the rule that every level gives at least 1 hit point. */
  constitution: number;
  bonuses: HpBonus[];
  /** The hit dice the character has, for example "3d8". */
  hitDice: string;
}

/** Hit point maximum at `level`: the full die at level 1, then the fixed average each level, plus Constitution each level (a level never gives less than 1), plus the bonuses. */
export function hitPoints(i: { sides: HitDieSides; level: number; conMod: number; bonuses?: readonly HpBonus[] }): HitPoints {
  const average = i.sides / 2 + 1;
  let die = 0;
  let gained = 0;
  for (let l = 1; l <= i.level; l++) {
    const base = l === 1 ? i.sides : average;
    die += base;
    gained += Math.max(1, base + i.conMod);
  }
  const bonuses = [...(i.bonuses ?? [])];
  return { total: gained + bonuses.reduce((n, b) => n + b.total, 0), die, constitution: gained - die, bonuses, hitDice: `${i.level}d${i.sides}` };
}

/** Initiative at the start of a fight: the Dexterity modifier. Null while the scores are not set. */
export function initiative(mods: Readonly<Record<AbilityKey, number>> | null | undefined): number | null {
  return mods ? mods.dexterity : null;
}

/** Passive Perception: 10 plus the Perception total (so proficiency and expertise count). Null when the skill totals are not worked out yet. */
export function passivePerception(skills: readonly Pick<SkillResult, "skill" | "total">[] | null | undefined): number | null {
  const p = skills?.find((s) => s.skill === "perception");
  return p ? 10 + p.total : null;
}
