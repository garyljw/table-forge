import { describe, expect, it } from "vitest";
import { baseScores, parseAbilityState, pointBuyPatch, rollsPatch, standardArrayPatch, manualPatch, methodPatch, suggestionPatch, leanAbilities } from "./abilityScoreState.js";
import { abilityTotals } from "./builderLogic.js";
import { rollFromDice } from "@table-forge/core";

const parse = (qs: string) => {
  const p = new URLSearchParams(qs);
  return parseAbilityState((k) => p.get(k));
};

describe("ability score URL state", () => {
  it("defaults to point buy with all 8s", () => {
    const s = parse("");
    expect(s.method).toBe("pointBuy");
    expect(baseScores(s)).toEqual([8, 8, 8, 8, 8, 8]);
    expect(s.rolls).toBeNull();
  });
  it("reads each method's values", () => {
    expect(baseScores(parse("abp=15,14,13,12,10,8"))).toEqual([15, 14, 13, 12, 10, 8]);
    expect(baseScores(parse("abm=array&abs=15,_,13,_,_,8"))).toEqual([15, null, 13, null, null, 8]);
    expect(baseScores(parse("abm=manual&abn=1,20,_,_,_,_"))).toEqual([1, 20, null, null, null, null]);
    expect(baseScores(parse("abm=roll&abr=3625.1111.2222.3333.4444.5555&abra=1,0,_,_,_,_"))).toEqual([3, 14, null, null, null, null]);
  });
  it("ignores bad values per method without affecting the others", () => {
    const s = parse("abm=array&abs=15,15,_,_,_,_&abp=9,9,8,8,8,8");
    expect(baseScores(s)).toEqual([null, null, null, null, null, null]);
    expect(s.pointBuy).toEqual([9, 9, 8, 8, 8, 8]);
  });
  it("round-trips through the patches, dropping defaults", () => {
    expect(pointBuyPatch([8, 8, 8, 8, 8, 8])).toEqual({ abp: undefined });
    expect(pointBuyPatch([9, 8, 8, 8, 8, 8])).toEqual({ abp: "9,8,8,8,8,8" });
    expect(standardArrayPatch([null, 15, null, null, null, null])).toEqual({ abs: "_,15,_,_,_,_" });
    expect(standardArrayPatch([null, null, null, null, null, null])).toEqual({ abs: undefined });
    expect(manualPatch([null, null, null, null, null, 7])).toEqual({ abn: "_,_,_,_,_,7" });
    expect(methodPatch("pointBuy")).toEqual({ abm: undefined });
    expect(methodPatch("roll")).toEqual({ abm: "roll" });
    const rolls = [[1, 2, 3, 4], [6, 6, 6, 6], [1, 1, 1, 1], [2, 3, 4, 5], [5, 5, 5, 5], [3, 3, 3, 3]].map((d) => rollFromDice(d as [number, number, number, number]));
    const patch = rollsPatch(rolls);
    expect(patch).toEqual({ abr: "1234.6666.1111.2345.5555.3333", abra: undefined });
    expect(parse(`abr=${patch.abr}`).rolls).toEqual(rolls);
  });
});

describe("ability totals from chosen bases", () => {
  it("shows no total or modifier where there is no base yet, but keeps the bonus", () => {
    const inc = { fixed: [{ ability: "strength", amount: 2, sources: [] }], choices: [] } as never;
    const t = abilityTotals([null, 14, 8, 8, 8, 8], inc);
    expect(t[0]).toEqual({ ability: "strength", base: null, bonus: 2, chosen: 0, total: null, modifier: null });
    expect(t[1]).toMatchObject({ total: 14, modifier: 2 });
  });
  it("adds the bonus to the chosen base", () => {
    const inc = { fixed: [{ ability: "strength", amount: 2, sources: [] }], choices: [] } as never;
    expect(abilityTotals([15, 8, 8, 8, 8, 8], inc)[0]).toMatchObject({ base: 15, bonus: 2, total: 17, modifier: 3 });
  });
});

describe("the suggestion", () => {
  const ranking = [
    { ability: "wisdom" as const, weight: 3, reasons: [] },
    { ability: "constitution" as const, weight: 1, reasons: [] },
    { ability: "strength" as const, weight: 0, reasons: [] },
  ];
  it("is written for the chosen method", () => {
    expect(suggestionPatch(parse(""), ranking)).toEqual({ abp: "13,12,14,10,15,8" });
    expect(suggestionPatch(parse("abm=array"), ranking)).toEqual({ abs: "13,12,14,10,15,8" });
    // Rolls 14, 3, 3, 3, 3, 3: by index, so the equal ones are each used once.
    expect(suggestionPatch(parse("abm=roll&abr=3625.1111.1111.1111.1111.1111"), ranking)).toEqual({ abra: "2,3,1,4,0,5" });
  });
  it("is none for manual, for rolls not made, and without a class", () => {
    expect(suggestionPatch(parse("abm=manual"), ranking)).toBeNull();
    expect(suggestionPatch(parse("abm=roll"), ranking)).toBeNull();
    expect(suggestionPatch(parse(""), null)).toBeNull();
  });
  it("names at most two abilities, only ones with weight", () => {
    expect(leanAbilities(ranking)).toEqual(["wisdom", "constitution"]);
    expect(leanAbilities(ranking.slice(2))).toEqual([]);
    expect(leanAbilities(null)).toEqual([]);
  });
});
