import { describe, expect, it } from "vitest";
import type { BackgroundFact, ClassFact, SpeciesFact } from "@table-forge/shared";
import { builderChoices, checkPicks, encodePicks, fixedGrants, fixedLanguageGrants, fixedToolGrants, parsePicks, pickedSkills, pruneOrphans, skillTotals, LANGUAGES, TOOLS_BY_CATEGORY, type ChoiceSources, type Modifiers } from "./index.js";

const s = (name: string) => ({ featureId: null, name });
const mods: Modifiers = { strength: 0, dexterity: 3, constitution: 0, intelligence: 1, wisdom: 0, charisma: 0 };

const clsFacts: ClassFact[] = [
  { kind: "tagline", text: "A zz class." },
  { kind: "skillProficiency", skill: "stealth", level: 1, source: s("Proficiencies") },
  { kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], level: 1, source: s("Proficiencies") },
  { kind: "expertiseChoice", count: 2, includeThievesTools: true, level: 1, source: s("Zz Mastery") },
  { kind: "skillChoice", count: 2, from: ["acrobatics", "athletics", "insight"], expertise: false, level: 1, source: s("Proficiencies") },
  { kind: "skillChoice", count: 1, from: "any", expertise: true, level: 3, source: s("Late Lore") },
  { kind: "toolProficiency", name: "Thieves' tools", itemId: null, level: 1, source: s("Proficiencies") },
];
const raceFacts: SpeciesFact[] = [
  { kind: "toolChoiceFromList", count: 1, options: [{ name: "Zz kit", itemId: null }, { name: "Brine set", itemId: null }], source: s("Zz Training") },
  { kind: "languageChoice", count: 1, source: s("Languages") },
  { kind: "skillProficiency", skill: "insight", source: s("Zz Senses") },
];
const bgFacts: BackgroundFact[] = [
  { kind: "skillProficiency", skill: "insight", source: s("Skill Proficiencies") },
  { kind: "skillProficiency", skill: "stealth", source: s("Skill Proficiencies") },
  { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: s("Tool Proficiencies") },
];
const src: ChoiceSources = {
  cls: { id: "zz_cls", name: "Prowler", facts: clsFacts },
  race: { id: "zz_race", name: "Rockfolk", facts: raceFacts },
  background: { id: "zz_bg", name: "Wayfarer", facts: bgFacts },
};

describe("builderChoices", () => {
  const list = builderChoices(src, 1);
  const byId = Object.fromEntries(list.map((c) => [c.id, c]));

  it("uses stable ids from the record id and fact index", () => {
    expect(list.map((c) => c.id)).toEqual(["zz_cls#2", "zz_cls#3", "zz_cls#4", "zz_race#0", "zz_race#1", "zz_bg#2", "dup#insight", "dup#stealth"]);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
    expect(builderChoices(src, 1).map((c) => c.id)).toEqual(list.map((c) => c.id));
  });
  it("tool choices sit in their owner's step with the union of the categories", () => {
    const t = byId["zz_cls#2"]!;
    expect(t).toMatchObject({ kind: "tool", step: "class", count: 1, ownerRole: "class", ownerName: "Prowler" });
    expect(t.options).toEqual([...TOOLS_BY_CATEGORY.artisansTools, ...TOOLS_BY_CATEGORY.musicalInstrument]);
    expect(byId["zz_bg#2"]).toMatchObject({ kind: "tool", step: "background", options: TOOLS_BY_CATEGORY.gamingSet });
  });
  it("a tool list choice is offered in the race step with only its options", () => {
    expect(byId["zz_race#0"]).toMatchObject({ kind: "tool", step: "race", options: ["Zz kit", "Brine set"] });
  });
  it("skill, expertise and language choices go to the skills step", () => {
    expect(byId["zz_cls#4"]).toMatchObject({ kind: "skill", step: "skills", options: ["acrobatics", "athletics", "insight"] });
    expect(byId["zz_cls#3"]).toMatchObject({ kind: "expertise", step: "skills", count: 2 });
    expect(byId["zz_race#1"]).toMatchObject({ kind: "language", step: "skills", options: LANGUAGES.map((l) => l.name) });
  });
  it("expertise options include thieves' tools only when allowed", () => {
    expect(byId["zz_cls#3"]!.options).toContain("thievesTools");
    const none = builderChoices({ cls: { id: "c", name: "C", facts: [{ kind: "expertiseChoice", count: 1, includeThievesTools: false, level: 1, source: s("X") }] } }, 1);
    expect(none[0]!.options).not.toContain("thievesTools");
    expect(none[0]!.options).toHaveLength(18);
  });
  it("leaves out class facts above the level", () => {
    expect(list.some((c) => c.sourceName === "Late Lore")).toBe(false);
    const l3 = builderChoices(src, 3);
    expect(l3.find((c) => c.sourceName === "Late Lore")).toMatchObject({ id: "zz_cls#5", expertise: true, options: expect.arrayContaining(["arcana"]) });
  });
  it("adds a replacement skill choice for each duplicate fixed grant", () => {
    expect(byId["dup#insight"]).toMatchObject({ kind: "skill", step: "skills", count: 1, sourceName: "Duplicate proficiency", ownerName: "Wayfarer", ownerRole: "background" });
    expect(byId["dup#insight"]!.options).toHaveLength(18);
    expect(byId["dup#stealth"]!.ownerName).toBe("Wayfarer");
  });
  it("a duplicate between race and class is owned by the later source", () => {
    const l = builderChoices({ cls: { id: "c", name: "C", facts: [{ kind: "skillProficiency", skill: "nature", level: 1, source: s("P") }] }, race: { id: "r", name: "R", facts: [{ kind: "skillProficiency", skill: "nature", source: s("T") }] } }, 1);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: "dup#nature", ownerName: "C", ownerRole: "class" });
  });
  it("copes with no facts", () => {
    expect(builderChoices({ cls: { id: "c", name: "C", facts: null }, race: null }, 1)).toEqual([]);
    expect(builderChoices({}, 1)).toEqual([]);
  });
});

describe("encodePicks and parsePicks", () => {
  it("round-trips, including awkward characters", () => {
    const picks = { "zz_bg#2": ["Playing card set"], "dup#stealth": ["Thieves' tools", "Pan flute"] };
    expect(parsePicks(encodePicks(picks))).toEqual(picks);
  });
  it("leaves out empty choices", () => {
    expect(encodePicks({ a: [], b: ["x"] })).toBe("b=x");
    expect(encodePicks({})).toBe("");
  });
  it("junk parses to empty and never throws", () => {
    for (const junk of ["", null, undefined, ";;;", "=", "a", "a=", "=b", "%E0%A4%A=1", "a=%", ",,,"]) expect(() => parsePicks(junk)).not.toThrow();
    expect(parsePicks("junk")).toEqual({});
    expect(parsePicks("a=%")).toEqual({});
    expect(parsePicks("ok=1;bad=%;also=2")).toEqual({ ok: ["1"], also: ["2"] });
  });
});

describe("checkPicks", () => {
  const choices = builderChoices(src, 1);
  const fixed = fixedGrants(src, 1);
  const check = (picks: Record<string, string[]>) => checkPicks(choices, picks, fixed);

  it("is complete only with exactly count valid picks", () => {
    expect(check({})["zz_bg#2"]).toEqual({ picks: [], problems: [], valid: [], complete: false });
    expect(check({ "zz_bg#2": ["Dice set"] })["zz_bg#2"]).toEqual({ picks: ["Dice set"], problems: [], valid: ["Dice set"], complete: true });
    expect(check({ "zz_cls#4": ["athletics"] })["zz_cls#4"]!.complete).toBe(false);
    expect(check({ "zz_cls#4": ["athletics", "acrobatics"] })["zz_cls#4"]!.complete).toBe(true);
  });
  it("flags notAnOption without dropping the pick", () => {
    const r = check({ "zz_bg#2": ["Lute"] })["zz_bg#2"]!;
    expect(r.picks).toEqual(["Lute"]);
    expect(r.problems).toEqual([{ value: "Lute", reason: "notAnOption" }]);
    expect(r.complete).toBe(false);
  });
  it("flags pickedTwice", () => {
    const r = check({ "zz_cls#4": ["athletics", "athletics"] })["zz_cls#4"]!;
    expect(r.problems).toEqual([{ value: "athletics", reason: "pickedTwice" }]);
  });
  it("flags alreadyHave against a fixed grant, and against an earlier choice", () => {
    expect(check({ "zz_cls#4": ["insight", "athletics"] })["zz_cls#4"]!.problems).toEqual([{ value: "insight", reason: "alreadyHave" }]);
    const r = check({ "zz_cls#4": ["athletics", "acrobatics"], "dup#insight": ["athletics"] });
    expect(r["zz_cls#4"]!.problems).toEqual([]);
    expect(r["dup#insight"]!.problems).toEqual([{ value: "athletics", reason: "alreadyHave" }]);
    // Tools too: the thieves' tools the class gives outright cannot be picked again.
    const t = checkPicks([{ id: "t", step: "class", kind: "tool", count: 1, options: ["Thieves' tools", "Lute"], ownerName: "x", ownerRole: "class", sourceName: "y" }], { t: ["Thieves' tools"] }, fixed);
    expect(t.t!.problems).toEqual([{ value: "Thieves' tools", reason: "alreadyHave" }]);
  });
  it("flags notProficient expertise, counting skill picks", () => {
    const bad = check({ "zz_cls#3": ["arcana", "stealth"] })["zz_cls#3"]!;
    expect(bad.problems).toEqual([{ value: "arcana", reason: "notProficient" }]);
    const ok = check({ "zz_cls#4": ["athletics", "acrobatics"], "zz_cls#3": ["athletics", "thievesTools"] })["zz_cls#3"]!;
    expect(ok.problems).toEqual([]);
    expect(ok.complete).toBe(true);
  });
  it("thieves' tools expertise needs the tools", () => {
    const noTools = builderChoices({ cls: { id: "c", name: "C", facts: [{ kind: "expertiseChoice", count: 1, includeThievesTools: true, level: 1, source: s("X") }] } }, 1);
    expect(checkPicks(noTools, { "c#0": ["thievesTools"] }, { skills: [], tools: [], languages: [] })["c#0"]!.problems).toEqual([{ value: "thievesTools", reason: "notProficient" }]);
  });
});

describe("only valid picks count", () => {
  const choices = builderChoices(src, 1);
  const ck = (p: Record<string, string[]>) => checkPicks(choices, p, fixedGrants(src, 1));
  it("lists the valid picks, at most count, and leaves flagged ones out", () => {
    expect(ck({ "zz_cls#4": ["insight", "athletics", "acrobatics", "athletics"] })["zz_cls#4"]!.valid).toEqual(["athletics", "acrobatics"]);
    expect(ck({ "zz_bg#2": ["Dice set", "Playing card set"] })["zz_bg#2"]).toMatchObject({ valid: ["Dice set"], complete: false });
  });
  it("an already-had skill pick adds no source, and over-count picks are not granted", () => {
    const p = pickedSkills(choices, ck({ "zz_cls#4": ["insight", "athletics"], "dup#stealth": ["athletics"] }));
    expect(p.skills.map((x) => x.skill)).toEqual(["athletics"]);
    const over = pickedSkills(choices, ck({ "zz_cls#4": ["athletics", "acrobatics", "insight"] }));
    expect(over.skills.map((x) => x.skill)).toEqual(["athletics", "acrobatics"]);
  });
  it("a fixed tool picked again is flagged, not granted", () => {
    const c = builderChoices({ ...src, background: { id: "b", name: "B", facts: [{ kind: "toolChoice", count: 1, categories: ["artisansTools"], source: s("T") }] } }, 1);
    const r = checkPicks(c, { "b#0": ["Smith's tools"] }, { skills: [], tools: ["Smith's tools"], languages: [] });
    expect(r["b#0"]).toMatchObject({ valid: [], complete: false });
  });
  it("expertise sees valid skill picks whatever the list order", () => {
    const rev = [...choices].reverse();
    const r = checkPicks(rev, { "zz_cls#4": ["athletics", "acrobatics"], "zz_cls#3": ["athletics", "thievesTools"] }, fixedGrants(src, 1));
    expect(r["zz_cls#3"]!.problems).toEqual([]);
  });
  it("expertise does not count a flagged skill pick as proficiency", () => {
    // arcana is not an option of the class skill choice, so picking it there gives nothing to double.
    const r = ck({ "zz_cls#4": ["arcana", "athletics"], "zz_cls#3": ["arcana"] });
    expect(r["zz_cls#3"]!.problems).toEqual([{ value: "arcana", reason: "notProficient" }]);
  });
});

describe("tool list choices use the owner's step", () => {
  it("race, subrace and (cast) background owners", () => {
    const f = [{ kind: "toolChoiceFromList", count: 1, options: [{ name: "A", itemId: null }, { name: "B", itemId: null }], source: s("L") }] as never;
    expect(builderChoices({ subrace: { id: "sr", name: "Sub", facts: f } }, 1)[0]).toMatchObject({ step: "race", ownerRole: "subrace" });
    expect(builderChoices({ background: { id: "bg", name: "Bg", facts: f } }, 1)[0]).toMatchObject({ step: "background", ownerRole: "background" });
  });
});

describe("pruneOrphans", () => {
  it("removes picks of choices that no longer exist, and nothing else", () => {
    const choices = builderChoices(src, 1);
    const picks = { "zz_bg#2": ["Lute"], "old_bg#2": ["Dice set"] };
    expect(pruneOrphans(choices, picks)).toEqual({ "zz_bg#2": ["Lute"] });
  });
});

describe("fixed grants", () => {
  it("lists skills, tools and languages the records give outright", () => {
    expect(fixedGrants(src, 1)).toEqual({ skills: ["insight", "stealth"], tools: ["Thieves' tools"], languages: [] });
    expect(fixedToolGrants(src, 1)).toEqual([{ name: "Thieves' tools", ownerName: "Prowler", ownerRole: "class", sourceName: "Proficiencies" }]);
  });
});

describe("skillTotals with picks", () => {
  const choices = builderChoices(src, 1);
  const ck = (p: Record<string, string[]>) => checkPicks(choices, p, fixedGrants(src, 1));
  const picks = { "zz_cls#4": ["athletics", "acrobatics"], "zz_cls#3": ["athletics", "stealth"], "dup#insight": ["perception"] };
  const picked = pickedSkills(choices, checkPicks(choices, picks, fixedGrants(src, 1)));
  const r = Object.fromEntries(skillTotals(mods, { background: { name: "Wayfarer", facts: bgFacts }, classes: [{ name: "Prowler", facts: clsFacts }] }, 1, picked).map((x) => [x.skill, x]));

  it("picked skills are proficient with the choice as source", () => {
    expect(r.athletics).toMatchObject({ proficient: true, total: 2 + 2 });
    expect(r.athletics!.sources).toEqual([{ from: "class", owner: "Prowler", feature: "Proficiencies" }]);
    expect(r.perception).toMatchObject({ proficient: true, expert: false });
    expect(pickedSkills(choices, ck({ "dup#insight": ["perception"] })).skills[0]).toMatchObject({ owner: "Wayfarer", feature: "Duplicate proficiency" });
  });
  it("expertise doubles the proficiency bonus, with its sources listed", () => {
    expect(r.stealth).toMatchObject({ proficient: true, expert: true, modifier: 3, total: 3 + 2 + 2 });
    expect(r.stealth!.expertiseSources).toEqual([{ from: "class", owner: "Prowler", feature: "Zz Mastery" }]);
    expect(r.athletics).toMatchObject({ expert: true });
  });
  it("expertise on a skill you are not proficient in does nothing", () => {
    const p = pickedSkills(choices, ck({ "zz_cls#3": ["arcana"] }));
    const x = skillTotals(mods, {}, 1, p).find((k) => k.skill === "arcana")!;
    expect(x).toMatchObject({ proficient: false, expert: false, total: 1 });
  });
  it("ignores picks that are not options, and thieves' tools", () => {
    expect(pickedSkills(choices, ck({ "zz_cls#4": ["arcana"], "zz_cls#3": ["thievesTools"] }))).toEqual({ skills: [], expertise: [] });
  });
  it("a skill choice flagged for expertise gives both", () => {
    const l3 = builderChoices(src, 3);
    const p = pickedSkills(l3, checkPicks(l3, { "zz_cls#5": ["arcana"] }, fixedGrants(src, 3)));
    expect(p.skills).toHaveLength(1);
    expect(p.expertise).toHaveLength(1);
  });
});

describe("fixedLanguageGrants", () => {
  it("lists language facts with their owner, in order class, race, background", () => {
    const out = fixedLanguageGrants(
      {
        cls: { id: "c", name: "Prowler", facts: [{ kind: "language", name: "Goblin", level: 1, source: s("Cant") }] },
        race: { id: "r", name: "Rockfolk", facts: [{ kind: "language", name: "Dwarvish", source: s("Languages") }, { kind: "languageChoice", count: 1, source: s("Languages") }] },
        background: { id: "b", name: "Wayfarer", facts: [{ kind: "language", name: "Elvish", source: s("Languages") }] },
      },
      1,
    );
    expect(out).toEqual([
      { name: "Goblin", ownerName: "Prowler", ownerRole: "class", sourceName: "Cant" },
      { name: "Dwarvish", ownerName: "Rockfolk", ownerRole: "race", sourceName: "Languages" },
      { name: "Elvish", ownerName: "Wayfarer", ownerRole: "background", sourceName: "Languages" },
    ]);
  });
  it("skips facts above the level", () => {
    expect(fixedLanguageGrants({ cls: { id: "c", name: "C", facts: [{ kind: "language", name: "Giant", level: 3, source: s("X") }] } }, 1)).toEqual([]);
  });
});
