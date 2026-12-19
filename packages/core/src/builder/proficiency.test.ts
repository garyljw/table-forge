import { describe, expect, it } from "vitest";
import type { BackgroundFact, ClassFact, SpeciesFact } from "@table-forge/shared";
import { pendingSkillChoices, proficiencyBonus, savingThrows, skillTotals, type Modifiers } from "./index.js";

const s = (name: string) => ({ featureId: null, name });
const mods: Modifiers = { strength: 3, dexterity: -1, constitution: 0, intelligence: 1, wisdom: 2, charisma: -2 };

describe("proficiencyBonus", () => {
  it("follows the standard table at its edges", () => {
    expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(proficiencyBonus)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
  });
  it("rejects levels outside 1 to 20 and fractions", () => {
    for (const bad of [0, 21, -1, 2.5, Number.NaN]) expect(() => proficiencyBonus(bad)).toThrow(RangeError);
  });
});

describe("savingThrows", () => {
  const facts: ClassFact[] = [
    { kind: "savingThrowProficiency", ability: "strength", level: 1, source: s("Proficiencies") },
    { kind: "savingThrowProficiency", ability: "charisma", level: 1, source: s("Proficiencies") },
    { kind: "savingThrowProficiency", ability: "wisdom", level: 5, source: s("Late") },
  ];
  it("adds the bonus to proficient saves only, in ability order", () => {
    const r = savingThrows(mods, facts, 1);
    expect(r.map((x) => x.ability)).toEqual(["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]);
    expect(r[0]).toEqual({ ability: "strength", modifier: 3, proficient: true, total: 5, source: "Proficiencies" });
    expect(r[1]).toMatchObject({ proficient: false, total: -1, source: null });
    expect(r[5]).toMatchObject({ proficient: true, total: 0 });
  });
  it("respects the level of a fact", () => {
    expect(savingThrows(mods, facts, 1)[4]!.proficient).toBe(false);
    expect(savingThrows(mods, facts, 5)[4]).toMatchObject({ proficient: true, total: 5 });
  });
  it("makes nobody proficient without a class", () => {
    for (const facts2 of [null, undefined, []]) expect(savingThrows(mods, facts2, 1).some((x) => x.proficient)).toBe(false);
  });
  it("ignores facts that are not saving throws (so passing a subclass's facts gives nothing)", () => {
    const sub: ClassFact[] = [{ kind: "skillProficiency", skill: "stealth", level: 1, source: s("Zz") }];
    expect(savingThrows(mods, sub, 1).some((x) => x.proficient)).toBe(false);
  });
});

describe("skillTotals", () => {
  const bg: BackgroundFact[] = [
    { kind: "skillProficiency", skill: "insight", source: s("Skill Proficiencies") },
    { kind: "skillProficiency", skill: "stealth", source: s("Skill Proficiencies") },
  ];
  const race: SpeciesFact[] = [{ kind: "skillProficiency", skill: "stealth", source: s("Zz Senses") }, { kind: "skillProficiency", skill: "athletics", source: s("Zz Might") }];
  const cls: ClassFact[] = [
    { kind: "skillProficiency", skill: "history", level: 1, source: s("Zz Lore") },
    { kind: "skillProficiency", skill: "nature", level: 3, source: s("Late Lore") },
  ];
  const src = { background: { name: "Wayfarer", facts: bg }, species: [{ name: "Rockfolk", facts: race }], classes: [{ name: "Brawler", facts: cls }] };

  it("lists 18 skills A-Z with ability, modifier and total", () => {
    const r = skillTotals(mods, {}, 1);
    expect(r).toHaveLength(18);
    expect(r.map((x) => x.skill)).toEqual([...r.map((x) => x.skill)].sort());
    const stealth = r.find((x) => x.skill === "stealth")!;
    expect(stealth).toMatchObject({ ability: "dexterity", modifier: -1, proficient: false, total: -1, sources: [] });
  });
  it("adds the bonus for fixed grants from background, species and class", () => {
    const r = Object.fromEntries(skillTotals(mods, src, 1).map((x) => [x.skill, x]));
    expect(r.insight).toMatchObject({ proficient: true, total: 4 });
    expect(r.athletics).toMatchObject({ proficient: true, total: 5 });
    expect(r.history).toMatchObject({ proficient: true, total: 3 });
    expect(r.insight!.sources).toEqual([{ from: "background", owner: "Wayfarer", feature: "Skill Proficiencies" }]);
  });
  it("counts a skill granted twice once, and lists both sources", () => {
    const stealth = skillTotals(mods, src, 1).find((x) => x.skill === "stealth")!;
    expect(stealth.total).toBe(1);
    expect(stealth.sources.map((g) => g.from)).toEqual(["background", "species"]);
  });
  it("filters class grants by level", () => {
    expect(skillTotals(mods, src, 1).find((x) => x.skill === "nature")!.proficient).toBe(false);
    expect(skillTotals(mods, src, 3).find((x) => x.skill === "nature")!.proficient).toBe(true);
  });
  it("copes with records that have no facts", () => {
    const r = skillTotals(mods, { background: { name: "X", facts: null }, species: [{ name: "Y", facts: undefined }] }, 1);
    expect(r.some((x) => x.proficient)).toBe(false);
  });
});

describe("pendingSkillChoices", () => {
  const classes = [
    {
      name: "Brawler",
      facts: [
        { kind: "skillChoice", count: 2, from: ["athletics", "history", "nature"], expertise: false, level: 1, source: s("Proficiencies") },
        { kind: "expertiseChoice", count: 2, includeThievesTools: true, level: 1, source: s("Mastery") },
        { kind: "expertiseChoice", count: 2, includeThievesTools: false, level: 6, source: s("Late Mastery") },
      ] as ClassFact[],
    },
    { name: "Stonefist", facts: [{ kind: "skillChoice", count: 1, from: "any", expertise: false, level: 3, source: s("Zz") }] as ClassFact[] },
  ];
  const species = [{ name: "Drifter", facts: [{ kind: "skillChoice", count: 1, from: "any", expertise: false, source: s("Zz Skill") }] as SpeciesFact[] }];
  it("lists the unmade choices with counts and sources, filtered by level", () => {
    const p = pendingSkillChoices({ classes, species }, 1);
    expect(p).toEqual([
      { kind: "skill", from: "species", owner: "Drifter", feature: "Zz Skill", count: 1, options: "any", includeThievesTools: false },
      { kind: "skill", from: "class", owner: "Brawler", feature: "Proficiencies", count: 2, options: ["athletics", "history", "nature"], includeThievesTools: false },
      { kind: "expertise", from: "class", owner: "Brawler", feature: "Mastery", count: 2, options: "any", includeThievesTools: true },
    ]);
    expect(pendingSkillChoices({ classes, species }, 6)).toHaveLength(5);
  });
  it("is empty with no sources", () => {
    expect(pendingSkillChoices({}, 1)).toEqual([]);
  });
});
