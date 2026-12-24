import type { AbilityKey, ClassFact, SpeciesFact } from "@table-forge/shared";
import type { ChoiceSource, OwnerRole } from "./choices.js";
import { proficiencyBonus, type Modifiers } from "./proficiency.js";

/**
 * What a character's magic is, built only from recorded facts (never from rules prose). Numbers and ids only: wording is the caller's job.
 * Level 1 to 20; counts are recorded for levels 1 to 3 and the builder only offers level 1 for now.
 */

/** The records that can give magic. As for choices, a subclass counts only when the caller passes it. */
export interface SpellcastingSources {
  cls?: ChoiceSource<ClassFact> | null;
  subclass?: ChoiceSource<ClassFact> | null;
  race?: ChoiceSource<SpeciesFact> | null;
  subrace?: ChoiceSource<SpeciesFact> | null;
}

/** One part of a sum. `value` is null while the ability scores are not set. */
export interface SpellSumPart {
  kind: "base" | "proficiency" | "ability" | "level";
  value: number | null;
}

/** A sum and its parts; `total` is null when any part is. */
export interface SpellSum {
  total: number | null;
  parts: SpellSumPart[];
}

/** The save DC and spell attack bonus with one ability. */
export interface SpellNumbers {
  ability: AbilityKey;
  saveDC: SpellSum;
  attack: SpellSum;
}

/** Which record gave something, and the feature or trait it was read from. */
export interface SpellOrigin {
  ownerName: string;
  ownerRole: OwnerRole;
  sourceName: string;
}

export interface FreeSpell extends SpellOrigin {
  spellId: string;
  /** `always`: always prepared. `cantrip`: a cantrip known. */
  prepared: "always" | "cantrip";
  /** The ability it is cast with: the granting text's own, otherwise the class's; null when neither says. */
  ability: AbilityKey | null;
}

export interface AddedListSpell extends SpellOrigin {
  spellId: string;
}

/** A pick from another class's list. */
export interface SpellPick extends SpellOrigin {
  /** `${recordId}#${factIndex}`, as for the other builder choices. */
  id: string;
  list: string;
  spellLevel: number;
  count: number;
  ability: AbilityKey | null;
}

export interface Spellcasting {
  /** True when the class (or subclass) casts spells at this level. Race magic alone does not make this true: see `free` and `choices`. */
  casts: boolean;
  /** The class's spellcasting ability, or null when it does not cast. */
  ability: AbilityKey | null;
  /** The class list the picks come from when it is not the class's own, otherwise null. */
  list: string | null;
  /** Cantrips the class table says are known, including any free ones it counts. */
  cantripsKnown: number;
  /** Cantrips the player picks. */
  cantripsToChoose: number;
  /** Spells of 1st level and higher the player picks to know; null when the class does not learn spells this way. */
  spellsKnown: number | null;
  /** How many spells are prepared; null when the class does not prepare. `count` is null while the scores are not set. */
  spellsPrepared: { ability: AbilityKey; count: number | null; parts: SpellSumPart[] } | null;
  /** Spells of 1st level in the spellbook; null when the class has no spellbook. */
  spellbook: number | null;
  slots: { count: number; recovery: "shortRest" | "longRest" } | null;
  /** The class's save DC and attack bonus; null when it does not cast. */
  numbers: SpellNumbers | null;
  /** Spells given for free, with where each comes from. They do not use up a pick. */
  free: FreeSpell[];
  /** Spells added to the class's list to choose from. */
  extraListSpells: AddedListSpell[];
  /** Extra picks from other lists. */
  choices: SpellPick[];
  /** Numbers for every other ability that free spells and picks use (a race's own), so race magic has its DC and attack bonus. */
  otherNumbers: SpellNumbers[];
}

const levelOf = (f: ClassFact): number => ("level" in f ? f.level : 1);

interface Placed {
  fact: ClassFact | SpeciesFact;
  index: number;
  record: { id: string; name: string };
  role: OwnerRole;
}

/** Everything a character of these records can do with spells at `level`. `mods` is null while the ability scores are not set. */
export function spellcastingOf(sources: SpellcastingSources, level: number, mods: Modifiers | null): Spellcasting {
  const bonus = proficiencyBonus(level);
  const placed: Placed[] = [];
  for (const role of ["class", "subclass", "race", "subrace"] as const) {
    const src = role === "class" ? sources.cls : sources[role];
    (src?.facts ?? []).forEach((fact, index) => {
      if ("level" in fact && fact.level > level) return;
      placed.push({ fact, index, record: src!, role });
    });
  }
  const origin = (p: Placed): SpellOrigin => ({ ownerName: p.record.name, ownerRole: p.role, sourceName: "source" in p.fact ? p.fact.source.name : "" });
  const of = <K extends ClassFact["kind"]>(kind: K) => placed.flatMap((p) => (p.fact.kind === kind ? [p.fact as Extract<ClassFact, { kind: K }>] : []));
  /** The fact of this kind from the highest level reached. */
  const latest = <K extends "cantripsKnown" | "spellSlots" | "spellsKnown" | "spellsPrepared">(kind: K) =>
    of(kind).reduce<Extract<ClassFact, { kind: K }> | null>((best, f) => (best === null || levelOf(f) >= levelOf(best) ? f : best), null);

  const sum = (parts: SpellSumPart[]): SpellSum => ({ total: parts.some((p) => p.value === null) ? null : parts.reduce((n, p) => n + p.value!, 0), parts });
  const numbersFor = (ability: AbilityKey): SpellNumbers => {
    const modifier: SpellSumPart = { kind: "ability", value: mods ? mods[ability] : null };
    const proficiency: SpellSumPart = { kind: "proficiency", value: bonus };
    return { ability, saveDC: sum([{ kind: "base", value: 8 }, proficiency, modifier]), attack: sum([proficiency, modifier]) };
  };

  const casting = latest("spellsKnown");
  const ability = of("spellcastingAbility")[0]?.ability ?? null;
  const casts = ability !== null;

  const free: FreeSpell[] = [];
  const extraListSpells: AddedListSpell[] = [];
  const choices: SpellPick[] = [];
  let includedCantrips = 0;
  for (const p of placed) {
    const f = p.fact;
    if (f.kind === "spellGrant") {
      if (f.includedInCount) includedCantrips += f.spellIds.length;
      for (const spellId of f.spellIds) free.push({ ...origin(p), spellId, prepared: f.prepared, ability: f.ability ?? ability });
    } else if (f.kind === "spellListAdditions") {
      for (const spellId of f.spellIds) extraListSpells.push({ ...origin(p), spellId });
    } else if (f.kind === "spellChoice") {
      choices.push({ ...origin(p), id: `${p.record.id}#${p.index}`, list: f.list, spellLevel: f.spellLevel, count: f.count, ability: f.ability ?? ability });
    }
  }

  const prepared = latest("spellsPrepared");
  let spellsPrepared: Spellcasting["spellsPrepared"] = null;
  if (prepared) {
    const share = prepared.levels === "full" ? level : Math.floor(level / 2);
    const modifier = mods ? mods[prepared.ability] : null;
    spellsPrepared = {
      ability: prepared.ability,
      count: modifier === null ? null : Math.max(1, modifier + share),
      parts: [{ kind: "ability", value: modifier }, { kind: "level", value: share }],
    };
  }

  const cantripsKnown = latest("cantripsKnown")?.count ?? 0;
  const slots = latest("spellSlots");
  const book = of("spellbook");
  const others = new Set([...free, ...choices].flatMap((x) => (x.ability !== null && x.ability !== ability ? [x.ability] : [])));

  return {
    casts,
    ability,
    list: casting?.list ?? null,
    cantripsKnown,
    cantripsToChoose: Math.max(0, cantripsKnown - includedCantrips),
    spellsKnown: casting?.count ?? null,
    spellsPrepared,
    spellbook: book.length > 0 ? book.reduce((n, f) => n + f.count, 0) : null,
    slots: slots && slots.slots > 0 ? { count: slots.slots, recovery: slots.recovery } : null,
    numbers: ability === null ? null : numbersFor(ability),
    free,
    extraListSpells,
    choices,
    otherNumbers: [...others].map(numbersFor),
  };
}
