import {
  ABILITY_ORDER,
  heavyArmorNoSpeedPenalty,
  parseFightingStylePick,
  type SpeedPenalty,
  abilityName,
  armorTraining,
  backgroundSheetLines,
  builderChoices,
  backgroundToolPicks,
  checkPicks,
  checkFeaturePick,
  featureChoices,
  NO_LANGUAGE,
  choiceBonuses,
  equipmentGroups,
  goldEquipment,
  parseBasket,
  parseEquipmentPicks,
  parseWearing,
  pickedFightingStyle,
  resolveHands,
  wearablesOf,
  type Hands,
  type FightingStylePick,
  type OwnedWeapon,
  type Wearables,
  type Wearing,
  type WearingChoice,
  parseGoldRoll,
  type BasketLine,
  type GoldRoll,
  pruneEquipmentOrphans,
  startingEquipment,
  type EquipmentData,
  type EquipmentPicks,
  type StartingEquipment,
  withFreeTrinket,
  fixedGrants,
  fixedLanguageGrants,
  fixedToolGrants,
  fightingStyleChoice, martialArtsOf,
  hitDieSides,
  hitPointBonuses,
  hitPoints,
  initiative,
  passivePerception,
  parseChoicePicks,
  parsePicks,
  spellcastingOf,
  spellChoicesOf,
  type Spellcasting,
  type SpellChoice,
  pickedSkills,
  pruneOrphans,
  proficiencyBonus,
  savingThrows,
  SKILL_ABILITY,
  skillName,
  skillTotals,
  speciesIncreasesByOwner,
  speciesTraits,
  weaponTraining,
  type BuilderChoice,
  type CheckedChoice,
  type CheckedFeatureChoice,
  type FeatureChoice,
  type ChoicePicks,
  type ChoicePicksMap,
  type ChoiceSources,
  type GrantFrom,
  type OwnerRole,
  type SpeciesIncreases,
  type TrainingSource,
  type TrainingSources,
  type WeaponCategory,
} from "@table-forge/core";
import type { AbilityKey, BuilderOptionsResponse, SkillKey, ClassFact } from "@table-forge/shared";
import { baseScores, parseAbilityState, type AbilityMethod, type AbilityState } from "./abilityScoreState.js";
import {
  abilityTotals,
  allowedBackgrounds,
  baseClasses,
  baseSpecies,
  classFighting,
  classRanking,
  formatModifier,
  increasesFor,
  subclassAtLevel1,
  subclassesOf,
  subclassWord,
  subspeciesOf,
  type BackgroundOption,
  type ClassOption,
  type SpeciesOption,
} from "./builderLogic.js";
import type { StepId } from "./builderSteps.js";
import { choiceTitles, joinAnd, pendingTitles, skillStepChoices, type PickInput } from "./builderPicks.js";
import { equipmentEntries, NO_EQUIPMENT_ENV, type EquipmentEnv } from "./builderEquipment.js";
import { armorClassEntry, fightingStyleEntry } from "./builderArmor.js";
import { originStepsOf } from "./builderOrigins.js";
import { attackEntries, ownedWeaponsOf } from "./builderAttacks.js";
import { FEATURE_KEY_PREFIX, featureEntries, type SheetFeature } from "./builderFeatures.js";
import { cantripAttackEntries, isRepeatedCantrip, NO_SPELLS, SPELL_KEY_PREFIX, spellEntries, type SpellsState } from "./builderSpells.js";
import { changedNumbers } from "./builderFeatureNumbers.js";

/** What the draft currently picks, checked against the data. The same shape is made for the saved draft and for a preview. */
export interface Selection {
  cls: ClassOption | null;
  subclass: ClassOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  /** True when "just the race" was chosen on purpose (the race has subraces). */
  subraceNone: boolean;
  background: BackgroundOption | null;
  abilities: AbilityState;
  picks: ChoicePicks;
  increases: SpeciesIncreases | null;
  /** Every pick the chosen records ask for (tools now; skills and languages next). */
  choices: BuilderChoice[];
  /** The picks the records' features ask for, and each checked, by choice id. Their picks are in `choicePicks` too. */
  featureChoices: FeatureChoice[];
  featureChecked: Record<string, CheckedFeatureChoice>;
  /** The player's picks per choice id. Picks of choices that no longer exist are gone; invalid picks of existing choices are kept. */
  choicePicks: ChoicePicksMap;
  /** `choicePicks` checked against the choices, by choice id. */
  checked: Record<string, CheckedChoice>;
  /** The player's starting-equipment picks per group id. Picks of groups that no longer exist are gone; invalid picks of existing groups are kept. */
  equipmentPicks: EquipmentPicks;
  /**
   * "Gold instead": `on` when the player takes gold in place of the class and background equipment, the roll (the dice, or the typed total) and what is
   * being bought. All three are kept while `on` is false (the equipment picks are kept too), so switching back and forth loses nothing.
   */
  gold: { on: boolean; roll: GoldRoll | null; basket: BasketLine[] };
  /** The number rolled for the free trinket, as stored (checked against the table where it is used); null for none. */
  trinketRoll: string | null;
  /** The Fighting Style the player picked, by name: only a style the class offers now, otherwise null. */
  fightingStyle: string | null;
  /** What the player picked to wear and hold (draft keys `wa`, `ws`, `hm`, `ho`). Not checked against what is owned here: `wearingOf` does that. */
  wearing: WearingChoice;
  /** The character's magic, what there is to choose spells for, and the stored picks (draft key `sp`) of those choices. */
  casting: Spellcasting;
  spellChoices: SpellChoice[];
  /** Every class there is, for its good picks: a choice may use another class's list. */
  spellClasses: { name: string; facts: ClassFact[] | null }[];
  spellPicks: ChoicePicksMap;
}

/** The character's level. The builder has no level picker yet, so every sheet is level 1. */
export const BUILDER_LEVEL = 1;

/** The chosen records as the sources `builderChoices` reads. */
export function choiceSources(s: Pick<Selection, "cls" | "subclass" | "race" | "subrace" | "background">): ChoiceSources {
  const of = <T extends { summary: { id: string; name: string }; facts: unknown }>(r: T | null) => (r ? { id: r.summary.id, name: r.summary.name, facts: r.facts as never } : null);
  return { cls: of(s.cls), subclass: of(s.subclass), race: of(s.race), subrace: of(s.subrace), background: of(s.background) };
}

/** The step a pick's owner belongs to, for its tag colour. */
export const STEP_OF_ROLE: Record<OwnerRole, StepId> = { class: "class", subclass: "class", race: "race", subrace: "race", background: "background" };

/** Reads a draft (as `get(key)`) into a Selection. Picks that do not match the data are ignored. */
export function deriveSelection(options: BuilderOptionsResponse, get: (key: string) => string | null): Selection {
  const race = baseSpecies(options).find((s) => s.summary.id === get("race")) ?? null;
  const subraceNone = race !== null && get("subrace") === "none" && subspeciesOf(options, race.summary.id).length > 0;
  const subrace = race ? (subspeciesOf(options, race.summary.id).find((s) => s.summary.id === get("subrace")) ?? null) : null;
  const cls = baseClasses(options).find((c) => c.summary.id === get("class")) ?? null;
  // A subclass only counts for a class that has one at level 1; a stored value for any other class is ignored here, so it cannot leak anywhere.
  const subclass = cls && subclassAtLevel1(cls) ? (subclassesOf(options, cls.summary.id).find((c) => c.summary.id === get("subclass")) ?? null) : null;
  const background = allowedBackgrounds(options).find((b) => b.summary.id === get("background")) ?? null;
  const sources = choiceSources({ cls, subclass, race, subrace, background });
  const choices = builderChoices(sources, BUILDER_LEVEL);
  // Only picks of choices that no longer exist are removed. A bad pick of a choice that is still there is kept, so it can be shown as a problem.
  const features = featureChoices(sources, BUILDER_LEVEL);
  const choicePicks = pruneOrphans([...choices, ...features], parsePicks(get("pk")));
  const equipmentPicks = pruneEquipmentOrphans(equipmentGroups({ cls: sources.cls, background: sources.background }, BUILDER_LEVEL), parseEquipmentPicks(get("eq")));
  const abilities = parseAbilityState(get);
  const picks = parseChoicePicks(get("abc"));
  const increases = increasesFor(race, subrace);
  // Spell counts and sums depend on the final modifiers, the same ones the sheet shows.
  const totals = abilityTotals(baseScores(abilities), increases, picks);
  const mods = totals.every((t) => t.modifier !== null) ? (Object.fromEntries(totals.map((t) => [t.ability, t.modifier])) as Record<AbilityKey, number>) : null;
  const casting = spellcastingOf(sources, BUILDER_LEVEL, mods);
  const spellChoices = spellChoicesOf(casting, sources.cls ?? null);
  return {
    casting,
    spellChoices,
    spellClasses: baseClasses(options).map((c) => ({ name: c.summary.name, facts: c.facts })),
    spellPicks: pruneOrphans(spellChoices, parsePicks(get("sp"))),
    cls,
    subclass,
    race,
    subrace,
    subraceNone,
    background,
    abilities,
    picks,
    increases,
    choices,
    choicePicks,
    featureChoices: features,
    featureChecked: Object.fromEntries(features.map((c) => [c.id, checkFeaturePick(c, choicePicks[c.id])])),
    checked: checkPicks(choices, choicePicks, fixedGrants(sources, BUILDER_LEVEL)),
    equipmentPicks,
    gold: { on: get("gm") === "1", roll: parseGoldRoll(get("gr")), basket: parseBasket(get("gb")) },
    trinketRoll: get("tk"),
    // A stored style that the class does not offer (the class changed, or the draft was edited) is ignored.
    fightingStyle: pickedFightingStyle(fightingStyleChoice(cls ? { name: cls.summary.name, facts: cls.facts } : null, BUILDER_LEVEL), parseFightingStylePick(get("fs"), cls?.summary.id))?.name ?? null,
    wearing: parseWearing(get("wa"), get("ws"), get("hm"), get("ho")),
  };
}

/** The draft with a patch applied, the way committing the patch would leave it (undefined or empty removes a key). */
export function withPatch(get: (key: string) => string | null, patch: Record<string, string | undefined>): (key: string) => string | null {
  return (key) => {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      const v = patch[key];
      return v === undefined || v === "" ? null : v;
    }
    return get(key);
  };
}

/** One coloured part of where a value came from. The colour is the step's. */
export interface SourceTag {
  text: string;
  step: StepId;
}

/** One number in the sum behind a value, such as "+2" "trained by Soldier". The parts of an entry add up to what it shows. */
export interface SumPart {
  value: string;
  label: string;
  /** The step that gave this part; absent when no record did (so nothing is guessed). */
  step?: StepId;
}

/** One value on the sheet. `key` is stable; `text` is what is compared between two sheets. "—" means nothing yet. */
export interface SheetEntry {
  key: string;
  label: string;
  /** Numbers read "Strength 8 → 10"; the rest read "Saving throws: — → Strength". */
  kind: "number" | "text";
  text: string;
  /** The separate items behind `text`, for lists. */
  items?: string[];
  tags: SourceTag[];
  /** A plain-English line, built from the same recorded data. */
  explain: string;
  /** The sum behind the value; absent when there is none to show (then `explain` is shown). */
  parts?: SumPart[];
  /** Something the parts cannot say, shown with them whenever the value is opened (for example that proficiency is not known yet). */
  caveat?: string;
  /** What the value means in play, said before its chips and in place of its hint. */
  lead?: string;
  /** Why there is no value: the thing still to pick or set, or that the picked records do not record it. */
  gap?: "class" | "race" | "scores" | "unrecorded";
  /** Ability entries only. */
  modifier?: number | null;
  /** Skill entries: the worked-out total as a number (null while an ability has no score). */
  total?: number | null;
  /** Saving throw and skill entries: true when proficient. */
  proficient?: boolean;
  /** Skill entries: true when expertise doubles the proficiency bonus. */
  expert?: boolean;
  /** Saving throw and skill entries: the name on its own ("Stealth"); `sub` is the muted part ("Dexterity"). */
  short?: string;
  sub?: string;
  /** For the "Still to choose" lines: what each item is matched and linked by, where its shown text changes with picks. */
  itemIds?: string[];
  /** For list entries with a note per item: the tags of each item, in the same order as `items`. */
  itemTags?: SourceTag[][];
  /** For the equipment list: each item's contents when it is a pack that opens, else null, in the same order as `items`. */
  itemContents?: (string[] | null)[];
  /** For list entries: true for an item shown dimmed because something else already covers it, in the same order as `items`. */
  itemDim?: boolean[];
  /** A short stat line beside each item (a weapon's damage, armour's AC), or null for none. Display only. */
  itemStats?: (string | null)[];
  /** The unarmed strike only: true when no weapon is owned. */
  noWeapons?: boolean;
  /** Armour Class only: the warnings and notes about what is worn. */
  messages?: { kind: "warning" | "note"; code: string; text: string }[];
  /** Feature lines only (see builderFeatures.ts). */
  feature?: SheetFeature;
  /** Attack lines only: the pieces the Attacks box shows. Its notes and hand are compared too (see `diffEntry`). */
  attack?: { bonus: string | null; damage: string | null; notes: string[]; hand?: "main" | "off" | "carried" | null; state: "ok" | "scores" | "unrecorded" };
}
export type SheetModel = Record<string, SheetEntry>;

export const NONE = "—";
const METHOD_NAME: Record<AbilityMethod, string> = {
  pointBuy: "point buy",
  standardArray: "the standard array",
  roll: "your rolled dice",
  manual: "a score you typed",
};
const SIGN = (n: number) => (n < 0 ? "−" : "+");

export { joinAnd };

export const abilityKey = (a: string) => `ability.${a}`;

/** The six ability entries: the base from the chosen method, the race's fixed increases and the player's free choices, each as a tag. */
export function abilityEntries(i: {
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  increases: SpeciesIncreases | null;
  abilities: AbilityState;
  picks: ChoicePicks;
}): SheetEntry[] {
  const totals = abilityTotals(baseScores(i.abilities), i.increases, i.picks);
  const own = speciesIncreasesByOwner(i.race && { name: i.race.summary.name, facts: i.race.facts }, i.subrace && { name: i.subrace.summary.name, facts: i.subrace.facts });
  const fixed = own.flatMap((o) => o.inc.fixed.map((f) => ({ owner: o.name, ability: f.ability, amount: f.amount })));
  const choiceOwners = own.flatMap((o) => o.inc.choices.map(() => o.name));
  const chosen = i.increases ? choiceBonuses(i.increases.choices, i.picks) : [];
  const method = METHOD_NAME[i.abilities.method];
  return totals.map((t) => {
    const name = abilityName(t.ability);
    const tags: SourceTag[] = [];
    const parts: string[] = [];
    const sum: SumPart[] = [];
    if (t.base !== null) {
      sum.push({ value: String(t.base), label: method, step: "abilities" });
      tags.push({ text: `Base ${t.base}`, step: "abilities" });
      parts.push(`base ${t.base} from ${method}`);
    }
    for (const f of fixed.filter((x) => x.ability === t.ability)) {
      const text = `${SIGN(f.amount)}${Math.abs(f.amount)} ${f.owner}`;
      tags.push({ text, step: "race" });
      parts.push(text);
      sum.push({ value: signed(f.amount), label: f.owner, step: "race" });
    }
    for (const c of chosen.filter((x) => x.ability === t.ability)) {
      const text = `${SIGN(c.amount)}${Math.abs(c.amount)} ${choiceOwners[c.choiceIndex] ?? ""} (your choice)`;
      tags.push({ text, step: "race" });
      parts.push(text);
      sum.push({ value: signed(c.amount), label: `${choiceOwners[c.choiceIndex] ?? ""} (your choice)`, step: "race" });
    }
    const explain =
      t.total === null || t.modifier === null
        ? `${name} has no score yet. Choose how to set your base scores in the Ability scores step.`
        : `${name} ${t.total}, modifier ${formatModifier(t.modifier)}: ${parts.join(", ")}. The modifier is the score minus 10, halved, rounded down.`;
    return { key: abilityKey(t.ability), label: name, kind: "number", text: t.total === null ? NONE : String(t.total), tags, explain, modifier: t.modifier, parts: t.total === null ? undefined : sum };
  });
}

/** The six final modifiers as the sheet shows them, or null when any ability has no score yet. */
export function finalModifiers(model: SheetModel): Record<AbilityKey, number> | null {
  const out = {} as Record<AbilityKey, number>;
  for (const a of ABILITY_ORDER) {
    const m = model[abilityKey(a)]?.modifier;
    if (m === null || m === undefined) return null;
    out[a] = m;
  }
  return out;
}

const entry = (key: string, label: string, text: string | null, tags: SourceTag[], explain: string, items?: string[]): SheetEntry => ({
  key,
  label,
  kind: "text",
  text: text === null || text === "" ? NONE : text,
  tags,
  explain,
  items,
});

/** The text of the "Fights with" box. */
export function fightsText(f: NonNullable<ReturnType<typeof classFighting>>): string {
  return `${f.mainAttack.style}${f.spellcasting.role === "none" ? "" : f.mainAttack.style === "spells" ? "" : " and some spells"}`;
}

/** Each weapon's category by its record id, once the weapons are loaded. Without it no specific weapon is marked as already covered. */
export type WeaponCategories = ReadonlyMap<string, WeaponCategory>;

const PASSIVE_LEAD = "You notice things this well without looking. The DM compares it with how well something is hidden.";

/** Everything the sheet shows that can change with a choice, each with its tags and its explanation. Built only from recorded facts and the rules maths. */
export function buildSheetModel(s: Selection, weaponCategories?: WeaponCategories, equipmentEnv: EquipmentEnv = NO_EQUIPMENT_ENV, spells: SpellsState = NO_SPELLS): SheetModel {
  const m: SheetModel = {};
  const add = (e: SheetEntry) => void (m[e.key] = e);
  for (const e of abilityEntries(s)) add(e);

  const c = s.cls;
  const clsName = c?.summary.name ?? null;
  const clsTags: SourceTag[] = clsName ? [{ text: clsName, step: "class" }] : [];
  const bothTags: SourceTag[] = s.subclass ? [...clsTags, { text: s.subclass.summary.name, step: "class" }] : clsTags;
  const noClass = (what: string) => `${what} comes with the class. Pick a class to see it.`;

  const fighting = c ? classFighting(c, s.subclass) : null;
  const fights = fighting ? fightsText(fighting) : null;
  add(
    entry(
      "fights",
      "Fights with",
      fights,
      fights ? bothTags : [],
      !c ? noClass("How it fights") : fights ? `Fights with: ${fights}, from ${joinAnd(bothTags.map((t) => t.text))} (recorded facts, levels 1 to 3).` : `How ${clsName} fights is not recorded yet.`,
    ),
  );

  const ranking = c ? classRanking(c, s.subclass) : null;
  const best = ranking ? ranking.filter((e) => e.weight > 0).slice(0, 3).map((e) => abilityName(e.ability)) : [];
  add(
    entry(
      "best",
      "Best abilities",
      best.length > 0 ? best.join(", ") : null,
      best.length > 0 ? bothTags : [],
      !c ? noClass("The list of best abilities") : best.length > 0 ? `Best abilities: ${joinAnd(best)}, worked out from what ${joinAnd(bothTags.map((t) => t.text))} does.` : `No ability stands out for ${clsName} from the recorded facts.`,
    ),
  );

  const subName = s.subclass?.summary.name ?? null;
  const word = subclassWord(c);
  const Word = word.charAt(0).toUpperCase() + word.slice(1);
  add(entry("subclass", Word, subName, subName ? [{ text: subName, step: "class" }] : [], subName ? `${Word}: ${subName}, a specialisation inside ${clsName}.` : c ? `No ${word} picked yet. ${clsName} chooses one at level 1.` : `Pick a class first.`));

  const bg = s.background;
  const bgName = bg?.summary.name ?? null;
  const lines = bg && bg.facts !== null ? backgroundSheetLines(bg.facts, (i) => s.checked[`${bg.summary.id}#${i}`]?.valid ?? [], (i) => s.checked[`${bg.summary.id}#${i}`]?.valid ?? []) : null;
  const groups = [
    ["bg.skills", "Skills", lines?.skills ?? []],
    ["bg.tools", "Tools", lines?.tools ?? []],
    ["bg.languages", "Languages", lines?.languages ?? []],
  ] as const;
  for (const [key, label, list] of groups) {
    const items = list.map((l) => l.text);
    add(
      entry(
        key,
        label,
        items.length > 0 ? items.join(", ") : null,
        bgName && items.length > 0 ? [{ text: bgName, step: "background" }] : [],
        !bgName ? `${label} come from your background. Pick one to see them.` : items.length > 0 ? `${label}: ${joinAnd(items)}, from your ${bgName} background.` : `No ${label.toLowerCase()} are recorded for ${bgName}.`,
        items,
      ),
    );
  }
  for (const e of proficiencyEntries(s, finalModifiers(m))) add(e);
  const equipment = equipmentOf(s, equipmentEnv);
  const { wearing, hands } = wearingOf(s, equipmentEnv, m, equipment);
  const wornArmorSteps = wearing.armor ? originStepsOf(equipment.items, "armor", wearing.armor.id) : [];
  for (const e of vitalEntries(s, m, wearing.result.speedPenalty, wornArmorSteps)) add(e);
  add(toolsEntry(s));
  for (const e of trainingEntries(s, weaponCategories)) add(e);
  add(languagesEntry(s));
  for (const e of equipmentEntries(equipment, { cls: s.cls !== null, background: s.background !== null }, equipmentDataOf(s, equipmentEnv))) add(e);
  const style = fightingStyleChoice(c ? { name: c.summary.name, facts: c.facts } : null, BUILDER_LEVEL);
  if (style) add(fightingStyleEntry(style, pickedFightingStyle(style, s.fightingStyle)));
  add(armorClassEntry(wearing, equipment.items));
  for (const e of featureEntries(s, finalModifiers(m), proficiencyBonus(BUILDER_LEVEL))) add(e);
  for (const e of spellEntries(s, spells)) add(e);
  const pick = pickedFightingStyle(style, s.fightingStyle);
  const attackData = equipmentDataOf(s, equipmentEnv);
  for (const e of attackEntries({
    mods: finalModifiers(m),
    proficiencyBonus: proficiencyBonus(BUILDER_LEVEL),
    equipment,
    weapons: equipmentEnv.weapons,
    weaponsFailed: equipmentEnv.failed.weapons,
    training: attackData.weaponTraining,
    fightingStyle: style && pick ? { name: pick.name, effect: pick.effect, owner: style.owner } : null,
    martialArts: martialArtsOf({ cls: c ? { name: c.summary.name, facts: c.facts } : null, subclass: s.subclass ? { name: s.subclass.summary.name, facts: s.subclass.facts } : null, level: BUILDER_LEVEL }),
    armorWorn: wearing.armor !== null,
    shieldCarried: wearing.shield !== null,
    held: hands.resolved ? { main: hands.main?.id ?? null, off: hands.off?.id ?? null } : null,
  }))
    add(e);
  for (const e of cantripAttackEntries(s, spells)) add(e);
  return m;
}

/** What the equipment step needs besides the picked records, worked out from the selection and the loaded rules data. */
export function equipmentDataOf(s: Selection, env: EquipmentEnv): EquipmentData {
  const category = new Map((env.weapons ?? []).map((w) => [w.id, w.category] as const));
  const training = trainingSources(s);
  const sources = choiceSources(s);
  const bg = sources.background;
  return {
    weapons: env.weapons,
    armorCategoryOf: (id) => env.armors.get(id)?.category,
    armorStatsOf: (id) => env.armors.get(id),
    packs: env.packs,
    groups: env.groups,
    rollTables: env.rollTables,
    loadFailed: env.failed,
    weaponTraining: weaponTraining(training, BUILDER_LEVEL, (id) => category.get(id)),
    armorTraining: armorTraining(training, BUILDER_LEVEL),
    backgroundTools: backgroundToolPicks(bg, (i) => s.checked[`${bg!.id}#${i}`]?.valid ?? []),
  };
}

/**
 * The character's starting equipment: the choice groups, the picks checked against them, the items and the pouch gold.
 * This is the one place it is worked out: the class and background packages, or (when the player took gold instead) the bought items and gold left,
 * and with either the free trinket.
 */
export function equipmentOf(s: Selection, env: EquipmentEnv): StartingEquipment {
  return withFreeTrinket(packageOrGoldOf(s, env), s.trinketRoll, env.trinket ?? { status: "loading" });
}

function packageOrGoldOf(s: Selection, env: EquipmentEnv): StartingEquipment {
  const sources = choiceSources(s);
  // Gold instead replaces the whole result (class and background items and pouch gold). A class with no recorded wealth cannot take gold, so it stays on equipment.
  if (s.gold.on) {
    const gold = goldEquipment({ sources: { cls: sources.cls, background: sources.background }, level: BUILDER_LEVEL, roll: s.gold.roll, basket: s.gold.basket, items: env.shop.items, itemsFailed: env.shop.failed });
    if (gold) return gold;
  }
  return startingEquipment({ cls: sources.cls, background: sources.background }, equipmentDataOf(s, env), s.equipmentPicks, BUILDER_LEVEL);
}

/**
 * What the character owns that can be worn or held, what is worn and what is in each hand: the player's picks where they are valid,
 * otherwise filled in (see core `resolveHands`). `model` must already hold the ability entries (the modifiers and the Strength score come from it).
 */
export function wearingOf(s: Selection, env: EquipmentEnv, model: SheetModel, equipment: StartingEquipment = equipmentOf(s, env)): { owned: Wearables; weapons: OwnedWeapon[]; wearing: Wearing; hands: Hands } {
  const owned = wearablesOf(
    equipment.items,
    (id) => env.armors.get(id),
  );
  // Armour records that have not loaded yet are not "unknown" items: wait for the data before saying anything.
  if (env.armors.size === 0) owned.unknown = [];
  const asSet = (r: ClassOption | null) => (r ? { name: r.summary.name, facts: r.facts } : null);
  const style = fightingStyleChoice(asSet(s.cls), BUILDER_LEVEL);
  const option = pickedFightingStyle(style, s.fightingStyle);
  const fightingStyle: FightingStylePick | null = style && option ? { name: option.name, effect: option.effect, owner: style.owner } : null;
  const strength = Number(model[abilityKey("strength")]?.text);
  const weapons = ownedWeaponsOf(equipment, env.weapons);
  const armorInput = {
    mods: finalModifiers(model),
    strength: Number.isFinite(strength) ? strength : null,
    training: armorTraining(trainingSources(s), BUILDER_LEVEL),
    cls: asSet(s.cls),
    subclass: asSet(s.subclass),
    level: BUILDER_LEVEL,
    fightingStyle,
    noSpeedPenalty: heavyArmorNoSpeedPenalty(s.race ? { name: s.race.summary.name, facts: s.race.facts } : null, s.subrace ? { name: s.subrace.summary.name, facts: s.subrace.facts } : null) !== null,
  };
  const { wearing, hands } = resolveHands({
    choice: s.wearing,
    wearables: owned,
    weapons: env.weapons === null ? null : weapons,
    armorInput,
    training: equipmentDataOf(s, env).weaponTraining,
    martialArts: martialArtsOf({ cls: asSet(s.cls), subclass: asSet(s.subclass), level: BUILDER_LEVEL }),
  });
  return { owned, weapons, wearing, hands };
}

const feet = (n: number) => `${n} ft`;
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Hit points, hit dice, speed, size, darkvision and passive Perception, each with its tags and its explanation. Built from the same facts and the final Constitution modifier. */
function vitalEntries(s: Selection, model: SheetModel, speedPenalty: SpeedPenalty | null, armorSteps: readonly StepId[]): SheetEntry[] {
  const level = BUILDER_LEVEL;
  const out: SheetEntry[] = [];
  const text = (key: string, label: string, value: string | null, tags: SourceTag[], explain: string, kind: SheetEntry["kind"] = "text"): SheetEntry => ({ key, label, kind, text: value ?? NONE, tags, explain });
  const addTag = (tags: SourceTag[], t: SourceTag) => void (tags.some((x) => x.text === t.text && x.step === t.step) || tags.push(t));

  // Hit points and hit dice (from the class record's hit die, Constitution and the recorded bonuses).
  const clsName = s.cls?.summary.name ?? null;
  const sides = hitDieSides(s.cls?.summary.hitDice);
  const conMod = model[abilityKey("constitution")]?.modifier ?? null;
  const asSet = <F>(r: { summary: { name: string }; facts: F[] | null } | null) => (r ? { name: r.summary.name, facts: r.facts } : null);
  if (!s.cls || sides === null) {
    const why = !s.cls ? "Pick a class to see it." : `The hit die of ${clsName} is not recorded, so it cannot be worked out.`;
    const gap = !s.cls ? ("class" as const) : ("unrecorded" as const);
    out.push({ ...text("hp", "Hit points", null, [], `Hit points depend on your class. ${why}`, "number"), gap });
    out.push({ ...text("hitDice", "Hit dice", null, [], `Hit dice come with the class. ${why}`), gap });
  } else {
    const dieTags: SourceTag[] = [{ text: clsName!, step: "class" }];
    out.push(text("hitDice", "Hit dice", `${level}d${sides}`, [...dieTags], `${level}d${sides}: ${level === 1 ? "one" : level} d${sides} hit ${level === 1 ? "die" : "dice"}, from ${clsName}. You can spend hit dice to heal during a short rest.`));
    if (conMod === null) {
      out.push({ ...text("hp", "Hit points", null, [...dieTags], "Hit points need a Constitution score. Choose how to set your base scores in the Ability scores step.", "number"), gap: "scores" });
    } else {
      const bonuses = hitPointBonuses({ race: asSet(s.race), subrace: asSet(s.subrace), cls: asSet(s.cls), subclass: asSet(s.subclass) }, level);
      const hp = hitPoints({ sides, level, conMod, bonuses });
      const tags: SourceTag[] = [...dieTags];
      const parts = [
        level === 1
          ? `${hp.die} for ${/^[aeiou]/i.test(clsName!) ? "an" : "a"} ${clsName}'s d${sides} hit die at level 1`
          : `${hp.die} for ${/^[aeiou]/i.test(clsName!) ? "an" : "a"} ${clsName}'s d${sides} hit die (the full die at level 1, then ${sides / 2 + 1} for each level after)`,
      ];
      if (hp.constitution !== 0) {
        addTag(tags, { text: "Constitution", step: "abilities" });
        parts.push(`${hp.constitution < 0 ? "minus" : "plus"} ${Math.abs(hp.constitution)} from your Constitution modifier`);
      }
      for (const b of hp.bonuses) {
        addTag(tags, { text: b.owner, step: b.from === "race" || b.from === "subrace" ? "race" : "class" });
        parts.push(`plus ${b.total} from ${b.owner} (${b.feature})`);
      }
      const sum: SumPart[] = [{ value: String(hp.die), label: `${clsName}'s hit die`, step: "class" }];
      if (hp.constitution !== 0) sum.push({ value: signed(hp.constitution), label: "Constitution", step: "abilities" });
      for (const b of hp.bonuses) sum.push({ value: signed(b.total), label: `${b.owner} (${b.feature})`, step: b.from === "race" || b.from === "subrace" ? "race" : "class" });
      out.push({ ...text("hp", "Hit points", String(hp.total), tags, `Hit points ${hp.total}: ${parts.join(", ")}.`, "number"), parts: sum });
    }
  }

  // Speed, size and darkvision from the race and subrace facts: the subrace's fact replaces the race's.
  const traits = speciesTraits(asSet(s.race), asSet(s.subrace));
  // Known only when every record in play has recorded facts: a recorded subrace must not hide an unrecorded race.
  const known = s.race !== null && s.race.facts !== null && (!s.subrace || s.subrace.facts !== null);
  const raceName = s.subrace?.summary.name ?? s.race?.summary.name ?? "";
  const trait = <T,>(key: string, label: string, t: { value: T; from: "race" | "subrace"; sourceName: string; replaced: { value: T; sourceName: string } | null } | null, show: (v: T) => string, none: { text: string | null; explain: string }) => {
    if (!s.race) return { ...text(key, label, null, [], `${label} comes with the race. Pick a race to see it.`), gap: "race" as const };
    if (!t) return { ...text(key, label, none.text, [], none.explain), gap: none.text === null ? ("unrecorded" as const) : undefined };
    const replaced = t.replaced ? ` (replaces the ${t.replaced.sourceName}'s ${show(t.replaced.value)})` : "";
    return { ...text(key, label, show(t.value), [{ text: t.sourceName, step: "race" }], `${label} ${show(t.value)}, from ${t.sourceName}${replaced}.`), parts: key === "speed" ? [{ value: show(t.value), label: t.sourceName, step: "race" as const }] : undefined };
  };
  const unrecordedName = s.race && s.race.facts === null ? s.race.summary.name : raceName;
  const unrecorded = (what: string) => ({ text: null, explain: `The ${what} of ${unrecordedName} is not recorded.` });
  const speed = trait("speed", "Speed", traits.speed, feet, unrecorded("speed"));
  if (traits.speed && speedPenalty) {
    const lowered = Math.max(0, traits.speed.value - speedPenalty.feet);
    speed.text = feet(lowered);
    speed.tags = [...speed.tags];
    for (const step of armorSteps) addTag(speed.tags, { text: speedPenalty.armor, step });
    // The speed never drops below 0, so the part is what was really taken off.
    speed.parts = [...(speed.parts ?? []), { value: `−${feet(traits.speed.value - lowered)}`, label: speedPenalty.armor, step: armorSteps[0] }];
    speed.explain = `Speed ${feet(lowered)}: ${feet(traits.speed.value)} (${traits.speed.sourceName}) − ${feet(speedPenalty.feet)} (${speedPenalty.armor} needs Strength ${speedPenalty.needs}).`;
  }
  out.push(speed);
  out.push(trait("size", "Size", traits.size, cap, unrecorded("size")));
  out.push(trait("darkvision", "Darkvision", traits.darkvision, feet, known ? { text: "None", explain: "No darkvision." } : unrecorded("darkvision")));

  // Initiative: the Dexterity modifier (nothing else adds to it at level 1).
  const init = initiative(finalModifiers(model));
  const dex = abilityName("dexterity");
  out.push(
    init === null
      ? { ...text("initiative", "Initiative", null, [], "Initiative needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step.", "number"), gap: "scores" }
      : { ...text("initiative", "Initiative", signed(init), [{ text: dex, step: "abilities" }], `Initiative ${signed(init)}: your Dexterity modifier.`, "number"), parts: [{ value: signed(init), label: dex, step: "abilities" }] },
  );

  // Passive Perception comes from the Perception total, so proficiency and expertise count. The chips leave out its fixed start.
  const perception = model["skill.perception"];
  const total = perception?.total ?? null;
  const passive = passivePerception(total === null ? null : [{ skill: "perception", total }]);
  out.push(
    passive === null
      ? { ...text("passivePerception", "Passive Perception", null, [], "Passive Perception needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step.", "number"), gap: "scores" }
      : {
          ...text("passivePerception", "Passive Perception", String(passive), perception?.tags ?? [], PASSIVE_LEAD, "number"),
          lead: PASSIVE_LEAD,
          parts: perception?.parts ?? [],
        },
  );
  return out;
}

/** Every tool the character has: those the records give outright, then the player's picks, each tagged with where it came from. */
function toolsEntry(s: Selection): SheetEntry {
  const items: string[] = [];
  const itemTags: SourceTag[][] = [];
  const from: string[] = [];
  const add = (name: string, owner: string, role: OwnerRole, feature: string) => {
    items.push(name);
    itemTags.push([{ text: owner, step: STEP_OF_ROLE[role] }]);
    from.push(`${name} (${owner}, ${feature})`);
  };
  for (const t of fixedToolGrants(choiceSources(s), BUILDER_LEVEL)) add(t.name, t.ownerName, t.ownerRole, t.sourceName);
  for (const c of s.choices) if (c.kind === "tool") for (const name of s.checked[c.id]?.valid ?? []) add(name, c.ownerName, c.ownerRole, c.sourceName);
  const tags: SourceTag[] = [];
  for (const t of itemTags.flat()) if (!tags.some((x) => x.text === t.text && x.step === t.step)) tags.push(t);
  return {
    key: "tools",
    label: "Tools",
    kind: "text",
    text: items.length > 0 ? items.join(", ") : NONE,
    items,
    itemTags,
    tags,
    explain: items.length > 0 ? `Tools: ${joinAnd(from)}.` : "No tools yet. Your class, race and background can give tools or let you pick some.",
  };
}

const ARMOR_NAME = { light: "Light armour", medium: "Medium armour", heavy: "Heavy armour", shields: "Shields" } as const;
const WEAPON_CATEGORY_NAME: Record<WeaponCategory, string> = { simple: "Simple weapons", martial: "Martial weapons" };

/** What an empty Armour or Weapons box says, by what is missing. The one wording used by the box and by its "Where from?" text. */
export function trainingEmptyText(s: Pick<Selection, "cls" | "subclass" | "race" | "subrace">): string {
  if (!s.cls && !s.race) return "Pick a class or race to see this.";
  return [s.cls, s.subclass, s.race, s.subrace].some((r) => r !== null && r.facts === null) ? "Not recorded." : "None.";
}

/** The records in play as the sources `armorTraining` and `weaponTraining` read. */
export function trainingSources(s: Pick<Selection, "cls" | "subclass" | "race" | "subrace">): TrainingSources {
  const of = <F,>(r: { summary: { name: string }; facts: F[] | null } | null) => (r ? { name: r.summary.name, facts: r.facts } : null);
  return { cls: of(s.cls), subclass: of(s.subclass), race: of(s.race), subrace: of(s.subrace) };
}

const TRAINING_STEP: Record<TrainingSource["role"], StepId> = { class: "class", subclass: "class", race: "race", subrace: "race" };

/** One tag per distinct record that gives the training. */
function trainingTags(sources: readonly TrainingSource[]): SourceTag[] {
  const tags: SourceTag[] = [];
  for (const g of sources) if (!tags.some((t) => t.text === g.owner)) tags.push({ text: g.owner, step: TRAINING_STEP[g.role] });
  return tags;
}
const trainingFrom = (sources: readonly TrainingSource[]) => sources.map((g) => `${g.owner}, ${g.feature}`).join("; ");

/** The Armour and Weapons boxes: what the class, subclass, race and subrace make the character trained in, each item tagged with where it came from. */
function trainingEntries(s: Selection, weaponCategories?: WeaponCategories): SheetEntry[] {
  const src = trainingSources(s);
  const gap = trainingEmptyText(s);
  const list = (key: string, label: string, items: string[], itemTags: SourceTag[][], from: string[], itemDim: boolean[], emptyText: string): SheetEntry => {
    const tags: SourceTag[] = [];
    for (const t of itemTags.flat()) if (!tags.some((x) => x.text === t.text && x.step === t.step)) tags.push(t);
    return { key, label, kind: "text", text: items.length > 0 ? items.join(", ") : NONE, items, itemTags, itemDim, tags, explain: items.length > 0 ? `${label}: ${joinAnd(from)}.` : emptyText };
  };

  const armor = armorTraining(src, BUILDER_LEVEL);
  const armorEntry = list(
    "armor",
    "Armour",
    armor.map((a) => ARMOR_NAME[a.armor]),
    armor.map((a) => trainingTags(a.sources)),
    armor.map((a) => `${ARMOR_NAME[a.armor]} (${trainingFrom(a.sources)})`),
    armor.map(() => false),
    `${gap} Armour you are not trained in can be worn, but it makes your rolls harder.`,
  );

  const weapons = weaponTraining(src, BUILDER_LEVEL, (id) => weaponCategories?.get(id));
  const items: string[] = [];
  const itemTags: SourceTag[][] = [];
  const from: string[] = [];
  const dim: boolean[] = [];
  for (const c of weapons.categories) {
    items.push(WEAPON_CATEGORY_NAME[c.category]);
    itemTags.push(trainingTags(c.sources));
    from.push(`${WEAPON_CATEGORY_NAME[c.category]} (${trainingFrom(c.sources)})`);
    dim.push(false);
  }
  for (const w of weapons.specific) {
    const covered = w.coveredBy !== null ? ` (already have: ${WEAPON_CATEGORY_NAME[w.coveredBy].toLowerCase()})` : "";
    items.push(`${w.name}${covered}`);
    itemTags.push(trainingTags(w.sources));
    from.push(`${w.name} (${trainingFrom(w.sources)}${w.coveredBy ? `; already included in ${WEAPON_CATEGORY_NAME[w.coveredBy].toLowerCase()}, so it adds nothing new` : ""})`);
    dim.push(w.coveredBy !== null);
  }
  return [armorEntry, list("weapons", "Weapons", items, itemTags, from, dim, `${gap} Weapons you are not trained in can still be used, but without your proficiency bonus.`)];
}

/** Every language the character knows: those the records give outright, then the player's picks, each tagged with where it came from. */
function languagesEntry(s: Selection): SheetEntry {
  // One item per language, however many records give it; every giver is a tag on it.
  const byName = new Map<string, { tags: SourceTag[]; from: string[] }>();
  const add = (name: string, owner: string, role: OwnerRole, feature: string) => {
    const e = byName.get(name) ?? { tags: [], from: [] };
    byName.set(name, e);
    if (!e.tags.some((t) => t.text === owner)) e.tags.push({ text: owner, step: STEP_OF_ROLE[role] });
    e.from.push(`${owner}, ${feature}`);
  };
  for (const l of fixedLanguageGrants(choiceSources(s), BUILDER_LEVEL)) add(l.name, l.ownerName, l.ownerRole, l.sourceName);
  for (const c of s.choices) if (c.kind === "language") for (const name of s.checked[c.id]?.valid ?? []) if (name !== NO_LANGUAGE) add(name, c.ownerName, c.ownerRole, c.sourceName);
  const items = [...byName.keys()];
  const itemTags = items.map((n) => byName.get(n)!.tags);
  const tags: SourceTag[] = [];
  for (const t of itemTags.flat()) if (!tags.some((x) => x.text === t.text && x.step === t.step)) tags.push(t);
  return {
    key: "languages",
    label: "Languages",
    kind: "text",
    text: items.length > 0 ? items.join(", ") : NONE,
    items,
    itemTags,
    tags,
    explain: items.length > 0 ? `Languages: ${joinAnd(items.map((n) => `${n} (${byName.get(n)!.from.join("; ")})`))}.` : "No languages yet. Your race and background can give languages or let you pick some.",
  };
}

/** What the Skills and languages step needs: the choices, their checks, who gives what, and the final modifiers. */
export function pickInput(s: Selection, mods: Record<AbilityKey, number> | null): PickInput {
  return { choices: s.choices, checked: s.checked, proficiency: proficiencySources(s), sources: choiceSources(s), level: BUILDER_LEVEL, mods };
}

/** The records that can give skills, as `skillTotals` reads them. */
export function proficiencySources(s: Selection) {
  return {
    background: s.background ? { name: s.background.summary.name, facts: s.background.facts } : null,
    species: [s.race, s.subrace].flatMap((r) => (r ? [{ name: r.summary.name, facts: r.facts }] : [])),
    classes: [s.cls, s.subclass].flatMap((c) => (c ? [{ name: c.summary.name, facts: c.facts }] : [])),
  };
}

/** Every skill with its ability, A-Z, so the rows exist before any ability has a score. */
const ALL_SKILLS = Object.entries(SKILL_ABILITY)
  .map(([skill, ability]) => ({ skill: skill as SkillKey, ability }))
  .sort((a, b) => a.skill.localeCompare(b.skill));

const STEP_OF: Record<GrantFrom, StepId> = { class: "class", species: "race", background: "background" };
const signed = (n: number) => formatModifier(n);

/** The proficiency bonus, six saving throws, 18 skill totals and the choices still to make. `mods` is null while any ability has no score. */
function proficiencyEntries(s: Selection, mods: Record<AbilityKey, number> | null): SheetEntry[] {
  const level = BUILDER_LEVEL;
  const bonus = proficiencyBonus(level);
  const out: SheetEntry[] = [];
  const clsName = s.cls?.summary.name ?? null;
  out.push({ key: "profBonus", label: "Proficiency bonus", kind: "number", text: signed(bonus), tags: [], explain: `Level ${level} character: ${signed(bonus)}. It grows as the character gains levels.`, parts: [{ value: signed(bonus), label: `level ${level}`, step: "class" }] });

  // Who is proficient in what does not depend on the scores, so it is worked out with or without them; only the totals wait.
  const anyMods = mods ?? (Object.fromEntries(ABILITY_ORDER.map((a) => [a, 0])) as Record<AbilityKey, number>);
  const saves = savingThrows(anyMods, s.cls?.facts, level);
  for (const a of ABILITY_ORDER) {
    const name = abilityName(a);
    const trained = saves.find((x) => x.ability === a)!;
    const r = mods ? trained : undefined;
    const label = `${name} saving throw`;
    // Whether this save is proficient is only known from a picked class with recorded facts.
    const unknown = !s.cls ? "Pick a class to see which saving throws you are proficient in." : s.cls.facts === null ? `The saving throws of ${clsName} are not recorded yet.` : undefined;
    let explain: string;
    if (!r) explain = `${name} has no score yet, so its saving throw cannot be worked out. Choose how to set your base scores in the Ability scores step.`;
    else if (r.proficient) explain = `${name} ${signed(r.modifier)}, proficient (${clsName}) ${signed(bonus)} = ${signed(r.total)}.`;
    else explain = `${name} modifier ${signed(r.modifier)}, not proficient = ${signed(r.total)}.${unknown ? ` ${unknown}` : ""}`;
    const parts: SumPart[] | undefined = r ? [{ value: signed(r.modifier), label: name, step: "abilities" }, ...(r.proficient ? [{ value: signed(bonus), label: `trained by ${clsName}`, step: "class" as const }] : [])] : undefined;
    out.push({ key: `save.${a}`, label, short: name, parts, caveat: trained.proficient ? undefined : unknown, kind: "number", text: r ? signed(r.total) : NONE, total: r?.total ?? null, proficient: trained.proficient, tags: trained.proficient && clsName ? [{ text: clsName, step: "class" }] : [], explain });
  }

  const sources = proficiencySources(s);
  const skills = skillTotals(anyMods, sources, level, pickedSkills(s.choices, s.checked));
  for (const k of ALL_SKILLS) {
    const trained = skills.find((x) => x.skill === k.skill)!;
    const r = mods ? trained : undefined;
    const name = skillName(k.skill);
    const ab = abilityName(k.ability);
    const owners = [...new Set(trained.sources.map((g) => g.owner))];
    const exOwners = [...new Set(trained.expertiseSources.map((g) => g.owner))];
    const tags: SourceTag[] = [];
    for (const g of [...trained.sources, ...trained.expertiseSources]) if (!tags.some((t) => t.text === g.owner && t.step === STEP_OF[g.from])) tags.push({ text: g.owner, step: STEP_OF[g.from] });
    let explain: string;
    if (!r) explain = `${name} uses ${ab}, which has no score yet. Choose how to set your base scores in the Ability scores step.`;
    else if (r.proficient) explain = `${name} uses ${ab}: ${signed(r.modifier)}, proficient (${joinAnd(owners)}) ${signed(bonus)}${r.expert ? `, expertise (${joinAnd(exOwners)}) ${signed(bonus)}` : ""} = ${signed(r.total)}.`;
    else explain = `${name} uses ${ab}: modifier ${signed(r.modifier)}, not proficient = ${signed(r.total)}.`;
    const parts: SumPart[] | undefined = r
      ? [
          { value: signed(r.modifier), label: ab, step: "abilities" },
          ...(r.proficient ? [{ value: signed(bonus), label: `trained by ${joinAnd(owners)}`, step: STEP_OF[r.sources[0]!.from] }] : []),
          ...(r.expert ? [{ value: signed(bonus), label: `expertise from ${joinAnd(exOwners)}`, step: STEP_OF[r.expertiseSources[0]!.from] }] : []),
        ]
      : undefined;
    out.push({ key: `skill.${k.skill}`, parts, label: `${name} (${ab})`, short: name, sub: ab, kind: "number", text: r ? signed(r.total) : NONE, total: r?.total ?? null, proficient: trained.proficient, expert: trained.expert, tags, explain });
  }

  // The choices of step 5 that are not complete yet, each as a line (skills here; languages in their own box).
  const titles = choiceTitles(pickInput(s, mods));
  const shown = pendingTitles(pickInput(s, mods));
  const waiting = (kinds: readonly string[]) => skillStepChoices(s.choices).filter((c) => kinds.includes(c.kind) && s.checked[c.id]?.complete !== true);
  const pendingEntry = (key: string, label: string, list: BuilderChoice[], none: string): SheetEntry => {
    const ids = list.map((c) => titles.get(c.id)!);
    const items = list.map((c) => shown.get(c.id)!);
    return {
      key,
      label,
      kind: "text",
      // The titles, so that a pick that only shortens what is left is not a change to the sheet.
      text: ids.length > 0 ? ids.join("; ") : NONE,
      items,
      itemIds: ids,
      itemTags: list.map((c) => [{ text: c.ownerName, step: STEP_OF_ROLE[c.ownerRole] }]),
      tags: [],
      explain: items.length > 0 ? `Still to choose: ${joinAnd(items)}. Pick them in the Skills and languages step.` : none,
    };
  };
  out.push(pendingEntry("skillChoices", "Skills to choose", waiting(["skill", "expertise"]), "No skill choices are waiting."));
  out.push(pendingEntry("languageChoices", "Languages to choose", waiting(["language"]), "No language choices are waiting."));
  return out;
}

/** One entry that differs between two sheets. */
export interface Change {
  key: string;
  label: string;
  kind: "number" | "text";
  from: string;
  to: string;
  /** Tags the new sheet has that the old one does not. */
  newTags: SourceTag[];
  /** What changed besides the value and tags (warnings, notes, which hand), each in words. */
  parts: string[];
}

const tagKey = (t: SourceTag) => `${t.step}:${t.text}`;

const HAND_NOW = { main: "now in your main hand", off: "now in your off hand", carried: "now carried" } as const;

/** Changes in warnings and notes. A message with the same kind and code on both sides but other words is one rewording. */
function messageChanges(before: NonNullable<SheetEntry["messages"]>, after: NonNullable<SheetEntry["messages"]>): string[] {
  type Message = (typeof after)[number];
  const same = (a: Message, b: Message) => a.kind === b.kind && a.code === b.code;
  const added = after.filter((m) => !before.some((o) => same(o, m) && o.text === m.text));
  const gone = before.filter((m) => !after.some((o) => same(o, m) && o.text === m.text));
  const out = added.map((m) => {
    const i = gone.findIndex((o) => same(o, m));
    if (i < 0) return `new ${m.kind}: ${m.text}`;
    gone.splice(i, 1);
    return `${m.kind} now reads: ${m.text}`;
  });
  return [...out, ...gone.map((m) => `${m.kind} gone: ${m.text}`)];
}

/** Changes in an attack line's hand and notes. A line that is in no known hand (the unarmed strike, or nothing resolved yet) has no hand change. */
function attackChanges(before: NonNullable<SheetEntry["attack"]>, after: NonNullable<SheetEntry["attack"]>): string[] {
  const out: string[] = [];
  if (before.hand && after.hand && before.hand !== after.hand) out.push(HAND_NOW[after.hand]);
  for (const n of after.notes) if (!before.notes.includes(n)) out.push(`new note: ${n}`);
  for (const n of before.notes) if (!after.notes.includes(n)) out.push(`note gone: ${n}`);
  return out;
}

/** How one entry differs from what it was (undefined: it was not on the sheet). The one comparison used for the glow, the previews and the phone tray. */
export function diffEntry(was: SheetEntry | undefined, e: SheetEntry): Change {
  const from = was?.text ?? NONE;
  const had = new Set((was?.tags ?? []).map(tagKey));
  const added = e.tags.filter((t) => !had.has(tagKey(t)));
  // Training that changes while the number cannot (no scores yet) is put into words; a number that moved already says it.
  const training = was && from === e.text ? trainingChanges(was, e, added) : [];
  const newTags = training.length > 0 ? [] : added;
  // A feature's pick is shown after its name, not in its text.
  const picked = was?.feature && e.feature && was.feature.pick !== e.feature.pick ? [e.feature.pick ?? "not picked"] : [];
  // A feature's own numbers are shown under its text.
  const numbers = was?.feature && e.feature ? changedNumbers(was.feature.numbers, e.feature.numbers) : [];
  const parts = was ? [...picked, ...numbers, ...training, ...messageChanges(was.messages ?? [], e.messages ?? []), ...(was.attack && e.attack ? attackChanges(was.attack, e.attack) : [])] : [];
  return { key: e.key, label: e.label, kind: e.kind, from, to: e.text, newTags, parts };
}

/** Saving throw and skill rows: proficiency or expertise gained or lost. */
function trainingChanges(was: SheetEntry, e: SheetEntry, added: readonly SourceTag[]): string[] {
  const out: string[] = [];
  const from = added.length > 0 ? ` (from ${joinAnd([...new Set(added.map((t) => t.text))])})` : "";
  if (!was.proficient && e.proficient) out.push(`now trained${from}`);
  if (was.proficient && !e.proficient) out.push("no longer trained");
  if (!was.expert && e.expert) out.push(`now expertise, so it counts twice${was.proficient ? from : ""}`);
  if (was.expert && !e.expert) out.push("no longer expertise");
  return out;
}

/** Which of the shown items are new (by position) and which of the old ones are gone. A repeated item counts each time. */
export function diffItems(was: readonly string[], now: readonly string[]): { added: Set<number>; removed: string[] } {
  const removed = [...was];
  const added = new Set<number>();
  now.forEach((t, i) => {
    const at = removed.indexOf(t);
    if (at >= 0) removed.splice(at, 1);
    else added.add(i);
  });
  return { added, removed };
}

/** The entries whose value, warnings, notes or hand differ, or that gained a source tag. A feature shown only as the Fighting Style panel is left out: the style's own entry stands for it. */
export function diffSheets(before: SheetModel, after: SheetModel): Change[] {
  const out: Change[] = [];
  for (const e of Object.values(after)) {
    if (e.feature?.inStylePanel || isRepeatedCantrip(before, after, e.key)) continue;
    const change = diffEntry(before[e.key], e);
    if (change.from !== change.to || change.newTags.length > 0 || change.parts.length > 0) out.push(change);
  }
  return out;
}

/** One line for the phone tray: "Constitution 8 → 10", "Saving throws: — → Strength, Constitution". */
export function describeChange(c: Change): string {
  // Warnings end in a full stop, which would read as ".;" once joined.
  const parts = c.parts.map((p) => p.replace(/\.$/, ""));
  // A new feature is named; its summary is too long for a line of changes.
  if (c.key.startsWith(FEATURE_KEY_PREFIX) && c.from === NONE) return `New feature: ${c.label}`;
  if (c.key.startsWith(SPELL_KEY_PREFIX) && c.from === NONE) return `New spell: ${c.label}`;
  if (c.from !== c.to) return [c.kind === "number" ? `${c.label} ${c.from} → ${c.to}` : `${c.label}: ${c.from} → ${c.to}`, ...parts].join("; ");
  const also = c.newTags.length > 0 ? [`now also from ${joinAnd(c.newTags.map((t) => t.text))}`] : [];
  return `${c.label}: ${[...parts, ...also].join("; ")}`;
}
