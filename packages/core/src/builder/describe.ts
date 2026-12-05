import type { AbilityKey, AbilityUseKind, ClassFact, SpeciesFact } from "@table-forge/shared";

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

/** Plain-English wording of a class fact (British spelling). The one wording used by the analysis and by the rules browser. */
export function describeClassFact(fact: ClassFact): string {
  switch (fact.kind) {
    case "spellcastingAbility":
      return `Spellcasting uses ${abilityName(fact.ability)}`;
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
  }
}

/** Plain-English wording of a species fact. */
export function describeSpeciesFact(fact: SpeciesFact): string {
  switch (fact.kind) {
    case "abilityScoreIncrease":
      return `+${fact.amount} ${abilityName(fact.ability)}`;
    case "abilityScoreChoice": {
      const base = `+${fact.amount} to ${fact.count === 1 ? "one ability" : `${fact.count} different abilities`} of your choice`;
      return fact.excludes.length > 0 ? `${base} (not ${joinNames(fact.excludes, "or")})` : base;
    }
  }
}
