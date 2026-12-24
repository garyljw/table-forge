import { describe, expect, it } from "vitest";
import { RecordFacts } from "./facts.js";

const source = { featureId: null, name: "Zorp Ancestry" };
const ancestry = {
  kind: "featureChoice",
  choice: "dragonAncestor",
  options: [
    { name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } },
    { name: "Zz Brine", damageType: "acid", breath: { shape: "line", lengthFeet: 30, widthFeet: 5, save: "dexterity" } },
  ],
  source,
};
const species = (...facts: unknown[]) => ({ table: "species", recordId: "zz_wyrmfolk", documentKey: "zz-test", facts });
const classes = (...facts: unknown[]) => ({ table: "classes", recordId: "zz_tracker", documentKey: "zz-test", facts });
const ok = (value: unknown) => RecordFacts.safeParse(value).success;

describe("featureChoice facts", () => {
  it("accepts an ancestry on a race and a choice with typed names on a class", () => {
    expect(ok(species(ancestry))).toBe(true);
    expect(ok(classes({ kind: "featureChoice", choice: "favoredEnemy", options: [{ name: "Zorps" }, { name: "Two Folk", asksNames: 2 }], level: 1, source }))).toBe(true);
  });

  it("needs a level on a class, and at least two options", () => {
    expect(ok(classes(ancestry))).toBe(false);
    expect(ok(species({ ...ancestry, options: ancestry.options.slice(0, 1) }))).toBe(false);
  });

  it("rejects repeated names, a second choice of one kind, and bad values", () => {
    const [ember, brine] = ancestry.options;
    expect(ok(species({ ...ancestry, options: [ember, { ...brine!, name: "zz ember" }] }))).toBe(false);
    expect(ok(species(ancestry, ancestry))).toBe(false);
    for (const bad of [
      { damageType: "zorp" },
      { asksNames: 5 },
      { name: "x".repeat(61) },
      { breath: { shape: "cone", lengthFeet: 12, save: "dexterity" } },
      { breath: { shape: "cone", lengthFeet: 15, widthFeet: 5, save: "dexterity" } },
    ]) {
      expect(ok(species({ ...ancestry, options: [{ ...ember!, ...bad }, brine] }))).toBe(false);
    }
  });

  it("lets a class language choice allow none, only as true", () => {
    const fact = { kind: "languageChoice", count: 1, level: 1, source };
    expect(ok(classes({ ...fact, mayHaveNone: true }))).toBe(true);
    expect(ok(classes({ ...fact, mayHaveNone: false }))).toBe(false);
  });
});
