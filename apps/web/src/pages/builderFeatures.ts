/** The sheet entries for features and traits: one line each, from the recorded `feature` facts only. */
import { characterFeatures, featureNumbers, featurePickWords, fightingStyleChoice, type CharacterFeature, type Modifiers, type OwnerRole } from "@table-forge/core";
import { sheetNumber, type SheetNumber } from "./builderFeatureNumbers.js";
import { BUILDER_LEVEL, STEP_OF_ROLE, choiceSources, type Selection, type SheetEntry } from "./builderSheet.js";
import { joinAnd } from "./builderPicks.js";

export const FEATURE_KEY_PREFIX = "feature.";

/** What a feature's entry knows besides its name and summary. */
export interface SheetFeature extends Pick<CharacterFeature, "role" | "recordId" | "featureId" | "use"> {
  /** The record's name, for saying where it comes from. */
  owner: string;
  /** True for the Fighting Style feature while the class offers the choice: the Fighting Style panel stands for it, so it is not listed twice. */
  inStylePanel: boolean;
  /** The character's own numbers for this feature, in recorded order. */
  numbers?: SheetNumber[];
  /** What the player picked for this feature, shown after its name. */
  pick?: string;
  /** Set while a pick for this feature is still to make: the step, and the choice in it. */
  todo?: { step: "class" | "race"; what: string };
}

/** `mods` is null while any ability has no score. */
export function featureEntries(s: Selection, mods: Modifiers | null, proficiencyBonus: number): SheetEntry[] {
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
    // The choices made for this feature: the same record and source.
    const choices = s.featureChoices.filter((c) => c.recordId === f.recordId && (c.featureId !== null ? c.featureId === f.featureId : c.sourceName === f.name));
    const pick = choices.map((c) => joinAnd(featurePickWords(s.featureChecked[c.id]!))).filter(Boolean).join("; ");
    const open = choices.find((c) => !s.featureChecked[c.id]!.complete);
    // The ancestor is picked for the record, and may decide numbers on its other lines.
    const ancestry = s.featureChoices.find((c) => c.recordId === f.recordId && c.choice === "dragonAncestor");
    const ancestor = ancestry ? s.featureChecked[ancestry.id]!.option : null;
    const numbers = featureNumbers(f.numbers ?? [], { level: BUILDER_LEVEL, proficiencyBonus, mods, ancestor }).map((n) =>
      sheetNumber(n, { role: f.role, owner, ancestor: ancestor?.name ?? null }),
    );
    return {
      key: `${FEATURE_KEY_PREFIX}${f.recordId}.${f.featureId ?? f.name}`,
      label: f.name,
      kind: "text" as const,
      text: f.summary,
      tags: [{ text: owner, step: STEP_OF_ROLE[f.role] }],
      explain: `${f.name}: from your ${f.role}, ${owner}.`,
      feature: {
        role: f.role,
        recordId: f.recordId,
        featureId: f.featureId,
        use: f.use,
        owner,
        inStylePanel,
        ...(numbers.length > 0 ? { numbers } : {}),
        ...(pick ? { pick } : {}),
        ...(open ? { todo: { step: open.step, what: `feature:${open.id}` } } : {}),
      },
    };
  });
}
