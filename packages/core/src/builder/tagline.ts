import type { BackgroundFact, ClassFact, SpeciesFact } from "@table-forge/shared";

/** The class facts about starting equipment: not part of the ability analysis or the rule lists (the equipment step reads them). */
export type EquipmentClassFactKind = "startingEquipment" | "startingWealth";
/** A class fact that states a rule (everything except the builder's own `tagline` description and the starting-equipment facts). */
export type RuleClassFact = Exclude<ClassFact, { kind: "tagline" | EquipmentClassFactKind }>;
/** A species fact that states a rule (everything except `tagline`). */
export type RuleSpeciesFact = Exclude<SpeciesFact, { kind: "tagline" }>;

/** The class facts that state rules. Taglines are descriptions, so they never take part in rankings, reasons or fact lists. */
export function classRuleFacts(facts: readonly ClassFact[] | null | undefined): RuleClassFact[] {
  return (facts ?? []).filter((f): f is RuleClassFact => f.kind !== "tagline" && f.kind !== "startingEquipment" && f.kind !== "startingWealth");
}

/** The species facts that state rules (no taglines). */
export function speciesRuleFacts(facts: readonly SpeciesFact[] | null | undefined): RuleSpeciesFact[] {
  return (facts ?? []).filter((f): f is RuleSpeciesFact => f.kind !== "tagline");
}

/** The record's short description (its first `tagline` fact), or null when it has none. */
export function taglineOf(facts: readonly (ClassFact | SpeciesFact | BackgroundFact)[] | null | undefined): string | null {
  for (const f of facts ?? []) if (f.kind === "tagline") return f.text;
  return null;
}

/** The background's "Good for" tips (its first `goodFor` fact), or null when it has none. */
export function goodForOf(facts: readonly BackgroundFact[] | null | undefined): string[] | null {
  for (const f of facts ?? []) if (f.kind === "goodFor") return f.items;
  return null;
}
