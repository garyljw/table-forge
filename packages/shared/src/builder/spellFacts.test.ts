import { describe, expect, it } from "vitest";
import { ClassFact, RecordFacts, SpeciesFact, SpellFact } from "./facts.js";

// All ids and names are invented.
const source = { featureId: "zz_mystic_spellcasting", name: "Spellcasting" };
const src = { featureId: null, name: "Zorp Magic" };
const cls = (facts: unknown[]) => RecordFacts.safeParse({ table: "classes", recordId: "zz_mystic", documentKey: "zz-book", facts });
const spell = (facts: unknown[]) => RecordFacts.safeParse({ table: "spells", recordId: "zz_zorp-flash", documentKey: "zz-book", facts });

const known = { kind: "spellsKnown", count: 3, level: 1, source };
const prepared = { kind: "spellsPrepared", ability: "wisdom", levels: "half", level: 2, source };
const book = { kind: "spellbook", count: 4, level: 1, source };
const grant = { kind: "spellGrant", spellIds: ["zz_zorp-glow"], prepared: "cantrip" };
const choice = { kind: "spellChoice", list: "zorpist", spellLevel: 0, count: 1 };
const line = { kind: "spellLine", group: "hurt", summary: "Throw a zorp at one enemy." };

describe("spell class and species facts", () => {
  it("accepts each kind", () => {
    for (const f of [known, { ...known, list: "zorpist" }, prepared, book, { kind: "spellListAdditions", spellIds: ["zz_a", "zz_b"], level: 1, source }, { ...grant, level: 1, source }, { ...grant, includedInCount: true, level: 3, source }, { ...choice, level: 1, source }]) {
      expect(ClassFact.safeParse(f).success, JSON.stringify(f)).toBe(true);
    }
    expect(SpeciesFact.safeParse({ ...grant, ability: "charisma", source: src }).success).toBe(true);
    expect(SpeciesFact.safeParse({ ...choice, ability: "intelligence", source: src }).success).toBe(true);
  });

  it.each([
    ["no spell ids", { ...grant, spellIds: [], level: 1, source }],
    ["a spell twice", { ...grant, spellIds: ["zz_a", "zz_a"], level: 1, source }],
    ["a spell twice in additions", { kind: "spellListAdditions", spellIds: ["zz_a", "zz_a"], level: 1, source }],
    ["an unknown preparation", { ...grant, prepared: "sometimes", level: 1, source }],
    ["a count below 1", { ...choice, count: 0, level: 1, source }],
    ["a spell level above 9", { ...choice, spellLevel: 10, level: 1, source }],
    ["a list that is not a slug", { ...choice, list: "Zorp List", level: 1, source }],
    ["an unknown share", { ...prepared, levels: "third" }],
    ["no level", { kind: "spellbook", count: 4, source }],
  ])("rejects %s", (_name, fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(false);
  });

  it("allows one count of each kind per class level", () => {
    expect(cls([known, { ...known, level: 2, count: 4 }, book]).success).toBe(true);
    expect(cls([known, { ...known, count: 4 }]).success).toBe(false);
    expect(cls([prepared, prepared]).success).toBe(false);
    expect(cls([book, book]).success).toBe(false);
  });

  it("does not let a class both know and prepare", () => {
    expect(cls([known, prepared]).success).toBe(false);
  });
});

describe("good picks", () => {
  const picks = { kind: "suggestedSpells", spellLevel: 0, spellIds: ["zz_a", "zz_b"] };

  it("allows one list per spell level on a class", () => {
    expect(cls([picks, { ...picks, spellLevel: 1 }]).success).toBe(true);
    expect(cls([picks, picks]).success).toBe(false);
  });

  it.each([
    ["no spells", { ...picks, spellIds: [] }],
    ["a spell twice", { ...picks, spellIds: ["zz_a", "zz_a"] }],
    ["a level above 9", { ...picks, spellLevel: 10 }],
  ])("rejects %s", (_name, fact) => {
    expect(ClassFact.safeParse(fact).success).toBe(false);
  });
});

describe("spell facts", () => {
  it("accepts one spell line", () => {
    expect(spell([line]).success).toBe(true);
    expect(spell([]).success).toBe(true);
  });

  it.each([
    ["an empty summary", { ...line, summary: "  " }],
    ["a summary over 90 characters", { ...line, summary: "z".repeat(91) }],
    ["an unknown group", { ...line, group: "sing" }],
    ["another kind", { ...grant }],
  ])("rejects %s", (_name, fact) => {
    expect(SpellFact.safeParse(fact).success).toBe(false);
  });

  it("rejects two spell lines, and a spell line on a class", () => {
    expect(spell([line, line]).success).toBe(false);
    expect(cls([line]).success).toBe(false);
  });
});

describe("a spell's conditions", () => {
  const causes = { kind: "spellCondition", condition: "prone", effect: "causes" };

  it("accepts several beside the line, with or without a note", () => {
    expect(spell([line, causes, { kind: "spellCondition", condition: "charmed", effect: "protects", note: " While it lasts. " }]).success).toBe(true);
  });

  it.each([
    ["an unknown condition", { ...causes, condition: "zorped" }],
    ["an unknown effect", { ...causes, effect: "cures" }],
    ["no effect", { kind: "spellCondition", condition: "prone" }],
    ["an empty note", { ...causes, note: "  " }],
    ["a long note", { ...causes, note: "z".repeat(91) }],
  ])("rejects %s", (_name, fact) => {
    expect(SpellFact.safeParse(fact).success).toBe(false);
  });

  it("allows each condition once, and only on a spell", () => {
    expect(spell([causes, { ...causes, effect: "protects" }]).success).toBe(false);
    expect(cls([causes]).success).toBe(false);
  });
});
