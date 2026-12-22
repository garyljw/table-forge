/**
 * Rolling on a roll table for an item (a `rollOnTable` equipment entry). The draft keeps only the number rolled; the words come from the
 * loaded table. Pure; the die is injectable.
 */
import { dieRange } from "../roll-table.js";
import type { DieRoller } from "./abilityScores.js";

/** What is needed of a roll table: its name, its die and its rows (the first cell of a row is what is got). */
export interface RollTableData {
  name: string;
  dice: string;
  rows: readonly { min: number; max: number; cells: readonly string[] }[];
}

/** The text of the row the number lands on (first column), or null when no row covers it or its text is empty. */
export function rowText(table: RollTableData, n: number): string | null {
  return table.rows.find((r) => n >= r.min && n <= r.max)?.cells[0]?.trim() || null;
}

/** Whether stored text is a roll: a plain whole number and, when the table is loaded, one its die can give and a row covers. */
export function rollFits(value: string, table: RollTableData | null): boolean {
  if (!/^[1-9]\d{0,5}$/.test(value)) return false;
  if (table === null) return true;
  const n = Number(value);
  const { min, max } = dieRange(table.dice);
  return n >= min && n <= max && table.rows.some((r) => n >= r.min && n <= r.max);
}

/** Reads a number the player typed from a real roll: in the die's range, or null. */
export function parseTypedRoll(dice: string, text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,6}$/.test(t)) return null;
  const n = Number(t);
  const { min, max } = dieRange(dice);
  return n >= min && n <= max ? n : null;
}

/** Rolls the table's die ("d100", "2d6") with the given die roller. */
export function rollOnDice(dice: string, rollDie: DieRoller): number {
  const { min: count, max } = dieRange(dice);
  const sides = max / count;
  let total = 0;
  for (let i = 0; i < count; i++) total += rollDie(sides);
  return total;
}
