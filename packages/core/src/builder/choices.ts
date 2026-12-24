import { SkillKey as SkillKeySchema, type BackgroundFact, type ClassFact, type SpeciesFact, type ToolCategory } from "@table-forge/shared";
import type { SkillKey } from "@table-forge/shared";
import { LANGUAGES, TOOLS_BY_CATEGORY } from "./srdLists.js";
import type { GrantFrom, PickedSkillGrant } from "./proficiency.js";
import { isNonRuleFact } from "./factKinds.js";

/**
 * One model for every pick the builder asks for (tools, skills, expertise, languages), built only from recorded facts.
 * The sheet and the steps both read it; picks are stored per choice id and checked, never silently dropped.
 */

export type ChoiceStep = "class" | "race" | "background" | "skills";
export type ChoiceKind = "tool" | "skill" | "expertise" | "language";
export type OwnerRole = "class" | "subclass" | "race" | "subrace" | "background";

export interface BuilderChoice {
  /** Stable and unique: `${recordId}#${factIndex}`, or `dup#<skill>` for a duplicate fixed skill. */
  id: string;
  /** The step panel the player picks in. Tool choices sit in their owner's step; the rest in "skills". */
  step: ChoiceStep;
  kind: ChoiceKind;
  count: number;
  /** Tool names, SkillKeys, or language names. For expertise: SkillKeys plus the literal "thievesTools" when allowed. */
  options: readonly string[];
  ownerName: string;
  ownerRole: OwnerRole;
  /** The feature or section the choice was read from. */
  sourceName: string;
  /** Skill picks that also get expertise. */
  expertise?: boolean;
  /** Tool choices from categories: which ones (for wording such as "1 gaming set"). */
  categories?: readonly ToolCategory[];
  /** Language choices only: the player may answer `NO_LANGUAGE` instead. */
  mayHaveNone?: boolean;
}

/** The pick that says there is no language to learn. It completes the choice and gives nothing. */
export const NO_LANGUAGE = "noLanguage";

/** One record the choices come from: its id, name and facts. */
export interface ChoiceSource<F> {
  id: string;
  name: string;
  facts: readonly F[] | null | undefined;
}

/** The picked records. A subclass counts only when the caller passes it (the builder passes level 1 subclasses). */
export interface ChoiceSources {
  cls?: ChoiceSource<ClassFact> | null;
  subclass?: ChoiceSource<ClassFact> | null;
  race?: ChoiceSource<SpeciesFact> | null;
  subrace?: ChoiceSource<SpeciesFact> | null;
  background?: ChoiceSource<BackgroundFact> | null;
}

const ALL_SKILLS: readonly string[] = SkillKeySchema.options;
const STEP_OF_ROLE: Record<OwnerRole, ChoiceStep> = { class: "class", subclass: "class", race: "race", subrace: "race", background: "background" };
const FROM_OF_ROLE: Record<OwnerRole, GrantFrom> = { class: "class", subclass: "class", race: "species", subrace: "species", background: "background" };

const toolOptions = (categories: readonly ToolCategory[]): string[] => [...new Set(categories.flatMap((c) => TOOLS_BY_CATEGORY[c]))];

/** Every choice the picked records ask for at `level`, in order: class, subclass, race, subrace, background, then duplicate-skill replacements. */
export function builderChoices(sources: ChoiceSources, level: number): BuilderChoice[] {
  const out: BuilderChoice[] = [];
  const roles: [OwnerRole, ChoiceSource<ClassFact | SpeciesFact | BackgroundFact> | null | undefined][] = [
    ["class", sources.cls],
    ["subclass", sources.subclass],
    ["race", sources.race],
    ["subrace", sources.subrace],
    ["background", sources.background],
  ];
  for (const [ownerRole, src] of roles) {
    if (!src) continue;
    (src.facts ?? []).forEach((f, index) => {
      if (isNonRuleFact(f)) return;
      if ("level" in f && typeof f.level === "number" && f.level > level) return;
      const base = { id: `${src.id}#${index}`, ownerName: src.name, ownerRole, sourceName: f.source.name };
      const own = STEP_OF_ROLE[ownerRole];
      switch (f.kind) {
        case "toolChoice":
          out.push({ ...base, step: own, kind: "tool", count: f.count, options: toolOptions(f.categories), categories: f.categories });
          break;
        case "toolChoiceFromList":
          out.push({ ...base, step: own, kind: "tool", count: f.count, options: f.options.map((o) => o.name) });
          break;
        case "skillChoice":
          out.push({ ...base, step: "skills", kind: "skill", count: f.count, options: f.from === "any" ? ALL_SKILLS : f.from, ...(f.expertise ? { expertise: true } : {}) });
          break;
        case "expertiseChoice":
          out.push({ ...base, step: "skills", kind: "expertise", count: f.count, options: f.includeThievesTools ? [...ALL_SKILLS, "thievesTools"] : ALL_SKILLS });
          break;
        case "languageChoice":
          out.push({ ...base, step: "skills", kind: "language", count: f.count, options: LANGUAGES.map((l) => l.name), ...("mayHaveNone" in f && f.mayHaveNone ? { mayHaveNone: true } : {}) });
          break;
      }
    });
  }
  // A skill given twice by fixed grants: choose another skill for the second grant (SRD rule for duplicate proficiencies).
  for (const [skill, grants] of duplicateSkillGrants(sources, level)) {
    grants.slice(1).forEach((later, n) => {
      const owner = grants[0]!.role === "background" ? grants[0]! : later;
      out.push({
        id: n === 0 ? `dup#${skill}` : `dup#${skill}#${n + 1}`,
        step: "skills",
        kind: "skill",
        count: 1,
        options: ALL_SKILLS,
        ownerName: owner.owner,
        ownerRole: owner.role,
        sourceName: "Duplicate proficiency",
      });
    });
  }
  return out;
}

interface FixedSkillGrant {
  owner: string;
  role: OwnerRole;
  feature: string;
}

/** The fixed skill grants in order background, race, subrace, class, subclass, by skill. */
function fixedSkillGrants(sources: ChoiceSources, level: number): Map<SkillKey, FixedSkillGrant[]> {
  const out = new Map<SkillKey, FixedSkillGrant[]>();
  const order: [OwnerRole, ChoiceSource<ClassFact | SpeciesFact | BackgroundFact> | null | undefined][] = [
    ["background", sources.background],
    ["race", sources.race],
    ["subrace", sources.subrace],
    ["class", sources.cls],
    ["subclass", sources.subclass],
  ];
  for (const [role, src] of order) {
    for (const f of src?.facts ?? []) {
      if (f.kind !== "skillProficiency") continue;
      if ("level" in f && typeof f.level === "number" && f.level > level) continue;
      out.set(f.skill, [...(out.get(f.skill) ?? []), { owner: src!.name, role, feature: f.source.name }]);
    }
  }
  return out;
}

function duplicateSkillGrants(sources: ChoiceSources, level: number): [SkillKey, FixedSkillGrant[]][] {
  return [...fixedSkillGrants(sources, level)].filter(([, g]) => g.length > 1).sort(([a], [b]) => a.localeCompare(b));
}

/** What the picked records give outright (no choices), as names: the lists `checkPicks` compares picks against. */
export interface FixedGrants {
  skills: readonly string[];
  tools: readonly string[];
  languages: readonly string[];
}

/** The fixed skill, tool and language grants of the picked records at `level`. */
export function fixedGrants(sources: ChoiceSources, level: number): FixedGrants {
  const skills = [...fixedSkillGrants(sources, level).keys()];
  const tools: string[] = [];
  const languages: string[] = [];
  for (const src of [sources.cls, sources.subclass, sources.race, sources.subrace, sources.background]) {
    for (const f of src?.facts ?? []) {
      if ("level" in f && typeof f.level === "number" && f.level > level) continue;
      if (f.kind === "toolProficiency") tools.push(f.name);
      else if (f.kind === "language") languages.push(f.name);
    }
  }
  return { skills, tools, languages };
}

/** A fixed tool grant with where it came from, for the sheet. */
export interface FixedTool {
  name: string;
  ownerName: string;
  ownerRole: OwnerRole;
  sourceName: string;
}

/** The fixed tool grants (`toolProficiency` facts) of the picked records at `level`, in order class, subclass, race, subrace, background. */
export function fixedToolGrants(sources: ChoiceSources, level: number): FixedTool[] {
  const out: FixedTool[] = [];
  const roles: [OwnerRole, ChoiceSource<ClassFact | SpeciesFact | BackgroundFact> | null | undefined][] = [
    ["class", sources.cls],
    ["subclass", sources.subclass],
    ["race", sources.race],
    ["subrace", sources.subrace],
    ["background", sources.background],
  ];
  for (const [ownerRole, src] of roles) {
    for (const f of src?.facts ?? []) {
      if ("level" in f && typeof f.level === "number" && f.level > level) continue;
      if (f.kind === "toolProficiency") out.push({ name: f.name, ownerName: src!.name, ownerRole, sourceName: f.source.name });
    }
  }
  return out;
}

/** A fixed language grant with where it came from, for the sheet and for marking a language as taken. */
export type FixedLanguage = FixedTool;

/** The fixed language grants (`language` facts) of the picked records at `level`, in order class, subclass, race, subrace, background. */
export function fixedLanguageGrants(sources: ChoiceSources, level: number): FixedLanguage[] {
  const out: FixedLanguage[] = [];
  const roles: [OwnerRole, ChoiceSource<ClassFact | SpeciesFact | BackgroundFact> | null | undefined][] = [
    ["class", sources.cls],
    ["subclass", sources.subclass],
    ["race", sources.race],
    ["subrace", sources.subrace],
    ["background", sources.background],
  ];
  for (const [ownerRole, src] of roles) {
    for (const f of src?.facts ?? []) {
      if ("level" in f && typeof f.level === "number" && f.level > level) continue;
      if (f.kind === "language") out.push({ name: f.name, ownerName: src!.name, ownerRole, sourceName: f.source.name });
    }
  }
  return out;
}

/** Picks per choice id. */
export type ChoicePicksMap = Record<string, string[]>;

const MAX_ENTRIES = 60;
const MAX_VALUES = 30;

/** Compact text for the draft: `id=a,b;id2=c`, each part percent-encoded. Empty choices are left out; nothing picked gives "". */
export function encodePicks(picks: ChoicePicksMap): string {
  return Object.entries(picks)
    .filter(([, v]) => v.length > 0)
    .map(([id, v]) => `${encodeURIComponent(id)}=${v.map(encodeURIComponent).join(",")}`)
    .join(";");
}

/** Reads `encodePicks` text. Anything unreadable is skipped, and it never throws. */
export function parsePicks(raw: string | null | undefined): ChoicePicksMap {
  const out: ChoicePicksMap = {};
  if (typeof raw !== "string" || raw === "") return out;
  for (const part of raw.split(";").slice(0, MAX_ENTRIES)) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    try {
      const id = decodeURIComponent(part.slice(0, eq));
      const values = part
        .slice(eq + 1)
        .split(",")
        .filter((v) => v !== "")
        .slice(0, MAX_VALUES)
        .map(decodeURIComponent);
      if (id !== "" && values.length > 0 && !Object.prototype.hasOwnProperty.call(out, id)) out[id] = values;
    } catch {
      // A badly encoded part is skipped.
    }
  }
  return out;
}

export type PickProblemReason = "notAnOption" | "alreadyHave" | "pickedTwice" | "notProficient";

export interface PickProblem {
  value: string;
  reason: PickProblemReason;
}

export interface CheckedChoice {
  /** The picks as stored: nothing is removed for being invalid. */
  picks: string[];
  problems: PickProblem[];
  /** The picks that passed every check, at most `count` of them. Only these count as grants on the sheet. */
  valid: string[];
  /** True when there are exactly `count` picks and no problems. */
  complete: boolean;
}

/** Compares names ignoring case, apostrophes and spacing ("Thieves' tools" matches "thievesTools"). */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Checks every pick. Choices are taken in list order: what a fixed grant or an earlier choice already gives is flagged on the later pick
 * (`alreadyHave`). Skill, tool and language choices are checked first, so expertise (checked second) sees every valid skill and tool pick
 * whatever the list order, and `notProficient` means the skill (or thieves' tools) is not known from a fixed grant or a valid pick.
 * Returns one entry per choice id, with the picks untouched.
 */
export function checkPicks(choices: readonly BuilderChoice[], picks: ChoicePicksMap, fixed: FixedGrants): Record<string, CheckedChoice> {
  const have = { skill: new Set(fixed.skills.map(norm)), tool: new Set(fixed.tools.map(norm)), language: new Set(fixed.languages.map(norm)), expertise: new Set<string>() };
  const out: Record<string, CheckedChoice> = {};
  const run = (c: BuilderChoice) => {
    const mine = picks[c.id] ?? [];
    const opts = new Set(c.options.map(norm));
    const seen = new Set<string>();
    const problems: PickProblem[] = [];
    const valid: string[] = [];
    // "No language" on its own answers the whole choice. It is not added to what the character has.
    if (c.mayHaveNone && mine.length === 1 && mine[0] === NO_LANGUAGE) {
      out[c.id] = { picks: mine, problems, valid: [NO_LANGUAGE], complete: true };
      return;
    }
    for (const value of mine) {
      const n = norm(value);
      if (!opts.has(n)) problems.push({ value, reason: "notAnOption" });
      else if (seen.has(n)) problems.push({ value, reason: "pickedTwice" });
      else if (have[c.kind].has(n)) problems.push({ value, reason: "alreadyHave" });
      else if (c.kind === "expertise" && !(n === "thievestools" ? have.tool : have.skill).has(n)) problems.push({ value, reason: "notProficient" });
      else {
        // Over the count: not a problem to flag, but not granted either.
        if (valid.length < c.count) {
          valid.push(value);
          have[c.kind].add(n);
          if (c.kind === "skill" && c.expertise) have.expertise.add(n);
        }
      }
      seen.add(n);
    }
    out[c.id] = { picks: mine, problems, valid, complete: mine.length === c.count && problems.length === 0 };
  };
  for (const c of choices) if (c.kind !== "expertise") run(c);
  for (const c of choices) if (c.kind === "expertise") run(c);
  return out;
}

/** Drops picks whose choice no longer exists (the background changed, say). This is the only removal. */
export function pruneOrphans(choices: readonly { id: string }[], picks: ChoicePicksMap): ChoicePicksMap {
  const ids = new Set(choices.map((c) => c.id));
  return Object.fromEntries(Object.entries(picks).filter(([id]) => ids.has(id)));
}

/** The picks that give skills and expertise: only valid picks (see `checkPicks`). A skill choice flagged `expertise` also gives expertise. Thieves' tools is not a skill and is left out. */
export function pickedSkills(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>): { skills: PickedSkillGrant[]; expertise: PickedSkillGrant[] } {
  const skills: PickedSkillGrant[] = [];
  const expertise: PickedSkillGrant[] = [];
  for (const c of choices) {
    if (c.kind !== "skill" && c.kind !== "expertise") continue;
    for (const v of checked[c.id]?.valid ?? []) {
      if (!(ALL_SKILLS as readonly string[]).includes(v)) continue;
      const g: PickedSkillGrant = { skill: v as SkillKey, from: FROM_OF_ROLE[c.ownerRole], owner: c.ownerName, feature: c.sourceName };
      if (c.kind === "expertise") expertise.push(g);
      else {
        skills.push(g);
        if (c.expertise) expertise.push(g);
      }
    }
  }
  return { skills, expertise };
}
