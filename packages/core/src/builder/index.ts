export { ABILITY_WEIGHTS, MAIN_ATTACK_WEIGHTS, SPELLCASTING_FORMULA, SPELLCASTING_FORMULAS, SHORT_REST_SLOT_MULTIPLIER, type SpellcastingFormulaId } from "./weights.js";
export { type MainAttackStyle, type MainAttack, type SpellcastingSummary, type HowClassFights, type FightReason } from "./fighting.js";

export { backgroundRuleFacts, backgroundSheetLines, skillName, type BackgroundLine, type BackgroundSheetLines, type RuleBackgroundFact } from "./background.js";
export { classRuleFacts, goodForOf, speciesRuleFacts, taglineOf, type RuleClassFact, type RuleSpeciesFact } from "./tagline.js";
export { abilityName, ABILITY_ORDER, describeClassFact, describeSpeciesFact } from "./describe.js";
export { analyseClassAbilities, analyseHowClassFights, subclassChoiceLevel, type AbilityReason, type AbilityRankEntry, type ClassAbilityInput } from "./analysis.js";
export {
  speciesAbilityIncreases,
  speciesIncreasesByOwner,
  raceFitForClass,
  rankRacesForClass,
  rankClassesForRace,
  validateChoicePicks,
  choiceBonuses,
  parseChoicePicks,
  encodeChoicePicks,
  type ChoicePicks,
  type ChoiceBonus,
  type FixedIncrease,
  type IncreaseChoice,
  type SpeciesIncreases,
  type FitTier,
  type RaceFit,
} from "./species.js";
export * from "./abilityScores.js";
export { SKILL_ABILITY, backgroundFitForScores, rankBackgroundsForScores, type BackgroundFit } from "./backgroundFit.js";
export * from "./proficiency.js";
export * from "./choices.js";
export * from "./srdLists.js";
export { joinOr, toolChoicePhrase } from "./tools.js";
export * from "./vitals.js";
export * from "./training.js";
export * from "./factKinds.js";
export * from "./equipment.js";
export * from "./tableRoll.js";
export * from "./freeTrinket.js";
export * from "./equipmentStats.js";
export * from "./gold.js";
export * from "./fightingStyle.js";
export * from "./armorClass.js";
export * from "./wearing.js";
export * from "./attacks.js";
export * from "./hands.js";
export * from "./martialArts.js";
export * from "./features.js";
export * from "./featureChoices.js";
export * from "./featureNumbers.js";
export * from "./spellcasting.js";
export * from "./spellChoices.js";
