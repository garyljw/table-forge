import { z } from "zod";
import { AbilityKey, DocumentKey, RecordId } from "../rules/common.js";
import { SpellLevel } from "../rules/spell.js";

/**
 * Character facts: small structured statements about what a class or species gives, recorded ONCE in the data
 * (by reading the record's text, then checked against it) and each linked to the feature or trait it came from.
 * The app never parses rules prose at runtime; the character builder uses only these facts.
 *
 * There is deliberately no free-text field here (apart from the source name, a specific weapon's name, and the
 * descriptions written in OUR OWN words: `tagline`, `goodFor` and a `feature` fact's `summary`), so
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

/**
 * When a feature matters: `turn` = something you choose to do on your turn; `trigger` = applies when something happens (a reaction,
 * a hit, a failed roll, dropping to 0 hit points); `always` = always on, or out of combat.
 */
export const FeatureUse = z.enum(["turn", "trigger", "always"]);
export type FeatureUse = z.infer<typeof FeatureUse>;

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

/**
 * Starting equipment, as structured statements. A starting-equipment fact is ONE choice group: the book's "(a) X or (b) Y" line is one group
 * with two options, and a fixed line ("Glowing pebble and a zorp axe") is one group with a single option. Each option is a bundle of entries.
 * Names are item names as written (game terms), never prose.
 */

/** The rules table a specific starting item lives in. `item_sets` is used for a named group such as a pack or "an arcane focus". */
export const EquipmentTable = z.enum(["items", "weapons", "armor", "item_sets"]);
export type EquipmentTable = z.infer<typeof EquipmentTable>;

/** The kinds of item a starting-equipment entry can be "any of". Generic game terms. */
export const EquipmentKind = z.enum(["simpleWeapon", "simpleMeleeWeapon", "martialWeapon", "martialMeleeWeapon", "musicalInstrument", "artisansTools"]);
export type EquipmentKind = z.infer<typeof EquipmentKind>;

const equipmentQuantity = z.number().int().min(1).max(100);

/**
 * One specific item. `ref` is the rules table the item is in and `itemId` its id there, or null when the book names an item that has no
 * record (then `name` is the item as printed). `name` is always the item as written.
 * Example: `{ kind: "item", ref: "weapons", itemId: "zz_zorp-axe", name: "Zorp axe", quantity: 2 }`;
 * an item with no record: `{ kind: "item", ref: "items", itemId: null, name: "Glowing pebble", quantity: 1 }`.
 */
export const EquipmentItemEntry = z.object({
  kind: z.literal("item"),
  ref: EquipmentTable,
  itemId: z.string().min(1).nullable(),
  name: z.string().min(1).max(80),
  quantity: equipmentQuantity,
});
export type EquipmentItemEntry = z.infer<typeof EquipmentItemEntry>;

/**
 * "Any" item of a kind, picked by the player. Example: "any simple weapon" is `{ kind: "anyOf", of: "simpleWeapon", quantity: 1 }`;
 * "two martial weapons" is `{ kind: "anyOf", of: "martialWeapon", quantity: 2 }`.
 */
export const EquipmentAnyEntry = z.object({ kind: z.literal("anyOf"), of: EquipmentKind, quantity: equipmentQuantity });
export type EquipmentAnyEntry = z.infer<typeof EquipmentAnyEntry>;

/** An entry of a class's starting equipment: a specific item or "any of a kind". */
export const EquipmentEntry = z.discriminatedUnion("kind", [EquipmentItemEntry, EquipmentAnyEntry]);
export type EquipmentEntry = z.infer<typeof EquipmentEntry>;

/**
 * A background entry that is whatever tool the player picked for the background's `toolChoice` fact (for example an entertainer's
 * instrument). `pick` is the zero-based index of the tool among all tools picked through the record's `toolChoice` facts, in fact order
 * (so the first pick of the first `toolChoice` fact is 0). It must be less than the total `count` of those facts.
 * Example: `{ kind: "followsToolChoice", pick: 0 }`.
 */
export const EquipmentFollowsToolChoiceEntry = z.object({ kind: z.literal("followsToolChoice"), pick: z.number().int().min(0).max(3) });
export type EquipmentFollowsToolChoiceEntry = z.infer<typeof EquipmentFollowsToolChoiceEntry>;

/**
 * One random result from a roll table, rolled by the player (the thing they get is the text of the row the roll lands on). Background entries only.
 * `tableId` is the roll table record's id and `name` a short label for what is rolled, used on screen before the roll ("Roll for a ...").
 * Example: `{ kind: "rollOnTable", tableId: "zz_zorp-oddments", name: "Oddment", quantity: 1 }`.
 */
export const EquipmentRollOnTableEntry = z.object({ kind: z.literal("rollOnTable"), tableId: RecordId, name: z.string().min(1).max(80), quantity: equipmentQuantity });
export type EquipmentRollOnTableEntry = z.infer<typeof EquipmentRollOnTableEntry>;

/** An entry of a background's equipment: a class-style entry, one that follows the tool pick, or a roll on a table. */
export const BackgroundEquipmentEntry = z.discriminatedUnion("kind", [EquipmentItemEntry, EquipmentAnyEntry, EquipmentFollowsToolChoiceEntry, EquipmentRollOnTableEntry]);
export type BackgroundEquipmentEntry = z.infer<typeof BackgroundEquipmentEntry>;

/**
 * One option of a class's choice group: a bundle of entries. `ifProficient` is true when the book says the option is only for a character
 * who is proficient with it ("a warhammer (if proficient)").
 */
export const ClassEquipmentOption = z.object({ entries: z.array(EquipmentEntry).min(1).max(12), ifProficient: z.literal(true).optional() });
export type ClassEquipmentOption = z.infer<typeof ClassEquipmentOption>;

/** One option of a background's choice group: a bundle of entries. */
export const BackgroundEquipmentOption = z.object({ entries: z.array(BackgroundEquipmentEntry).min(1).max(12) });
export type BackgroundEquipmentOption = z.infer<typeof BackgroundEquipmentOption>;

/** The 13 damage types, in lower case. Generic game terms. */
export const DamageType = z.enum(["acid", "bludgeoning", "cold", "fire", "force", "lightning", "necrotic", "piercing", "poison", "psychic", "radiant", "slashing", "thunder"]);
export type DamageType = z.infer<typeof DamageType>;

/** What a `featureChoice` fact asks the player to pick. */
export const FeatureChoiceKind = z.enum(["dragonAncestor", "favoredEnemy", "favoredTerrain"]);
export type FeatureChoiceKind = z.infer<typeof FeatureChoiceKind>;

/** The area and save of a breath weapon. `widthFeet` is for a line only. */
export const BreathWeapon = z.object({ shape: z.enum(["line", "cone"]), lengthFeet: feetMultipleOf5(300), widthFeet: feetMultipleOf5(60).optional(), save: AbilityKey });
export type BreathWeapon = z.infer<typeof BreathWeapon>;

/**
 * One option of a `featureChoice` fact. `name` is the option as printed. `asksNames`: the player also types that many names
 * (an option such as "two kinds of humanoid" has `asksNames: 2`).
 */
export const FeatureChoiceOption = z.object({
  name: z.string().trim().min(1).max(60),
  damageType: DamageType.optional(),
  breath: BreathWeapon.optional(),
  asksNames: z.number().int().min(1).max(4).optional(),
});
export type FeatureChoiceOption = z.infer<typeof FeatureChoiceOption>;

/**
 * A feature the player makes one pick for. Option names are unique, a line is the only shape with a width, and a record has
 * at most one `featureChoice` of each `choice`. `source` is the same as that of the record's `feature` fact for the feature,
 * so the sheet can show the pick on that line.
 */
const featureChoiceShape = { kind: z.literal("featureChoice"), choice: FeatureChoiceKind, options: z.array(FeatureChoiceOption).min(2).max(30) };

/** Spell record ids, at least one, none twice. */
const spellIds = z.array(RecordId).min(1).max(40).refine((a) => new Set(a).size === a.length, "Spell ids must be unique");

/** A class's spell list, by its slug as spell records name it (for example "zorpist"). */
const SpellListSlug = z.string().regex(/^[a-z]+(-[a-z]+)*$/);

/** Spells given for free: they do not use up a pick (see `spellGrant`). */
const spellGrantShape = {
  kind: z.literal("spellGrant"),
  spellIds,
  prepared: z.enum(["always", "cantrip"]),
  /** Only where the granting text names an ability for these spells; otherwise the class's spellcasting ability applies. */
  ability: AbilityKey.optional(),
  /** True when the class's own cantrip count already includes these (the player picks that many fewer). */
  includedInCount: z.literal(true).optional(),
};

/** A pick from another class's spell list (see `spellChoice`). */
const spellChoiceShape = { kind: z.literal("spellChoice"), list: SpellListSlug, spellLevel: SpellLevel, count: z.number().int().min(1).max(10), ability: AbilityKey.optional() };

/** The common fields of every class fact. */
const classFactBase = {
  /** The class level the fact applies from (1 to 20). A fact from a level 1 feature has `level: 1`; one from a level 3 subclass feature has `level: 3`. */
  level: z.number().int().min(1).max(20),
  /** The feature or section the fact was read from. */
  source: FactSource,
};

/** What a Fighting Style option does, as far as the app can apply it. */
export const FightingStyleEffect = z.enum(["archery", "defense", "dueling", "greatWeaponFighting", "protection", "twoWeaponFighting"]);
export type FightingStyleEffect = z.infer<typeof FightingStyleEffect>;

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

/** A roll as written, such as "2d6". */
const DiceRoll = z.string().regex(/^[1-9]\d?d[1-9]\d{0,2}$/);

/** Values that change with level: each step holds from its `level` on, in ascending level order. */
const levelSteps = <T extends z.ZodRawShape>(value: T) =>
  z
    .array(z.object({ level: z.number().int().min(1).max(20), ...value }))
    .min(1)
    .refine((a) => (a as { level: number }[]).every((d, i, all) => i === 0 || d.level > all[i - 1]!.level), "Step levels must be strictly ascending");

const DiceSteps = levelSteps({ dice: DiceRoll });

/**
 * How big a feature's number is: the dice at the character's level, plus the flat number at that level, plus one ability's modifier,
 * plus a share of the level (`times`, or `half` rounded up); `min` is the least it can be. At least one of the first four.
 */
export const FeatureAmount = z
  .strictObject({
    dice: DiceSteps.optional(),
    flat: levelSteps({ amount: z.number().int().min(1).max(100) }).optional(),
    ability: AbilityKey.optional(),
    levels: z.union([z.strictObject({ times: z.number().int().min(1).max(20) }), z.strictObject({ half: z.literal(true) })]).optional(),
    min: z.number().int().min(0).max(20).optional(),
  })
  .refine((a) => a.dice !== undefined || a.flat !== undefined || a.ability !== undefined || a.levels !== undefined, "An amount needs dice, a flat number, an ability or levels")
  .refine((a) => a.min === undefined || a.dice === undefined, "A minimum cannot be used with dice");
export type FeatureAmount = z.infer<typeof FeatureAmount>;

/** "dragonAncestor": read from the record's dragon ancestor pick. */
const fromAncestor = z.literal("dragonAncestor");

const amountNumber = <S extends string>(shows: S) => z.strictObject({ shows: z.literal(shows), amount: FeatureAmount });

/**
 * One of the character's own numbers on a feature line. `saveDC` is 8 + proficiency bonus + the ability's modifier; `check` is the
 * skill's total with the proficiency bonus doubled; `area` and `resistance` come from the dragon ancestor pick.
 * Example: `{ shows: "healing", amount: { dice: [{ level: 1, dice: "1d8" }], levels: { times: 1 } } }`.
 */
export const FeatureNumber = z.discriminatedUnion("shows", [
  z.strictObject({ shows: z.literal("uses"), per: z.enum(["rest", "longRest"]), amount: FeatureAmount }),
  amountNumber("healing"),
  amountNumber("healingPool"),
  z.strictObject({ shows: z.literal("damage"), amount: FeatureAmount, types: z.union([z.array(DamageType).min(1).max(4), fromAncestor]).optional() }),
  amountNumber("damageBonus"),
  amountNumber("temporaryHitPoints"),
  z.strictObject({ shows: z.literal("die"), amount: z.strictObject({ dice: DiceSteps }) }),
  amountNumber("spellSlotLevels"),
  z.strictObject({ shows: z.literal("saveDC"), save: z.union([AbilityKey, fromAncestor]), ability: AbilityKey }),
  z.strictObject({ shows: z.literal("check"), skill: SkillKey }),
  z.strictObject({ shows: z.literal("area") }),
  z.strictObject({ shows: z.literal("resistance") }),
]);
export type FeatureNumber = z.infer<typeof FeatureNumber>;

/** The fields of a `feature` fact, apart from where it came from. */
const featureFactShape = { kind: z.literal("feature"), use: FeatureUse, summary: z.string().trim().min(1).max(140), numbers: z.array(FeatureNumber).min(1).max(4).optional() };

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
   * How many spells of 1st level and higher the class (or subclass) knows AT `level`. Record one fact per class level 1 to 3 where the
   * class table has such a column. `list` is set only when the picks (cantrips too) come from another class's list.
   * Example: `{ kind: "spellsKnown", count: 3, level: 1, source: { featureId: "zz_mystic_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("spellsKnown"), count: z.number().int().min(0).max(40), list: SpellListSlug.optional(), ...classFactBase }),
  /**
   * The class prepares spells: as many as the ability's modifier plus its class level (`full`) or half of it, rounded down (`half`), at least 1.
   * `level` is the level preparing starts at.
   * Example: `{ kind: "spellsPrepared", ability: "wisdom", levels: "half", level: 2, source: { featureId: "zz_warden_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("spellsPrepared"), ability: AbilityKey, levels: z.enum(["full", "half"]), ...classFactBase }),
  /**
   * How many spells of 1st level are put in the spellbook at `level`.
   * Example: `{ kind: "spellbook", count: 4, level: 1, source: { featureId: "zz_scholar_spellcasting", name: "Spellcasting" } }`.
   */
  z.object({ kind: z.literal("spellbook"), count: z.number().int().min(1).max(20), ...classFactBase }),
  /**
   * Spells added to the class's list to choose from (they still use up a pick).
   * Example: `{ kind: "spellListAdditions", spellIds: ["zz_zorp-flash"], level: 1, source: { featureId: "zz_pact_extra-spells", name: "Zorp Spells" } }`.
   */
  z.object({ kind: z.literal("spellListAdditions"), spellIds, ...classFactBase }),
  /**
   * Spells the class gives for free. `prepared` is `always` for spells always prepared, `cantrip` for cantrips known. A cantrip the
   * character already knows is not given twice (nothing to record for that).
   * Example: `{ kind: "spellGrant", spellIds: ["zz_zorp-glow"], prepared: "cantrip", level: 1, source: { featureId: "zz_order_glow", name: "Zorp Glow" } }`.
   */
  z.object({ ...spellGrantShape, ...classFactBase }),
  /**
   * The player picks `count` spells of `spellLevel` from another class's list.
   * Example: `{ kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 1, level: 1, source: { featureId: "zz_order_study", name: "Zorp Study" } }`.
   */
  z.object({ ...spellChoiceShape, ...classFactBase }),
  /**
   * Good picks of `spellLevel` from the class's list, best first, in an order that stays balanced however many are taken. Advice, not a
   * rule: it has no source, and nothing is shown as a fact. At most one per spell level per record.
   * Example: `{ kind: "suggestedSpells", spellLevel: 0, spellIds: ["zz_zorp-glow", "zz_zorp-flick"] }`.
   */
  z.object({ kind: z.literal("suggestedSpells"), spellLevel: SpellLevel, spellIds }),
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
   * The class gains the Fighting Style feature. `level` is the class level the feature is gained at; `source` is that feature.
   * `options` lists the styles the class can pick from, each with its name as printed and the `effect` the app knows how to apply
   * (`archery`, `defense`, `dueling`, `greatWeaponFighting`, `protection`, `twoWeaponFighting`). Names and effects are unique within the fact, and a record has at most one `fightingStyle` fact.
   * The available options are recorded here; the player's own pick is not (it is part of the character).
   * Example: an invented class whose Fighting Style offers two styles records
   * `{ kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level: 1, source: { featureId: "zz_brawler_fighting-style", name: "Fighting Style" } }`.
   */
  z.object({
    kind: z.literal("fightingStyle"),
    options: z.array(z.object({ name: z.string().trim().min(1).max(60), effect: FightingStyleEffect })).min(1).max(10),
    ...classFactBase,
  }),
  /**
   * The exact Armour Class a feature gives while the character wears no armour: `base` + the modifier of each ability in `abilities`
   * (0 to 2 of them). `shield` says whether holding a shield keeps the benefit (`allowed`; the shield's +2 then adds) or ends it (`notAllowed`).
   * At most one per record. The `abilityUse` / `armorClass` fact still exists for the ability analysis; this one is for the AC maths.
   * Example: an invented "Stoneskin: while wearing no armor, your AC is 10 + Dexterity + Constitution" (shields fine) records
   * `{ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed", level: 1, source: { featureId: "zz_brawler_stoneskin", name: "Stoneskin" } }`.
   */
  z.object({
    kind: z.literal("unarmoredArmorClass"),
    base: z.number().int().min(10).max(20),
    abilities: z.array(AbilityKey).max(2).refine((a) => new Set(a).size === a.length, "Abilities must be unique"),
    shield: z.enum(["allowed", "notAllowed"]),
    ...classFactBase,
  }),
  /**
   * Armour the class will not wear. `forbiddenArmorIds` are armour record ids (min 1). `shields` is `nonMetalOnly` (may use a shield that is not metal),
   * `forbidden` or `allowed`. At most one per record.
   * The book says "metal" but does not say which armours are metal, so the list is a recorded judgement (not-metal: padded, leather, studded leather, hide;
   * every other armour is metal). The shield can be wood or metal, hence `nonMetalOnly`.
   * Example: `{ kind: "armorRestriction", forbiddenArmorIds: ["zz_chain-shirt"], shields: "nonMetalOnly", level: 1, source: { featureId: null, name: "Proficiencies" } }`.
   */
  z.object({ kind: z.literal("armorRestriction"), forbiddenArmorIds: z.array(z.string().min(1)).min(1).refine((a) => new Set(a).size === a.length, "Armour ids must be unique"), shields: z.enum(["nonMetalOnly", "forbidden", "allowed"]), ...classFactBase }),
  /**
   * A martial arts feature. It applies only while the character wears no armour, carries no shield, and is unarmed or holding only
   * the weapons it covers (those conditions belong to this kind, so they are not recorded). While it applies: Dexterity may replace Strength
   * for the attack and damage rolls of unarmed strikes and covered weapons, and the martial arts die may replace their damage die.
   * - `dice`: the die at each level it changes, in ascending level order; the first level is the fact's own `level`.
   * - `weaponIds`: weapon record ids that are covered by name (may be empty).
   * - `simpleMelee`: simple melee weapons are covered too, apart from those with one of `exceptProperties`; null when they are not.
   * - `bonusUnarmedStrike`: after the Attack action with an unarmed strike or covered weapon, one unarmed strike as a bonus action.
   * At most one per record. Any `abilityUse` / `attackStyle` facts still exist for the ability analysis; this one is for the attack maths.
   * Example: an invented "Zorp Fists" feature records
   * `{ kind: "martialArts", dice: [{ level: 1, dice: "1d4" }, { level: 6, dice: "1d6" }], weaponIds: ["zz_zorp-blade"], simpleMelee: { exceptProperties: ["heavy"] }, bonusUnarmedStrike: true, level: 1, source: { featureId: "zz_brawler_zorp-fists", name: "Zorp Fists" } }`.
   */
  z.object({
    kind: z.literal("martialArts"),
    dice: z
      .array(z.object({ level: z.number().int().min(1).max(20), dice: DiceRoll }))
      .min(1)
      .refine((a) => a.every((d, i) => i === 0 || d.level > a[i - 1]!.level), "Dice levels must be strictly ascending"),
    weaponIds: z.array(RecordId).refine((a) => new Set(a).size === a.length, "Weapon ids must be unique"),
    simpleMelee: z
      .object({ exceptProperties: z.array(z.enum(["two-handed", "heavy"])).refine((a) => new Set(a).size === a.length, "Properties must be unique") })
      .nullable(),
    bonusUnarmedStrike: z.boolean(),
    ...classFactBase,
  }),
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
   * `mayHaveNone`: the player may answer that there is no language to learn (a feature that teaches a language only if the chosen
   * creature speaks one): `{ kind: "languageChoice", count: 1, mayHaveNone: true, level: 1, source: { featureId: "zz_tracker_quarry", name: "Zorp Quarry" } }`.
   */
  z.object({ kind: z.literal("languageChoice"), count: z.number().int().min(1).max(4), mayHaveNone: z.literal(true).optional(), ...classFactBase }),
  /**
   * The class (or subclass) raises the hit point maximum by `amount` for each level in the class, from `level` on (a feature that says
   * "your hit point maximum increases by 1 and increases by 1 again whenever you gain a level in this class").
   * Example: an invented feature "Zorp Hide" at 1st level records
   * `{ kind: "hitPointsPerLevel", amount: 1, level: 1, source: { featureId: "zz_brawler_zorp-hide", name: "Zorp Hide" } }`.
   * The hit die itself is not a fact: it comes from the class record.
   */
  z.object({ kind: z.literal("hitPointsPerLevel"), amount: z.number().int().min(1).max(5), ...classFactBase }),
  /**
   * One choice group of the class's starting equipment (read from the class's equipment text). ONE fact per line of the book's list:
   * "(a) a zorp axe or (b) any simple weapon" is one fact with two options; a fixed line such as "Glowing pebble and a zorp axe" is one fact with one
   * option. `level` is 1 and `source` the equipment section.
   * Example: an invented line "(a) two zorp axes or (b) any simple weapon" records
   * `{ kind: "startingEquipment", options: [{ entries: [{ kind: "item", ref: "weapons", itemId: "zz_zorp-axe", name: "Zorp axe", quantity: 2 }] }, { entries: [{ kind: "anyOf", of: "simpleWeapon", quantity: 1 }] }], level: 1, source: { featureId: null, name: "Equipment" } }`.
   */
  z.object({ kind: z.literal("startingEquipment"), options: z.array(ClassEquipmentOption).min(1).max(6), ...classFactBase }),
  /**
   * The gold the class may start with instead of its equipment (the starting wealth table): `dice` dice of `sides` sides, times `multiplier`, in gp.
   * At most one per class record.
   * Example: "3d6 x 10 gp" is `{ kind: "startingWealth", dice: 3, sides: 6, multiplier: 10, level: 1, source: { featureId: null, name: "Starting Wealth" } }`.
   */
  z.object({ kind: z.literal("startingWealth"), dice: z.number().int().min(1).max(10), sides: z.number().int().min(2).max(20), multiplier: z.number().int().min(1).max(1000), ...classFactBase }),
  /**
   * One line on the character sheet for one feature. `summary` is OUR OWN words, never book text (like a tagline); `use` says when it
   * matters (see `FeatureUse`). `source.featureId` says which feature holds the rules text. At most one per source per record.
   * Example: an invented "Zorp Surge" feature records
   * `{ kind: "feature", use: "turn", summary: "Push yourself to do one more thing.", level: 1, source: { featureId: "zz_brawler_zorp-surge", name: "Zorp Surge" } }`.
   */
  z.object({ ...featureFactShape, ...classFactBase }),
  /**
   * A choice made for a feature (see `featureChoiceShape`).
   * Example: `{ kind: "featureChoice", choice: "favoredEnemy", options: [{ name: "Zorps" }, { name: "Two Kinds of Folk", asksNames: 2 }], level: 1, source: { featureId: "zz_tracker_quarry", name: "Zorp Quarry" } }`.
   */
  z.object({ ...featureChoiceShape, ...classFactBase }),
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
   * Recorded on a subrace whose ability score increases replace the parent's instead of adding to them: only the subrace's own
   * `abilityScoreIncrease` / `abilityScoreChoice` facts count. Nothing else of the parent is affected. At most one per record.
   * Example: `{ kind: "replacesParentAbilityIncreases", source: { featureId: null, name: "Ability Score Increase" } }`.
   */
  z.object({ kind: z.literal("replacesParentAbilityIncreases"), source: FactSource }),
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
   * Wearing heavy armour never reduces the character's speed, even when their Strength is below the armour's requirement. At most one per record
   * (on the race; a subrace inherits it).
   * Example: `{ kind: "heavyArmorNoSpeedPenalty", source: { featureId: null, name: "Zorp Stride" } }`.
   */
  z.object({ kind: z.literal("heavyArmorNoSpeedPenalty"), source: FactSource }),
  /**
   * The hit point maximum increases by `amount` at level 1 and by `amount` again each level after (a trait like "your hit point
   * maximum increases by 1, and it increases by 1 every time you gain a level").
   * Example: `{ kind: "hitPointsPerLevel", amount: 1, source: { featureId: null, name: "Zorp Toughness" } }`.
   */
  z.object({ kind: z.literal("hitPointsPerLevel"), amount: z.number().int().min(1).max(5), source: FactSource }),
  /**
   * Spells a trait gives for free (same fields as the class fact, without a level).
   * Example: `{ kind: "spellGrant", spellIds: ["zz_zorp-glow"], prepared: "cantrip", ability: "charisma", source: { featureId: null, name: "Zorp Magic" } }`.
   */
  z.object({ ...spellGrantShape, source: FactSource }),
  /**
   * A trait's pick from a class's spell list (same fields as the class fact, without a level).
   * Example: `{ kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 1, ability: "intelligence", source: { featureId: null, name: "Zorp Cantrip" } }`.
   */
  z.object({ ...spellChoiceShape, source: FactSource }),
  /**
   * One line on the character sheet for one trait, in OUR OWN words (same fields as the class fact, without a level). The rules text is
   * found by `source.name`, with `featureId` null. At most one per source per record.
   * Example: `{ kind: "feature", use: "always", summary: "You can tell which way is north.", source: { featureId: null, name: "Zorp Compass" } }`.
   */
  z.object({ ...featureFactShape, source: FactSource }),
  /**
   * A choice made for a trait (see `featureChoiceShape`).
   * Example: `{ kind: "featureChoice", choice: "dragonAncestor", options: [{ name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } }, { name: "Zz Brine", damageType: "acid", breath: { shape: "line", lengthFeet: 30, widthFeet: 5, save: "dexterity" } }], source: { featureId: null, name: "Zorp Ancestry" } }`.
   */
  z.object({ ...featureChoiceShape, source: FactSource }),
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
  /**
   * One choice group of the background's equipment (read from its Equipment benefit). ONE fact per choice: a list of fixed items is one fact
   * with one option; "a glowing pebble or a humming stone" is one fact with two options. An entry may follow the player's tool pick
   * (`followsToolChoice`) for an item that is whatever tool they picked. Gold is recorded separately as `pouchGold`.
   * Example: `{ kind: "startingEquipment", options: [{ entries: [{ kind: "followsToolChoice", pick: 0 }, { kind: "item", ref: "items", itemId: "zz_zorp-shovel", name: "Zorp shovel", quantity: 1 }] }], source: { featureId: null, name: "Equipment" } }`.
   */
  z.object({ kind: z.literal("startingEquipment"), options: z.array(BackgroundEquipmentOption).min(1).max(6), source: FactSource }),
  /**
   * The gold the background gives with its equipment ("a zorp pouch containing 15 gp"). At most one per record; none recorded means no gold.
   * Example: `{ kind: "pouchGold", gp: 15, source: { featureId: null, name: "Equipment" } }`.
   */
  z.object({ kind: z.literal("pouchGold"), gp: z.number().int().min(0).max(10000), source: FactSource }),
  /**
   * One line on the character sheet for the background's benefit, in OUR OWN words (same fields as the species fact).
   * Example: `{ kind: "feature", use: "always", summary: "Guild members will put you up for the night.", source: { featureId: null, name: "Zorp Welcome" } }`.
   */
  z.object({ ...featureFactShape, source: FactSource }),
  taglineFact,
  goodForFact,
]);
export type BackgroundFact = z.infer<typeof BackgroundFact>;

/**
 * A fact recorded on an item set record that is an equipment pack.
 */
export const PackFact = z.discriminatedUnion("kind", [
  /**
   * What an equipment pack contains, read from the pack's own description (the book's list of what it "includes"). Specific items only,
   * each with its quantity; an item the book names that has no record has `itemId: null`. At most one per record.
   * `costGp` is the pack's own price in gp (to 1 cp), when the description lists one; a pack without it is not sold in the shop.
   * Example: `{ kind: "packContents", costGp: 7, entries: [{ kind: "item", ref: "items", itemId: "zz_zorp-satchel", name: "Zorp satchel", quantity: 1 }, { kind: "item", ref: "items", itemId: "zz_glowing-pebble", name: "Glowing pebble", quantity: 10 }], source: { featureId: null, name: "Contents" } }`.
   */
  z.object({ kind: z.literal("packContents"), costGp: z.number().positive().max(100000).multipleOf(0.01).optional(), entries: z.array(EquipmentItemEntry).min(1).max(30), source: FactSource }),
]);
export type PackFact = z.infer<typeof PackFact>;

/** What players mainly use a spell for: Hurt enemies, Heal and protect, Trick and hinder, Find things out, Handy magic. */
export const SpellGroup = z.enum(["hurt", "protect", "hinder", "find", "handy"]);
export type SpellGroup = z.infer<typeof SpellGroup>;

/** The conditions a spell can cause or protect against (the 2014 rules' list). */
export const ConditionKey = z.enum(["blinded", "charmed", "deafened", "exhaustion", "frightened", "grappled", "incapacitated", "invisible", "paralyzed", "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious"]);
export type ConditionKey = z.infer<typeof ConditionKey>;

/** A fact recorded on a spell record. */
export const SpellFact = z.discriminatedUnion("kind", [
  /**
   * The spell's group and a one-line summary in OUR OWN words, never book text. At most one per record. No `level` or `source`.
   * Example: `{ kind: "spellLine", group: "hurt", summary: "Throw a zorp at one enemy." }`.
   */
  z.object({ kind: z.literal("spellLine"), group: SpellGroup, summary: z.string().trim().min(1).max(90) }),
  /**
   * A condition the spell puts on someone (`causes`) or guards against (`protects`), with an optional note in OUR OWN words. Many per record,
   * each condition at most once. Recorded, never read from the text: some spells only mention a condition.
   * Example: `{ kind: "spellCondition", condition: "prone", effect: "causes", note: "Only on a failed save." }`.
   */
  z.object({ kind: z.literal("spellCondition"), condition: ConditionKey, effect: z.enum(["causes", "protects"]), note: z.string().trim().min(1).max(90).optional() }),
]);
export type SpellFact = z.infer<typeof SpellFact>;

/**
 * The facts recorded for ONE rules record, as separate data pointing at the record by id. This is the shape of one facts file in the
 * private data repo (`data/<book>/facts/<recordId>.json`) and of the JSON in one row of the D1 `facts` table (`data` column).
 * It is never a field on the rules records themselves, and the rules browser does not read it.
 *
 * - `table`: which rules table the record is in (`item_sets` for equipment packs); it decides which kind of fact the list may hold.
 * - `recordId`: the id of the class, subclass, species, subspecies, background, item set or spell record the facts describe.
 * - `documentKey`: the document that record belongs to. Facts are only served alongside a record the caller can see
 *   (the record's document is visible and not masked for them), so this must match the record's own `documentKey`.
 * - `facts`: the facts; a subclass or subrace holds only its own, the parent record holds the parent's.
 */
export const RecordFacts = z.discriminatedUnion("table", [
  z.object({ table: z.literal("classes"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(ClassFact) }),
  z.object({ table: z.literal("species"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(SpeciesFact) }),
  z.object({ table: z.literal("backgrounds"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(BackgroundFact) }),
  z.object({ table: z.literal("item_sets"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(PackFact) }),
  z.object({ table: z.literal("spells"), recordId: RecordId, documentKey: DocumentKey, facts: z.array(SpellFact) }),
]).superRefine((rf, ctx) => {
  const atMostOne = (kind: string) => {
    if ((rf.facts as { kind: string }[]).filter((f) => f.kind === kind).length > 1) {
      ctx.addIssue({ code: "custom", path: ["facts"], message: `At most one "${kind}" fact per record` });
    }
  };
  // At most one `feature` line per source: the feature id when there is one, otherwise the name.
  const sources = new Set<string>();
  (rf.facts as ({ kind: string; source?: FactSource })[]).forEach((f, fi) => {
    if (f.kind !== "feature" || !f.source) return;
    const key = f.source.featureId ?? f.source.name;
    if (sources.has(key)) ctx.addIssue({ code: "custom", path: ["facts", fi, "source"], message: `At most one "feature" fact per source per record` });
    sources.add(key);
  });
  // At most one speed, size and darkvision fact per species record (the most specific record wins when combining).
  if (rf.table === "species") for (const kind of ["speed", "size", "darkvision", "heavyArmorNoSpeedPenalty", "replacesParentAbilityIncreases"]) atMostOne(kind);
  if (rf.table === "spells") {
    atMostOne("spellLine");
    const seen = new Set<string>();
    rf.facts.forEach((f, fi) => {
      if (f.kind !== "spellCondition") return;
      if (seen.has(f.condition)) ctx.addIssue({ code: "custom", path: ["facts", fi, "condition"], message: "At most one fact per condition per record" });
      seen.add(f.condition);
    });
  }
  if (rf.table === "classes") {
    const suggested = new Set<number>();
    rf.facts.forEach((f, fi) => {
      if (f.kind !== "suggestedSpells") return;
      if (suggested.has(f.spellLevel)) ctx.addIssue({ code: "custom", path: ["facts", fi, "spellLevel"], message: 'At most one "suggestedSpells" fact per spell level' });
      suggested.add(f.spellLevel);
    });
    // One count of each kind per class level, and a class either knows its spells or prepares them, never both.
    const counted = new Set<string>();
    rf.facts.forEach((f, fi) => {
      if (f.kind !== "spellsKnown" && f.kind !== "spellsPrepared" && f.kind !== "spellbook") return;
      const key = `${f.kind}@${f.level}`;
      if (counted.has(key)) ctx.addIssue({ code: "custom", path: ["facts", fi], message: `At most one "${f.kind}" fact per class level` });
      counted.add(key);
    });
    if (rf.facts.some((f) => f.kind === "spellsKnown") && rf.facts.some((f) => f.kind === "spellsPrepared")) {
      ctx.addIssue({ code: "custom", path: ["facts"], message: "A class cannot have both spellsKnown and spellsPrepared" });
    }
    for (const kind of ["startingWealth", "unarmoredArmorClass", "armorRestriction", "fightingStyle", "martialArts"]) atMostOne(kind);
    rf.facts.forEach((f, fi) => {
      if (f.kind === "martialArts" && f.dice[0]?.level !== f.level) {
        ctx.addIssue({ code: "custom", path: ["facts", fi, "dice"], message: "The first die level must be the fact's level" });
      }
      if (f.kind !== "fightingStyle") return;
      if (new Set(f.options.map((o) => o.name)).size !== f.options.length) {
        ctx.addIssue({ code: "custom", path: ["facts", fi, "options"], message: "Fighting style option names must be unique" });
      }
      if (new Set(f.options.map((o) => o.effect)).size !== f.options.length) {
        ctx.addIssue({ code: "custom", path: ["facts", fi, "options"], message: "Fighting style option effects must be unique" });
      }
    });
  }
  if (rf.table === "classes" || rf.table === "species") {
    const choices = new Set<string>();
    rf.facts.forEach((f, fi) => {
      if (f.kind !== "featureChoice") return;
      const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["facts", fi], message });
      if (choices.has(f.choice)) issue(`At most one "${f.choice}" choice per record`);
      choices.add(f.choice);
      if (new Set(f.options.map((o) => o.name.toLowerCase())).size !== f.options.length) issue("Feature choice option names must be unique");
      if (f.options.some((o) => o.breath?.shape === "cone" && o.breath.widthFeet !== undefined)) issue("Only a line breath has a width");
    });
  }
  // A feature's numbers: one of each kind, steps that start where the feature does, and an ancestor pick where one is read.
  const ancestors = (rf.facts as { kind: string; choice?: string; options?: FeatureChoiceOption[] }[]).find((f) => f.kind === "featureChoice" && f.choice === "dragonAncestor")?.options;
  const ancestorGives = (key: "damageType" | "breath") => ancestors !== undefined && ancestors.every((o) => o[key] !== undefined);
  (rf.facts as { kind: string; level?: number; numbers?: FeatureNumber[] }[]).forEach((f, fi) => {
    if (f.kind !== "feature" || !f.numbers) return;
    const seen = new Set<string>();
    f.numbers.forEach((n, ni) => {
      const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["facts", fi, "numbers", ni], message });
      if (seen.has(n.shows)) issue(`At most one "${n.shows}" number per feature`);
      seen.add(n.shows);
      if ("amount" in n) {
        const amount: FeatureAmount = n.amount;
        for (const steps of [amount.dice, amount.flat]) {
          if (steps && steps[0]!.level !== (f.level ?? 1)) issue("The first step must be the feature's level");
        }
      }
      const needs: ("damageType" | "breath")[] = [];
      if ((n.shows === "damage" && n.types === "dragonAncestor") || n.shows === "resistance") needs.push("damageType");
      if ((n.shows === "saveDC" && n.save === "dragonAncestor") || n.shows === "area") needs.push("breath");
      for (const key of needs) if (!ancestorGives(key)) issue(`Needs a dragon ancestor choice whose options all give a ${key}`);
    });
  });
  if (rf.table === "item_sets") atMostOne("packContents");
  if (rf.table === "backgrounds") {
    atMostOne("pouchGold");
    // An entry that follows the tool pick must point at a pick that exists.
    const picks = rf.facts.reduce((n, f) => n + (f.kind === "toolChoice" ? f.count : 0), 0);
    rf.facts.forEach((f, fi) => {
      if (f.kind !== "startingEquipment") return;
      for (const opt of f.options) {
        for (const e of opt.entries) {
          if (e.kind === "followsToolChoice" && e.pick >= picks) {
            ctx.addIssue({ code: "custom", path: ["facts", fi], message: `followsToolChoice pick ${e.pick} has no matching tool pick (the record's toolChoice facts give ${picks})` });
          }
        }
      }
    });
  }
});
export type RecordFacts = z.infer<typeof RecordFacts>;
