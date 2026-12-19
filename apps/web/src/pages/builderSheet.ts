import {
  ABILITY_ORDER,
  abilityName,
  backgroundSheetLines,
  choiceBonuses,
  parseChoicePicks,
  pendingSkillChoices,
  proficiencyBonus,
  savingThrows,
  SKILL_ABILITY,
  skillName,
  skillTotals,
  speciesAbilityIncreases,
  type ChoicePicks,
  type GrantFrom,
  type SpeciesIncreases,
} from "@table-forge/core";
import type { AbilityKey, BuilderOptionsResponse, SkillKey } from "@table-forge/shared";
import { baseScores, parseAbilityState, type AbilityMethod, type AbilityState } from "./abilityScoreState.js";
import {
  abilityTotals,
  allowedBackgrounds,
  baseClasses,
  baseSpecies,
  classFighting,
  classRanking,
  formatModifier,
  increasesFor,
  subclassAtLevel1,
  subclassesOf,
  subspeciesOf,
  type BackgroundOption,
  type ClassOption,
  type SpeciesOption,
} from "./builderLogic.js";
import type { StepId } from "./builderSteps.js";

/** What the draft currently picks, checked against the data. The same shape is made for the saved draft and for a preview. */
export interface Selection {
  cls: ClassOption | null;
  subclass: ClassOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  /** True when "just the race" was chosen on purpose (the race has subraces). */
  subraceNone: boolean;
  background: BackgroundOption | null;
  abilities: AbilityState;
  picks: ChoicePicks;
  increases: SpeciesIncreases | null;
}

/** Reads a draft (as `get(key)`) into a Selection. Picks that do not match the data are ignored. */
export function deriveSelection(options: BuilderOptionsResponse, get: (key: string) => string | null): Selection {
  const race = baseSpecies(options).find((s) => s.summary.id === get("race")) ?? null;
  const subraceNone = race !== null && get("subrace") === "none" && subspeciesOf(options, race.summary.id).length > 0;
  const subrace = race ? (subspeciesOf(options, race.summary.id).find((s) => s.summary.id === get("subrace")) ?? null) : null;
  const cls = baseClasses(options).find((c) => c.summary.id === get("class")) ?? null;
  // A subclass only counts for a class that has one at level 1; a stored value for any other class is ignored here, so it cannot leak anywhere.
  const subclass = cls && subclassAtLevel1(cls) ? (subclassesOf(options, cls.summary.id).find((c) => c.summary.id === get("subclass")) ?? null) : null;
  const background = allowedBackgrounds(options).find((b) => b.summary.id === get("background")) ?? null;
  return {
    cls,
    subclass,
    race,
    subrace,
    subraceNone,
    background,
    abilities: parseAbilityState(get),
    picks: parseChoicePicks(get("abc")),
    increases: increasesFor(race, subrace),
  };
}

/** The draft with a patch applied, the way committing the patch would leave it (undefined or empty removes a key). */
export function withPatch(get: (key: string) => string | null, patch: Record<string, string | undefined>): (key: string) => string | null {
  return (key) => {
    if (Object.prototype.hasOwnProperty.call(patch, key)) {
      const v = patch[key];
      return v === undefined || v === "" ? null : v;
    }
    return get(key);
  };
}

/** One coloured part of where a value came from. The colour is the step's. */
export interface SourceTag {
  text: string;
  step: StepId;
}

/** One value on the sheet. `key` is stable; `text` is what is compared between two sheets. "—" means nothing yet. */
export interface SheetEntry {
  key: string;
  label: string;
  /** Numbers read "Strength 8 → 10"; the rest read "Saving throws: — → Strength". */
  kind: "number" | "text";
  text: string;
  /** The separate items behind `text`, for lists. */
  items?: string[];
  tags: SourceTag[];
  /** A plain-English line, built from the same recorded data. */
  explain: string;
  /** Ability entries only. */
  modifier?: number | null;
  /** Saving throw and skill entries: true when proficient. */
  proficient?: boolean;
  /** Saving throw and skill entries: the name on its own ("Stealth"); `sub` is the muted part ("Dexterity"). */
  short?: string;
  sub?: string;
  /** For list entries with a note per item: the tags of each item, in the same order as `items`. */
  itemTags?: SourceTag[][];
}
export type SheetModel = Record<string, SheetEntry>;

export const NONE = "—";
const METHOD_NAME: Record<AbilityMethod, string> = {
  pointBuy: "point buy",
  standardArray: "the standard array",
  roll: "your rolled dice",
  manual: "a score you typed",
};
const SIGN = (n: number) => (n < 0 ? "−" : "+");

/** "a", "a and b", "a, b and c". */
export function joinAnd(list: readonly string[]): string {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export const abilityKey = (a: string) => `ability.${a}`;

/** The six ability entries: the base from the chosen method, the race's fixed increases and the player's free choices, each as a tag. */
export function abilityEntries(i: {
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  increases: SpeciesIncreases | null;
  abilities: AbilityState;
  picks: ChoicePicks;
}): SheetEntry[] {
  const totals = abilityTotals(baseScores(i.abilities), i.increases, i.picks);
  const own = [i.race, i.subrace].flatMap((r) => (r && r.facts ? [{ name: r.summary.name, inc: speciesAbilityIncreases(r.facts) }] : []));
  const fixed = own.flatMap((o) => o.inc.fixed.map((f) => ({ owner: o.name, ability: f.ability, amount: f.amount })));
  const choiceOwners = own.flatMap((o) => o.inc.choices.map(() => o.name));
  const chosen = i.increases ? choiceBonuses(i.increases.choices, i.picks) : [];
  const method = METHOD_NAME[i.abilities.method];
  return totals.map((t) => {
    const name = abilityName(t.ability);
    const tags: SourceTag[] = [];
    const parts: string[] = [];
    if (t.base !== null) {
      tags.push({ text: `Base ${t.base}`, step: "abilities" });
      parts.push(`base ${t.base} from ${method}`);
    }
    for (const f of fixed.filter((x) => x.ability === t.ability)) {
      const text = `${SIGN(f.amount)}${Math.abs(f.amount)} ${f.owner}`;
      tags.push({ text, step: "race" });
      parts.push(text);
    }
    for (const c of chosen.filter((x) => x.ability === t.ability)) {
      const text = `${SIGN(c.amount)}${Math.abs(c.amount)} ${choiceOwners[c.choiceIndex] ?? ""} (your choice)`;
      tags.push({ text, step: "race" });
      parts.push(text);
    }
    const explain =
      t.total === null || t.modifier === null
        ? `${name} has no score yet. Choose how to set your base scores in the Ability scores step.`
        : `${name} ${t.total}, modifier ${formatModifier(t.modifier)}: ${parts.join(", ")}. The modifier is the score minus 10, halved, rounded down.`;
    return { key: abilityKey(t.ability), label: name, kind: "number", text: t.total === null ? NONE : String(t.total), tags, explain, modifier: t.modifier };
  });
}

/** The six final modifiers as the sheet shows them, or null when any ability has no score yet. */
export function finalModifiers(model: SheetModel): Record<AbilityKey, number> | null {
  const out = {} as Record<AbilityKey, number>;
  for (const a of ABILITY_ORDER) {
    const m = model[abilityKey(a)]?.modifier;
    if (m === null || m === undefined) return null;
    out[a] = m;
  }
  return out;
}

const entry = (key: string, label: string, text: string | null, tags: SourceTag[], explain: string, items?: string[]): SheetEntry => ({
  key,
  label,
  kind: "text",
  text: text === null || text === "" ? NONE : text,
  tags,
  explain,
  items,
});

/** The text of the "Fights with" box. */
export function fightsText(f: NonNullable<ReturnType<typeof classFighting>>): string {
  return `${f.mainAttack.style}${f.spellcasting.role === "none" ? "" : f.mainAttack.style === "spells" ? "" : " and some spells"}`;
}

/** Everything the sheet shows that can change with a choice, each with its tags and its explanation. Built only from recorded facts and the rules maths. */
export function buildSheetModel(s: Selection): SheetModel {
  const m: SheetModel = {};
  const add = (e: SheetEntry) => void (m[e.key] = e);
  for (const e of abilityEntries(s)) add(e);

  const c = s.cls;
  const clsName = c?.summary.name ?? null;
  const clsTags: SourceTag[] = clsName ? [{ text: clsName, step: "class" }] : [];
  const bothTags: SourceTag[] = s.subclass ? [...clsTags, { text: s.subclass.summary.name, step: "class" }] : clsTags;
  const noClass = (what: string) => `${what} comes with the class. Pick a class to see it.`;

  const hit = c?.summary.hitDice ? c.summary.hitDice.toLowerCase() : null;
  add(entry("hitDie", "Hit die", hit, hit ? clsTags : [], !c ? noClass("The hit die") : hit ? `Hit die ${hit}, from ${clsName}. You roll it for hit points when you gain a level.` : `The hit die is not recorded for ${clsName}.`));

  const fighting = c ? classFighting(c, s.subclass) : null;
  const fights = fighting ? fightsText(fighting) : null;
  add(
    entry(
      "fights",
      "Fights with",
      fights,
      fights ? bothTags : [],
      !c ? noClass("How it fights") : fights ? `Fights with: ${fights}, from ${joinAnd(bothTags.map((t) => t.text))} (recorded facts, levels 1 to 3).` : `How ${clsName} fights is not recorded yet.`,
    ),
  );

  const ranking = c ? classRanking(c, s.subclass) : null;
  const best = ranking ? ranking.filter((e) => e.weight > 0).slice(0, 3).map((e) => abilityName(e.ability)) : [];
  add(
    entry(
      "best",
      "Best abilities",
      best.length > 0 ? best.join(", ") : null,
      best.length > 0 ? bothTags : [],
      !c ? noClass("The list of best abilities") : best.length > 0 ? `Best abilities: ${joinAnd(best)}, worked out from what ${joinAnd(bothTags.map((t) => t.text))} does.` : `No ability stands out for ${clsName} from the recorded facts.`,
    ),
  );

  const subName = s.subclass?.summary.name ?? null;
  add(entry("subclass", "Subclass", subName, subName ? [{ text: subName, step: "class" }] : [], subName ? `Subclass: ${subName}, a specialisation inside ${clsName}.` : c ? `No subclass picked yet. ${clsName} chooses one at level 1.` : `Pick a class first.`));

  const bg = s.background;
  const bgName = bg?.summary.name ?? null;
  const lines = bg && bg.facts !== null ? backgroundSheetLines(bg.facts) : null;
  const groups = [
    ["bg.skills", "Skills", lines?.skills ?? []],
    ["bg.tools", "Tools", lines?.tools ?? []],
    ["bg.languages", "Languages", lines?.languages ?? []],
  ] as const;
  for (const [key, label, list] of groups) {
    const items = list.map((l) => l.text);
    add(
      entry(
        key,
        label,
        items.length > 0 ? items.join(", ") : null,
        bgName && items.length > 0 ? [{ text: bgName, step: "background" }] : [],
        !bgName ? `${label} come from your background. Pick one to see them.` : items.length > 0 ? `${label}: ${joinAnd(items)}, from your ${bgName} background.` : `No ${label.toLowerCase()} are recorded for ${bgName}.`,
        items,
      ),
    );
  }
  for (const e of proficiencyEntries(s, finalModifiers(m))) add(e);
  return m;
}

/** The character's level. The builder has no level picker yet, so every sheet is level 1. */
export const BUILDER_LEVEL = 1;

/** Every skill with its ability, A-Z, so the rows exist before any ability has a score. */
const ALL_SKILLS = Object.entries(SKILL_ABILITY)
  .map(([skill, ability]) => ({ skill: skill as SkillKey, ability }))
  .sort((a, b) => a.skill.localeCompare(b.skill));

const STEP_OF: Record<GrantFrom, StepId> = { class: "class", species: "race", background: "background" };
const signed = (n: number) => formatModifier(n);

/** The proficiency bonus, six saving throws, 18 skill totals and the choices still to make. `mods` is null while any ability has no score. */
function proficiencyEntries(s: Selection, mods: Record<AbilityKey, number> | null): SheetEntry[] {
  const level = BUILDER_LEVEL;
  const bonus = proficiencyBonus(level);
  const out: SheetEntry[] = [];
  const clsName = s.cls?.summary.name ?? null;
  out.push({ key: "profBonus", label: "Proficiency bonus", kind: "number", text: signed(bonus), tags: [], explain: `Level ${level} character: ${signed(bonus)}. It grows as the character gains levels.` });

  const saves = mods ? savingThrows(mods, s.cls?.facts, level) : null;
  for (const a of ABILITY_ORDER) {
    const name = abilityName(a);
    const r = saves?.find((x) => x.ability === a);
    const label = `${name} saving throw`;
    let explain: string;
    if (!r) explain = `${name} has no score yet, so its saving throw cannot be worked out. Choose how to set your base scores in the Ability scores step.`;
    else if (r.proficient) explain = `${name} ${signed(r.modifier)}, proficient (${clsName}) ${signed(bonus)} = ${signed(r.total)}.`;
    else {
      const why = !s.cls ? " Pick a class to see which saving throws you are proficient in." : s.cls.facts === null ? ` The saving throws of ${clsName} are not recorded yet.` : "";
      explain = `${name} modifier ${signed(r.modifier)}, not proficient = ${signed(r.total)}.${why}`;
    }
    out.push({ key: `save.${a}`, label, short: name, kind: "number", text: r ? signed(r.total) : NONE, proficient: r?.proficient ?? false, tags: r?.proficient && clsName ? [{ text: clsName, step: "class" }] : [], explain });
  }

  const sources = {
    background: s.background ? { name: s.background.summary.name, facts: s.background.facts } : null,
    species: [s.race, s.subrace].flatMap((r) => (r ? [{ name: r.summary.name, facts: r.facts }] : [])),
    classes: [s.cls, s.subclass].flatMap((c) => (c ? [{ name: c.summary.name, facts: c.facts }] : [])),
  };
  const skills = mods ? skillTotals(mods, sources, level) : null;
  for (const k of ALL_SKILLS) {
    const r = skills?.find((x) => x.skill === k.skill);
    const name = skillName(k.skill);
    const ab = abilityName(k.ability);
    const owners = [...new Set((r?.sources ?? []).map((g) => g.owner))];
    const tags: SourceTag[] = [];
    for (const g of r?.sources ?? []) if (!tags.some((t) => t.text === g.owner && t.step === STEP_OF[g.from])) tags.push({ text: g.owner, step: STEP_OF[g.from] });
    let explain: string;
    if (!r) explain = `${name} uses ${ab}, which has no score yet. Choose how to set your base scores in the Ability scores step.`;
    else if (r.proficient) explain = `${name} uses ${ab}: ${signed(r.modifier)}, proficient (${joinAnd(owners)}) ${signed(bonus)} = ${signed(r.total)}.`;
    else explain = `${name} uses ${ab}: modifier ${signed(r.modifier)}, not proficient = ${signed(r.total)}.`;
    out.push({ key: `skill.${k.skill}`, label: `${name} (${ab})`, short: name, sub: ab, kind: "number", text: r ? signed(r.total) : NONE, proficient: r?.proficient ?? false, tags, explain });
  }

  const pending = pendingSkillChoices(sources, level);
  const items = pending.map((p) => {
    const n = p.count;
    return p.kind === "skill"
      ? `${p.owner}: choose ${n} more skill${n === 1 ? "" : "s"}`
      : `${p.owner}: choose ${n} skill${n === 1 ? "" : "s"} for expertise${p.includeThievesTools ? " (or thieves' tools)" : ""}`;
  });
  out.push({
    key: "skillChoices",
    label: "Skills to choose",
    kind: "text",
    text: items.length > 0 ? items.join("; ") : NONE,
    items,
    itemTags: pending.map((p) => [{ text: p.owner, step: STEP_OF[p.from] }]),
    tags: [],
    explain: items.length > 0 ? `Still to choose: ${joinAnd(items)}. These are picked in the Skills and languages step, which is coming next.` : "No skill choices are waiting.",
  });
  return out;
}

/** One entry that differs between two sheets. */
export interface Change {
  key: string;
  label: string;
  kind: "number" | "text";
  from: string;
  to: string;
  /** Tags the new sheet has that the old one does not. */
  newTags: SourceTag[];
}

const tagKey = (t: SourceTag) => `${t.step}:${t.text}`;

/** The entries whose value differs, or that gained a source tag. Generic: it only compares each entry's text and tags. */
export function diffSheets(before: SheetModel, after: SheetModel): Change[] {
  const out: Change[] = [];
  for (const e of Object.values(after)) {
    const was = before[e.key];
    const fromText = was?.text ?? NONE;
    const had = new Set((was?.tags ?? []).map(tagKey));
    const newTags = e.tags.filter((t) => !had.has(tagKey(t)));
    if (fromText !== e.text || newTags.length > 0) out.push({ key: e.key, label: e.label, kind: e.kind, from: fromText, to: e.text, newTags });
  }
  return out;
}

/** One line for the phone tray: "Constitution 8 → 10", "Saving throws: — → Strength, Constitution". */
export function describeChange(c: Change): string {
  if (c.from === c.to) return `${c.label}: now also from ${joinAnd(c.newTags.map((t) => t.text))}`;
  return c.kind === "number" ? `${c.label} ${c.from} → ${c.to}` : `${c.label}: ${c.from} → ${c.to}`;
}
