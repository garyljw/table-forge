import type { ClassFact, FeatureChoiceKind, FeatureChoiceOption, SpeciesFact } from "@table-forge/shared";
import type { ChoiceSource, ChoiceSources, ChoiceStep, OwnerRole } from "./choices.js";

/**
 * Picks a feature asks for (`featureChoice` facts): one option each, plus typed names where the option asks for them. They sit beside
 * `builderChoices` and share its picks map (`ChoicePicksMap`), but give no proficiency and carry no weight in the ability analysis.
 * A stored pick is `[optionName, "=name", "=name", ...]`: the "=" keeps a name not yet typed in its place.
 */

export interface FeatureChoice {
  /** `${recordId}#${factIndex}`, as for other choices. */
  id: string;
  /** The step panel the player picks in: the owner's. */
  step: Extract<ChoiceStep, "class" | "race">;
  choice: FeatureChoiceKind;
  options: readonly FeatureChoiceOption[];
  recordId: string;
  ownerName: string;
  ownerRole: OwnerRole;
  /** The feature or trait the choice belongs to: the same source as its `feature` line. */
  sourceName: string;
  featureId: string | null;
}

/** The longest a typed name can be, in characters. */
export const FEATURE_NAME_MAX = 40;

/** A typed name made safe to keep: no half surrogate pairs (they cannot be encoded), and no longer than the limit. */
export const cleanFeatureName = (name: string): string => Array.from(name.replace(/\p{Surrogate}/gu, "")).slice(0, FEATURE_NAME_MAX).join("");

/** The feature choices of the picked records at `level`, in order class, subclass, race, subrace. */
export function featureChoices(sources: ChoiceSources, level: number): FeatureChoice[] {
  const roles: [OwnerRole, "class" | "race", ChoiceSource<ClassFact | SpeciesFact> | null | undefined][] = [
    ["class", "class", sources.cls],
    ["subclass", "class", sources.subclass],
    ["race", "race", sources.race],
    ["subrace", "race", sources.subrace],
  ];
  return roles.flatMap(([ownerRole, step, src]) =>
    (src?.facts ?? []).flatMap((f, index) =>
      f.kind !== "featureChoice" || ("level" in f && f.level > level)
        ? []
        : [{ id: `${src!.id}#${index}`, step, choice: f.choice, options: f.options, recordId: src!.id, ownerName: src!.name, ownerRole, sourceName: f.source.name, featureId: f.source.featureId }],
    ),
  );
}

export interface CheckedFeatureChoice {
  /** The offered option the pick names, or null (no pick, or a stale one). */
  option: FeatureChoiceOption | null;
  /** A stored pick that is not offered any more. */
  stale: string | null;
  /** The names as stored, one for each the option asks for ("" where none is typed). */
  names: string[];
  /** How many names are still to type. */
  namesLeft: number;
  /** Two names read the same, ignoring case. */
  duplicate: boolean;
  complete: boolean;
}

export function checkFeaturePick(choice: FeatureChoice, values: readonly string[] | undefined): CheckedFeatureChoice {
  const picked = values?.[0];
  const option = choice.options.find((o) => o.name === picked) ?? null;
  const names = Array.from({ length: option?.asksNames ?? 0 }, (_, i) => {
    const stored = values![i + 1];
    return stored?.startsWith("=") ? cleanFeatureName(stored.slice(1).trim()) : "";
  });
  const typed = names.filter((n) => n !== "").map((n) => n.toLowerCase());
  const namesLeft = names.length - typed.length;
  const duplicate = new Set(typed).size < typed.length;
  return { option, stale: option === null && picked !== undefined ? picked : null, names, namesLeft, duplicate, complete: option !== null && namesLeft === 0 && !duplicate };
}

/** What to store for a pick: the option, then any names, each trimmed and capped. */
export function featurePickValues(option: string, names: readonly string[] = []): string[] {
  return [option, ...names.map((n) => `=${cleanFeatureName(n.trim()).trim()}`)];
}

/** What the sheet shows after the feature's name: the typed names where there are any, else the option. Empty until one is picked. */
export function featurePickWords(checked: CheckedFeatureChoice): string[] {
  if (!checked.option) return [];
  const names = checked.names.filter((n) => n !== "");
  return names.length > 0 ? names : [checked.option.name];
}
