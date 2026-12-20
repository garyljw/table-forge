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

/** The kinds of tool a player may be asked to pick from. Generic game terms. */
export const ToolCategory = z.enum(["artisansTools", "gamingSet", "musicalInstrument"]);
export type ToolCategory = z.infer<typeof ToolCategory>;

/** A language's name as written, for example "Zorpish". Language names are generic game terms, not prose. */
export const LanguageName = z.string().trim().min(1).max(40);
export type LanguageName = z.infer<typeof LanguageName>;

/** One tool as written, with the id of its record in the items table when known (see `toolProficiency`). */
const ToolOption = z.object({ name: z.string().min(1).max(80), itemId: z.string().min(1).nullable() });

/** The choice of skills in a `skillChoice` fact: a list of at least two, or "any" skill. */
const SkillChoiceFrom = z.union([z.literal("any"), z.array(SkillKey).min(2)]);

/** A distance in feet in whole 5-foot steps, from 5 up to `max`. */
const feetMultipleOf5 = (max: number) => z.number().int().min(5).max(max).multipleOf(5);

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
  /**
   * One saving throw the class is proficient in. ONE fact per saving throw: "Strength, Constitution" is two facts.
   * Facts from the Proficiencies block have `featureId: null` and source name "Proficiencies".
   * Example: `{ kind: "savingThrowProficiency", ability: "wisdom", level: 1, source: { featureId: null, name: "Proficiencies" } }`.
   */
  z.object({ kind: z.literal("savingThrowProficiency"), ability: AbilityKey, ...classFactBase }),
  /**
   * One fixed skill a class or subclass feature makes the character proficient in. ONE fact per skill.
   * Example: an invented feature "Zorp Senses: you gain proficiency in Perception" records
   * `{ kind: "skillProficiency", skill: "perception", level: 3, source: { featureId: "zz_brawler_zorp-senses", name: "Zorp Senses" } }`.
   */
  z.object({ kind: z.literal("skillProficiency"), skill: SkillKey, ...classFactBase }),
  /**
   * "Choose N skills from this list" (or "any skills"). `count` is how many are picked; `from` is the allowed skills, or `"any"`.
   * `expertise` is true when the same feature also doubles the proficiency bonus for the skills picked.
   * Example: an invented subclass feature "gain two skills from Arcana, History or Nature, and your proficiency bonus is doubled for them" records
   * `{ kind: "skillChoice", count: 2, from: ["arcana", "history", "nature"], expertise: true, level: 3, source: { featureId: "zz_brawler_zorp-lore", name: "Zorp Lore" } }`.
   */
  z.object({ kind: z.literal("skillChoice"), count: z.number().int().min(1).max(6), from: SkillChoiceFrom, expertise: z.boolean(), ...classFactBase }),
  /**
   * "Pick N skills you are proficient in; your proficiency bonus is doubled for them." `includeThievesTools` is true when
   * thieves' tools proficiency may be one of the picks.
   * Example: `{ kind: "expertiseChoice", count: 2, includeThievesTools: true, level: 1, source: { featureId: "zz_brawler_zorp-mastery", name: "Zorp Mastery" } }`.
   */
  z.object({ kind: z.literal("expertiseChoice"), count: z.number().int().min(1).max(4), includeThievesTools: z.boolean(), ...classFactBase }),
  /**
   * One specific tool, kit or set of vehicles the class or subclass grants proficiency with. `name` is the tool as written; `itemId` is the
   * id of the record in the items table when known, otherwise null. ONE fact per tool.
   * Example: `{ kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, level: 1, source: { featureId: null, name: "Proficiencies" } }`.
   */
  z.object({ kind: z.literal("toolProficiency"), ...ToolOption.shape, ...classFactBase }),
  /**
   * Tools of the player's choice. `count` is how many are picked; `categories` are the kinds they may come from.
   * "One artisan's tool or one musical instrument" is `count: 1` with `categories: ["artisansTools", "musicalInstrument"]`.
   * Example: `{ kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], level: 1, source: { featureId: null, name: "Proficiencies" } }`.
   */
  z.object({ kind: z.literal("toolChoice"), count: z.number().int().min(1).max(4), categories: z.array(ToolCategory).min(1), ...classFactBase }),
  /**
   * A fixed language the class or subclass grants (including a secret class language). ONE fact per language.
   * Example: `{ kind: "language", name: "Zorpish", level: 1, source: { featureId: "zz_brawler_zorp-tongue", name: "Zorp Tongue" } }`.
   */
  z.object({ kind: z.literal("language"), name: LanguageName, ...classFactBase }),
  /**
   * Languages of the player's choice: "one language of your choice" is `{ kind: "languageChoice", count: 1, level: 1, source: ... }`.
   */
  z.object({ kind: z.literal("languageChoice"), count: z.number().int().min(1).max(4), ...classFactBase }),
  /**
   * The class (or subclass) raises the hit point maximum by `amount` for each level in the class, from `level` on (a feature that says
   * "your hit point maximum increases by 1 and increases by 1 again whenever you gain a level in this class").
   * Example: an invented feature "Zorp Hide" at 1st level records
   * `{ kind: "hitPointsPerLevel", amount: 1, level: 1, source: { featureId: "zz_brawler_zorp-hide", name: "Zorp Hide" } }`.
   * The hit die itself is not a fact: it comes from the class record.
   */
  z.object({ kind: z.literal("hitPointsPerLevel"), amount: z.number().int().min(1).max(5), ...classFactBase }),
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
  /**
   * One fixed skill the species makes the character proficient in. ONE fact per skill.
   * Example: `{ kind: "skillProficiency", skill: "perception", source: { featureId: null, name: "Zorp Senses" } }`.
   */
  z.object({ kind: z.literal("skillProficiency"), skill: SkillKey, source: FactSource }),
  /**
   * "Choose N skills from this list" (or "any"); same fields as the class fact. `expertise` is true when the proficiency bonus is also doubled for them.
   * Example: `{ kind: "skillChoice", count: 1, from: ["stealth", "survival"], expertise: false, source: { featureId: null, name: "Zorp Skill" } }`.
   */
  z.object({ kind: z.literal("skillChoice"), count: z.number().int().min(1).max(6), from: SkillChoiceFrom, expertise: z.boolean(), source: FactSource }),
  /**
   * One category of armour the species makes the character proficient with. ONE fact per category: "light and medium armor" is two facts
   * (`light`, `medium`). `source` is the trait as printed.
   * Example: `{ kind: "armorTraining", armor: "medium", source: { featureId: null, name: "Zorp Armor Training" } }`.
   */
  z.object({ kind: z.literal("armorTraining"), armor: z.enum(["light", "medium", "heavy", "shields"]), source: FactSource }),
  /**
   * One individually named weapon the species makes the character proficient with. ONE fact per weapon: "the zorp axe and the brine bow" is two facts.
   * `weaponId` is the id of the record in the weapons table when there is one (for example `zz_zorp-axe`), otherwise null; `name` is the weapon as written.
   * Example: `{ kind: "weaponTrainingSpecific", weaponId: "zz_zorp-axe", name: "Zorp axe", source: { featureId: null, name: "Zorp Weapon Training" } }`.
   */
  z.object({ kind: z.literal("weaponTrainingSpecific"), weaponId: z.string().min(1).nullable(), name: z.string().min(1), source: FactSource }),
  /**
   * One specific tool the species grants proficiency with. `itemId` is the items-table id when known, otherwise null.
   * Example: `{ kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, source: { featureId: null, name: "Zorp Training" } }`.
   */
  z.object({ kind: z.literal("toolProficiency"), ...ToolOption.shape, source: FactSource }),
  /**
   * Tools of the player's choice from the listed categories (same as the class fact).
   * Example: `{ kind: "toolChoice", count: 1, categories: ["artisansTools"], source: { featureId: null, name: "Zorp Training" } }`.
   */
  z.object({ kind: z.literal("toolChoice"), count: z.number().int().min(1).max(4), categories: z.array(ToolCategory).min(1), source: FactSource }),
  /**
   * Tools of the player's choice from a short fixed list of named tools. `count` is how many are picked.
   * Example: an invented race "proficiency with one of glowsmith's tools, zorp kit or brine set" records
   * `{ kind: "toolChoiceFromList", count: 1, options: [{ name: "Glowsmith's tools", itemId: null }, { name: "Zorp kit", itemId: null }, { name: "Brine set", itemId: null }], source: { featureId: null, name: "Zorp Training" } }`.
   */
  z.object({ kind: z.literal("toolChoiceFromList"), count: z.number().int().min(1).max(4), options: z.array(ToolOption).min(2), source: FactSource }),
  /**
   * A fixed language the species speaks. ONE fact per language.
   * Example: `{ kind: "language", name: "Zorpish", source: { featureId: null, name: "Languages" } }`.
   */
  z.object({ kind: z.literal("language"), name: LanguageName, source: FactSource }),
  /**
   * Languages of the player's choice: "one extra language of your choice" is `{ kind: "languageChoice", count: 1, source: { featureId: null, name: "Languages" } }`.
   */
  z.object({ kind: z.literal("languageChoice"), count: z.number().int().min(1).max(4), source: FactSource }),
  /**
   * The base walking speed in feet (a multiple of 5). At most one `speed` per record. The most specific record wins: a subrace
   * that changes the speed records the NEW total, which replaces the parent race's; a subrace that does not change it records none.
   * Only walking speed is recorded. `source` is the trait as printed.
   * Example: `{ kind: "speed", feet: 30, source: { featureId: null, name: "Speed" } }`.
   */
  z.object({ kind: z.literal("speed"), feet: feetMultipleOf5(120), source: FactSource }),
  /**
   * The creature size. At most one `size` per record, normally on the parent race (its Size trait).
   * Example: `{ kind: "size", size: "small", source: { featureId: null, name: "Size" } }`.
   */
  z.object({ kind: z.literal("size"), size: z.enum(["small", "medium"]), source: FactSource }),
  /**
   * Darkvision range in feet (a multiple of 5). At most one `darkvision` per record. The most specific record wins: a subrace with
   * a longer-range version records its own, which replaces the parent's.
   * Example: `{ kind: "darkvision", feet: 60, source: { featureId: null, name: "Darkvision" } }`.
   */
  z.object({ kind: z.literal("darkvision"), feet: feetMultipleOf5(300), source: FactSource }),
  /**
   * The hit point maximum increases by `amount` at level 1 and by `amount` again each level after (a trait like "your hit point
   * maximum increases by 1, and it increases by 1 every time you gain a level").
   * Example: `{ kind: "hitPointsPerLevel", amount: 1, source: { featureId: null, name: "Zorp Toughness" } }`.
   */
  z.object({ kind: z.literal("hitPointsPerLevel"), amount: z.number().int().min(1).max(5), source: FactSource }),
  taglineFact,
]);
export type SpeciesFact = z.infer<typeof SpeciesFact>;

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
   * "One type of artisan's tools / gaming set / musical instrument of your choice". `count` is how many are picked; `categories` which kinds they may come from
   * (more than one when the player may pick from several, for example artisan's tools or a musical instrument).
   * Example: `{ kind: "toolChoice", count: 1, categories: ["gamingSet"], source: { featureId: null, name: "Tool Proficiencies" } }`.
   */
  z.object({ kind: z.literal("toolChoice"), count: z.number().int().min(1).max(4), categories: z.array(ToolCategory).min(1), source: FactSource }),
  /**
   * Languages of the player's choice: "two languages of your choice" is `{ kind: "languageChoice", count: 2, source: { featureId: null, name: "Languages" } }`.
   */
  z.object({ kind: z.literal("languageChoice"), count: z.number().int().min(1).max(4), source: FactSource }),
  /**
   * A fixed language the background grants. ONE fact per language.
   * Example: `{ kind: "language", name: "Zorpish", source: { featureId: null, name: "Languages" } }`.
   */
  z.object({ kind: z.literal("language"), name: LanguageName, source: FactSource }),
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
]).superRefine((rf, ctx) => {
  // At most one speed, size and darkvision fact per species record (the most specific record wins when combining).
  if (rf.table !== "species") return;
  for (const kind of ["speed", "size", "darkvision"] as const) {
    if (rf.facts.filter((f) => f.kind === kind).length > 1) {
      ctx.addIssue({ code: "custom", path: ["facts"], message: `At most one "${kind}" fact per record` });
    }
  }
});
export type RecordFacts = z.infer<typeof RecordFacts>;
