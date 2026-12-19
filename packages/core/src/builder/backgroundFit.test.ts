import { describe, expect, it } from "vitest";
import type { AbilityKey, BackgroundFact, SkillKey } from "@table-forge/shared";
import { SkillKey as SkillKeySchema } from "@table-forge/shared";
import { SKILL_ABILITY, backgroundFitForScores, rankBackgroundsForScores } from "./index.js";

const src = { featureId: null, name: "Skill Proficiencies" };
const skill = (k: SkillKey): BackgroundFact => ({ kind: "skillProficiency", skill: k, source: src });
const mods = (o: Partial<Record<AbilityKey, number>> = {}): Record<AbilityKey, number> => ({ strength: 0, dexterity: 0, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0, ...o });

describe("SKILL_ABILITY", () => {
  it("maps every skill to an ability", () => {
    for (const k of SkillKeySchema.options) expect(SKILL_ABILITY[k as SkillKey]).toBeTruthy();
    expect(SKILL_ABILITY.athletics).toBe("strength");
    expect(SKILL_ABILITY.sleightOfHand).toBe("dexterity");
    expect(SKILL_ABILITY.religion).toBe("intelligence");
    expect(SKILL_ABILITY.animalHandling).toBe("wisdom");
    expect(SKILL_ABILITY.performance).toBe("charisma");
  });
});

describe("backgroundFitForScores", () => {
  it("is strong when every skill's modifier is +2 or more", () => {
    const fit = backgroundFitForScores([skill("stealth"), skill("insight")], mods({ dexterity: 3, wisdom: 2 }));
    expect(fit.tier).toBe("strong");
    expect(fit.score).toBe(5);
    expect(fit.reasons).toEqual(["Stealth uses Dexterity, where you have +3.", "Insight uses Wisdom, where you have +2."]);
  });
  it("is good when one skill is +2 or more but another is not", () => {
    expect(backgroundFitForScores([skill("stealth"), skill("insight")], mods({ dexterity: 2, wisdom: 0 })).tier).toBe("good");
  });
  it("is good when every skill is +1 even with none at +2", () => {
    expect(backgroundFitForScores([skill("stealth"), skill("insight")], mods({ dexterity: 1, wisdom: 1 })).tier).toBe("good");
  });
  it("is none when one skill is +1 and another +0", () => {
    expect(backgroundFitForScores([skill("stealth"), skill("insight")], mods({ dexterity: 1, wisdom: 0 })).tier).toBe("none");
  });
  it("is good for a single +1 skill and none for a single +0 skill", () => {
    expect(backgroundFitForScores([skill("athletics")], mods({ strength: 1 })).tier).toBe("good");
    expect(backgroundFitForScores([skill("athletics")], mods({ strength: 0 })).tier).toBe("none");
  });
  it("handles a negative modifier", () => {
    const fit = backgroundFitForScores([skill("athletics"), skill("arcana")], mods({ strength: -1, intelligence: 3 }));
    expect(fit.tier).toBe("good");
    expect(fit.score).toBe(2);
    expect(fit.reasons[0]).toBe("Athletics uses Strength, where you have −1.");
    expect(backgroundFitForScores([skill("athletics")], mods({ strength: -2 })).tier).toBe("none");
  });
  it("gives none and no reasons when there are no skills", () => {
    expect(backgroundFitForScores([], mods({ strength: 5 }))).toEqual({ score: 0, tier: "none", reasons: [] });
    expect(backgroundFitForScores(null, mods())).toEqual({ score: 0, tier: "none", reasons: [] });
  });
  it("ignores tools, languages and taglines", () => {
    const base = backgroundFitForScores([skill("stealth")], mods({ dexterity: 2 }));
    const more = backgroundFitForScores(
      [
        skill("stealth"),
        { kind: "toolProficiency", name: "Zz tools", itemId: null, source: src },
        { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: src },
        { kind: "languageChoice", count: 2, source: src },
        { kind: "tagline", text: "A zz tag." },
      ],
      mods({ dexterity: 2 }),
    );
    expect(more).toEqual(base);
  });
});

describe("rankBackgroundsForScores", () => {
  const items = [
    { name: "Delta", facts: [skill("athletics")] },
    { name: "Bravo", facts: [skill("stealth")] },
    { name: "Alpha", facts: [skill("acrobatics")] },
    { name: "Echo", facts: [skill("stealth"), skill("athletics")] },
    { name: "Charlie", facts: [skill("persuasion")] },
    { name: "Foxtrot", facts: undefined },
  ];
  it("sorts by tier, then score, then name", () => {
    const ranked = rankBackgroundsForScores(items, (i) => i.facts, mods({ dexterity: 3, strength: 2 }));
    expect(ranked.map((r) => r.item.name)).toEqual(["Echo", "Alpha", "Bravo", "Delta", "Charlie", "Foxtrot"]);
    expect(ranked.map((r) => r.fit.tier)).toEqual(["strong", "strong", "strong", "strong", "none", "none"]);
  });
  it("breaks ties by name", () => {
    const ranked = rankBackgroundsForScores(items, (i) => i.facts, mods({ dexterity: 2, strength: 2 }));
    expect(ranked.map((r) => r.item.name).slice(0, 4)).toEqual(["Echo", "Alpha", "Bravo", "Delta"]);
  });
  it("puts a better tier above a higher score", () => {
    const two = [
      { name: "Aaa", facts: [skill("stealth"), skill("athletics")] },
      { name: "Zzz", facts: [skill("stealth")] },
    ];
    const ranked = rankBackgroundsForScores(two, (i) => i.facts, mods({ dexterity: 2, strength: 5 }));
    expect(ranked.map((r) => r.item.name)).toEqual(["Aaa", "Zzz"]);
    const ranked2 = rankBackgroundsForScores(two, (i) => i.facts, mods({ dexterity: 2, strength: -1 }));
    expect(ranked2.map((r) => r.item.name)).toEqual(["Zzz", "Aaa"]);
  });
});
