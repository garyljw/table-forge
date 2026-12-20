import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import type { FactSet } from "./proficiency.js";

/**
 * Armour and weapon training: what the character is proficient with, from the class, subclass, race and subrace facts.
 * Built only from recorded facts (never from rules prose). Wording is the caller's job.
 */

export type ArmorCategory = "light" | "medium" | "heavy" | "shields";
export type WeaponCategory = "simple" | "martial";

/** The armour categories in the order they are shown. */
export const ARMOR_ORDER: readonly ArmorCategory[] = ["light", "medium", "heavy", "shields"];
/** The weapon categories in the order they are shown. */
export const WEAPON_CATEGORY_ORDER: readonly WeaponCategory[] = ["simple", "martial"];

export type TrainingRole = "class" | "subclass" | "race" | "subrace";

/** Where one piece of training came from. */
export interface TrainingSource {
  role: TrainingRole;
  /** The record's name (the class, subclass, race or subrace). */
  owner: string;
  /** The feature, trait or section the fact was read from. */
  feature: string;
}

export interface TrainingSources {
  cls?: FactSet<ClassFact> | null;
  subclass?: FactSet<ClassFact> | null;
  race?: FactSet<SpeciesFact> | null;
  subrace?: FactSet<SpeciesFact> | null;
}

export interface ArmorTraining {
  armor: ArmorCategory;
  sources: TrainingSource[];
}

export interface SpecificWeaponTraining {
  /** The id of the weapon's record when it is known. */
  weaponId: string | null;
  /** The weapon as first written. */
  name: string;
  sources: TrainingSource[];
  /** The whole category that already includes this weapon and that the character also has; null when none does or the weapon's category is unknown. */
  coveredBy: WeaponCategory | null;
}

export interface WeaponTrainingResult {
  categories: { category: WeaponCategory; sources: TrainingSource[] }[];
  specific: SpecificWeaponTraining[];
}

/** Every fact of the sources that counts at `level`, each with where it came from. Class and subclass facts need `level <= level`; species facts always count. */
function* grants(src: TrainingSources, level: number): Generator<{ fact: ClassFact | SpeciesFact; source: Omit<TrainingSource, "feature"> }> {
  const roles = [
    ["class", src.cls, true],
    ["subclass", src.subclass, true],
    ["race", src.race, false],
    ["subrace", src.subrace, false],
  ] as const;
  for (const [role, set, leveled] of roles) {
    for (const fact of set?.facts ?? []) {
      if (leveled && "level" in fact && fact.level > level) continue;
      yield { fact, source: { role, owner: set!.name } };
    }
  }
}

function addSource(list: TrainingSource[], s: TrainingSource) {
  if (!list.some((x) => x.role === s.role && x.owner === s.owner && x.feature === s.feature)) list.push(s);
}

/** The armour categories the character is trained in (light, medium, heavy, shields, in that order), each with every source. A category nobody grants is left out. */
export function armorTraining(src: TrainingSources, level: number): ArmorTraining[] {
  const by = new Map<ArmorCategory, TrainingSource[]>();
  for (const { fact, source } of grants(src, level)) {
    if (fact.kind !== "armorTraining") continue;
    const list = by.get(fact.armor) ?? [];
    by.set(fact.armor, list);
    addSource(list, { ...source, feature: fact.source.name });
  }
  return ARMOR_ORDER.filter((a) => by.has(a)).map((armor) => ({ armor, sources: by.get(armor)! }));
}

/**
 * The weapon training: whole categories (simple, martial) and individually named weapons. A specific weapon is the same weapon when
 * its `weaponId` matches (or, with no id, its name matches ignoring case); their sources are merged. `categoryOf` looks a weapon's
 * category up by id (it is not in the facts); a weapon with no id, or one the lookup does not know, is never marked as covered.
 */
export function weaponTraining(src: TrainingSources, level: number, categoryOf: (weaponId: string) => WeaponCategory | null | undefined): WeaponTrainingResult {
  const cats = new Map<WeaponCategory, TrainingSource[]>();
  const specific = new Map<string, Omit<SpecificWeaponTraining, "coveredBy">>();
  for (const { fact, source } of grants(src, level)) {
    if (fact.kind === "weaponTraining") {
      const list = cats.get(fact.category) ?? [];
      cats.set(fact.category, list);
      addSource(list, { ...source, feature: fact.source.name });
    } else if (fact.kind === "weaponTrainingSpecific") {
      // The same weapon: the same id, or the same name ignoring case (so a fact with an id and one without still merge, in either order; two different ids never merge).
      const name = fact.name.trim().toLowerCase();
      const e =
        [...specific.values()].find((x) => (fact.weaponId !== null && x.weaponId === fact.weaponId) || ((fact.weaponId === null || x.weaponId === null) && x.name.trim().toLowerCase() === name)) ??
        (() => {
          const created = { weaponId: fact.weaponId, name: fact.name, sources: [] as TrainingSource[] };
          specific.set(String(specific.size), created);
          return created;
        })();
      if (e.weaponId === null) e.weaponId = fact.weaponId;
      addSource(e.sources, { ...source, feature: fact.source.name });
    }
  }
  return {
    categories: WEAPON_CATEGORY_ORDER.filter((c) => cats.has(c)).map((category) => ({ category, sources: cats.get(category)! })),
    specific: [...specific.values()].map((w) => {
      const own = w.weaponId !== null ? categoryOf(w.weaponId) : null;
      return { ...w, coveredBy: own && cats.has(own) ? own : null };
    }),
  };
}
