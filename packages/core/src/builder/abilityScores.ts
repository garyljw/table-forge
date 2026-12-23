/**
 * Ways to set the six base ability scores (before any race bonus): point buy, the standard array,
 * rolling 4d6 and dropping the lowest, or typing numbers in. Pure maths: randomness is passed in.
 */
import type { AbilityKey } from "@table-forge/shared";
import type { AbilityRankEntry } from "./analysis.js";
import { ABILITY_ORDER } from "./describe.js";

/** Point buy: the total you may spend. */
export const POINT_BUY_BUDGET = 27;
export const POINT_BUY_MIN = 8;
export const POINT_BUY_MAX = 15;
/** What each score costs in point buy, from 8 to 15. */
export const POINT_BUY_COSTS: Readonly<Record<number, number>> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

/** The standard array, to be assigned one value to each ability. */
export const STANDARD_ARRAY: readonly number[] = [15, 14, 13, 12, 10, 8];

export const MANUAL_MIN = 1;
export const MANUAL_MAX = 20;

/** The cost of one score, or null when it is not a whole number from 8 to 15. */
export function pointBuyScoreCost(score: number): number | null {
  return Number.isInteger(score) && score >= POINT_BUY_MIN && score <= POINT_BUY_MAX ? POINT_BUY_COSTS[score]! : null;
}

/** The total cost of a set of scores, or null if any one is outside 8 to 15. */
export function pointBuyCost(scores: readonly number[]): number | null {
  let total = 0;
  for (const s of scores) {
    const c = pointBuyScoreCost(s);
    if (c === null) return null;
    total += c;
  }
  return total;
}

/** True when every score is 8 to 15 and the total cost is within the budget. */
export function isValidPointBuy(scores: readonly number[]): boolean {
  const c = pointBuyCost(scores);
  return c !== null && c <= POINT_BUY_BUDGET;
}

/** Points still to spend (never negative), or null for an invalid set. */
export function pointBuyLeft(scores: readonly number[]): number | null {
  const c = pointBuyCost(scores);
  return c === null || c > POINT_BUY_BUDGET ? null : POINT_BUY_BUDGET - c;
}

/** Can the score at `index` go up one step and stay valid and within budget? */
export function canRaisePointBuy(scores: readonly number[], index: number): boolean {
  const s = scores[index];
  if (s === undefined || !isValidPointBuy(scores) || s >= POINT_BUY_MAX) return false;
  return pointBuyCost(scores.map((v, i) => (i === index ? v + 1 : v)))! <= POINT_BUY_BUDGET;
}

/** Can the score at `index` go down one step? */
export function canLowerPointBuy(scores: readonly number[], index: number): boolean {
  const s = scores[index];
  return s !== undefined && s > POINT_BUY_MIN && s <= POINT_BUY_MAX;
}

/** A whole number from 1 to 20. */
export function isValidManualScore(n: number): boolean {
  return Number.isInteger(n) && n >= MANUAL_MIN && n <= MANUAL_MAX;
}

/** Rolls one die with `sides` sides and returns 1 to `sides`. */
export type DieRoller = (sides: number) => number;

/**
 * Builds a fair die roller from a source of random 32-bit unsigned integers. Values that would
 * make some faces more likely than others (modulo bias) are thrown away and drawn again.
 */
export function dieRollerFromUint32(nextUint32: () => number): DieRoller {
  return (sides) => {
    if (!Number.isInteger(sides) || sides < 1 || sides > 0x100000000) throw new RangeError(`A die needs 1 or more sides, got ${String(sides)}`);
    const limit = Math.floor(0x100000000 / sides) * sides;
    for (;;) {
      const x = nextUint32();
      if (x < limit) return (x % sides) + 1;
    }
  };
}

export interface AbilityRoll {
  /** The four dice, in the order rolled. */
  dice: [number, number, number, number];
  /** Which die is dropped: the first of the lowest (so ties drop the earliest). */
  droppedIndex: number;
  /** The three kept dice added together. */
  total: number;
}

/** Rolls 4d6 and keeps the highest three. */
export function roll4d6DropLowest(rollDie: DieRoller): AbilityRoll {
  const dice = [rollDie(6), rollDie(6), rollDie(6), rollDie(6)] as AbilityRoll["dice"];
  return rollFromDice(dice);
}

/** The dropped die and total for four given dice. */
export function rollFromDice(dice: AbilityRoll["dice"]): AbilityRoll {
  let droppedIndex = 0;
  dice.forEach((d, i) => {
    if (d < dice[droppedIndex]!) droppedIndex = i;
  });
  const total = dice.reduce((sum, d) => sum + d, 0) - dice[droppedIndex]!;
  return { dice, droppedIndex, total };
}

/** Six sets of 4d6, drop lowest. */
export function rollAbilitySets(rollDie: DieRoller, count = 6): AbilityRoll[] {
  return Array.from({ length: count }, () => roll4d6DropLowest(rollDie));
}

/** True when each slot is empty (null) or holds a value from the standard array, with no value used twice. */
export function isValidStandardArrayAssignment(values: readonly (number | null)[]): boolean {
  if (values.length !== STANDARD_ARRAY.length) return false;
  const left = [...STANDARD_ARRAY];
  for (const v of values) {
    if (v === null) continue;
    const at = left.indexOf(v);
    if (at < 0) return false;
    left.splice(at, 1);
  }
  return true;
}

/** The standard-array values not yet assigned, highest first. */
export function unassignedStandardValues(values: readonly (number | null)[]): number[] {
  const left = [...STANDARD_ARRAY];
  for (const v of values) {
    if (v === null) continue;
    const at = left.indexOf(v);
    if (at >= 0) left.splice(at, 1);
  }
  return left;
}

/**
 * True when each slot is empty (null) or holds the index of one of `count` rolled sets,
 * with no set used twice.
 */
export function isValidRollAssignment(indexes: readonly (number | null)[], count: number): boolean {
  const seen = new Set<number>();
  for (const i of indexes) {
    if (i === null) continue;
    if (!Number.isInteger(i) || i < 0 || i >= count || seen.has(i)) return false;
    seen.add(i);
  }
  return true;
}

/** The rolled sets (by index) not yet assigned to an ability. */
export function unassignedRollIndexes(indexes: readonly (number | null)[], count: number): number[] {
  const used = new Set(indexes.filter((i): i is number => i !== null));
  return Array.from({ length: count }, (_, i) => i).filter((i) => !used.has(i));
}

/**
 * Puts `value` in slot `slot`. If another slot already holds that value, the two swap
 * (the other slot takes what this slot held). Passing null just clears the slot.
 */
export function assignWithSwap<T>(current: readonly (T | null)[], slot: number, value: T | null): (T | null)[] {
  const next = [...current];
  if (value !== null) {
    const other = next.findIndex((v, i) => i !== slot && v === value);
    if (other >= 0) next[other] = next[slot] ?? null;
  }
  next[slot] = value;
  return next;
}

/**
 * Which of `values` each ability should take, highest value to the ability ranked heaviest, and so on down. The result is in
 * ABILITY_ORDER and holds indexes into `values`, so that equal rolls stay distinct. Equal weights (an ability missing from the
 * ranking weighs nothing) keep ABILITY_ORDER; equal values are taken in the order given.
 */
export function suggestAssignment(values: readonly number[], ranking: readonly Pick<AbilityRankEntry, "ability" | "weight">[]): number[] {
  const weight = (a: AbilityKey) => ranking.find((e) => e.ability === a)?.weight ?? 0;
  const byValue = values.map((_, i) => i).sort((a, b) => values[b]! - values[a]! || a - b);
  const byWeight = [...ABILITY_ORDER].sort((a, b) => weight(b) - weight(a));
  return ABILITY_ORDER.map((a) => byValue[byWeight.indexOf(a)]!);
}
