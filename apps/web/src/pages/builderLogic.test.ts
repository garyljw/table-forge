import { describe, expect, it } from "vitest";
import { classChips, raceChips, splitRecommended, type Card, type ClassOption } from "./builderLogic.js";

const card = (name: string, extra: Partial<Card> = {}): Card => ({ key: name, name, chips: [], fit: null, noFacts: false, primary: name, secondary: null, ...extra });
const fit = (tier: "strong" | "none") => ({ score: 1, tier, flexible: false, reasons: [] });

describe("builder chips and grouping", () => {
  it("makes race chips from increases only", () => {
    expect(raceChips(null)).toEqual([]);
    expect(raceChips({ fixed: [{ ability: "constitution", amount: 2, sources: [] }], choices: [{ count: 2, amount: 1, excludes: [], source: { featureId: null, name: "x" } }] })).toEqual(["+2 Con", "Flexible: +1 ×2"]);
  });

  it("makes class chips, and none when nothing is recorded", () => {
    const cls = { summary: { hitDice: "D8" }, savingThrows: ["Strength", "Wisdom"] } as unknown as ClassOption;
    expect(classChips(cls, null)).toEqual(["d8", "Saves: Str, Wis"]);
    const fighting = { mainAttack: { style: "melee weapons" }, spellcasting: { role: "none" } } as never;
    expect(classChips(cls, fighting, false)).toEqual(["Melee weapons", "No spells"]);
  });

  it("puts recommended cards first and no-facts cards last", () => {
    const { recommended, others } = splitRecommended([card("a", { noFacts: true }), card("b", { fit: fit("none") }), card("c", { fit: fit("strong") })]);
    expect(recommended.map((c) => c.name)).toEqual(["c"]);
    expect(others.map((c) => c.name)).toEqual(["b", "a"]);
  });
});
