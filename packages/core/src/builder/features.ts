import type { BackgroundFact, ClassFact, FeatureNumber, FeatureUse, SpeciesFact } from "@table-forge/shared";
import type { ChoiceSources, OwnerRole } from "./choices.js";

/** One line of the sheet's "Features and traits": a `feature` fact and the record it is on. */
export interface CharacterFeature {
  role: OwnerRole;
  recordId: string;
  /** The feature or trait name as shown in the record (`source.name`). */
  name: string;
  featureId: string | null;
  use: FeatureUse;
  /** Our own words. */
  summary: string;
  /** The recorded numbers to work out for this character (see `featureNumbers`); absent when there are none. */
  numbers?: readonly FeatureNumber[];
}

/** The features to show: class, subclass, race, subrace, background, each in recorded order. Class features only once their level is reached. */
export function characterFeatures(sources: ChoiceSources, level: number): CharacterFeature[] {
  const roles = [
    ["class", sources.cls],
    ["subclass", sources.subclass],
    ["race", sources.race],
    ["subrace", sources.subrace],
    ["background", sources.background],
  ] as const;
  return roles.flatMap(([role, record]) =>
    ((record?.facts ?? []) as readonly (ClassFact | SpeciesFact | BackgroundFact)[]).flatMap((f) =>
      f.kind !== "feature" || ("level" in f && f.level > level)
        ? []
        : [{ role, recordId: record!.id, name: f.source.name, featureId: f.source.featureId, use: f.use, summary: f.summary, ...(f.numbers ? { numbers: f.numbers } : {}) }],
    ),
  );
}
