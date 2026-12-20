import { toolChoicePhrase } from "./tools.js";
import type { BackgroundFact, SkillKey } from "@table-forge/shared";

/** A background fact that states a rule (everything except the builder's own `tagline` and `goodFor` descriptions). */
export type RuleBackgroundFact = Exclude<BackgroundFact, { kind: "tagline" | "goodFor" | "startingEquipment" | "pouchGold" }>;

/** The background facts that state rules (no taglines or "good for" lists). */
export function backgroundRuleFacts(facts: readonly BackgroundFact[] | null | undefined): RuleBackgroundFact[] {
  return (facts ?? []).filter((f): f is RuleBackgroundFact => f.kind !== "tagline" && f.kind !== "goodFor" && f.kind !== "startingEquipment" && f.kind !== "pouchGold");
}

const SKILL_NAMES: Record<SkillKey, string> = {
  acrobatics: "Acrobatics",
  animalHandling: "Animal Handling",
  arcana: "Arcana",
  athletics: "Athletics",
  deception: "Deception",
  history: "History",
  insight: "Insight",
  intimidation: "Intimidation",
  investigation: "Investigation",
  medicine: "Medicine",
  nature: "Nature",
  perception: "Perception",
  performance: "Performance",
  persuasion: "Persuasion",
  religion: "Religion",
  sleightOfHand: "Sleight of Hand",
  stealth: "Stealth",
  survival: "Survival",
};

/** The display name of a skill, for example `sleightOfHand` is "Sleight of Hand". */
export const skillName = (skill: SkillKey): string => SKILL_NAMES[skill];

/** One line of the sheet's Background section, with the benefit block it came from (for example "Skill Proficiencies"). */
export interface BackgroundLine {
  text: string;
  /** The benefit block the fact was read from. */
  from: string;
  /** True when the player still has to choose (shown as "picked later"). */
  pending: boolean;
}

export interface BackgroundSheetLines {
  skills: BackgroundLine[];
  tools: BackgroundLine[];
  languages: BackgroundLine[];
}

/** The sheet's Background lines, from recorded facts only. Taglines and "good for" lists are not lines. */
export function backgroundSheetLines(
  facts: readonly BackgroundFact[] | null | undefined,
  toolPicks?: (factIndex: number) => readonly string[],
  languagePicks?: (factIndex: number) => readonly string[],
): BackgroundSheetLines {
  const out: BackgroundSheetLines = { skills: [], tools: [], languages: [] };
  (facts ?? []).forEach((f, index) => {
    if (f.kind === "tagline" || f.kind === "goodFor" || f.kind === "startingEquipment" || f.kind === "pouchGold") return;
    switch (f.kind) {
      case "skillProficiency":
        out.skills.push({ text: skillName(f.skill), from: f.source.name, pending: false });
        break;
      case "toolProficiency":
        out.tools.push({ text: f.name, from: f.source.name, pending: false });
        break;
      case "toolChoice": {
        // The player's picks (when the caller has them) replace the "picked later" line; fewer picks than the choice allows leave a line for the rest.
        const picked = toolPicks?.(index) ?? [];
        for (const name of picked) out.tools.push({ text: name, from: f.source.name, pending: false });
        const left = f.count - picked.length;
        if (left > 0) out.tools.push({ text: `${toolChoicePhrase(left, f.categories)} of your choice — picked later`, from: f.source.name, pending: true });
        break;
      }
      case "language":
        out.languages.push({ text: f.name, from: f.source.name, pending: false });
        break;
      case "languageChoice": {
        // Like tools: picked names replace the "picked later" line, and any still to pick keep one.
        const picked = languagePicks?.(index) ?? [];
        for (const name of picked) out.languages.push({ text: name, from: f.source.name, pending: false });
        const left = f.count - picked.length;
        if (left > 0) out.languages.push({ text: `${left} of your choice — picked later`, from: f.source.name, pending: true });
        break;
      }
    }
  });
  return out;
}
