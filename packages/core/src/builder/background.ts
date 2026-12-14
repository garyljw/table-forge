import type { BackgroundFact, SkillKey } from "@table-forge/shared";

/** A background fact that states a rule (everything except the builder's own `tagline` and `goodFor` descriptions). */
export type RuleBackgroundFact = Exclude<BackgroundFact, { kind: "tagline" | "goodFor" }>;

/** The background facts that state rules (no taglines or "good for" lists). */
export function backgroundRuleFacts(facts: readonly BackgroundFact[] | null | undefined): RuleBackgroundFact[] {
  return (facts ?? []).filter((f): f is RuleBackgroundFact => f.kind !== "tagline" && f.kind !== "goodFor");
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

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function toolChoiceText(count: number, category: "artisansTools" | "gamingSet" | "musicalInstrument"): string {
  switch (category) {
    case "artisansTools":
      return plural(count, "type of artisan's tools", "types of artisan's tools");
    case "gamingSet":
      return plural(count, "gaming set", "gaming sets");
    case "musicalInstrument":
      return plural(count, "musical instrument", "musical instruments");
  }
}

/** The sheet's Background lines, from recorded facts only. Taglines and "good for" lists are not lines. */
export function backgroundSheetLines(facts: readonly BackgroundFact[] | null | undefined): BackgroundSheetLines {
  const out: BackgroundSheetLines = { skills: [], tools: [], languages: [] };
  for (const f of backgroundRuleFacts(facts)) {
    switch (f.kind) {
      case "skillProficiency":
        out.skills.push({ text: skillName(f.skill), from: f.source.name, pending: false });
        break;
      case "toolProficiency":
        out.tools.push({ text: f.name, from: f.source.name, pending: false });
        break;
      case "toolChoice":
        out.tools.push({ text: `${toolChoiceText(f.count, f.category)} of your choice — picked later`, from: f.source.name, pending: true });
        break;
      case "languageChoice":
        out.languages.push({ text: `${f.count} of your choice — picked later`, from: f.source.name, pending: true });
        break;
    }
  }
  return out;
}
