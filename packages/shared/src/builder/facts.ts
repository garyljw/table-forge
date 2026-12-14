import { z } from "zod";
import { AbilityKey, DocumentKey, RecordId } from "../rules/common.js";

/**
 * Character facts: small structured statements about what a class or species gives, recorded ONCE in the data
 * (by reading the record's text, then checked against it) and each linked to the feature or trait it came from.
 * The app never parses rules prose at runtime; the character builder uses only these facts.
 *
 * There is deliberately no free-text field here (apart from the source name and a specific weapon's name), so
 * book prose cannot leak into a fact. Facts are NOT part of the rules records: they are separate data that points at a record by id (see `RecordFacts`), so the rules browser never shows or changes them.
 *
 * Levels 1 to 3 are the only ones recorded for now, but the schema allows 1 to 20.
 */

/**
 * Where a fact came from, so the app can show it and the data can be checked.
 */
export const FactSource = z.object({
  /**
   * The `ClassFeature.id` of the feature the fact came from, when there is one (for example `zz_wizard_arcane-craft`).
   * Null for facts that come from something that is not a feature: the Proficiencies block, a species' trait list, and so on.
   */
  featureId: z.string().min(1).nullable(),
  /** The feature, trait or section name as shown in the record, for example "Unarmored Defense", "Proficiencies" or "Ability Score Increase". */
  name: z.string().min(1),
});
export type FactSource = z.infer<typeof FactSource>;

/** The common fields of every class fact. */
const classFactBase = {
  /** The class level the fact applies from (1 to 20). A fact from a level 1 feature has `level: 1`; one from a level 3 subclass feature has `level: 3`. */
  level: z.number().int().min(1).max(20),
  /** The feature or section the fact was read from. */
  source: FactSource,
};

/** What a numbered use of an ability can be for (see `abilityUse`). */
export const AbilityUseKind = z.enum(["armorClass", "attack", "damage", "saveDC", "featureUses", "abilityCheck", "savingThrow", "hitPoints"]);
export type AbilityUseKind = z.infer<typeof AbilityUseKind>;

/**
 * A short, plain-language description of the record, in our own words (not copied from a book), shown on the builder's choice card.
 * It has no `level` and no `source`, because it does not come from a feature. At most one per record is used.
 * Example: `{ kind: "tagline", text: "A sturdy fighter who wins by hitting hard." }`.
 */
const taglineFact = z.object({ kind: z.literal("tagline"), text: z.string().trim().min(1).max(140) });

/**
 * A beginner-friendly "Good for" list for a background: what it helps with in play, in our own words (not copied from a book).
 * Like a tagline it is a description, not a rule, so it has no `level` and no `source`. At most one per record is used.
 * Example: `{ kind: "goodFor", items: ["Sneaking past guards", "Getting information out of people"] }`.
 */
const goodForFact = z.object({ kind: z.literal("goodFor"), items: z.array(z.string().trim().min(1).max(60)).min(1).max(4) });

/**
 * A fact recorded on a class record. Subclasses are class records too (with `parentClass` set) and carry only their own facts;
 * the parent class record holds the parent's. The analysis merges the two.
 */
export const ClassFact = z.discriminatedUnion("kind", [
  /**
   * The ability the class (or subclass) uses for its spellcasting. How much the class actually casts is recorded separately, as
   * `spellSlots` and `cantripsKnown` facts, so there is no "full / half caster" label here.
   * Example: a class whose Spellcasting feature says "Wisdom is your spellcasting ability" records
   * `{ kind: "spellcastingAbility", ability: "wisdom", level: 1, source: { featureId: "zz_mystic_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("spellcastingAbility"), ability: AbilityKey, ...classFactBase }),
  /**
   * How many spell slots the class (or subclass) has AT `level`, in total across all spell levels (1st-level and higher, not cantrips),
   * read from the class table or the subclass's own spellcasting table. `recovery` is when they come back: `longRest` for most casters,
   * `shortRest` for a Pact Magic style feature. Record one fact per class level 1 to 3 where there are slots; `source` is the spellcasting feature.
   * Example: a class table showing three 1st-level and two 2nd-level slots at class level 3 records
   * `{ kind: "spellSlots", level: 3, slots: 5, recovery: "longRest", source: { featureId: "zz_mystic_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("spellSlots"), slots: z.number().int().min(0), recovery: z.enum(["longRest", "shortRest"]), ...classFactBase }),
  /**
   * How many cantrips the class (or subclass) knows AT `level`. Record one fact per class level 1 to 3 where the class has cantrips;
   * `source` is the spellcasting feature.
   * Example: `{ kind: "cantripsKnown", level: 1, count: 3, source: { featureId: "zz_mystic_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("cantripsKnown"), count: z.number().int().min(0), ...classFactBase }),
  /**
   * A feature (at class level `level`) whose rule only works with, or improves, one kind of attack, so it shows what the class is built around:
   * - `meleeWeapon`: triggers on or improves melee weapon attacks (a feature that says "when you hit with a melee weapon attack").
   * - `rangedWeapon`: the same for ranged weapon attacks.
   * - `finesseOrRanged`: works with a finesse or a ranged weapon (a feature that says "the attack must use a finesse or a ranged weapon").
   * - `unarmed`: works with unarmed strikes (and similar), not with ordinary weapons.
   * Do NOT record player-choice options (Fighting Style options, invocations, manoeuvres, a subclass's chosen prey). Spell attacks are not an attack style:
   * they are shown by the cantrips and slots.
   * Example: an invented feature "Zorp Strike: when you hit a creature with a melee weapon attack, you can add extra damage" records
   * `{ kind: "attackStyle", style: "meleeWeapon", level: 2, source: { featureId: "zz_brawler_zorp-strike", name: "Zorp Strike" } }`.
   */
  z.object({ kind: z.literal("attackStyle"), style: z.enum(["meleeWeapon", "rangedWeapon", "finesseOrRanged", "unarmed"]), ...classFactBase }),
  /**
   * One category of armour the class is proficient with. Record ONE fact per category granted:
   * "light armor, medium armor, shields" is three facts (`light`, `medium`, `shields`). Facts from the Proficiencies block
   * have `featureId: null` and source name "Proficiencies". A subclass that grants heavy armour records `heavy` at the subclass level.
   */
  z.object({ kind: z.literal("armorTraining"), armor: z.enum(["light", "medium", "heavy", "shields"]), ...classFactBase }),
  /**
   * A whole category of weapons the class is proficient with. ONE fact per category: "simple weapons, martial weapons" is two facts.
   * Individual named weapons use `weaponTrainingSpecific` instead.
   */
  z.object({ kind: z.literal("weaponTraining"), category: z.enum(["simple", "martial"]), ...classFactBase }),
  /**
   * One individually named weapon the class is proficient with, such as "hand crossbows" or "rapiers" in an invented class's list.
   * `weaponId` is the id of the record in the weapons table when it is known (for example `zz_rapier`), otherwise null. `name` is the weapon as written.
   * Recorded for later; the ability analysis ignores it for now.
   */
  z.object({ kind: z.literal("weaponTrainingSpecific"), weaponId: z.string().min(1).nullable(), name: z.string().min(1), ...classFactBase }),
  /**
   * A feature that ties a number to one or more abilities.
   * - `abilities`: the abilities involved (at least one).
   * - `mode`: `"all"` when the feature uses every listed ability together (Armour Class = 10 + Dexterity + Constitution is `["dexterity", "constitution"]`, `"all"`);
   *   `"either"` when the character uses one of them, by choice or whichever is higher (a save DC using Strength or Dexterity is `["strength", "dexterity"]`, `"either"`).
   * - `use`: what the ability is used for: `armorClass`, `attack` (attack rolls), `damage` (damage rolls), `saveDC` (a save DC the class sets),
   *   `featureUses` (how many times a feature can be used), `abilityCheck`, `savingThrow` (a bonus to saves), or `hitPoints`.
   * Example: an invented "Stoneskin" feature "your AC equals 10 plus your Dexterity and Constitution modifiers" is
   * `{ kind: "abilityUse", abilities: ["dexterity", "constitution"], mode: "all", use: "armorClass", level: 1, source: { featureId: "zz_brawler_stoneskin", name: "Stoneskin" } }`.
   */
  z.object({ kind: z.literal("abilityUse"), abilities: z.array(AbilityKey).min(1), mode: z.enum(["all", "either"]), use: AbilityUseKind, ...classFactBase }),
  /**
   * The class gains the Fighting Style feature. Every option shapes weapon fighting, so it is recorded once, without the chosen option.
   * `level` is the class level the feature is gained at; `source` is that feature.
   */
  z.object({ kind: z.literal("fightingStyle"), ...classFactBase }),
  /**
   * Recorded on a BASE class only: the level at which the subclass is chosen (`level` is that level; a class that picks at 1st level has `level: 1`).
   */
  z.object({ kind: z.literal("subclassChoice"), ...classFactBase }),
  taglineFact,
]);
export type ClassFact = z.infer<typeof ClassFact>;

/**
 * A fact recorded on a species (race) record. A subrace record holds only its own facts; the parent race record holds the parent's.
 */
export const SpeciesFact = z.discriminatedUnion("kind", [
  /**
   * A fixed ability score increase: "Your Wisdom score increases by 2" is `{ kind: "abilityScoreIncrease", ability: "wisdom", amount: 2, source: { featureId: null, name: "Ability Score Increase" } }`.
   * One fact per ability.
   */
  z.object({ kind: z.literal("abilityScoreIncrease"), ability: AbilityKey, amount: z.number().int().min(1).max(2), source: FactSource }),
  /**
   * A free choice of increases: "two other ability scores of your choice increase by 1" (the species already raises Charisma) is
   * `{ kind: "abilityScoreChoice", count: 2, amount: 1, excludes: ["charisma"], source: ... }`.
   * `count`: how many different abilities the player picks; `amount`: the increase for each; `excludes`: abilities that cannot be picked (empty when any can).
   */
  z.object({ kind: z.literal("abilityScoreChoice"), count: z.number().int().min(1).max(6), amount: z.number().int().min(1).max(2), excludes: z.array(AbilityKey), source: FactSource }),
  taglineFact,
]);
export type SpeciesFact = z.infer<typeof SpeciesFact>;

/** The 18 skills, in camelCase. Skill names are generic game terms. */
export const SkillKey = z.enum([
  "acrobatics",
  "animalHandling",
  "arcana",
  "athletics",
  "deception",
  "history",
  "insight",
  "intimidation",
  "investigation",
  "medicine",
  "nature",
  "perception",
  "performance",
  "persuasion",
  "religion",
  "sleightOfHand",
  "stealth",
  "survival",
]);
export type SkillKey = z.infer<typeof SkillKey>;

/**
 * A fact recorded on a background record. `source` names the benefit block it was read from
 * (featureId is null: backgrounds have no class features), for example "Skill Proficiencies", "Tool Proficiencies" or "Languages".
 */
export const BackgroundFact = z.discriminatedUnion("kind", [
  /**
   * One skill the background makes the character proficient in. ONE fact per skill: two skills are two facts.
   * Example: `{ kind: "skillProficiency", skill: "insight", source: { featureId: null, name: "Skill Proficiencies" } }`.
   */
  z.object({ kind: z.literal("skillProficiency"), skill: SkillKey, source: FactSource }),
  /**
   * One specific tool, kit or set of vehicles the background grants proficiency with. `name` is the tool as written; `itemId` is the id of
   * the record in the items table when it is known (for example `zz_glowsmith-tools`), otherwise null.
   * Example: `{ kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, source: { featureId: null, name: "Tool Proficiencies" } }`.
   */
  z.object({ kind: z.literal("toolProficiency"), name: z.string().min(1).max(80), itemId: z.string().min(1).nullable(), source: FactSource }),
  /**
   * "One type of artisan's tools / gaming set / musical instrument of your choice". `count` is how many are picked; `category` which kind.
   * Example: `{ kind: "toolChoice", count: 1, category: "gamingSet", source: { featureId: null, name: "Tool Proficiencies" } }`.
   */
  z.object({
    kind: z.literal("toolChoice"),
    count: z.number().int().min(1).max(4),
    category: z.enum(["artisansTools", "gamingSet", "musicalInstrument"]),
    source: FactSource,
  }),
  /**
   * Languages of the player's choice: "two languages of your choice" is `{ kind: "languageChoice", count: 2, source: { featureId: null, name: "Languages" } }`.
   */
  z.object({ kind: z.literal("languageChoice"), count: z.number().int().min(1).max(4), source: FactSource }),
  taglineFact,
  goodForFact,
]);
export type BackgroundFact = z.infer<typeof BackgroundFact>;

/**
 * The facts recorded for ONE rules record, as separate data pointing at the record by id. This is the shape of one facts file in the
 * private data repo (`data/<book>/facts/<recordId>.json`) and of the JSON in one row of the D1 `facts` table (`data` column).
 * It is never a field on the rules records themselves, and the rules browser does not read it.
 *
 * - `table`: which rules table the record is in; it decides which kind of fact the list may hold.
 * - `recordId`: the id of the class, subclass, species, subspecies or background record the facts describe.
 * - `documentKey`: the document that record belongs to. Facts are only served alongside a record the caller can see
 *   (the record's document is visible and not masked for them), so this must match the record's own `documentKey`.
 * - `facts`: the facts; a subclass or subrace holds only its own, the parent record holds the parent's.
 */
export const RecordFacts = z.discriminatedUnion("table", [
  z.object({ table: z.literal("classes"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(ClassFact) }),
  z.object({ table: z.literal("species"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(SpeciesFact) }),
  z.object({ table: z.literal("backgrounds"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(BackgroundFact) }),
]);
export type RecordFacts = z.infer<typeof RecordFacts>;
