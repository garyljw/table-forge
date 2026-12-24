/** The builder's spells: what the character has and has to choose, its words, its sheet entries and what is left. Pure. */
import {
  abilityName,
  checkSpellPicks,
  fillSpellChoices,
  hasMagic,
  offeredSpells,
  spellTakenBy,
  suggestedFor,
  type ChoicePicksMap,
  type CheckedSpellChoice,
  type SpellChoice,
  type Spellcasting,
  type SpellNumbers,
  type SpellSum,
} from "@table-forge/core";
import type { AbilityKey, BuilderSpellsResponse, SpellGroup } from "@table-forge/shared";
import { castingTimeLabel, costLabel } from "../format.js";
import { ATTACK_KEY_PREFIX } from "./builderAttacks.js";
import { formatModifier, subclassWord } from "./builderLogic.js";
import { NONE, STEP_OF_ROLE, type Selection, type SheetEntry, type SheetModel, type SumPart } from "./builderSheet.js";
import type { Todo } from "./builderSteps.js";

export type BuilderSpell = BuilderSpellsResponse["spells"][number];

export interface SpellsState {
  /** Null until they arrive. */
  spells: readonly BuilderSpell[] | null;
  failed: boolean;
}

export const NO_SPELLS: SpellsState = { spells: null, failed: false };

export const SPELL_KEY_PREFIX = "spell.";

type Group = SpellGroup | "other";
const GROUP_NAMES: Record<Group, string> = { hurt: "Hurt enemies", protect: "Heal and protect", hinder: "Trick and hinder", find: "Find things out", handy: "Handy magic", other: "Other spells" };
/** The columns the groups stand in. Fixed, so that nothing changes column as picks are made. */
const COLUMNS: readonly (readonly Group[])[] = [
  ["hurt", "find"],
  ["protect", "handy"],
  ["hinder", "other"],
];

const lineOf = (s: BuilderSpell | null) => s?.facts?.find((f) => f.kind === "spellLine") ?? null;
/** The conditions recorded for a spell. */
export const spellConditions = (s: BuilderSpell | null) => s?.facts?.filter((f) => f.kind === "spellCondition") ?? [];

export interface SpellColumnGroup<T> {
  group: Group;
  title: string;
  items: T[];
}

/** `items` by what their spells are for, in the columns they are shown in. Empty groups and columns are left out. */
export function byGroup<T extends { spell: BuilderSpell | null }>(items: readonly T[]): SpellColumnGroup<T>[][] {
  return COLUMNS.map((column) =>
    column
      .map((group) => ({ group, title: GROUP_NAMES[group], items: items.filter((i) => (lineOf(i.spell)?.group ?? "other") === group) }))
      .filter((g) => g.items.length > 0),
  ).filter((c) => c.length > 0);
}

export const spellSummary = (s: BuilderSpell | null): string | null => lineOf(s)?.summary ?? null;

/** How long it takes to cast, said only when it is not an action. */
const timeWords = (s: BuilderSpell): string[] =>
  s.castingTime === "action" ? [] : [s.castingTime === "bonus-action" ? "Bonus action" : s.castingTime === "reaction" ? "Reaction" : `Takes ${castingTimeLabel(s.castingTime)}`];

/** The short marks beside a spell, from its record. */
export function spellTags(s: BuilderSpell | null): string[] {
  if (!s) return [];
  const out: string[] = [];
  if (s.concentration) out.push("Concentration");
  out.push(...timeWords(s));
  if (s.ritual) out.push("Ritual");
  if (s.materialCostGp !== null) out.push(`${s.materialConsumed ? "Uses up" : "Needs"} a ${costLabel(s.materialCostGp)} item`);
  return out;
}

/** A spell the character has: given free, or a pick that counts. */
export interface OwnSpell {
  id: string;
  spell: BuilderSpell | null;
  free: boolean;
  ownerName: string;
  ownerRole: SpellChoice["ownerRole"];
  /** The ability it is cast with, where the record or class says. */
  ability: AbilityKey | null;
}

export type SpellListKind = "cantrips" | "spellbook" | "ready" | "known" | "spells";
export interface OwnList {
  kind: SpellListKind;
  spells: OwnSpell[];
}

export interface SpellModel {
  casting: Spellcasting;
  choices: readonly SpellChoice[];
  checked: Readonly<Record<string, CheckedSpellChoice>>;
  state: SpellsState;
  /** True when there is a Spells section at all. */
  magic: boolean;
  byId: ReadonlyMap<string, BuilderSpell>;
  lists: OwnList[];
  /** The classes whose good picks are offered. */
  classes: Selection["spellClasses"];
  /** What the character's class calls its subclass. */
  subclassWord: string;
}

const byName = (a: OwnSpell, b: OwnSpell) => (a.spell?.name ?? a.id).localeCompare(b.spell?.name ?? b.id);

export function spellModel(s: Pick<Selection, "casting" | "spellChoices" | "spellPicks" | "spellClasses" | "cls">, state: SpellsState): SpellModel {
  const { casting, spellChoices: choices } = s;
  const byId = new Map((state.spells ?? []).map((x) => [x.id, x]));
  const checked = checkSpellPicks(choices, s.spellPicks, casting, state.spells);
  const picked = (kinds: (c: SpellChoice) => boolean): OwnSpell[] =>
    choices.filter(kinds).flatMap((c) =>
      (checked[c.id]?.valid ?? []).map((id) => ({
        id,
        spell: byId.get(id) ?? null,
        free: false,
        ownerName: c.ownerName,
        ownerRole: c.ownerRole,
        ability: casting.choices.find((x) => x.id === c.id)?.ability ?? casting.ability,
      })),
    );
  const has = (kind: SpellChoice["kind"]) => choices.some((c) => c.kind === kind);
  const free = casting.free.map((f) => ({ id: f.spellId, spell: byId.get(f.spellId) ?? null, free: true, ownerName: f.ownerName, ownerRole: f.ownerRole, ability: f.ability }));
  const isCantrip = (f: (typeof free)[number], i: number) => (f.spell ? f.spell.level === 0 : casting.free[i]!.prepared === "cantrip");
  const freeCantrips = free.filter(isCantrip);
  const freeSpells = free.filter((f, i) => !isCantrip(f, i));
  /** Where free spells of 1st level and higher are listed. */
  const home: SpellListKind = has("ready") ? "ready" : has("known") ? "known" : "spells";
  const unique = (list: OwnSpell[]) => [...new Map(list.map((x) => [x.id, x])).values()].sort(byName);
  const of = (kind: SpellListKind): OwnSpell[] => {
    const extra = home === kind ? freeSpells : [];
    switch (kind) {
      case "cantrips":
        return unique([...freeCantrips, ...picked((c) => c.spellLevel === 0)]);
      case "spellbook":
        return unique(picked((c) => c.kind === "spellbook"));
      case "spells":
        return unique([...extra, ...picked((c) => c.kind === "extra" && c.spellLevel > 0)]);
      default:
        return unique([...extra, ...picked((c) => c.kind === kind || (home === kind && c.kind === "extra" && c.spellLevel > 0))]);
    }
  };
  const lists = (["cantrips", "spellbook", "ready", "known", "spells"] as const)
    .filter((k) => k !== "spells" || home === "spells")
    .map((kind) => ({ kind, spells: of(kind) }))
    .filter((l) => l.spells.length > 0);
  return { casting, choices, checked, state, magic: hasMagic(casting), byId, lists, classes: s.spellClasses, subclassWord: subclassWord(s.cls) };
}

export interface ReadingGroup {
  kind: "cantrips" | "levelled";
  label: string;
  spells: OwnSpell[];
  /** "1 of 4", only while something is left to choose. */
  count: string | null;
  /** The choices that feed this group and still need something. */
  todo: SpellChoice[];
}

/** The spellbook as one line: what is in it, not what each spell is. */
export interface ReadingBook {
  choiceId: string;
  picked: number;
  total: number;
  prepared: number;
  /** The spells in the book that are not prepared, so are listed nowhere else. */
  unprepared: string[];
  todo: SpellChoice[];
}

/** The character's spells as the sheet is read: what can be cast (cantrips, then spells of a level), and the spellbook as a line. */
export function reading(m: SpellModel): { groups: ReadingGroup[]; book: ReadingBook | null } {
  const has = (kind: SpellChoice["kind"]) => m.choices.some((c) => c.kind === kind);
  const main: SpellListKind = has("ready") ? "ready" : has("known") ? "known" : "spells";
  const spellsIn = (kind: SpellListKind) => m.lists.find((l) => l.kind === kind)?.spells ?? [];
  const open = (choices: SpellChoice[]) => choices.filter((c) => !choiceDone(m, c));
  const levelledLabel = !m.casting.slots ? "Spells" : main === "ready" ? "Uses a spell slot (prepared)" : main === "known" ? "Uses a spell slot (spells you know)" : "Uses a spell slot";
  const feeds: [ReadingGroup["kind"], string, OwnSpell[], (c: SpellChoice) => boolean][] = [
    ["cantrips", "Any time (cantrips)", spellsIn("cantrips"), (c) => c.kind === "cantrips" || (c.kind === "extra" && c.spellLevel === 0)],
    ["levelled", levelledLabel, spellsIn(main), (c) => c.kind === "ready" || c.kind === "known" || (c.kind === "extra" && c.spellLevel > 0)],
  ];
  const groups = feeds.flatMap(([kind, label, spells, feedsIt]): ReadingGroup[] => {
    const choices = m.choices.filter(feedsIt);
    if (choices.length === 0 && spells.length === 0) return [];
    const todo = open(choices);
    const picked = choices.reduce((n, c) => n + Math.min(m.checked[c.id]?.valid.length ?? 0, c.count ?? Infinity), 0);
    const total = choices.some((c) => c.count === null) ? "?" : choices.reduce((n, c) => n + c.count!, 0);
    return [{ kind, label, spells, count: todo.length > 0 ? `${picked} of ${total}` : null, todo }];
  });
  const choice = m.choices.find((c) => c.kind === "spellbook");
  if (!choice) return { groups, book: null };
  const written = m.checked[choice.id]?.valid ?? [];
  const prepared = new Set(spellsIn(main).map((s) => s.id));
  const unprepared = written.filter((id) => !prepared.has(id));
  return { groups, book: { choiceId: choice.id, picked: written.length, total: choice.count ?? 0, prepared: written.length - unprepared.length, unprepared, todo: open([choice]) } };
}

/** The name of a choice, as on its tab. */
export function choiceName(c: SpellChoice): string {
  switch (c.kind) {
    case "cantrips":
      return "Cantrips";
    case "spellbook":
      return "Spellbook";
    case "known":
      return "Spells you know";
    case "ready":
      return "Prepared spells";
    case "extra":
      return `${c.ownerName} ${c.spellLevel === 0 ? "cantrip" : "spell"}`;
  }
}

/** A subclass goes by its class's word for it. */
const roleWord = (c: SpellChoice, word: string) => (c.ownerRole === "subclass" ? word : c.ownerRole);

/** A few words on a choice, for the coach's buttons beside the sheet (the chooser there says it in full). */
export function choiceShort(c: SpellChoice, word: string): string {
  switch (c.kind) {
    case "cantrips":
      return "Cast as often as you like";
    case "spellbook":
      return "Every spell you own";
    case "known":
      return "What you have learned";
    case "ready":
      return "What you can cast today";
    case "extra":
      return `From your ${roleWord(c, word)}`;
  }
}

/** What is being chosen, for someone new to the game: shown with the choice's spells. */
export function choiceMeaning(c: SpellChoice, casting: Spellcasting, word: string): string {
  switch (c.kind) {
    case "cantrips":
      return "Small spells you can cast as often as you like, for free.";
    case "spellbook":
      return "Every spell you own, written in your book. You can only cast the ones you prepare, which you choose next.";
    case "known":
      return "The spells you have learned. You can cast any of them, as long as you have a spell slot left.";
    case "ready":
      return preparedMeaning(c, casting);
    case "extra":
      return `A ${c.spellLevel === 0 ? "cantrip" : "spell"} that comes with your ${roleWord(c, word)}, ${c.ownerName}.`;
  }
}

function preparedMeaning(c: SpellChoice, casting: Spellcasting): string {
  const book = casting.spellbook !== null;
  const all = book ? "Your spellbook holds all your spells" : `Every spell on the ${c.ownerName} list is open to you`;
  const ask = c.count === null ? "Your ability scores decide how many." : `Choose ${c.count} to prepare.`;
  const cast = c.count === 1 ? "You can cast it while you have a spell slot, and change it" : "You can cast any of them while you have a spell slot, and change them";
  const ritual = book ? " Spells marked Ritual can also be cast straight from the book, without preparing them or using a slot, if you take 10 extra minutes." : "";
  const owners = [...new Set(casting.free.filter((f) => f.prepared === "always").map((f) => f.ownerName))];
  const free = owners.length === 0 ? "" : owners.length === 1 ? ` ${owners[0]}'s spells are always prepared and don't count.` : ` Spells from ${owners.join(" and ")} are always prepared and don't count.`;
  return `${all}, but each day you can only cast the ones you prepare. ${ask} ${cast} after a long rest (a night's sleep).${ritual}${free}`;
}

export const countOf = (m: SpellModel, c: SpellChoice) => `${m.checked[c.id]?.valid.length ?? 0} of ${c.count ?? "?"}`;

export const choiceDone = (m: SpellModel, c: SpellChoice) => m.checked[c.id]?.complete === true;

const nameOf = (m: SpellModel, id: string) => m.byId.get(id)?.name ?? "A spell that is not offered";

/** One spell as a choice shows it. */
export interface SpellOption {
  id: string;
  spell: BuilderSpell | null;
  name: string;
  /** Given free: shown as already chosen, and uses up no pick. */
  free: boolean;
  /** This choice's own stored pick. */
  picked: boolean;
  /** Why it cannot be picked here, or why a pick of it does not count. */
  note: string | null;
  /** A stored pick that does not count. */
  wasted: boolean;
}

/** The spells of one choice, by name: those it offers, the free ones of its level, and whatever is stored in it. */
export function spellOptions(m: SpellModel, c: SpellChoice): SpellOption[] {
  if (!m.state.spells) return [];
  const spellbook = bookOf(m);
  const offered = new Set(offeredSpells(c, m.casting, m.state.spells, spellbook));
  const checked = m.checked[c.id];
  const picks = checked?.picks ?? [];
  // What is given free is listed with the choices of its own level, but not in the spellbook: it is not written there.
  if (c.kind !== "spellbook") for (const f of m.casting.free) if (m.byId.get(f.spellId)?.level === c.spellLevel) offered.add(f.spellId);
  const ids = [...new Set([...offered, ...picks])];
  return ids
    .map((id): SpellOption => {
      const taken = spellTakenBy(m.choices, m.checked, m.casting, c.id, id);
      const picked = picks.includes(id);
      const wasted = picked && !checked!.valid.includes(id);
      const free = taken?.by === "free";
      let note: string | null = null;
      if (taken?.by === "free") note = `Already yours from ${taken.free.ownerName}${picked ? ", so this pick does not count: choose another" : ""}.`;
      else if (taken?.by === "choice") note = `${picked ? "Already picked" : "Picked"} under ${choiceName(taken.choice)}${picked ? ", so this pick does not count: choose another" : ""}.`;
      else if (wasted) note = checked!.problems.some((p) => p.spellId === id && p.reason === "tooMany") ? "One too many, so this pick does not count: remove one." : "Not one of the spells on offer, so this pick does not count: remove it.";
      return { id, spell: m.byId.get(id) ?? null, name: nameOf(m, id), free, picked, note, wasted };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

const bookOf = (m: SpellModel) => m.choices.filter((x) => x.kind === "spellbook").flatMap((x) => m.checked[x.id]?.valid ?? []);

/**
 * The spells tagged as good picks in a choice, as many as it asks for. Worked out as if nothing had been picked, so that the tags stay
 * put while picking, and two choices from one list are not tagged alike.
 */
export function goodPicks(m: SpellModel, c: SpellChoice): string[] {
  const spells = m.state.spells;
  if (!spells || c.count === null) return [];
  // What is prepared from a spellbook is picked among the player's own book.
  if (c.kind === "ready" && m.casting.spellbook !== null) return suggestedFor(c, m.casting, spells, bookOf(m), m.classes).slice(0, c.count);
  return fillSpellChoices(m.choices, {}, m.casting, spells, m.classes)?.[c.id] ?? [];
}

/** Up to three good picks still to be had in a choice, the tagged ones first. None once it is full. */
export function nextPicks(m: SpellModel, c: SpellChoice): BuilderSpell[] {
  const spells = m.state.spells;
  const checked = m.checked[c.id];
  if (!spells || c.count === null || (checked?.valid.length ?? 0) >= c.count) return [];
  const ids = new Set([...goodPicks(m, c), ...suggestedFor(c, m.casting, spells, bookOf(m), m.classes)]);
  return [...ids]
    .filter((id) => !checked?.picks.includes(id) && spellTakenBy(m.choices, m.checked, m.casting, c.id, id) === null)
    .slice(0, 3)
    .flatMap((id) => m.byId.get(id) ?? []);
}

/** "Choose the rest for me": every stored pick as it would be, and how many spells that adds. Null when it would add none. */
export function fillRest(m: SpellModel, picks: ChoicePicksMap): { picks: ChoicePicksMap; added: number } | null {
  const next = m.state.spells && fillSpellChoices(m.choices, picks, m.casting, m.state.spells, m.classes);
  if (!next) return null;
  const added = Object.entries(next).reduce((n, [id, mine]) => n + mine.filter((x) => !picks[id]?.includes(x)).length, 0);
  return added > 0 ? { picks: next, added } : null;
}

/** Lower case without accents, for searching. */
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Whether every word of `query` is in the spell's name or summary. */
export function spellMatches(o: SpellOption, query: string): boolean {
  const text = fold(`${o.name} ${spellSummary(o.spell) ?? ""}`);
  return fold(query).split(/\s+/).every((word) => text.includes(word));
}

/** The line above a choice's spells: how far on it is, and why the + buttons are off when they are. */
export function choiceHint(m: SpellModel, c: SpellChoice): string {
  const valid = m.checked[c.id]?.valid.length ?? 0;
  if (c.count === null) return "Set your ability scores first: they decide how many spells you can prepare.";
  if (c.kind === "ready" && m.casting.spellbook !== null && !m.choices.some((x) => x.kind === "spellbook" && (m.checked[x.id]?.valid.length ?? 0) > 0))
    return "Write spells in your spellbook first: you prepare from those.";
  if (valid >= c.count) return c.count === 1 ? "Chosen. To swap it, remove it first." : `All ${c.count} chosen. To swap one, remove it first.`;
  return valid === 0 ? `Choose ${c.count}.` : `${c.count - valid} still to choose.`;
}

/** The words for a choice still to finish, on the sheet. */
export function stillToChoose(m: SpellModel, c: SpellChoice): string {
  const left = c.count === null ? null : c.count - (m.checked[c.id]?.valid.length ?? 0);
  if (left === null) return "Set your ability scores to prepare spells";
  if (left <= 0) return `Fix a pick: ${choiceName(c)}`;
  // A race's own pick is named, so that it does not read like the class's.
  return c.kind === "extra" ? `${c.ownerName}: choose ${thing(c, left)}` : `Choose ${thing(c, left)}`;
}

function thing(c: SpellChoice, n: number): string {
  const s = n === 1 ? "" : "s";
  const a = (word: string) => (n === 1 ? `a ${word}` : `${n} ${word}${s}`);
  if (c.kind === "cantrips" || (c.kind === "extra" && c.spellLevel === 0)) return a("cantrip");
  if (c.kind === "spellbook") return `${a("spell")} for your spellbook`;
  if (c.kind === "ready") return `${a("spell")} to prepare`;
  return a("spell");
}

/** What the Spells step still needs, in the order of its tabs. */
export function spellsLeft(m: SpellModel): Todo[] {
  const open = m.choices.filter((c) => !choiceDone(m, c));
  if (open.length === 0) return [];
  if (m.state.failed) {
    const say = "Reload: the spells did not load";
    return [{ target: `spells:${open[0]!.id}`, label: say, say, reload: true }];
  }
  const out = open.flatMap((c): Todo[] => {
    if (c.count === null) return [];
    const target = `spells:${c.id}`;
    const n = c.count - (m.checked[c.id]?.valid.length ?? 0);
    return [n > 0 ? { target, label: thing(c, n), count: n } : { target, label: "a spell pick", fix: true }];
  });
  // Waiting on the scores, and nothing else to do here first.
  return out.length > 0 ? out : [{ target: `spells:${open[0]!.id}`, label: "ability scores", say: "Set your ability scores first", blockedBy: "abilities" }];
}

export function spellsProgress(m: SpellModel): { picked: number; total: number } {
  return {
    picked: m.choices.reduce((n, c) => n + Math.min(m.checked[c.id]?.valid.length ?? 0, c.count ?? Infinity), 0),
    total: m.choices.reduce((n, c) => n + (c.count ?? 0), 0),
  };
}

const PART_LABEL = { base: "to start", proficiency: "proficiency", level: "level", ability: "" } as const;

/** A sum's parts as chips, or none while any of it is unknown. */
function sumParts(sum: SpellSum, ability: AbilityKey, signedFirst: boolean): SumPart[] | undefined {
  if (sum.total === null) return undefined;
  return sum.parts.map((p, i) => ({
    value: i === 0 && !signedFirst ? String(p.value) : formatModifier(p.value!),
    label: p.kind === "ability" ? abilityName(ability) : PART_LABEL[p.kind],
    step: p.kind === "ability" ? "abilities" : "class",
  }));
}

/** The numbers a spell needs that are not the class's own (a race's magic with another ability), as a line of words. */
export function otherNumbersFor(m: SpellModel, own: { spell: BuilderSpell | null; ability: AbilityKey | null }): string | null {
  const { spell, ability } = own;
  if (!spell || ability === null || ability === m.casting.ability || !(spell.attackRoll || spell.savingThrow !== null)) return null;
  const n: SpellNumbers | undefined = m.casting.otherNumbers.find((x) => x.ability === ability);
  if (!n) return null;
  if (n.saveDC.total === null) return `Uses ${abilityName(ability)}: set your ability scores to see the numbers.`;
  return spell.attackRoll ? `Uses ${abilityName(ability)}: ${formatModifier(n.attack.total!)} to hit.` : `Uses ${abilityName(ability)}: enemies need ${n.saveDC.total} to resist it.`;
}

export const slotsWords = (slots: NonNullable<Spellcasting["slots"]>) =>
  `${slots.count} spell ${slots.count === 1 ? "slot" : "slots"}, back after a ${slots.recovery === "shortRest" ? "short or long rest" : "long rest"}`;

const LIST_WORDS: Record<SpellListKind, string> = { cantrips: "cantrip", spellbook: "in your spellbook", ready: "prepared", known: "known", spells: "yours" };

/** The sheet entries for magic: its numbers, what there is to choose, and each spell the character has. */
export function spellEntries(s: Selection, state: SpellsState): SheetEntry[] {
  const m = spellModel(s, state);
  if (!m.magic) return [];
  const { casting } = m;
  const out: SheetEntry[] = [];
  const clsTags = s.cls && casting.casts ? [{ text: s.cls.summary.name, step: "class" as const }] : [];
  const sources = [...new Map([...casting.free, ...casting.choices].map((x) => [x.ownerName, { text: x.ownerName, step: STEP_OF_ROLE[x.ownerRole] }])).values()];
  const tags = [...clsTags, ...sources.filter((t) => !clsTags.some((c) => c.text === t.text))];
  const asked = m.choices.map((c) => (c.count === null ? "spells to prepare" : thing(c, c.count).replace(/^a /, "1 ")));
  out.push({ key: "spells", label: "Spells", kind: "text", text: asked.length > 0 ? `${asked.join(", ")} to choose` : "Given to you", tags, explain: "Magic from your class or race." });
  if (casting.numbers) {
    const { ability, saveDC, attack } = casting.numbers;
    const gap = saveDC.total === null ? { gap: "scores" as const, caveat: "Set your ability scores to work this out." } : {};
    out.push({ key: "spells.dc", label: "Spell save DC", kind: "number", text: saveDC.total === null ? NONE : String(saveDC.total), tags: clsTags, parts: sumParts(saveDC, ability, false), explain: "When a spell lets an enemy resist it, they roll a saving throw and need this number or more.", ...gap });
    out.push({ key: "spells.attack", label: "Spell attack bonus", kind: "number", text: attack.total === null ? NONE : formatModifier(attack.total), tags: clsTags, parts: sumParts(attack, ability, true), explain: "When a spell has to hit, roll a d20 and add this.", ...gap });
  }
  if (casting.slots) {
    out.push({ key: "spells.slots", label: "Spell slots", kind: "number", text: String(casting.slots.count), tags: clsTags, explain: "A 1st-level spell uses up one slot. Cantrips never run out." });
  }
  // Without the list there are no names to show.
  if (!state.spells) return out;
  const own = new Map<string, { own: OwnSpell; where: string[] }>();
  for (const list of m.lists)
    for (const x of list.spells) {
      const at = own.get(x.id) ?? { own: x, where: [] };
      at.where.push(LIST_WORDS[list.kind]);
      own.set(x.id, at);
    }
  for (const [id, { own: x, where }] of own) {
    out.push({
      key: `${SPELL_KEY_PREFIX}${id}`,
      label: nameOf(m, id),
      kind: "text",
      text: where.join(", "),
      tags: [{ text: x.ownerName, step: STEP_OF_ROLE[x.ownerRole] }],
      explain: `From ${x.ownerName}.`,
    });
  }
  return out;
}

export const CANTRIP_ATTACK_PREFIX = `${ATTACK_KEY_PREFIX}cantrip.`;

/** A damaging cantrip's line under Attacks that only repeats that the spell is new: a list of changes keeps the spell. */
export function isRepeatedCantrip(before: SheetModel, after: SheetModel, key: string): boolean {
  if (!key.startsWith(CANTRIP_ATTACK_PREFIX)) return false;
  const spell = `${SPELL_KEY_PREFIX}${key.slice(CANTRIP_ATTACK_PREFIX.length)}`;
  return !before[spell] && after[spell] !== undefined;
}

/**
 * The Attacks box's lines for the cantrips that do damage, by name: an attack bonus or a saving throw's number, then the damage, to which
 * no ability modifier is added. All from the spell's record, with the ability the cantrip is cast with.
 */
export function cantripAttackEntries(s: Selection, state: SpellsState): SheetEntry[] {
  const m = spellModel(s, state);
  const own = m.lists.find((l) => l.kind === "cantrips")?.spells ?? [];
  return own.flatMap((x): SheetEntry[] => {
    const spell = x.spell;
    if (!spell || spell.level !== 0 || spell.damageRoll === null || !(spell.attackRoll || spell.savingThrow !== null)) return [];
    const save = spell.attackRoll ? null : spell.savingThrow!;
    const numbers = x.ability === null ? undefined : x.ability === m.casting.ability ? m.casting.numbers : m.casting.otherNumbers.find((n) => n.ability === x.ability);
    const sum = numbers ? (save ? numbers.saveDC : numbers.attack) : null;
    const state = !sum ? ("unrecorded" as const) : sum.total === null ? ("scores" as const) : ("ok" as const);
    const bonus = sum?.total == null ? null : save ? `DC ${sum.total}` : formatModifier(sum.total);
    const damage = [spell.damageRoll, spell.damageTypes.join(" and ")].filter(Boolean).join(" ");
    const notes = [...(save ? [`${abilityName(save)} save, or no damage`] : []), spell.range, ...timeWords(spell)].filter(Boolean);
    const parts = sum && x.ability !== null ? sumParts(sum, x.ability, !save) : undefined;
    let working = "";
    if (state === "ok") {
      const part = (kind: "proficiency" | "ability") => formatModifier(sum!.parts.find((p) => p.kind === kind)!.value!);
      const ability = abilityName(x.ability!);
      working = save
        ? `8 + proficiency ${part("proficiency").replace("+", "")} + ${ability} ${part("ability").replace("+", "")} = ${sum!.total}`
        : `${ability} ${part("ability")} + proficiency ${part("proficiency")} = ${bonus}`;
    }
    return [
      {
        key: `${CANTRIP_ATTACK_PREFIX}${x.id}`,
        label: spell.name,
        kind: "text",
        text: state === "ok" ? `${bonus} · ${damage}` : NONE,
        tags: [{ text: x.ownerName, step: STEP_OF_ROLE[x.ownerRole] }],
        explain:
          state === "scores"
            ? `${spell.name}: needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step.`
            : state === "unrecorded"
              ? `${spell.name}: the ability it is cast with is not recorded.`
              : `${spell.name}: ${working}. Damage ${damage}.`,
        parts,
        attack: { bonus, damage, notes, hand: null, state },
      },
    ];
  });
}
