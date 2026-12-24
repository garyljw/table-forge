/**
 * The fact kinds that are not rules, kept in ONE place. They are descriptions (`tagline`, `goodFor`), the sheet's lines for features
 * (`feature`, read from the raw facts by `characterFeatures`), the picks a feature asks for (`featureChoice`, read by `featureChoices`) or equipment the player picks
 * from (`startingEquipment`, `startingWealth`, `pouchGold`, `packContents`), so they never take part in rankings, rule lists,
 * proficiency maths or choices.
 *
 * NON_RULE_KINDS means "not shown in fact lists and not used by the ability analysis". It does NOT mean "not a rule":
 * `unarmoredArmorClass` and `armorRestriction` ARE rules, read directly from the raw facts by the Armour Class code.
 * That code must not go through `ruleFactsOf` / `classRuleFacts`, which drop them.
 * `martialArts` is the same: a rule, read from the raw facts by the attacks code (`martialArtsOf`). The ability analysis already gets
 * its Strength-or-Dexterity from `abilityUse` facts, so rankings do not change.
 * The spell kinds (`spellsKnown`, `spellsPrepared`, `spellbook`, `spellListAdditions`, `spellGrant`, `spellChoice`) are rules too, read from
 * the raw facts by `spellcastingOf`. Rankings come from `spellcastingAbility`, the slots and the cantrips, so they do not change either.
 * `suggestedSpells` is advice for choosing, read by `suggestedFor`.
 * Everything that has to skip these kinds uses `isNonRuleFact` or the `NonRuleKind` type.
 */
export const NON_RULE_KINDS = ["tagline", "goodFor", "feature", "featureChoice", "startingEquipment", "startingWealth", "pouchGold", "packContents", "unarmoredArmorClass", "armorRestriction", "martialArts", "spellsKnown", "spellsPrepared", "spellbook", "spellListAdditions", "spellGrant", "spellChoice", "suggestedSpells"] as const;
export type NonRuleKind = (typeof NON_RULE_KINDS)[number];

const NON_RULE: ReadonlySet<string> = new Set(NON_RULE_KINDS);

/** True for a fact that is not a rule (see `NON_RULE_KINDS`). */
export function isNonRuleFact<F extends { kind: string }>(fact: F): fact is Extract<F, { kind: NonRuleKind }> {
  return NON_RULE.has(fact.kind);
}

/** The facts that state rules: everything except the non-rule kinds. */
export function ruleFactsOf<F extends { kind: string }>(facts: readonly F[] | null | undefined): Exclude<F, { kind: NonRuleKind }>[] {
  return (facts ?? []).filter((f): f is Exclude<F, { kind: NonRuleKind }> => !isNonRuleFact(f));
}
