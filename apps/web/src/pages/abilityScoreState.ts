import type { AbilityKey } from "@table-forge/shared";
import {
  POINT_BUY_MIN,
  isValidManualScore,
  isValidPointBuy,
  isValidRollAssignment,
  isValidStandardArrayAssignment,
  rollFromDice,
  suggestAssignment,
  STANDARD_ARRAY,
  type AbilityRankEntry,
  type AbilityRoll,
} from "@table-forge/core";

/**
 * The ability-score method and each method's values, kept in the builder draft (browser storage).
 *
 *   abm   method: "array" | "roll" | "manual" (absent = point buy)
 *   abp   point buy: six scores, "10,8,8,15,8,8" (absent = all 8)
 *   abs   standard array: six values or "_" for none yet, "15,_,13,_,_,8"
 *   abr   rolled dice: six sets of four digits 1-6, "6532.1144.…" (absent = not rolled)
 *   abra  which roll each ability takes: roll numbers 0-5 or "_", "2,_,0,…"
 *   abn   manual: six scores 1-20 or "_", "10,_,12,…"
 *
 * Anything that does not decode to a valid value is ignored and that method falls back to its default.
 */
export const ABILITY_PARAMS = ["abm", "abp", "abs", "abr", "abra", "abn"] as const;

export type AbilityMethod = "pointBuy" | "standardArray" | "roll" | "manual";
export const METHOD_PARAM: Record<AbilityMethod, string | undefined> = { pointBuy: undefined, standardArray: "array", roll: "roll", manual: "manual" };

export interface AbilityState {
  method: AbilityMethod;
  pointBuy: number[];
  standardArray: (number | null)[];
  /** Null until the player rolls. */
  rolls: AbilityRoll[] | null;
  /** For each ability, the index of the roll it takes. */
  rollAssign: (number | null)[];
  manual: (number | null)[];
}

const SIX = 6;
const NONE = "_";
export const DEFAULT_POINT_BUY: readonly number[] = Array<number>(SIX).fill(POINT_BUY_MIN);
const empty = (): (number | null)[] => Array<number | null>(SIX).fill(null);

export const DEFAULT_ABILITY_STATE: AbilityState = {
  method: "pointBuy",
  pointBuy: [...DEFAULT_POINT_BUY],
  standardArray: empty(),
  rolls: null,
  rollAssign: empty(),
  manual: empty(),
};

/** "a,b,c,d,e,f" with "_" for null, split and parsed; null if it is not exactly six whole numbers or blanks. */
function parseList(raw: string | null): (number | null)[] | null {
  if (raw === null) return null;
  const parts = raw.split(",");
  if (parts.length !== SIX) return null;
  const out: (number | null)[] = [];
  for (const p of parts) {
    if (p === NONE) out.push(null);
    else if (/^\d{1,3}$/.test(p)) out.push(Number(p));
    else return null;
  }
  return out;
}

const encodeList = (v: readonly (number | null)[]): string => v.map((x) => (x === null ? NONE : String(x))).join(",");

function parseRolls(raw: string | null): AbilityRoll[] | null {
  if (raw === null) return null;
  const parts = raw.split(".");
  if (parts.length !== SIX || !parts.every((p) => /^[1-6]{4}$/.test(p))) return null;
  return parts.map((p) => rollFromDice([...p].map(Number) as AbilityRoll["dice"]));
}

const encodeRolls = (rolls: readonly AbilityRoll[]): string => rolls.map((r) => r.dice.join("")).join(".");

/** Reads and validates the ability-score parameters. Never throws. */
export function parseAbilityState(get: (key: string) => string | null): AbilityState {
  const m = get("abm");
  const method: AbilityMethod = m === "array" ? "standardArray" : m === "roll" ? "roll" : m === "manual" ? "manual" : "pointBuy";

  const pb = parseList(get("abp"));
  const pointBuy = pb && pb.every((x): x is number => x !== null) && isValidPointBuy(pb) ? pb : [...DEFAULT_POINT_BUY];

  const sa = parseList(get("abs"));
  const standardArray = sa && isValidStandardArrayAssignment(sa) ? sa : empty();

  const rolls = parseRolls(get("abr"));
  const ra = parseList(get("abra"));
  const rollAssign = rolls && ra && isValidRollAssignment(ra, rolls.length) ? ra : empty();

  const mn = parseList(get("abn"));
  const manual = mn && mn.every((x) => x === null || isValidManualScore(x)) ? mn : empty();

  return { method, pointBuy, standardArray, rolls, rollAssign, manual };
}

/** The six base scores the chosen method gives right now; null where an ability has none yet. */
export function baseScores(s: AbilityState): (number | null)[] {
  switch (s.method) {
    case "pointBuy":
      return [...s.pointBuy];
    case "standardArray":
      return [...s.standardArray];
    case "roll":
      return s.rollAssign.map((i) => (i === null || !s.rolls ? null : (s.rolls[i]?.total ?? null)));
    case "manual":
      return [...s.manual];
  }
}

type Patch = Record<string, string | undefined>;

export const methodPatch = (m: AbilityMethod): Patch => ({ abm: METHOD_PARAM[m] });
export const pointBuyPatch = (scores: readonly number[]): Patch => ({ abp: scores.every((x) => x === POINT_BUY_MIN) ? undefined : encodeList(scores) });
const listPatch = (key: string, v: readonly (number | null)[]): Patch => ({ [key]: v.every((x) => x === null) ? undefined : encodeList(v) });
export const standardArrayPatch = (v: readonly (number | null)[]): Patch => listPatch("abs", v);
export const manualPatch = (v: readonly (number | null)[]): Patch => listPatch("abn", v);
export const rollAssignPatch = (v: readonly (number | null)[]): Patch => listPatch("abra", v);
/** New rolls always clear the old assignment. */
export const rollsPatch = (rolls: readonly AbilityRoll[]): Patch => ({ abr: encodeRolls(rolls), abra: undefined });


/** The one or two abilities the class leans on, from its ranking. */
export const leanAbilities = (ranking: readonly AbilityRankEntry[] | null): AbilityKey[] => (ranking ?? []).filter((e) => e.weight > 0).slice(0, 2).map((e) => e.ability);

/** The change that sets the suggested scores for the chosen method, or null where there is nothing to suggest (manual, or not rolled yet). */
export function suggestionPatch(s: AbilityState, ranking: readonly AbilityRankEntry[] | null): Patch | null {
  if (!ranking || s.method === "manual") return null;
  if (s.method === "roll") return s.rolls && rollAssignPatch(suggestAssignment(s.rolls.map((r) => r.total), ranking));
  // Point buy takes the standard array too: it costs exactly the budget.
  const values = suggestAssignment(STANDARD_ARRAY, ranking).map((i) => STANDARD_ARRAY[i]!);
  return s.method === "pointBuy" ? pointBuyPatch(values) : standardArrayPatch(values);
}
