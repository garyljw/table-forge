import type { AbilityKey, AbilityUseKind, ClassFact, SkillKey, SpeciesFact, ToolCategory } from "@table-forge/shared";
import { skillName } from "./background.js";
import { joinOr, toolChoicePhrase } from "./tools.js";

/** The one place ability names are turned into display text. */
export const ABILITY_ORDER: readonly AbilityKey[] = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"];

export function abilityName(a: AbilityKey): string {
  return a.charAt(0).toUpperCase() + a.slice(1);
}

function joinNames(abilities: readonly AbilityKey[], word: "and" | "or"): string {
  const names = abilities.map(abilityName);
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;
}

const countOf = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

function skillChoiceText(count: number, from: "any" | readonly SkillKey[], expertise: boolean): string {
  const base = from === "any" ? `Choose ${countOf(count, "skill")}` : `Choose ${countOf(count, "skill")} from: ${from.map(skillName).join(", ")}`;
  return expertise ? `${base} (proficiency bonus doubled for them)` : base;
}

const spellChoiceText = (count: number, spellLevel: number, list: string) =>
  `Choose ${countOf(count, spellLevel === 0 ? "cantrip" : `level ${spellLevel} spell`)} from the ${list} list`;

const toolChoiceText = (count: number, categories: readonly ToolCategory[]) => `Choose ${toolChoicePhrase(count, categories)}`;

const USE_LABEL: Record<AbilityUseKind, { all: string; either: string }> = {
  armorClass: { all: "Armour class uses", either: "Armour class uses" },
  attack: { all: "Attack rolls use", either: "Attack rolls use" },
  damage: { all: "Damage uses", either: "Damage uses" },
  saveDC: { all: "Save DC uses", either: "Save DC uses" },
  featureUses: { all: "Feature uses depend on", either: "Feature uses depend on" },
  abilityCheck: { all: "Ability checks use", either: "Ability checks use" },
  savingThrow: { all: "Saving throws use", either: "Saving throws use" },
  hitPoints: { all: "Hit points use", either: "Hit points use" },
};

const ATTACK_STYLE_LABEL = {
  meleeWeapon: "melee weapon attacks",
  rangedWeapon: "ranged weapon attacks",
  finesseOrRanged: "finesse or ranged weapon attacks",
  unarmed: "unarmed strikes",
} as const;

/** Plain-English wording of a class fact (British spelling). The one wording used by the analysis and by the rules browser. */
export function describeClassFact(fact: ClassFact): string {
  switch (fact.kind) {
    case "spellcastingAbility":
      return `Spellcasting uses ${abilityName(fact.ability)}`;
    case "spellSlots":
      return `${fact.slots} spell slot${fact.slots === 1 ? "" : "s"} at level ${fact.level} (${fact.recovery === "shortRest" ? "back after a short rest" : "back after a long rest"})`;
    case "cantripsKnown":
      return `${fact.count} cantrip${fact.count === 1 ? "" : "s"} known at level ${fact.level}`;
    case "attackStyle":
      return `Built around ${ATTACK_STYLE_LABEL[fact.style]}`;
    case "fightingStyle":
      return "Fighting Style: weapon fighting uses Strength or Dexterity";
    case "armorTraining":
      return fact.armor === "shields" ? "Shield training" : `${fact.armor.charAt(0).toUpperCase()}${fact.armor.slice(1)} armour training`;
    case "weaponTraining":
      return fact.category === "martial" ? "Martial weapon training" : "Simple weapon training";
    case "weaponTrainingSpecific":
      return `Weapon training: ${fact.name}`;
    case "abilityUse": {
      const label = USE_LABEL[fact.use][fact.mode];
      return `${label} ${joinNames(fact.abilities, fact.mode === "all" ? "and" : "or")}`;
    }
    case "subclassChoice":
      return `Subclass chosen at level ${fact.level}`;
    case "savingThrowProficiency":
      return `Saving throw: ${abilityName(fact.ability)}`;
    case "skillProficiency":
      return `Skill: ${skillName(fact.skill)}`;
    case "skillChoice":
      return skillChoiceText(fact.count, fact.from, fact.expertise);
    case "expertiseChoice":
      return `Double your proficiency bonus for ${countOf(fact.count, "skill")} you know${fact.includeThievesTools ? " (or thieves' tools)" : ""}`;
    case "toolProficiency":
      return `Tool: ${fact.name}`;
    case "toolChoice":
      return toolChoiceText(fact.count, fact.categories);
    case "language":
      return `Language: ${fact.name}`;
    case "languageChoice":
      return `Choose ${countOf(fact.count, "language")}`;
    case "hitPointsPerLevel":
      return fact.level > 1
        ? `Hit point maximum +${fact.amount} per level, from level ${fact.level}`
        : `Hit point maximum +${fact.amount} per level`;
    case "startingEquipment":
      return "Starting equipment";
    case "startingWealth":
      return `Starting wealth: ${fact.dice}d${fact.sides}${fact.multiplier === 1 ? "" : ` × ${fact.multiplier}`} gp`;
    case "unarmoredArmorClass":
      return `Armour Class without armour: ${[String(fact.base), ...fact.abilities.map(abilityName)].join(" + ")}; ${fact.shield === "allowed" ? "a shield still counts" : "not with a shield"}`;
    case "armorRestriction":
      return fact.shields === "nonMetalOnly" ? "Won't wear metal armour; shields must not be metal" : fact.shields === "forbidden" ? "Won't wear metal armour or use shields" : "Won't wear metal armour; shields are fine";
    case "martialArts":
      return `Without armour or a shield: Dexterity can be used for unarmed strikes and some weapons, with a damage die of ${fact.dice.map((d) => (d.level === fact.level ? d.dice : `${d.dice} from level ${d.level}`)).join(", ")}${fact.bonusUnarmedStrike ? "; one extra unarmed strike as a bonus action" : ""}`;
    case "tagline":
      // A description, not a rule: callers list rules with `classRuleFacts` and never show this as a fact.
      return fact.text;
    case "feature":
      // Likewise not a rule: the sheet lists these itself.
      return fact.summary;
    case "featureChoice":
      return `A choice for ${fact.source.name}`;
    case "spellsKnown":
      return `${countOf(fact.count, "spell")} known at level ${fact.level}`;
    case "spellsPrepared":
      return `Prepares spells: ${abilityName(fact.ability)} modifier + ${fact.levels === "full" ? "class level" : "half the class level"}`;
    case "spellbook":
      return `${countOf(fact.count, "spell")} put in the spellbook at level ${fact.level}`;
    case "spellListAdditions":
      return "Extra spells to choose from";
    case "spellGrant":
      return "Free spells";
    case "spellChoice":
      return spellChoiceText(fact.count, fact.spellLevel, fact.list);
    case "suggestedSpells":
      // Advice for choosing, never listed as a fact.
      return "Suggested spells";
  }
}

/** Plain-English wording of a species fact. */
/** Display names for creature sizes; typed on the enum so adding a size fails typecheck here. */
const SIZE_NAMES: Record<Extract<SpeciesFact, { kind: "size" }>["size"], string> = { small: "Small", medium: "Medium" };

export function describeSpeciesFact(fact: SpeciesFact): string {
  switch (fact.kind) {
    case "abilityScoreIncrease":
      return `+${fact.amount} ${abilityName(fact.ability)}`;
    case "abilityScoreChoice": {
      const base = `+${fact.amount} to ${fact.count === 1 ? "one ability" : `${fact.count} different abilities`} of your choice`;
      return fact.excludes.length > 0 ? `${base} (not ${joinNames(fact.excludes, "or")})` : base;
    }
    case "replacesParentAbilityIncreases":
      return "These increases replace the main race's ability score increases.";
    case "skillProficiency":
      return `Skill: ${skillName(fact.skill)}`;
    case "skillChoice":
      return skillChoiceText(fact.count, fact.from, fact.expertise);
    case "armorTraining":
      return fact.armor === "shields" ? "Shield training" : `${fact.armor.charAt(0).toUpperCase()}${fact.armor.slice(1)} armour training`;
    case "weaponTrainingSpecific":
      return `Weapon training: ${fact.name}`;
    case "toolProficiency":
      return `Tool: ${fact.name}`;
    case "toolChoice":
      return toolChoiceText(fact.count, fact.categories);
    case "toolChoiceFromList":
      return `Choose ${fact.count} of: ${joinOr(fact.options.map((o) => o.name))}`;
    case "language":
      return `Language: ${fact.name}`;
    case "languageChoice":
      return `Choose ${countOf(fact.count, "language")}`;
    case "speed":
      return `Walking speed ${fact.feet} ft`;
    case "size":
      return SIZE_NAMES[fact.size];
    case "darkvision":
      return `Darkvision ${fact.feet} ft`;
    case "heavyArmorNoSpeedPenalty":
      return "Speed is not reduced by heavy armour";
    case "hitPointsPerLevel":
      return `Hit point maximum +${fact.amount} per level`;
    case "tagline":
      return fact.text;
    case "feature":
      return fact.summary;
    case "featureChoice":
      return `A choice for ${fact.source.name}`;
    case "spellGrant":
      return "Free spells";
    case "spellChoice":
      return spellChoiceText(fact.count, fact.spellLevel, fact.list);
  }
}
