import type { ClassFact } from "@table-forge/shared";
import { pruneOrphans, type ChoicePicksMap, type OwnerRole } from "./choices.js";
import type { FreeSpell, Spellcasting } from "./spellcasting.js";

/**
 * What a character has to choose spells for, which spells each choice offers, and whether the stored picks stand. Built from
 * `spellcastingOf` and the list of spells. Numbers and ids only: wording is the caller's job. Picks are stored per choice id
 * (`encodePicks`); a class's choices carry the class's id, so that changing class drops only that class's picks.
 */

/** `ready` is what is prepared today. `extra` is a single pick a record gives from some class's list (a race's cantrip, say). */
export type SpellChoiceKind = "cantrips" | "spellbook" | "known" | "ready" | "extra";

export interface SpellChoice {
  id: string;
  kind: SpellChoiceKind;
  /** How many to pick; null for `ready` while the ability scores are not set. */
  count: number | null;
  /** 0 for cantrips. The builder is level 1 only, so every other choice is of 1st-level spells. */
  spellLevel: number;
  /** The class list the spells come from, as spells record it ("wizard"). */
  list: string;
  /** The record the choice comes from. */
  ownerName: string;
  ownerRole: OwnerRole;
  sourceName: string;
}

/** What is needed of a spell to offer it. */
export interface SpellListEntry {
  id: string;
  level: number;
  classes: readonly string[];
}

/** A class's name as spells record their class lists. */
export const spellListOf = (className: string): string => className.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** True when there is anything at all to show: the class casts, or a record gives a spell or a pick. */
export const hasMagic = (c: Spellcasting): boolean => c.casts || c.free.length > 0 || c.choices.length > 0;

/** Everything there is to choose, in the order it is chosen and judged: the class's own, then other picks. */
export function spellChoicesOf(casting: Spellcasting, cls: { id: string; name: string } | null): SpellChoice[] {
  const out: SpellChoice[] = [];
  if (cls && casting.casts) {
    const list = casting.list ?? spellListOf(cls.name);
    const add = (kind: Exclude<SpellChoiceKind, "extra">, count: number | null, spellLevel: number) => {
      if (count === 0) return;
      out.push({ id: `${cls.id}#${kind}`, kind, count, spellLevel, list, ownerName: cls.name, ownerRole: "class", sourceName: "Spellcasting" });
    };
    add("cantrips", casting.cantripsToChoose, 0);
    if (casting.spellbook !== null) add("spellbook", casting.spellbook, 1);
    if (casting.spellsKnown !== null) add("known", casting.spellsKnown, 1);
    if (casting.spellsPrepared) add("ready", casting.spellsPrepared.count, 1);
  }
  for (const c of casting.choices) {
    out.push({ id: c.id, kind: "extra", count: c.count, spellLevel: c.spellLevel, list: c.list, ownerName: c.ownerName, ownerRole: c.ownerRole, sourceName: c.sourceName });
  }
  return out;
}

/**
 * The spells a choice offers, in the order of `spells`: its class list (with the list's additions, for the class's own choices) at its
 * level. What is prepared from a spellbook comes from the spellbook: pass the spells written in it.
 */
export function offeredSpells(choice: SpellChoice, casting: Spellcasting, spells: readonly SpellListEntry[], spellbook: readonly string[]): string[] {
  if (choice.kind === "ready" && casting.spellbook !== null) return spells.filter((s) => spellbook.includes(s.id)).map((s) => s.id);
  const added = new Set(choice.kind === "extra" ? [] : casting.extraListSpells.map((s) => s.spellId));
  return spells.filter((s) => s.level === choice.spellLevel && (s.classes.includes(choice.list) || added.has(s.id))).map((s) => s.id);
}

export type SpellPickReason = "notOffered" | "givenFree" | "pickedElsewhere" | "pickedTwice" | "tooMany";

export interface SpellPickProblem {
  spellId: string;
  reason: SpellPickReason;
}

export interface CheckedSpellChoice {
  /** The picks as stored: nothing is removed for being wrong. */
  picks: string[];
  problems: SpellPickProblem[];
  /** The picks that count. */
  valid: string[];
  /** Exactly as many valid picks as asked for, and nothing wrong. Never true while the count is unknown. */
  complete: boolean;
}

/** Spells prepared from a spellbook are the book's own spells over again, so they never clash with what is picked elsewhere. */
const fromBook = (choice: SpellChoice, casting: Spellcasting) => choice.kind === "ready" && casting.spellbook !== null;

/**
 * Checks every pick. Choices are taken in order: what is given free, or picked in an earlier choice, is flagged on the later pick.
 * With `spells` null (not loaded) whether a spell is on a list is not judged.
 */
export function checkSpellPicks(choices: readonly SpellChoice[], picks: ChoicePicksMap, casting: Spellcasting, spells: readonly SpellListEntry[] | null): Record<string, CheckedSpellChoice> {
  const free = new Set(casting.free.map((f) => f.spellId));
  const taken = new Set<string>();
  const out: Record<string, CheckedSpellChoice> = {};
  let spellbook: string[] = [];
  for (const c of choices) {
    const mine = picks[c.id] ?? [];
    const book = fromBook(c, casting);
    const offered = book ? new Set(spellbook) : spells === null ? null : new Set(offeredSpells(c, casting, spells, spellbook));
    const problems: SpellPickProblem[] = [];
    const valid: string[] = [];
    const seen = new Set<string>();
    for (const spellId of mine) {
      const reason: SpellPickReason | null = seen.has(spellId)
        ? "pickedTwice"
        : free.has(spellId)
          ? "givenFree"
          : offered && !offered.has(spellId)
            ? "notOffered"
            : !book && taken.has(spellId)
              ? "pickedElsewhere"
              : c.count !== null && valid.length >= c.count
                ? "tooMany"
                : null;
      seen.add(spellId);
      if (reason) problems.push({ spellId, reason });
      else valid.push(spellId);
    }
    if (!book) for (const id of valid) taken.add(id);
    if (c.kind === "spellbook") spellbook = valid;
    out[c.id] = { picks: [...mine], problems, valid, complete: c.count !== null && valid.length === c.count && problems.length === 0 };
  }
  return out;
}

/** Why a spell cannot be picked in this choice: it is given free, or another choice has it. Null when neither. */
export type SpellTaken = { by: "free"; free: FreeSpell } | { by: "choice"; choice: SpellChoice };

export function spellTakenBy(choices: readonly SpellChoice[], checked: Readonly<Record<string, CheckedSpellChoice>>, casting: Spellcasting, choiceId: string, spellId: string): SpellTaken | null {
  const free = casting.free.find((f) => f.spellId === spellId);
  if (free) return { by: "free", free };
  const mine = choices.find((c) => c.id === choiceId);
  if (!mine || fromBook(mine, casting)) return null;
  const other = choices.find((c) => c.id !== choiceId && !fromBook(c, casting) && checked[c.id]?.valid.includes(spellId));
  return other ? { by: "choice", choice: other } : null;
}

/**
 * The picks a press on a spell would leave in one choice, or null when it does nothing (taken, full, or the count unknown). Pressing a
 * pick removes it. A wasted pick takes no room: while valid picks are short, the first wrong one is replaced.
 */
export function afterSpellPress(choice: SpellChoice, checked: CheckedSpellChoice | undefined, spellId: string, taken: boolean): string[] | null {
  const picks = checked?.picks ?? [];
  if (picks.includes(spellId)) return picks.filter((x) => x !== spellId);
  if (taken || choice.count === null) return null;
  if (picks.length < choice.count) return [...picks, spellId];
  const bad = checked!.problems.find((p) => p.reason !== "tooMany");
  if (!bad || checked!.valid.length >= choice.count) return null;
  // Of a spell picked twice, it is the second that is wasted.
  const at = bad.reason === "pickedTwice" ? picks.lastIndexOf(bad.spellId) : picks.indexOf(bad.spellId);
  return picks.map((x, n) => (n === at ? spellId : x));
}

/**
 * Every stored pick after a press on `spellId` in one choice, or null when the press does nothing. A spell taken out of the spellbook
 * is no longer ready either.
 */
export function pressSpell(choices: readonly SpellChoice[], picks: ChoicePicksMap, casting: Spellcasting, spells: readonly SpellListEntry[] | null, choiceId: string, spellId: string): ChoicePicksMap | null {
  const kept = pruneOrphans(choices, picks);
  const choice = choices.find((c) => c.id === choiceId);
  if (!choice) return null;
  const checked = checkSpellPicks(choices, kept, casting, spells);
  const next = afterSpellPress(choice, checked[choiceId], spellId, spellTakenBy(choices, checked, casting, choiceId, spellId) !== null);
  if (next === null) return null;
  const out: ChoicePicksMap = { ...kept, [choiceId]: next };
  if (choice.kind === "spellbook") {
    const gone = new Set((kept[choiceId] ?? []).filter((id) => !next.includes(id)));
    for (const c of choices) if (c.kind === "ready") out[c.id] = (out[c.id] ?? []).filter((id) => !gone.has(id));
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v.length > 0));
}

/** A class that may suggest spells for its list. */
export interface SuggestionSource {
  name: string;
  facts: readonly ClassFact[] | null;
}

/**
 * The good picks a choice offers, best first: those of the class whose list the choice uses, which need not be the character's own.
 * What is prepared from a spellbook goes on to the book's other spells, in the book's order, when too few of its spells are suggested.
 */
export function suggestedFor(choice: SpellChoice, casting: Spellcasting, spells: readonly SpellListEntry[], spellbook: readonly string[], classes: readonly SuggestionSource[]): string[] {
  const offered = new Set(offeredSpells(choice, casting, spells, spellbook));
  const facts = classes.find((c) => spellListOf(c.name) === choice.list)?.facts ?? [];
  const out = facts.flatMap((f) => (f.kind === "suggestedSpells" && f.spellLevel === choice.spellLevel ? f.spellIds.filter((id) => offered.has(id)) : []));
  if (fromBook(choice, casting) && out.length < (choice.count ?? 0)) out.push(...spellbook.filter((id) => offered.has(id) && !out.includes(id)));
  return out;
}

/**
 * Every unfinished choice (or just the one named `only`) filled from the good picks, in order: valid picks stay, wasted ones go, and
 * nothing given free or picked elsewhere is taken. A choice with an unknown count is left, as is any room the suggestions cannot fill.
 * Returns every pick as it would then be stored, or null when nothing changes.
 */
export function fillSpellChoices(choices: readonly SpellChoice[], picks: ChoicePicksMap, casting: Spellcasting, spells: readonly SpellListEntry[], classes: readonly SuggestionSource[], only?: string): ChoicePicksMap | null {
  const kept = pruneOrphans(choices, picks);
  const checked = checkSpellPicks(choices, kept, casting, spells);
  const free = new Set(casting.free.map((f) => f.spellId));
  const taken = new Set([...free, ...choices.flatMap((c) => (fromBook(c, casting) ? [] : checked[c.id]!.valid))]);
  const out: ChoicePicksMap = { ...kept };
  let spellbook: string[] = [];
  let changed = false;
  for (const c of choices) {
    const book = fromBook(c, casting);
    let valid = checked[c.id]!.valid;
    if (c.count !== null && (only === undefined || c.id === only)) {
      const stored = kept[c.id] ?? [];
      // Judged against the book as it now is, which may just have been filled.
      if (book) valid = [...new Set(stored)].filter((id) => spellbook.includes(id) && !free.has(id)).slice(0, c.count);
      const more = suggestedFor(c, casting, spells, spellbook, classes)
        .filter((id) => !valid.includes(id) && !(book ? free : taken).has(id))
        .slice(0, c.count - valid.length);
      valid = [...valid, ...more];
      if (!book) for (const id of more) taken.add(id);
      if (valid.length !== stored.length || valid.some((id, i) => id !== stored[i])) {
        out[c.id] = valid;
        changed = true;
      }
    }
    if (c.kind === "spellbook") spellbook = valid;
  }
  return changed ? Object.fromEntries(Object.entries(out).filter(([, v]) => v.length > 0)) : null;
}
