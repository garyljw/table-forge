/** The sheet entries for features and traits: one line each, from the recorded `feature` facts only. */
import { characterFeatures, fightingStyleChoice, type CharacterFeature, type OwnerRole } from "@table-forge/core";
import { BUILDER_LEVEL, STEP_OF_ROLE, choiceSources, type Selection, type SheetEntry } from "./builderSheet.js";

export const FEATURE_KEY_PREFIX = "feature.";

/** What a feature's entry knows besides its name and summary. */
export interface SheetFeature extends Pick<CharacterFeature, "role" | "recordId" | "featureId" | "use"> {
  /** The record's name, for saying where it comes from. */
  owner: string;
  /** True for the Fighting Style feature while the class offers the choice: the Fighting Style panel stands for it, so it is not listed twice. */
  inStylePanel: boolean;
}

export function featureEntries(s: Selection): SheetEntry[] {
  const sources = choiceSources(s);
  const owners: Record<OwnerRole, string> = {
    class: sources.cls?.name ?? "",
    subclass: sources.subclass?.name ?? "",
    race: sources.race?.name ?? "",
    subrace: sources.subrace?.name ?? "",
    background: sources.background?.name ?? "",
  };
  const style = fightingStyleChoice(sources.cls ?? null, BUILDER_LEVEL);
  const styleSource = style ? sources.cls?.facts?.find((f) => f.kind === "fightingStyle")?.source : undefined;
  return characterFeatures(sources, BUILDER_LEVEL).map((f) => {
    const owner = owners[f.role];
    const inStylePanel =
      f.role === "class" && styleSource !== undefined && (styleSource.featureId !== null ? f.featureId === styleSource.featureId : f.name === styleSource.name);
    return {
      key: `${FEATURE_KEY_PREFIX}${f.recordId}.${f.featureId ?? f.name}`,
      label: f.name,
      kind: "text" as const,
      text: f.summary,
      tags: [{ text: owner, step: STEP_OF_ROLE[f.role] }],
      explain: `${f.name}: from your ${f.role}, ${owner}.`,
      feature: { role: f.role, recordId: f.recordId, featureId: f.featureId, use: f.use, owner, inStylePanel },
    };
  });
}
