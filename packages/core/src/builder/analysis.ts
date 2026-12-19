import type { AbilityKey, ClassFact as AnyClassFact, FactSource } from "@table-forge/shared";
import { classRuleFacts, type RuleClassFact as ClassFact } from "./tagline.js";
import { abilityName, ABILITY_ORDER, describeClassFact } from "./describe.js";
import { howClassFights, spellcastingNumbers, type HowClassFights } from "./fighting.js";
import { ABILITY_WEIGHTS, SPELLCASTING_FORMULA, SPELLCASTING_FORMULAS, type SpellcastingFormulaId } from "./weights.js";

/** Why an ability got some weight. `kind` is the fact kind, or `savingThrowProficiency` / `hitPoints` for the two that are not facts. */
export interface AbilityReason {
  kind: ClassFact["kind"] | "savingThrowProficiency" | "hitPoints";
  weight: number;
  /** The feature or section the fact came from; null for reasons that do not come from a fact. */
  source: FactSource | null;
  label: string;
}

export interface AbilityRankEntry {
  ability: AbilityKey;
  weight: number;
  reasons: AbilityReason[];
}

export interface ClassAbilityInput {
  /** The base class's facts. */
  facts: readonly AnyClassFact[];
  /** The base class's `savingThrows` strings, e.g. "Strength" (case-insensitive). */
  savingThrows: readonly string[];
  /** The chosen subclass's facts, if any. */
  subclassFacts?: readonly AnyClassFact[];
  /** Facts from higher levels are ignored. Default 3. */
  maxLevel?: number;
  /** Which spellcasting weight formula to use (default `SPELLCASTING_FORMULA`). For tests and the check script. */
  spellcastingFormula?: SpellcastingFormulaId;
}

/** How the class fights (main attack and spellcasting role) from the same input as `analyseClassAbilities`. */
export function analyseHowClassFights(input: ClassAbilityInput): HowClassFights {
  const maxLevel = input.maxLevel ?? 3;
  return howClassFights([...classRuleFacts(input.facts), ...classRuleFacts(input.subclassFacts)].filter((f) => f.level <= maxLevel), maxLevel);
}

/** The six abilities, heaviest first. Ties keep the fixed order strength, dexterity, constitution, intelligence, wisdom, charisma. */
export function analyseClassAbilities(input: ClassAbilityInput): AbilityRankEntry[] {
  const maxLevel = input.maxLevel ?? 3;
  const facts = [...classRuleFacts(input.facts), ...classRuleFacts(input.subclassFacts)].filter((f) => f.level <= maxLevel);
  const entries = new Map<AbilityKey, AbilityRankEntry>(ABILITY_ORDER.map((a) => [a, { ability: a, weight: 0, reasons: [] }]));
  const add = (ability: AbilityKey, reason: AbilityReason) => {
    const e = entries.get(ability)!;
    e.weight += reason.weight;
    e.reasons.push(reason);
  };

  const { numbers } = spellcastingNumbers(facts, maxLevel);
  const formula = SPELLCASTING_FORMULAS[input.spellcastingFormula ?? SPELLCASTING_FORMULA];
  const slotCount = numbers.longRestSlots + numbers.shortRestSlots;
  const featuresWithUse = new Set(facts.flatMap((f) => (f.kind === "abilityUse" && (f.use === "attack" || f.use === "damage") && f.source.featureId ? [f.source.featureId] : [])));

  const armour = (a: string) => facts.find((f) => f.kind === "armorTraining" && f.armor === a);
  const heavy = armour("heavy");
  const medium = armour("medium");
  const light = armour("light");

  for (const f of facts) {
    const label = describeClassFact(f);
    const reason = (weight: number, text = label): AbilityReason => ({ kind: f.kind, weight, source: f.source, label: text });
    switch (f.kind) {
      case "spellcastingAbility":
        add(f.ability, reason(formula.weight(numbers), `${label} (${slotCount} slot${slotCount === 1 ? "" : "s"}, ${numbers.cantrips} cantrip${numbers.cantrips === 1 ? "" : "s"} at level ${maxLevel})`));
        break;
      case "attackStyle": {
        // The same feature may already give its ability through an abilityUse fact for attack or damage: no double counting.
        if (f.source.featureId && featuresWithUse.has(f.source.featureId)) break;
        const w = ABILITY_WEIGHTS.attackStyle;
        if (f.style === "meleeWeapon") add("strength", reason(w));
        else if (f.style === "unarmed") {
          add("strength", reason(w / 2));
          add("dexterity", reason(w / 2));
        } else add("dexterity", reason(w));
        break;
      }
      case "spellSlots":
      case "cantripsKnown":
        // Counted through the spellcasting ability's formula, not on their own.
        break;
      case "fightingStyle": {
        const half = ABILITY_WEIGHTS.fightingStyle / 2;
        add("strength", reason(half));
        add("dexterity", reason(half));
        break;
      }
      case "abilityUse": {
        const w = ABILITY_WEIGHTS.abilityUse[f.use];
        const each = f.mode === "all" ? w : w / f.abilities.length;
        for (const a of new Set(f.abilities)) add(a, reason(each, `${label} (${f.source.name})`));
        break;
      }
      case "armorTraining":
        if (f === heavy) add("strength", reason(ABILITY_WEIGHTS.heavyArmour.strength));
        else if (f === medium && !heavy) add("dexterity", reason(ABILITY_WEIGHTS.mediumArmourOnly.dexterity));
        else if (f === light && !medium && !heavy) add("dexterity", reason(ABILITY_WEIGHTS.lightArmourOnly.dexterity));
        break;
      case "weaponTraining":
        if (f.category === "martial") {
          const half = ABILITY_WEIGHTS.martialWeapons / 2;
          const text = "Martial weapons use Strength or Dexterity";
          add("strength", reason(half, text));
          add("dexterity", reason(half, text));
        }
        break;
      // Saving throws, skills, tools and languages are recorded for later; the ability analysis ignores them for now.
      case "weaponTrainingSpecific":
      case "subclassChoice":
      case "savingThrowProficiency":
      case "skillProficiency":
      case "skillChoice":
      case "expertiseChoice":
      case "toolProficiency":
      case "toolChoice":
      case "language":
      case "languageChoice":
        break;
    }
  }

  const abilityByName = new Map(ABILITY_ORDER.map((a) => [a, a] as const));
  for (const s of new Set(input.savingThrows.map((x) => x.trim().toLowerCase()))) {
    const a = abilityByName.get(s as AbilityKey);
    if (a) add(a, { kind: "savingThrowProficiency", weight: ABILITY_WEIGHTS.savingThrowProficiency, source: null, label: `Saving throw proficiency (${abilityName(a)})` });
  }
  add("constitution", { kind: "hitPoints", weight: ABILITY_WEIGHTS.hitPoints, source: null, label: "Everyone needs hit points" });

  return [...entries.values()].sort((a, b) => b.weight - a.weight || ABILITY_ORDER.indexOf(a.ability) - ABILITY_ORDER.indexOf(b.ability));
}

/** The level the subclass is chosen at, from the `subclassChoice` fact, or null when none is recorded. */
export function subclassChoiceLevel(facts: readonly AnyClassFact[] | undefined): number | null {
  const f = facts?.find((x) => x.kind === "subclassChoice");
  return f ? f.level : null;
}
