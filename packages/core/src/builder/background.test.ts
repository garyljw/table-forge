import { describe, expect, it } from "vitest";
import type { BackgroundFact, SkillKey } from "@table-forge/shared";
import { SkillKey as SkillKeySchema } from "@table-forge/shared";
import { backgroundRuleFacts, backgroundSheetLines, goodForOf, skillName, taglineOf } from "./index.js";

const s = (name: string) => ({ featureId: null, name });
const facts: BackgroundFact[] = [
  { kind: "tagline", text: "A zz road wanderer." },
  { kind: "goodFor", items: ["Sneaking past zz guards", "Finding zz shelter"] },
  { kind: "skillProficiency", skill: "sleightOfHand", source: s("Skill Proficiencies") },
  { kind: "skillProficiency", skill: "insight", source: s("Skill Proficiencies") },
  { kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, source: s("Tool Proficiencies") },
  { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: s("Tool Proficiencies") },
  { kind: "toolChoice", count: 2, categories: ["artisansTools"], source: s("Tool Proficiencies") },
  { kind: "toolChoice", count: 1, categories: ["musicalInstrument"], source: s("Tool Proficiencies") },
  { kind: "languageChoice", count: 2, source: s("Languages") },
];

describe("background facts", () => {
  it("names every skill", () => {
    for (const k of SkillKeySchema.options) expect(skillName(k as SkillKey)).toMatch(/^[A-Z][A-Za-z ]+$/);
    expect(skillName("sleightOfHand")).toBe("Sleight of Hand");
    expect(skillName("animalHandling")).toBe("Animal Handling");
  });
  it("leaves the tagline out of the rule facts and finds it", () => {
    expect(backgroundRuleFacts(facts)).toHaveLength(7);
    expect(backgroundRuleFacts(null)).toEqual([]);
    expect(taglineOf(facts)).toBe("A zz road wanderer.");
  });
  it("finds the good-for tips, or null", () => {
    expect(goodForOf(facts)).toEqual(["Sneaking past zz guards", "Finding zz shelter"]);
    expect(goodForOf([{ kind: "tagline", text: "x" }])).toBeNull();
    expect(goodForOf(null)).toBeNull();
  });
  it("ignores goodFor in sheet lines", () => {
    const lines = backgroundSheetLines([{ kind: "goodFor", items: ["Zz things"] }]);
    expect(lines).toEqual({ skills: [], tools: [], languages: [] });
  });
  it("turns facts into sheet lines with their source", () => {
    const lines = backgroundSheetLines(facts);
    expect(lines.skills).toEqual([
      { text: "Sleight of Hand", from: "Skill Proficiencies", pending: false },
      { text: "Insight", from: "Skill Proficiencies", pending: false },
    ]);
    expect(lines.tools.map((l) => l.text)).toEqual([
      "Glowsmith's tools",
      "1 gaming set of your choice — picked later",
      "2 types of artisan's tools of your choice — picked later",
      "1 musical instrument of your choice — picked later",
    ]);
    expect(lines.tools.map((l) => l.pending)).toEqual([false, true, true, true]);
    expect(lines.languages).toEqual([{ text: "2 of your choice — picked later", from: "Languages", pending: true }]);
  });
  it("shows fixed languages, and several tool categories with the count written once", () => {
    const lines = backgroundSheetLines([
      { kind: "language", name: "Zorpish", source: s("Languages") },
      { kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], source: s("Tool Proficiencies") },
      { kind: "toolChoice", count: 2, categories: ["artisansTools", "musicalInstrument"], source: s("Tool Proficiencies") },
    ]);
    expect(lines.languages).toEqual([{ text: "Zorpish", from: "Languages", pending: false }]);
    expect(lines.tools.map((l) => l.text)).toEqual([
      "1 artisan's tool or musical instrument of your choice — picked later",
      "2 artisan's tools or musical instruments of your choice — picked later",
    ]);
  });
  it("shows picked languages instead of 'picked later', and what is still to pick", () => {
    const f = [{ kind: "languageChoice" as const, count: 2, source: s("Languages") }];
    expect(backgroundSheetLines(f, undefined, () => ["Dwarvish", "Elvish"]).languages).toEqual([
      { text: "Dwarvish", from: "Languages", pending: false },
      { text: "Elvish", from: "Languages", pending: false },
    ]);
    expect(backgroundSheetLines(f, undefined, () => ["Elvish"]).languages.map((l) => [l.text, l.pending])).toEqual([
      ["Elvish", false],
      ["1 of your choice — picked later", true],
    ]);
  });
  it("gives empty lines for no facts", () => {
    expect(backgroundSheetLines(null)).toEqual({ skills: [], tools: [], languages: [] });
  });
});
