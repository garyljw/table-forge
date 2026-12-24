import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { describe, expect, it } from "vitest";
import { encodePicks, parsePicks, type ChoicePicksMap } from "./choices.js";
import type { Modifiers } from "./proficiency.js";
import { afterSpellPress, checkSpellPicks, fillSpellChoices, hasMagic, offeredSpells, pressSpell, suggestedFor, spellChoicesOf, spellListOf, spellTakenBy, type SpellListEntry } from "./spellChoices.js";
import { spellcastingOf, type SpellcastingSources } from "./spellcasting.js";

// All classes, races and spells are invented.
const source = { featureId: "zz_spellcasting", name: "Spellcasting" };
const trait = { featureId: null, name: "Zorp Magic" };
const mods: Modifiers = { strength: 0, dexterity: 0, constitution: 0, intelligence: 2, wisdom: 1, charisma: 0 };
const rec = <F>(id: string, name: string, facts: F[]) => ({ id, name, facts });

const ability: ClassFact = { kind: "spellcastingAbility", ability: "intelligence", level: 1, source };
const cantrips: ClassFact = { kind: "cantripsKnown", count: 2, level: 1, source };
const scholar = rec<ClassFact>("zz_scholar", "Zz Scholar", [ability, cantrips, { kind: "spellbook", count: 3, level: 1, source }, { kind: "spellsPrepared", ability: "intelligence", levels: "full", level: 1, source }]);
const singer = rec<ClassFact>("zz_singer", "Zz Singer", [ability, cantrips, { kind: "spellsKnown", count: 2, level: 1, source }]);
const priest = rec<ClassFact>("zz_priest", "Zz Priest", [ability, cantrips, { kind: "spellsPrepared", ability: "wisdom", levels: "full", level: 1, source }]);
const order = rec<ClassFact>("zz_order", "Zz Order", [
  { kind: "spellGrant", spellIds: ["zz_ward"], prepared: "always", level: 1, source },
  { kind: "spellListAdditions", spellIds: ["zz_borrowed"], level: 1, source },
]);
const elf = rec<SpeciesFact>("zz_elf", "Zz Elf", [{ kind: "spellChoice", list: "zz-scholar", spellLevel: 0, count: 1, ability: "intelligence", source: trait }]);
const imp = rec<SpeciesFact>("zz_imp", "Zz Imp", [{ kind: "spellGrant", spellIds: ["zz_glow"], prepared: "cantrip", ability: "charisma", source: trait }]);

const spell = (id: string, level: number, ...classes: string[]): SpellListEntry => ({ id, level, classes });
const ALL = ["zz-scholar", "zz-singer", "zz-priest"];
const spells = [
  spell("zz_glow", 0, ...ALL),
  spell("zz_spark", 0, ...ALL),
  spell("zz_chill", 0, ...ALL),
  spell("zz_mend", 0, "zz-priest"),
  spell("zz_a", 1, ...ALL),
  spell("zz_b", 1, ...ALL),
  spell("zz_c", 1, ...ALL),
  spell("zz_d", 1, ...ALL),
  spell("zz_ward", 1, "zz-priest"),
  spell("zz_borrowed", 1, "zz-other"),
  spell("zz_big", 2, ...ALL),
];

const setup = (sources: SpellcastingSources, scores: Modifiers | null = mods) => {
  const casting = spellcastingOf(sources, 1, scores);
  const choices = spellChoicesOf(casting, sources.cls ?? null);
  const check = (picks: ChoicePicksMap, list: readonly SpellListEntry[] | null = spells) => checkSpellPicks(choices, picks, casting, list);
  const press = (picks: ChoicePicksMap, id: string, spellId: string) => pressSpell(choices, picks, casting, spells, id, spellId);
  return { casting, choices, check, press };
};

describe("spellChoicesOf", () => {
  it("lists a spellbook class's cantrips, spellbook and what is ready, then a race's pick", () => {
    const { choices } = setup({ cls: scholar, race: elf });
    expect(choices.map((c) => [c.id, c.kind, c.count, c.spellLevel, c.list])).toEqual([
      ["zz_scholar#cantrips", "cantrips", 2, 0, "zz-scholar"],
      ["zz_scholar#spellbook", "spellbook", 3, 1, "zz-scholar"],
      ["zz_scholar#ready", "ready", 3, 1, "zz-scholar"],
      ["zz_elf#0", "extra", 1, 0, "zz-scholar"],
    ]);
    expect(choices[3]).toMatchObject({ ownerName: "Zz Elf", ownerRole: "race" });
  });

  it("gives a knowing class spells known, and a preparing class without scores an unknown count", () => {
    expect(setup({ cls: singer }).choices.map((c) => [c.kind, c.count])).toEqual([["cantrips", 2], ["known", 2]]);
    expect(setup({ cls: priest }, null).choices.map((c) => [c.kind, c.count])).toEqual([["cantrips", 2], ["ready", null]]);
  });

  it("has nothing to choose without a casting class or a race's pick", () => {
    const fighter = rec<ClassFact>("zz_brawler", "Zz Brawler", []);
    const free = setup({ cls: fighter, race: imp });
    expect(free.choices).toEqual([]);
    expect(hasMagic(free.casting)).toBe(true);
    expect(hasMagic(setup({ cls: fighter }).casting)).toBe(false);
    expect(spellListOf("Zz Great Singer")).toBe("zz-great-singer");
  });
});

describe("offeredSpells", () => {
  it("offers the class list at the right level, with the list's additions", () => {
    const { casting, choices } = setup({ cls: priest, subclass: order });
    expect(offeredSpells(choices[0]!, casting, spells, [])).toEqual(["zz_glow", "zz_spark", "zz_chill", "zz_mend"]);
    expect(offeredSpells(choices[1]!, casting, spells, [])).toEqual(["zz_a", "zz_b", "zz_c", "zz_d", "zz_ward", "zz_borrowed"]);
  });

  it("offers what is ready from the spellbook only", () => {
    const { casting, choices } = setup({ cls: scholar });
    expect(offeredSpells(choices[2]!, casting, spells, ["zz_c", "zz_a"])).toEqual(["zz_a", "zz_c"]);
  });
});

describe("checkSpellPicks", () => {
  it("counts valid picks and flags what is not offered, twice over or too many", () => {
    const { check } = setup({ cls: singer });
    expect(check({ "zz_singer#cantrips": ["zz_spark", "zz_chill"] })["zz_singer#cantrips"]).toMatchObject({ complete: true, problems: [] });
    const bad = check({ "zz_singer#cantrips": ["zz_mend", "zz_spark", "zz_spark", "zz_chill", "zz_glow"] })["zz_singer#cantrips"]!;
    expect(bad.valid).toEqual(["zz_spark", "zz_chill"]);
    expect(bad.problems).toEqual([
      { spellId: "zz_mend", reason: "notOffered" },
      { spellId: "zz_spark", reason: "pickedTwice" },
      { spellId: "zz_glow", reason: "tooMany" },
    ]);
    expect(bad.complete).toBe(false);
  });

  it("does not judge the list while the spells have not loaded", () => {
    const { check } = setup({ cls: singer });
    expect(check({ "zz_singer#cantrips": ["zz_unheard", "zz_of"] }, null)["zz_singer#cantrips"]?.complete).toBe(true);
  });

  it("wastes a pick that is given free, or picked in an earlier choice", () => {
    const { check, choices, casting } = setup({ cls: scholar, race: { ...elf, facts: [...elf.facts, ...imp.facts] } });
    const checked = check({ "zz_scholar#cantrips": ["zz_glow", "zz_spark"], "zz_elf#0": ["zz_spark"] });
    expect(checked["zz_scholar#cantrips"]?.problems).toEqual([{ spellId: "zz_glow", reason: "givenFree" }]);
    expect(checked["zz_elf#0"]?.problems).toEqual([{ spellId: "zz_spark", reason: "pickedElsewhere" }]);
    expect(spellTakenBy(choices, checked, casting, "zz_elf#0", "zz_spark")).toMatchObject({ by: "choice", choice: { id: "zz_scholar#cantrips" } });
    expect(spellTakenBy(choices, checked, casting, "zz_elf#0", "zz_glow")).toMatchObject({ by: "free", free: { ownerName: "Zz Elf" } });
    expect(spellTakenBy(choices, checked, casting, "zz_elf#0", "zz_chill")).toBeNull();
  });

  it("lets a spell be both in the spellbook and ready, and only what is in the book be ready", () => {
    const { check } = setup({ cls: scholar });
    const checked = check({ "zz_scholar#spellbook": ["zz_a", "zz_b"], "zz_scholar#ready": ["zz_a", "zz_c"] });
    expect(checked["zz_scholar#ready"]?.valid).toEqual(["zz_a"]);
    expect(checked["zz_scholar#ready"]?.problems).toEqual([{ spellId: "zz_c", reason: "notOffered" }]);
  });

  it("is never complete while the number to ready is unknown", () => {
    const { check } = setup({ cls: priest }, null);
    expect(check({ "zz_priest#ready": ["zz_a"] })["zz_priest#ready"]).toMatchObject({ valid: ["zz_a"], complete: false, problems: [] });
  });
});

describe("pressing a spell", () => {
  it("adds, removes, and does nothing once full", () => {
    const { press } = setup({ cls: singer });
    const id = "zz_singer#cantrips";
    expect(press({}, id, "zz_spark")).toEqual({ [id]: ["zz_spark"] });
    expect(press({ [id]: ["zz_spark"] }, id, "zz_spark")).toEqual({});
    expect(press({ [id]: ["zz_spark", "zz_chill"] }, id, "zz_glow")).toBeNull();
  });

  it("replaces a wasted pick in one press, and never picks what is taken", () => {
    const { press } = setup({ cls: singer, race: imp });
    const id = "zz_singer#cantrips";
    expect(press({ [id]: ["zz_spark", "zz_glow"] }, id, "zz_chill")).toEqual({ [id]: ["zz_spark", "zz_chill"] });
    expect(press({ [id]: ["zz_spark"] }, id, "zz_glow")).toBeNull();
  });

  it("does nothing while the count is unknown, apart from removing", () => {
    const { press, choices } = setup({ cls: priest }, null);
    expect(press({}, "zz_priest#ready", "zz_a")).toBeNull();
    expect(press({ "zz_priest#ready": ["zz_a"] }, "zz_priest#ready", "zz_a")).toEqual({});
    expect(afterSpellPress(choices[1]!, undefined, "zz_a", false)).toBeNull();
  });

  it("takes a spell out of what is ready when it leaves the spellbook", () => {
    const { press } = setup({ cls: scholar });
    const picks = { "zz_scholar#spellbook": ["zz_a", "zz_b"], "zz_scholar#ready": ["zz_a", "zz_b"] };
    expect(press(picks, "zz_scholar#spellbook", "zz_a")).toEqual({ "zz_scholar#spellbook": ["zz_b"], "zz_scholar#ready": ["zz_b"] });
  });

  it("drops only the old class's picks, and fits the draft", () => {
    const { press } = setup({ cls: singer, race: elf });
    expect(press({ "zz_priest#cantrips": ["zz_mend"], "zz_elf#0": ["zz_chill"] }, "zz_singer#cantrips", "zz_spark")).toEqual({ "zz_elf#0": ["zz_chill"], "zz_singer#cantrips": ["zz_spark"] });
    const long = (n: number) => Array.from({ length: n }, (_, i) => `zz_a-rather-long-invented-spell-name-${i}`);
    const most = { "zz_scholar#cantrips": long(5), "zz_scholar#spellbook": long(6), "zz_scholar#ready": long(6), "zz_elf#0": long(1) };
    expect(encodePicks(most).length).toBeLessThan(2000);
    expect(parsePicks(encodePicks(most))).toEqual(most);
  });
});

describe("good picks", () => {
  const suggest = (spellLevel: number, ...spellIds: string[]): ClassFact => ({ kind: "suggestedSpells", spellLevel, spellIds });
  const CLASSES = [
    { name: "Zz Scholar", facts: [suggest(0, "zz_spark", "zz_glow", "zz_chill"), suggest(1, "zz_c", "zz_a", "zz_b", "zz_d")] },
    { name: "Zz Singer", facts: [suggest(0, "zz_glow"), suggest(1, "zz_big", "zz_b")] },
  ];
  const run = (sources: SpellcastingSources, picks: ChoicePicksMap = {}, scores: Modifiers | null = mods, only?: string) => {
    const { casting, choices } = setup(sources, scores);
    return fillSpellChoices(choices, picks, casting, spells, CLASSES, only);
  };
  const offered = (sources: SpellcastingSources, id: string, book: string[] = []) => {
    const { casting, choices } = setup(sources);
    return suggestedFor(choices.find((c) => c.id === id)!, casting, spells, book, CLASSES);
  };

  it("come from the class whose list the choice uses, and only what it offers", () => {
    expect(offered({ cls: scholar }, "zz_scholar#cantrips")).toEqual(["zz_spark", "zz_glow", "zz_chill"]);
    // A level 2 spell is not on offer.
    expect(offered({ cls: singer }, "zz_singer#known")).toEqual(["zz_b"]);
    // Another class's list, for a race's pick.
    expect(offered({ cls: singer, race: elf }, "zz_elf#0")).toEqual(["zz_spark", "zz_glow", "zz_chill"]);
    expect(offered({ cls: priest }, "zz_priest#cantrips")).toEqual([]);
  });

  it("are looked for in the book when preparing from one, going on to its other spells", () => {
    expect(offered({ cls: scholar }, "zz_scholar#ready", ["zz_b", "zz_c", "zz_a"])).toEqual(["zz_c", "zz_a", "zz_b"]);
    const few = [{ name: "Zz Scholar", facts: [suggest(1, "zz_a")] }];
    const { casting, choices } = setup({ cls: scholar });
    expect(suggestedFor(choices[2]!, casting, spells, ["zz_d", "zz_a", "zz_b"], few)).toEqual(["zz_a", "zz_d", "zz_b"]);
  });

  it("fill every choice in turn, preparing from the book just filled", () => {
    expect(run({ cls: scholar, race: elf })).toEqual({
      "zz_scholar#cantrips": ["zz_spark", "zz_glow"],
      "zz_scholar#spellbook": ["zz_c", "zz_a", "zz_b"],
      "zz_scholar#ready": ["zz_c", "zz_a", "zz_b"],
      "zz_elf#0": ["zz_chill"],
    });
    expect(run({ cls: singer })).toEqual({ "zz_singer#cantrips": ["zz_glow"], "zz_singer#known": ["zz_b"] });
  });

  it("keep valid picks, replace wasted ones, and leave nothing to change as null", () => {
    const picks = { "zz_scholar#cantrips": ["zz_chill", "zz_a"], "zz_scholar#spellbook": ["zz_d"], "zz_scholar#ready": ["zz_d", "zz_c"] };
    const filled = run({ cls: scholar }, picks)!;
    expect(filled).toEqual({ "zz_scholar#cantrips": ["zz_chill", "zz_spark"], "zz_scholar#spellbook": ["zz_d", "zz_c", "zz_a"], "zz_scholar#ready": ["zz_d", "zz_c", "zz_a"] });
    expect(run({ cls: scholar }, filled)).toBeNull();
  });

  it("never take what is given free or picked elsewhere, even by a later choice", () => {
    expect(run({ cls: singer, race: imp })!["zz_singer#cantrips"]).toBeUndefined();
    expect(run({ cls: scholar, race: elf }, { "zz_elf#0": ["zz_spark"] })!["zz_scholar#cantrips"]).toEqual(["zz_glow", "zz_chill"]);
    expect(run({ cls: scholar, race: imp })!["zz_scholar#cantrips"]).toEqual(["zz_spark", "zz_chill"]);
  });

  it("leave a choice of unknown count, and can fill just one choice", () => {
    expect(run({ cls: scholar }, {}, null)!["zz_scholar#ready"]).toBeUndefined();
    expect(run({ cls: scholar }, {}, mods, "zz_scholar#cantrips")).toEqual({ "zz_scholar#cantrips": ["zz_spark", "zz_glow"] });
  });
});
