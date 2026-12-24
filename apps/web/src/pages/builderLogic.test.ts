import { describe, expect, it } from "vitest";
import { allowedBackgrounds, backgroundCards, backgroundChips, backgroundMatchState, classChips, raceChips, subclassAtLevel1, splitRecommended, abilityTotals, formatModifier, type Card, type ClassOption, subclassWord } from "./builderLogic.js";
import type { SpeciesIncreases } from "@table-forge/core";
import type { AbilityKey, BuilderOptionsResponse } from "@table-forge/shared";

const card = (name: string, extra: Partial<Card> = {}): Card => ({ key: name, name, chips: [], fit: null, noFacts: false, primary: name, secondary: null, ...extra });
const fit = (tier: "strong" | "none") => ({ score: 1, tier, flexible: false, reasons: [] });

describe("builder chips and grouping", () => {
  it("makes race chips from increases only", () => {
    expect(raceChips(null)).toEqual([]);
    expect(raceChips({ fixed: [{ ability: "constitution", amount: 2, sources: [] }], choices: [{ count: 2, amount: 1, excludes: [], source: { featureId: null, name: "x" } }] })).toEqual(["+2 Constitution", "Flexible: +1 ×2"]);
  });

  it("makes class chips, and none when nothing is recorded", () => {
    const cls = { summary: { hitDice: "D8" }, primaryAbilities: ["Strength", "Dexterity"] } as unknown as ClassOption;
    expect(classChips(cls, null)).toEqual(["d8", "Main: Strength, Dexterity"]);
    const one = { summary: { hitDice: "D6" }, primaryAbilities: ["Intelligence"] } as unknown as ClassOption;
    expect(classChips(one, null)).toEqual(["d6", "Main: Intelligence"]);
    const or = { summary: { hitDice: "D10" }, primaryAbilities: ["Strength", "Dexterity"], primaryAbilitiesJoin: "or" } as unknown as ClassOption;
    expect(classChips(or, null)).toEqual(["d10", "Main: Strength or Dexterity"]);
    const and = { summary: { hitDice: "D10" }, primaryAbilities: ["Strength", "Charisma"], primaryAbilitiesJoin: "and" } as unknown as ClassOption;
    expect(classChips(and, null)).toEqual(["d10", "Main: Strength and Charisma"]);
    const three = { summary: { hitDice: "D10" }, primaryAbilities: ["Strength", "Dexterity", "Charisma"], primaryAbilitiesJoin: "or" } as unknown as ClassOption;
    expect(classChips(three, null)).toEqual(["d10", "Main: Strength, Dexterity or Charisma"]);
    const none = { summary: { hitDice: "D6" }, primaryAbilities: [] } as unknown as ClassOption;
    expect(classChips(none, null)).toEqual(["d6"]);
    const fighting = { mainAttack: { style: "melee weapons" }, spellcasting: { role: "none" } } as never;
    expect(classChips(cls, fighting, false)).toEqual(["Melee weapons", "No spells"]);
  });

  it("puts recommended cards first and no-facts cards last", () => {
    const { recommended, others } = splitRecommended([card("a", { noFacts: true }), card("b", { fit: fit("none") }), card("c", { fit: fit("strong") })]);
    expect(recommended.map((c) => c.name)).toEqual(["c"]);
    expect(others.map((c) => c.name)).toEqual(["b", "a"]);
  });
});

describe("subclassAtLevel1", () => {
  const withLevel = (level: number | null) =>
    ({ facts: level === null ? [] : [{ kind: "subclassChoice", level, source: { featureId: null, name: "x" } }] }) as unknown as ClassOption;
  it("is true only when the recorded subclass choice is at level 1", () => {
    expect(subclassAtLevel1(withLevel(1))).toBe(true);
    expect(subclassAtLevel1(withLevel(2))).toBe(false);
    expect(subclassAtLevel1(withLevel(3))).toBe(false);
  });
  it("is false when nothing is recorded", () => {
    expect(subclassAtLevel1(withLevel(null))).toBe(false);
    expect(subclassAtLevel1({ facts: null } as unknown as ClassOption)).toBe(false);
  });
});

describe("ability totals", () => {
  const inc = (fixed: { ability: AbilityKey; amount: number }[]): SpeciesIncreases => ({ fixed: fixed.map((f) => ({ ...f, sources: [] })), choices: [] });
  it("starts every ability at 8 with modifier -1, in sheet order", () => {
    const t = abilityTotals(Array(6).fill(8), null);
    expect(t.map((x) => x.ability)).toEqual(["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]);
    expect(t.every((x) => x.total === 8 && x.bonus === 0 && x.modifier === -1)).toBe(true);
  });
  it("adds the fixed increases, and nothing for choices that are not picked", () => {
    const t = abilityTotals(Array(6).fill(8), { fixed: [{ ability: "strength", amount: 2, sources: [] }], choices: [{ amount: 1, count: 2, excludes: [], source: { featureId: null, name: "x" } }] } as unknown as SpeciesIncreases);
    expect(t[0]).toMatchObject({ total: 10, bonus: 2, modifier: 0 });
    expect(t[1]).toMatchObject({ total: 8, bonus: 0 });
  });
  it("adds valid chosen increases on top of fixed ones and reports them separately", () => {
    const inc: SpeciesIncreases = { fixed: [{ ability: "charisma", amount: 2, sources: [] }], choices: [{ amount: 1, count: 2, excludes: ["charisma"], source: { featureId: null, name: "x" } }] };
    const t = abilityTotals(Array(6).fill(8), inc, [["dexterity", "constitution", "strength"]]);
    expect(t.map((x) => x.total)).toEqual([8, 9, 9, 8, 8, 10]);
    expect(t[1]).toMatchObject({ bonus: 1, chosen: 1 });
    expect(t[5]).toMatchObject({ bonus: 2, chosen: 0 });
  });
  it("ignores excluded, duplicate and unknown picks", () => {
    const inc: SpeciesIncreases = { fixed: [], choices: [{ amount: 1, count: 2, excludes: ["charisma"], source: { featureId: null, name: "x" } }] };
    const t = abilityTotals(Array(6).fill(8), inc, [["charisma", "wisdom", "wisdom", "nope"]]);
    expect(t.map((x) => x.total)).toEqual([8, 8, 8, 8, 9, 8]);
  });
  it("sums increases to the same ability", () => {
    const t = abilityTotals(Array(6).fill(8), inc([{ ability: "dexterity", amount: 2 }, { ability: "dexterity", amount: 1 }]));
    expect(t[1]).toMatchObject({ total: 11, bonus: 3, modifier: 0 });
  });
  it("gives a modifier for a very low total without throwing", () => {
    const inc = { fixed: [{ ability: "strength", amount: -2, sources: [] }], choices: [] } as never;
    expect(abilityTotals([1, 8, 8, 8, 8, 8], inc)[0]).toMatchObject({ total: -1, modifier: -6 });
  });
  it("formats modifiers with a plus or a true minus", () => {
    expect(formatModifier(0)).toBe("+0");
    expect(formatModifier(2)).toBe("+2");
    expect(formatModifier(-1)).toBe("−1");
  });
});

describe("backgrounds", () => {
  const src = { featureId: null, name: "Skill Proficiencies" };
  const bg = (id: string, name: string, facts: unknown, documentKey = "phb-2014") => ({ summary: { id, documentKey, name }, facts }) as BuilderOptionsResponse["backgrounds"][number];
  const options = {
    classes: [],
    species: [],
    packs: [],
    backgrounds: [
      bg("zz_b", "Beta", null),
      bg("zz_c", "Gamma", [{ kind: "skillProficiency", skill: "sleightOfHand", source: src }, { kind: "skillProficiency", skill: "insight", source: src }, { kind: "tagline", text: "A zz gamma." }, { kind: "goodFor", items: ["Zz sneaking", "Zz finding shelter"] }]),
      bg("zz_a", "Alpha", [{ kind: "languageChoice", count: 1, source: src }]),
      bg("zz_x", "Outside", null, "zz-other"),
    ],
  } as BuilderOptionsResponse;

  it("limits the list to the builder's documents", () => {
    expect(allowedBackgrounds(options).map((b) => b.summary.id)).toEqual(["zz_b", "zz_c", "zz_a"]);
  });
  it("makes chips from fixed skills only", () => {
    expect(backgroundChips(options.backgrounds[1]!)).toEqual(["Sleight of Hand", "Insight"]);
    expect(backgroundChips(options.backgrounds[0]!)).toEqual([]);
  });
  it("orders cards by name with records that have no facts last, and carries the tagline", () => {
    const cards = backgroundCards(options);
    expect(cards.map((c) => c.name)).toEqual(["Alpha", "Gamma", "Beta"]);
    expect(cards.map((c) => c.noFacts)).toEqual([false, false, true]);
    expect(cards[1]!.tagline).toBe("A zz gamma.");
    expect(cards[1]!.goodFor).toEqual(["Zz sneaking", "Zz finding shelter"]);
    expect(cards[0]!.goodFor).toBeUndefined();
    expect(cards[2]!.goodFor).toBeUndefined();
    expect(cards.every((c) => c.fit === null)).toBe(true);
  });

  describe("matching", () => {
    const mods = (o: Partial<Record<AbilityKey, number>> = {}) => ({ strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0, ...o });
    const skill = (k: string) => ({ kind: "skillProficiency", skill: k, source: src });
    const ranked = {
      classes: [],
      species: [],
      packs: [],
      backgrounds: [
        bg("zz_none", "Nofacts", null),
        bg("zz_lang", "Linguist", [{ kind: "languageChoice", count: 1, source: src }]),
        bg("zz_str", "Brawny", [skill("athletics")]),
        bg("zz_dex", "Nimble", [skill("stealth")]),
        bg("zz_mix", "Mixed", [skill("athletics"), skill("stealth")]),
        bg("zz_x", "Outside", [skill("stealth")], "zz-other"),
      ],
    } as BuilderOptionsResponse;

    it("keeps the plain order when there are no modifiers", () => {
      expect(backgroundCards(ranked, null).map((c) => c.name)).toEqual(["Brawny", "Linguist", "Mixed", "Nimble", "Nofacts"]);
      expect(backgroundCards(ranked).every((c) => c.fit === null)).toBe(true);
    });
    it("ranks by tier then score then name, with records without facts last and no fit", () => {
      const cards = backgroundCards(ranked, mods({ dexterity: 3, strength: 2 }));
      expect(cards.map((c) => c.name)).toEqual(["Mixed", "Nimble", "Brawny", "Linguist", "Nofacts"]);
      expect(cards.map((c) => c.fit?.tier ?? null)).toEqual(["strong", "strong", "strong", "none", null]);
      expect(cards[0]!.fit!.reasons).toEqual(["Athletics uses Strength, where you have +2.", "Stealth uses Dexterity, where you have +3."]);
      expect(cards[4]!.noFacts).toBe(true);
    });
    it("splits into recommended and others", () => {
      const { recommended, others } = splitRecommended(backgroundCards(ranked, mods({ dexterity: 2, strength: -1 })));
      expect(recommended.map((c) => c.name)).toEqual(["Nimble", "Mixed"]);
      expect(others.map((c) => c.name)).toEqual(["Linguist", "Brawny", "Nofacts"]);
    });
    it("decides when to rank", () => {
      expect(backgroundMatchState(false, mods({ dexterity: 3 }))).toEqual({ modifiers: null, hint: "Pick a class to see which backgrounds suit it." });
      const level = mods({ strength: -1, dexterity: -1, constitution: -1, intelligence: -1, wisdom: -1, charisma: -1 });
      expect(backgroundMatchState(true, level, true)).toEqual({ modifiers: null, hint: "Set your ability scores to see which backgrounds suit them." });
      expect(backgroundMatchState(true, level, false)).toEqual({ modifiers: null, hint: "Your ability scores are all level, so every background suits them equally." });
      expect(backgroundMatchState(true, null).modifiers).toBeNull();
      const m = mods({ dexterity: 1 });
      expect(backgroundMatchState(true, m)).toEqual({ modifiers: m, hint: null });
    });
  });
});

describe("what a class calls its subclass", () => {
  const asks = (name: string) => ({ facts: [{ kind: "subclassChoice", level: 1, source: { featureId: null, name } }] }) as unknown as ClassOption;

  it("is the last word of the feature that asks, in lower case", () => {
    expect(subclassWord(asks("Zorp Domain"))).toBe("domain");
    expect(subclassWord(asks("Oozy Otherworldly Patron"))).toBe("patron");
    expect(subclassWord({ facts: [] } as unknown as ClassOption)).toBe("subclass");
    expect(subclassWord(null)).toBe("subclass");
  });
});
