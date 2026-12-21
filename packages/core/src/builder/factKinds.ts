/**
 * The fact kinds that are not rules, kept in ONE place. They are descriptions (`tagline`, `goodFor`) or equipment the player picks
 * from (`startingEquipment`, `startingWealth`, `pouchGold`, `packContents`), so they never take part in rankings, rule lists,
 * proficiency maths or choices.
 * `unarmoredArmorClass` and `armorRestriction` feed the Armour Class maths and its warnings (a later piece), not the ability analysis or the fact lists. Everything that has to skip them uses `isNonRuleFact` or the `NonRuleKind` type.
 */
export const NON_RULE_KINDS = ["tagline", "goodFor", "startingEquipment", "startingWealth", "pouchGold", "packContents", "unarmoredArmorClass", "armorRestriction"] as const;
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
