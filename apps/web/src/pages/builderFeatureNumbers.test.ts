import { describe, expect, it } from "vitest";
import { encodePicks } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { buildSheetModel, deriveSelection, describeChange, diffSheets } from "./builderSheet.js";
import { whatChanged } from "./builder/whatChanged.js";

// Invented records only (no book text).
const source = (name: string) => ({ featureId: null, name });
const feature = (name: string, numbers: object[]) => ({ kind: "feature", use: "turn", summary: `${name} in short.`, level: 1, source: source(name), numbers });
const OPTIONS = {
  classes: [
    {
      summary: { id: "zz_brawler", documentKey: "phb-2014", name: "Brawler", parentClass: null, hitDice: "D10", casterType: null },
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [
        feature("Zorp Surge", [{ shows: "healing", amount: { dice: [{ level: 1, dice: "1d8" }], levels: { times: 1 } } }]),
        feature("Zorp Flare", [
          { shows: "uses", per: "longRest", amount: { ability: "charisma", min: 1 } },
          { shows: "saveDC", save: "wisdom", ability: "charisma" },
        ]),
        feature("Zorp Lore", [{ shows: "check", skill: "history" }]),
        feature("Zorp Pool", [{ shows: "healingPool", amount: { levels: { times: 5 } } }]),
      ],
    },
  ],
  species: [
    {
      summary: { id: "zz_wyrmfolk", documentKey: "phb-2014", name: "Wyrmfolk", parentSpecies: null },
      facts: [
        {
          kind: "feature",
          use: "turn",
          summary: "You breathe.",
          source: source("Zorp Breath"),
          numbers: [
            { shows: "damage", amount: { dice: [{ level: 1, dice: "2d6" }] }, types: "dragonAncestor" },
            { shows: "saveDC", save: "dragonAncestor", ability: "constitution" },
            { shows: "area" },
            { shows: "resistance" },
          ],
        },
        {
          kind: "featureChoice",
          choice: "dragonAncestor",
          options: [
            { name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } },
            { name: "Zz Brine", damageType: "acid", breath: { shape: "line", lengthFeet: 30, widthFeet: 5, save: "constitution" } },
          ],
          source: source("Zorp Ancestry"),
        },
      ],
    },
  ],
  backgrounds: [],
  packs: [],
} as unknown as BuilderOptionsResponse;

/** Strength 15, Dexterity 14, Constitution 13, Intelligence 12, Wisdom 10, Charisma 8 (or 16). */
const SCORES = "15,14,13,12,10,8";
const model = (more: Record<string, string> = {}, pk: Record<string, string[]> = {}) => {
  const draft: Record<string, string> = { class: "zz_brawler", race: "zz_wyrmfolk", abm: "manual", abn: SCORES, pk: encodePicks(pk), ...more };
  return buildSheetModel(deriveSelection(OPTIONS, (k) => draft[k] || null));
};
const numbers = (m: ReturnType<typeof model>, label: string) => Object.values(m).find((e) => e.feature && e.label === label)!.feature!.numbers!;
const lines = (m: ReturnType<typeof model>, label: string) => numbers(m, label).map((n) => `${n.before}${n.strong}${n.after}`);
const ember = { "zz_wyrmfolk#1": ["Zz Ember"] };
const brine = { "zz_wyrmfolk#1": ["Zz Brine"] };

describe("a feature's numbers on the sheet", () => {
  it("says each in words", () => {
    const m = model({}, ember);
    expect(lines(m, "Zorp Surge")).toEqual(["Heals 1d8 + 1"]);
    expect(lines(m, "Zorp Flare")).toEqual(["1 use per long rest", "Wisdom save, DC 9"]);
    expect(lines(m, "Zorp Lore")).toEqual(["History +5"]);
    expect(lines(m, "Zorp Pool")).toEqual(["Pool of 5 hit points"]);
    expect(lines(m, "Zorp Breath")).toEqual(["2d6 fire damage", "Dexterity save, DC 11", "15 ft cone", "Half fire damage"]);
    expect(lines(model({}, brine), "Zorp Breath")[2]).toBe("30 by 5 ft line");
  });

  it("leaves out what needs an ancestor until one is picked", () => {
    expect(lines(model(), "Zorp Breath")).toEqual(["2d6 damage", "Save DC 11"]);
  });

  it("says when it needs the ability scores, and still shows what does not", () => {
    const m = model({ abn: "" });
    expect(lines(m, "Zorp Flare")).toEqual(["Uses need ability scores", "Wisdom save DC needs ability scores"]);
    expect(numbers(m, "Zorp Flare").every((n) => n.unknown && n.parts.length === 0)).toBe(true);
    expect(lines(m, "Zorp Surge")).toEqual(["Heals 1d8 + 1"]);
    expect(lines(m, "Zorp Breath")).toEqual(["2d6 damage", "Save DC needs ability scores"]);
  });

  it("gives the sum, coloured by step, or one line saying where it comes from", () => {
    const m = model({}, ember);
    const [uses, dc] = numbers(m, "Zorp Flare");
    expect(uses).toMatchObject({ parts: [], note: "1 use per long rest: your Charisma modifier (−1), at least 1." });
    // A save number is only the answer and what moves it.
    expect(dc).toMatchObject({ parts: [], note: "Enemies need 9 or more on their Wisdom save. Your number goes up as your proficiency bonus and Charisma do." });
    expect(numbers(m, "Zorp Surge")[0]!.parts).toEqual([
      { value: "1d8", label: "Brawler", step: "class" },
      { value: "+1", label: "your level", step: "class" },
    ]);
    expect(numbers(m, "Zorp Pool")[0]!.note).toBe("Pool of 5 hit points: 5 × your level (1), from Brawler.");
    expect(numbers(m, "Zorp Breath")[2]!.note).toBe("15 ft cone: from your dragon ancestor, Zz Ember.");
    expect(numbers(m, "Zorp Breath")[0]!.note).toBe("2d6 fire damage: set by your race, Wyrmfolk, at your level.");
  });

  it("counts a changed number as a change to its line, and says it after the ability scores", () => {
    const [low, high] = [model(), model({ abn: "15,14,13,12,10,16" })];
    expect(diffSheets(low, high).map(describeChange)).toContain("Zorp Flare: 3 uses per long rest; Wisdom save, DC 13");
    const said = whatChanged(low, high).map((l) => l.bold);
    expect(said).toContain("Zorp Flare: 3 uses per long rest, Wisdom save, DC 13");
    expect(said.indexOf("Charisma 16")).toBeGreaterThanOrEqual(0);
    expect(said.indexOf("Charisma 16")).toBeLessThan(said.findIndex((s) => s.startsWith("Zorp Flare")));
  });

  it("does not list a number that only went back to waiting", () => {
    expect(whatChanged(model(), model({ abn: "" })).filter((l) => l.bold.startsWith("Zorp"))).toEqual([]);
  });

  it("says what a new ancestor changes once per line, and what a lost one takes away", () => {
    expect(whatChanged(model({}, ember), model({}, brine)).filter((l) => l.bold.startsWith("Zorp Breath")).map((l) => l.bold)).toEqual([
      "Zorp Breath: 2d6 acid damage, Constitution save, DC 11, 30 by 5 ft line, half acid damage",
    ]);
    expect(diffSheets(model({}, ember), model()).map(describeChange)).toContain("Zorp Breath: 2d6 damage; save DC 11; no longer 15 ft cone; no longer half fire damage");
  });

  it("lists a new feature once, by name only", () => {
    const none = model({ race: "" });
    const said = whatChanged(none, model()).map((l) => `${l.bold} ${l.note}`);
    expect(said.filter((s) => s.includes("Zorp Breath"))).toEqual(["Features Zorp Breath"]);
  });
});
