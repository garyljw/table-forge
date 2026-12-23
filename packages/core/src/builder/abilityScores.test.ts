import { describe, expect, it } from "vitest";
import {
  POINT_BUY_BUDGET,
  STANDARD_ARRAY,
  assignWithSwap,
  canLowerPointBuy,
  canRaisePointBuy,
  dieRollerFromUint32,
  isValidManualScore,
  isValidPointBuy,
  isValidRollAssignment,
  isValidStandardArrayAssignment,
  pointBuyCost,
  pointBuyLeft,
  pointBuyScoreCost,
  rollAbilitySets,
  rollFromDice,
  roll4d6DropLowest,
  suggestAssignment,
  unassignedRollIndexes,
  unassignedStandardValues,
} from "./index.js";

describe("point buy", () => {
  it("costs each score from 8 to 15", () => {
    expect([8, 9, 10, 11, 12, 13, 14, 15].map(pointBuyScoreCost)).toEqual([0, 1, 2, 3, 4, 5, 7, 9]);
  });
  it("has no cost outside 8 to 15 or for non-integers", () => {
    for (const s of [7, 16, 0, -1, 10.5, NaN]) expect(pointBuyScoreCost(s)).toBeNull();
  });
  it("totals costs; all 8s cost nothing", () => {
    expect(pointBuyCost([8, 8, 8, 8, 8, 8])).toBe(0);
    expect(pointBuyCost([15, 15, 15, 8, 8, 8])).toBe(27);
    expect(pointBuyCost([15, 14, 13, 12, 10, 8])).toBe(27);
    expect(pointBuyCost([8, 8, 8, 8, 8, 7])).toBeNull();
  });
  it("is valid up to exactly the budget and invalid over it", () => {
    expect(isValidPointBuy([15, 15, 15, 8, 8, 8])).toBe(true);
    expect(isValidPointBuy([15, 15, 15, 9, 8, 8])).toBe(false);
    expect(isValidPointBuy([16, 8, 8, 8, 8, 8])).toBe(false);
    expect(pointBuyLeft([8, 8, 8, 8, 8, 8])).toBe(POINT_BUY_BUDGET);
    expect(pointBuyLeft([15, 15, 15, 8, 8, 8])).toBe(0);
    expect(pointBuyLeft([15, 15, 15, 9, 8, 8])).toBeNull();
  });
  it("allows raising only within range and budget", () => {
    expect(canRaisePointBuy([8, 8, 8, 8, 8, 8], 0)).toBe(true);
    expect(canRaisePointBuy([15, 8, 8, 8, 8, 8], 0)).toBe(false);
    // 15,15,15 spends 27: nothing more can be raised.
    expect(canRaisePointBuy([15, 15, 15, 8, 8, 8], 3)).toBe(false);
    // 14 -> 15 costs 2; with 1 left it is refused, but 9 -> 10 (1) is fine.
    expect(canRaisePointBuy([15, 15, 14, 9, 8, 8], 2)).toBe(false);
    expect(canRaisePointBuy([15, 15, 14, 9, 8, 8], 3)).toBe(true);
    expect(canRaisePointBuy([8, 8, 8, 8, 8, 8], 9)).toBe(false);
  });
  it("allows lowering down to 8", () => {
    expect(canLowerPointBuy([8, 9, 8, 8, 8, 8], 0)).toBe(false);
    expect(canLowerPointBuy([8, 9, 8, 8, 8, 8], 1)).toBe(true);
  });
});

describe("manual scores", () => {
  it("accepts whole numbers 1 to 20", () => {
    expect([1, 10, 20].every(isValidManualScore)).toBe(true);
    for (const n of [0, 21, 1.5, NaN, -3]) expect(isValidManualScore(n)).toBe(false);
  });
});

describe("dice", () => {
  const seq = (...faces: number[]) => {
    let i = 0;
    return () => faces[i++]!;
  };
  it("rolls four dice, dropping the lowest", () => {
    expect(roll4d6DropLowest(seq(3, 6, 2, 5))).toEqual({ dice: [3, 6, 2, 5], droppedIndex: 2, total: 14 });
  });
  it("drops the first of tied lowest dice", () => {
    expect(rollFromDice([2, 2, 5, 2])).toEqual({ dice: [2, 2, 5, 2], droppedIndex: 0, total: 9 });
    expect(rollFromDice([6, 6, 6, 6])).toMatchObject({ droppedIndex: 0, total: 18 });
    expect(rollFromDice([1, 1, 1, 1]).total).toBe(3);
  });
  it("rolls six sets by default", () => {
    const sets = rollAbilitySets(() => 4);
    expect(sets).toHaveLength(6);
    expect(sets.every((s) => s.total === 12)).toBe(true);
  });
  it("maps random integers to faces and rejects biased ones", () => {
    const draws = [0xffffffff, 0xfffffffe, 7];
    let i = 0;
    const roll = dieRollerFromUint32(() => draws[i++]!);
    // limit for d6 is 4294967292: the first two draws are rejected; 7 % 6 + 1 = 2.
    expect(roll(6)).toBe(2);
    expect(i).toBe(3);
    expect(dieRollerFromUint32(() => 0)(6)).toBe(1);
    expect(dieRollerFromUint32(() => 5)(6)).toBe(6);
  });
  it("rejects dice with no sides", () => {
    expect(() => dieRollerFromUint32(() => 0)(0)).toThrow(RangeError);
  });
});

describe("assignments", () => {
  it("validates standard array assignments", () => {
    expect(isValidStandardArrayAssignment([null, null, null, null, null, null])).toBe(true);
    expect(isValidStandardArrayAssignment([15, 14, 13, 12, 10, 8])).toBe(true);
    expect(isValidStandardArrayAssignment([15, 15, null, null, null, null])).toBe(false);
    expect(isValidStandardArrayAssignment([11, null, null, null, null, null])).toBe(false);
    expect(isValidStandardArrayAssignment([15, 14])).toBe(false);
  });
  it("lists the unassigned standard values", () => {
    expect(unassignedStandardValues([15, null, 13, null, null, 8])).toEqual([14, 12, 10]);
    expect(unassignedStandardValues([...STANDARD_ARRAY])).toEqual([]);
  });
  it("validates roll assignments by index", () => {
    expect(isValidRollAssignment([0, 1, null, 5, null, null], 6)).toBe(true);
    expect(isValidRollAssignment([0, 0, null, null, null, null], 6)).toBe(false);
    expect(isValidRollAssignment([6, null, null, null, null, null], 6)).toBe(false);
    expect(isValidRollAssignment([-1, null, null, null, null, null], 6)).toBe(false);
    expect(isValidRollAssignment([1.5, null, null, null, null, null], 6)).toBe(false);
    expect(unassignedRollIndexes([0, null, 2, null, null, null], 6)).toEqual([1, 3, 4, 5]);
  });
  it("swaps when a value is already used elsewhere", () => {
    expect(assignWithSwap([15, 14, null], 2, 15)).toEqual([null, 14, 15]);
    expect(assignWithSwap([15, 14, null], 0, 14)).toEqual([14, 15, null]);
    expect(assignWithSwap([15, 14, null], 2, 12)).toEqual([15, 14, 12]);
    expect(assignWithSwap([15, 14, null], 0, null)).toEqual([null, 14, null]);
    expect(assignWithSwap([15, 14, null], 0, 15)).toEqual([15, 14, null]);
  });
});

describe("suggested assignment", () => {
  const given = (indexes: number[], values: readonly number[]) => indexes.map((i) => values[i]!);
  it("gives the highest value to the heaviest ability, and so on down", () => {
    const ranking = [
      { ability: "wisdom" as const, weight: 9 },
      { ability: "constitution" as const, weight: 5 },
      { ability: "dexterity" as const, weight: 4 },
      { ability: "strength" as const, weight: 3 },
      { ability: "charisma" as const, weight: 2 },
      { ability: "intelligence" as const, weight: 1 },
    ];
    const values = given(suggestAssignment(STANDARD_ARRAY, ranking), STANDARD_ARRAY);
    expect(values).toEqual([12, 13, 14, 8, 15, 10]);
    expect([...values].sort()).toEqual([...STANDARD_ARRAY].sort());
    expect(isValidStandardArrayAssignment(values)).toBe(true);
    expect(isValidPointBuy(values)).toBe(true);
    expect(pointBuyLeft(values)).toBe(0);
  });
  it("keeps ability order for ties and for abilities missing from the ranking", () => {
    const ranking = [{ ability: "charisma" as const, weight: 2 }, { ability: "dexterity" as const, weight: 2 }, { ability: "strength" as const, weight: 0 }];
    // Dexterity before Charisma, then Strength, Constitution, Intelligence, Wisdom in ability order.
    expect(given(suggestAssignment(STANDARD_ARRAY, ranking), STANDARD_ARRAY)).toEqual([13, 15, 12, 10, 8, 14]);
    expect(given(suggestAssignment(STANDARD_ARRAY, []), STANDARD_ARRAY)).toEqual([...STANDARD_ARRAY]);
  });
  it("places equal rolls by their index, each used once", () => {
    const totals = [9, 14, 9, 17, 14, 9];
    const got = suggestAssignment(totals, [{ ability: "intelligence" as const, weight: 3 }]);
    expect(got).toEqual([1, 4, 0, 3, 2, 5]);
    expect(isValidRollAssignment(got, totals.length)).toBe(true);
    expect([...got].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
