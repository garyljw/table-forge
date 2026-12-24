import {
  abilityName,
  ABILITY_ORDER,
  fixedLanguageGrants,
  fixedGrants,
  LANGUAGES,
  NO_LANGUAGE,
  proficiencyBonus,
  skillName,
  skillTotals,
  SKILL_ABILITY,
  type BuilderChoice,
  type CheckedChoice,
  type ChoiceSources,
  type Modifiers,
  type PickProblem,
  type ProficiencySources,
} from "@table-forge/core";
import type { SkillKey } from "@table-forge/shared";
import { formatModifier } from "./builderLogic.js";

/** "a", "a and b", "a, b and c". */
export function joinAnd(list: readonly string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/**
 * A title for each of `list`, no two the same: the short one, the long one where short ones collide, and numbered "(1 of 2)" where even
 * those are identical. Keyed by id.
 */
export function distinctTitles<T>(list: readonly T[], id: (t: T) => string, short: (t: T) => string, long: (t: T) => string): Map<string, string> {
  const times = (all: readonly string[], x: string) => all.filter((y) => y === x).length;
  const brief = list.map(short);
  const full = list.map((t, i) => (times(brief, brief[i]!) > 1 ? long(t) : brief[i]!));
  return new Map(list.map((t, i) => [id(t), times(full, full[i]!) > 1 ? `${full[i]} (${times(full.slice(0, i + 1), full[i]!)} of ${times(full, full[i]!)})` : full[i]!]));
}

/** Everything the Skills and languages step needs to know about the character so far. */
export interface PickInput {
  choices: readonly BuilderChoice[];
  checked: Readonly<Record<string, CheckedChoice>>;
  /** What the records give outright, for naming who gave a skill the character already has. */
  proficiency: ProficiencySources;
  sources: ChoiceSources;
  level: number;
  /** The final modifiers, or null while any ability has no score. */
  mods: Modifiers | null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const ZERO_MODS = Object.fromEntries(ABILITY_ORDER.map((a) => [a, 0])) as unknown as Modifiers;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const THIEVES = "thievesTools";

/** The records that give each skill outright (several for a duplicate). */
function fixedSkillOwners(i: PickInput): Map<SkillKey, string[]> {
  const out = new Map<SkillKey, string[]>();
  for (const r of skillTotals(ZERO_MODS, i.proficiency, i.level)) if (r.sources.length > 0) out.set(r.skill, r.sources.map((g) => g.owner));
  return out;
}

/** The step-5 choices, in order. */
export const skillStepChoices = (choices: readonly BuilderChoice[]) => choices.filter((c) => c.step === "skills");

/** The words naming a choice and where it comes from, for example "Fighter: choose 2 skills". */
export function choiceTitle(i: PickInput, c: BuilderChoice): string {
  if (c.id.startsWith("dup#")) {
    const skill = c.id.split("#")[1] as SkillKey;
    const owners = [...new Set(fixedSkillOwners(i).get(skill) ?? [c.ownerName])];
    const name = skillName(skill);
    return owners.length === 1 ? `${owners[0]} gives ${name} twice: choose another skill` : `${joinAnd(owners)} ${owners.length === 2 ? "both" : "all"} give ${name}: choose another skill`;
  }
  switch (c.kind) {
    case "expertise":
      return `${c.ownerName}: choose ${c.count} for expertise`;
    case "language":
      // A language that depends on a feature's pick says which feature.
      return `${c.ownerName}: choose ${plural(c.count, "language")}${c.mayHaveNone ? ` for ${c.sourceName}` : ""}`;
    default:
      return `${c.ownerName}: choose ${plural(c.count, "skill")}${c.expertise ? " (double proficiency)" : ""}`;
  }
}

/** `choiceTitle` for each of the step-5 choices, told apart by the feature each comes from where two would read the same. */
export function choiceTitles(i: PickInput): Map<string, string> {
  return distinctTitles(skillStepChoices(i.choices), (c) => c.id, (c) => choiceTitle(i, c), (c) => `${choiceTitle(i, c)} (${c.sourceName})`);
}

/** How many picks `c` still needs: only valid picks count. */
const leftOf = (i: PickInput, c: BuilderChoice) => Math.max(0, c.count - (i.checked[c.id]?.valid.length ?? 0));

/**
 * The "Still to choose" wording for each step-5 choice: its title, or once something valid is picked, what is left ("Fighter: choose 1
 * more skill"). Only for showing: a choice is matched and linked by its `choiceTitles` title, which does not change with picks.
 */
export function pendingTitles(i: PickInput): Map<string, string> {
  const text = (c: BuilderChoice) => {
    const n = leftOf(i, c);
    if (n === 0 || n === c.count) return choiceTitle(i, c);
    if (c.kind === "expertise") return `${c.ownerName}: choose ${n} more for expertise`;
    const noun = c.kind === "language" ? "language" : "skill";
    return `${c.ownerName}: choose ${n} more ${noun}${n === 1 ? "" : "s"}${c.mayHaveNone ? ` for ${c.sourceName}` : ""}${c.expertise ? " (double proficiency)" : ""}`;
  };
  return distinctTitles(skillStepChoices(i.choices), (c) => c.id, text, (c) => `${text(c)} (${c.sourceName})`);
}

/** One thing a player can pick. */
export interface PickOption {
  value: string;
  label: string;
  /** The skill's ability, in muted text. */
  sub?: string;
  /** What the pick would give, for example "+4" (skills), or "+4 → +6" (expertise). Absent while abilities have no scores. */
  total?: string;
  /** Who already gives it: the option is taken. */
  takenBy?: string;
  /** Languages only. */
  exotic?: boolean;
}

/** Who already gives each value in `c`'s list: the records' fixed grants, and the valid picks of the other choices. Keys are normalised names. */
function takenOwners(i: PickInput, c: BuilderChoice): Map<string, string> {
  const out = new Map<string, string>();
  const add = (v: string, owner: string) => out.has(norm(v)) || out.set(norm(v), owner);
  if (c.kind === "skill") for (const [skill, owners] of fixedSkillOwners(i)) add(skill, [...new Set(owners)].join(" and "));
  if (c.kind === "language") for (const l of fixedLanguageGrants(i.sources, i.level)) add(l.name, l.ownerName);
  for (const o of i.choices) {
    if (o.id === c.id) continue;
    // Expertise is also given by a skill choice that doubles proficiency.
    const same = c.kind === "expertise" ? o.kind === "expertise" || (o.kind === "skill" && o.expertise) : o.kind === c.kind;
    if (!same) continue;
    for (const v of i.checked[o.id]?.valid ?? []) add(v, o.ownerName);
  }
  return out;
}

/** The skills (and tools) the character is proficient in: fixed grants and valid picks. Expertise can only go on these. */
function knownProficiencies(i: PickInput): { skills: Set<string>; tools: Set<string> } {
  const fixed = fixedGrants(i.sources, i.level);
  const skills = new Set(fixed.skills.map(norm));
  const tools = new Set(fixed.tools.map(norm));
  for (const o of i.choices) {
    const set = o.kind === "skill" ? skills : o.kind === "tool" ? tools : null;
    if (set) for (const v of i.checked[o.id]?.valid ?? []) set.add(norm(v));
  }
  return { skills, tools };
}

/**
 * The buttons of one choice, best total first then by name, with taken ones last (languages keep their list order). Skills and languages the character already has stay in the list, marked as taken. Expertise lists only
 * what the character is proficient in. A stored pick that is not offered any more (flagged) is still listed, so it can be seen and removed.
 */
export function pickOptions(i: PickInput, c: BuilderChoice): PickOption[] {
  const picks = i.checked[c.id]?.picks ?? [];
  const taken = takenOwners(i, c);
  const bonus = proficiencyBonus(i.level);
  const known = c.kind === "expertise" ? knownProficiencies(i) : null;
  // "No language" has its own button.
  const values = [...c.options, ...picks.filter((p) => !c.options.includes(p) && !(c.mayHaveNone && p === NO_LANGUAGE))];
  const out: PickOption[] = [];
  /** What each skill option would give, as a number, for ordering. */
  const worth = new Map<string, number>();
  for (const value of values) {
    const offered = c.options.includes(value);
    const takenBy = taken.get(norm(value));
    if (c.kind === "language") {
      out.push({ value, label: value, exotic: LANGUAGES.find((l) => l.name === value)?.kind === "exotic", ...(takenBy ? { takenBy } : {}) });
      continue;
    }
    if (value === THIEVES) {
      if (!picks.includes(value) && !(offered && known?.tools.has(norm(value)))) continue;
      out.push({ value, label: "Thieves' tools", ...(takenBy ? { takenBy } : {}) });
      continue;
    }
    const skill = value as SkillKey;
    const ability = SKILL_ABILITY[skill];
    if (!ability) {
      // Not a skill at all: only possible for a stored bad pick.
      out.push({ value, label: value });
      continue;
    }
    if (c.kind === "expertise" && !picks.includes(value) && !known?.skills.has(norm(value))) continue;
    const mod = i.mods?.[ability];
    if (mod !== undefined) worth.set(value, mod + bonus + (c.kind === "expertise" || c.expertise ? bonus : 0));
    let total: string | undefined;
    if (mod !== undefined) {
      if (c.kind === "expertise") total = `${formatModifier(mod + bonus)} → ${formatModifier(mod + 2 * bonus)}`;
      else total = formatModifier(mod + bonus + (c.expertise ? bonus : 0));
    }
    out.push({ value, label: skillName(skill), sub: abilityName(ability), ...(total ? { total } : {}), ...(takenBy ? { takenBy } : {}) });
  }
  if (c.kind === "language") return out;
  // Best total first, then by name; what the character already has goes after everything pickable. Stored picks that are not
  // options (flagged) stay at the end, as listed.
  const rank = (o: PickOption) => [o.takenBy !== undefined ? 1 : 0, worth.has(o.value) ? 0 : 1, -(worth.get(o.value) ?? 0)] as const;
  const sorted = out.filter((o) => c.options.includes(o.value)).sort((a, b) => {
    const ra = rank(a);
    const rb = rank(b);
    return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2] || a.label.localeCompare(b.label);
  });
  return [...sorted, ...out.filter((o) => !c.options.includes(o.value))];
}

/** A sentence for a flagged pick, naming who now gives it when that is why. */
export function problemText(i: PickInput, c: BuilderChoice, p: PickProblem): string {
  const option = pickOptions(i, c).find((o) => o.value === p.value);
  const label = option?.label ?? p.value;
  const noun = c.kind === "language" ? "language" : "skill";
  switch (p.reason) {
    case "alreadyHave": {
      const several = c.kind === "skill" && new Set(fixedSkillOwners(i).get(p.value as SkillKey)).size > 1;
      return option?.takenBy ? `${option.takenBy} already ${several ? "give" : "gives"} you ${label}, so choose another ${noun}.` : `You already have ${label}, so choose another ${noun}.`;
    }
    case "notAnOption":
      return `${label} is not one of the options — pick another ${noun}.`;
    case "pickedTwice":
      return `${label} is picked twice — remove one.`;
    case "notProficient":
      return `${label} needs proficiency first — pick a skill you have, or remove this.`;
  }
}

/** How many of the step's picks are made. */
export function skillsProgress(choices: readonly BuilderChoice[], checked: Readonly<Record<string, CheckedChoice>>): { picked: number; total: number; complete: boolean } {
  const list = skillStepChoices(choices);
  return {
    // A complete choice counts in full: "no language" answers all of it with one value.
    picked: list.reduce((n, c) => n + (checked[c.id]?.complete ? c.count : Math.min(checked[c.id]?.valid.length ?? 0, c.count)), 0),
    total: list.reduce((n, c) => n + c.count, 0),
    complete: list.every((c) => checked[c.id]?.complete === true),
  };
}

/**
 * The picks a press on `value` would leave, or null when the press does nothing: taken, or the choice is full (a single pick swaps).
 * A wasted pick takes no room: while valid picks are short, the first flagged one is replaced. A valid pick never is.
 */
export function afterPress(c: BuilderChoice, checked: Pick<CheckedChoice, "picks" | "problems" | "valid"> | undefined, value: string, taken: boolean): string[] | null {
  const picks = checked?.picks ?? [];
  if (picks.includes(value)) return picks.filter((x) => x !== value);
  if (taken) return null;
  // "No language" and a language replace each other.
  if (c.mayHaveNone && (value === NO_LANGUAGE || picks.includes(NO_LANGUAGE))) return [value];
  if (picks.length < c.count) return [...picks, value];
  const bad = checked!.problems[0];
  if (bad && checked!.valid.length < c.count) {
    // Of a pick made twice, it is the second that is wasted.
    const at = bad.reason === "pickedTwice" ? picks.lastIndexOf(bad.value) : picks.indexOf(bad.value);
    return picks.map((x, n) => (n === at ? value : x));
  }
  return c.count === 1 ? [value] : null;
}

/** The step's choices that are made on the sheet's skill rows: skills and expertise, not languages. */
export const sheetChoices = (choices: readonly BuilderChoice[]) => skillStepChoices(choices).filter((c) => c.kind !== "language");

type Checked = Readonly<Record<string, CheckedChoice>>;

/** The choice the rows are for: the one asked for while it exists, otherwise the first unfinished one. None when `wanted` is "" (switched off). */
export function activeChoice(choices: readonly BuilderChoice[], checked: Checked, wanted: string | null): BuilderChoice | null {
  const list = sheetChoices(choices);
  if (wanted === "") return null;
  return list.find((c) => c.id === wanted) ?? list.find((c) => checked[c.id]?.complete !== true) ?? null;
}

/** The choice asked for once `next` is picked in `c`: `c` still, or when this pick completes it the next unfinished one (null: none is). */
export function activeAfterPick(choices: readonly BuilderChoice[], checked: Checked, c: BuilderChoice, next: readonly string[]): string | null {
  const before = checked[c.id];
  // A press that adds a pick (perhaps in place of a wasted one) and leaves every one valid. Changing a finished choice stays in it.
  const added = next.some((v) => !before?.picks.includes(v));
  const kept = before?.valid.filter((v) => next.includes(v)).length ?? 0;
  const completes = before?.complete !== true && added && next.length === c.count && kept + 1 >= c.count;
  if (!completes) return c.id;
  const list = sheetChoices(choices);
  const at = list.findIndex((x) => x.id === c.id);
  return [...list.slice(at + 1), ...list.slice(0, at)].find((x) => checked[x.id]?.complete !== true)?.id ?? null;
}

/** The most skills (and tool) Expertise could ever offer this character: what is given, plus every skill still to be picked. */
export function expertiseRoom(i: PickInput, c: BuilderChoice): number {
  const picked = i.choices.filter((o) => o.kind === "skill").reduce((n, o) => n + o.count, 0);
  return fixedSkillOwners(i).size + picked + (c.options.includes(THIEVES) ? 1 : 0);
}

/** The skills with the highest totals that `c` offers and the character does not already have, in `pickOptions` order. None without ability scores. */
export function bestPicks(i: PickInput, c: BuilderChoice, most = 5): PickOption[] {
  return pickOptions(i, c)
    .filter((o) => c.options.includes(o.value) && o.total !== undefined && o.takenBy === undefined)
    .slice(0, most);
}

/** Whether a stored pick is one the character already has from something else. */
export const isWasted = (checked: CheckedChoice | undefined, value: string) =>
  checked !== undefined && !checked.valid.includes(value) && checked.problems.some((p) => p.value === value && p.reason === "alreadyHave");

/** How a skill's row on the sheet stands for one choice. `next` is what a press would leave (null: pressing does not pick). */
export interface RowPick {
  skill: SkillKey;
  /** "wasted": picked here, but something else already gives it. A press removes it. */
  state: "picked" | "open" | "full" | "taken" | "wasted";
  next: string[] | null;
  takenBy?: string;
}

/** The rows `c` has something to say about: the skills it offers, and its own stored picks. */
export function rowPicks(i: PickInput, c: BuilderChoice): RowPick[] {
  const checked = i.checked[c.id];
  const picks = checked?.picks ?? [];
  return pickOptions(i, c)
    .filter((o) => Object.hasOwn(SKILL_ABILITY, o.value))
    .map((o) => {
      const next = afterPress(c, checked, o.value, o.takenBy !== undefined);
      const state = picks.includes(o.value) ? (isWasted(checked, o.value) ? "wasted" : "picked") : o.takenBy !== undefined ? "taken" : next ? "open" : "full";
      return { skill: o.value as SkillKey, state, next, ...(o.takenBy !== undefined ? { takenBy: o.takenBy } : {}) };
    });
}
