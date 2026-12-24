import { describe, expect, it } from "vitest";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { encodePicks, type Wearing } from "@table-forge/core";
import { armorClassEntry } from "./builderArmor.js";
import { NONE, buildSheetModel, deriveSelection, describeChange, diffSheets, joinAnd, withPatch, type SheetEntry } from "./builderSheet.js";

// Invented records only (no book text).
const src = (name: string) => ({ featureId: null, name });
const cls = (id: string, name: string, extra: object = {}) => ({ id, documentKey: "phb-2014", name, parentClass: null, hitDice: "D10", casterType: null, ...extra });
const OPTIONS = {
  classes: [
    {
      summary: cls("zz_brawler", "Brawler"),
      savingThrows: ["Strength", "Constitution"],
      primaryAbilities: ["Strength"],
      primaryAbilitiesJoin: null,
      facts: [
        { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "attack", level: 1, source: src("Heavy Fists") },
        { kind: "attackStyle", style: "meleeWeapon", level: 1, source: src("Heavy Fists") },
        { kind: "subclassChoice", level: 3, source: src("Path") },
        { kind: "savingThrowProficiency", ability: "strength", level: 1, source: src("Proficiencies") },
        { kind: "savingThrowProficiency", ability: "constitution", level: 1, source: src("Proficiencies") },
        { kind: "skillChoice", count: 2, from: ["athletics", "history", "nature"], expertise: false, level: 1, source: src("Proficiencies") },
      ],
    },
    {
      summary: cls("zz_zealot", "Zealot", { hitDice: "D8" }),
      savingThrows: ["Wisdom"],
      primaryAbilities: ["Wisdom"],
      primaryAbilitiesJoin: null,
      facts: [
        { kind: "subclassChoice", level: 1, source: src("Calling") },
        { kind: "savingThrowProficiency", ability: "wisdom", level: 1, source: src("Proficiencies") },
        { kind: "expertiseChoice", count: 2, includeThievesTools: false, level: 1, source: src("Mastery") },
      ],
    },
    {
      summary: cls("zz_flameheart", "Flameheart", { parentClass: { id: "zz_zealot", name: "Zealot" }, hitDice: null }),
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [
        { kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 1, source: src("Ember Skin") },
        { kind: "savingThrowProficiency", ability: "charisma", level: 1, source: src("Ignored") },
        { kind: "skillProficiency", skill: "arcana", level: 1, source: src("Ember Lore") },
      ],
    },
    {
      summary: cls("zz_stonefist", "Stonefist", { parentClass: { id: "zz_brawler", name: "Brawler" }, hitDice: null }),
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 3, source: src("Stone Skin") }],
    },
    { summary: cls("zz_mystic", "Mystic", { hitDice: "D6" }), savingThrows: ["Wisdom"], primaryAbilities: ["Wisdom"], primaryAbilitiesJoin: null, facts: null },
  ],
  species: [
    { summary: { id: "zz_rockfolk", documentKey: "phb-2014", name: "Rockfolk", parentSpecies: null }, facts: [{ kind: "abilityScoreIncrease", ability: "constitution", amount: 2, source: src("Increase") }] },
    { summary: { id: "zz_drifter", documentKey: "phb-2014", name: "Drifter", parentSpecies: null }, facts: [{ kind: "abilityScoreChoice", count: 1, amount: 1, excludes: [], source: src("Increase") }, { kind: "skillProficiency", skill: "insight", source: src("Zz Sense") }, { kind: "skillChoice", count: 1, from: "any", expertise: false, source: src("Zz Skill") }] },
  ],
  backgrounds: [
    {
      summary: { id: "zz_wayfarer", documentKey: "phb-2014", name: "Wayfarer" },
      facts: [
        { kind: "skillProficiency", skill: "insight", source: src("Skills") },
        { kind: "skillProficiency", skill: "stealth", source: src("Skills") },
      ],
    },
  ],
} as unknown as BuilderOptionsResponse;

const draft = (qs: string) => {
  const p = new URLSearchParams(qs);
  return (k: string) => p.get(k);
};
/** The `pk` draft value for these picks, as the query string carries it. */
const pk = (o: Record<string, string[]>) => encodeURIComponent(encodePicks(o));
const model = (qs: string) => buildSheetModel(deriveSelection(OPTIONS, draft(qs)));

describe("the sheet model", () => {
  it("is empty-ish before anything is picked: abilities at the method's base, everything else 'nothing yet'", () => {
    const m = model("");
    expect(m["ability.strength"]!.text).toBe("8");
    expect(m["ability.strength"]!.tags).toEqual([{ text: "Base 8", step: "abilities" }]);
    expect(m.hitDice!.text).toBe("—");
    expect(m.hp!.text).toBe("—");
    expect(m["save.strength"]).toMatchObject({ text: "−1", proficient: false, tags: [] });
    expect(m.hitDice!.explain).toMatch(/Pick a class/);
  });

  it("tags each part of a score with the step it came from, in order: base, race, your choice", () => {
    const m = model("race=zz_rockfolk&abp=13,8,8,8,8,8");
    expect(m["ability.constitution"]!.tags).toEqual([
      { text: "Base 8", step: "abilities" },
      { text: "+2 Rockfolk", step: "race" },
    ]);
    const c = model("race=zz_drifter&abc=strength&abp=13,8,8,8,8,8");
    expect(c["ability.strength"]!.text).toBe("14");
    expect(c["ability.strength"]!.tags.map((t) => t.text)).toEqual(["Base 13", "+1 Drifter (your choice)"]);
    expect(c["ability.strength"]!.tags[1]!.step).toBe("race");
  });

  it("explains a score in plain English from the same parts", () => {
    const m = model("race=zz_rockfolk&abp=13,8,8,8,8,8");
    expect(m["ability.strength"]!.explain).toBe("Strength 13, modifier +1: base 13 from point buy. The modifier is the score minus 10, halved, rounded down.");
    expect(m["ability.constitution"]!.explain).toBe("Constitution 10, modifier +0: base 8 from point buy, +2 Rockfolk. The modifier is the score minus 10, halved, rounded down.");
  });

  it("gives class-derived entries a class-coloured tag naming the class, and explains them", () => {
    const m = model("class=zz_brawler");
    expect(m.hitDice).toMatchObject({ text: "1d10", tags: [{ text: "Brawler", step: "class" }] });
    expect(m.fights!.text).toBe("melee weapons");
  });

  it("gives background groups a background-coloured tag, and says when a group has nothing", () => {
    const m = model("background=zz_wayfarer");
    expect(m["bg.skills"]).toMatchObject({ text: "Insight, Stealth", items: ["Insight", "Stealth"], tags: [{ text: "Wayfarer", step: "background" }] });
    expect(m["bg.skills"]!.explain).toBe("Skills: Insight and Stealth, from your Wayfarer background.");
    expect(m["bg.tools"]!.text).toBe("—");
    expect(m["bg.tools"]!.tags).toEqual([]);
  });

  it("joins lists the plain way", () => {
    expect(joinAnd([])).toBe("");
    expect(joinAnd(["a"])).toBe("a");
    expect(joinAnd(["a", "b"])).toBe("a and b");
    expect(joinAnd(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("subclasses only at level 1", () => {
  it("ignores a stored subclass for a class that chooses it later", () => {
    const sel = deriveSelection(OPTIONS, draft("class=zz_brawler&subclass=zz_stonefist"));
    expect(sel.cls?.summary.id).toBe("zz_brawler");
    expect(sel.subclass).toBeNull();
    const m = buildSheetModel(sel);
    expect(m.subclass!.text).toBe("—");
    expect(m.fights!.tags).toEqual([{ text: "Brawler", step: "class" }]);
    expect(m.best!.tags).toEqual([{ text: "Brawler", step: "class" }]);
    expect(buildSheetModel(deriveSelection(OPTIONS, draft("class=zz_brawler"))).best).toEqual(m.best);
  });

  it("keeps the subclass of a class that chooses it at level 1, with its tags", () => {
    const sel = deriveSelection(OPTIONS, draft("class=zz_zealot&subclass=zz_flameheart"));
    expect(sel.subclass?.summary.id).toBe("zz_flameheart");
    const m = buildSheetModel(sel);
    expect(m.subclass).toMatchObject({ text: "Flameheart", tags: [{ text: "Flameheart", step: "class" }] });
  });

  it("ignores a subclass that belongs to another class, and 'none'", () => {
    expect(deriveSelection(OPTIONS, draft("class=zz_zealot&subclass=zz_stonefist")).subclass).toBeNull();
    expect(deriveSelection(OPTIONS, draft("class=zz_zealot&subclass=none")).subclass).toBeNull();
  });
});

describe("previewing a change", () => {
  it("withPatch applies a patch on top of a draft without changing the draft", () => {
    const get = draft("class=zz_brawler&subclass=x");
    const next = withPatch(get, { class: "zz_mystic", subclass: undefined });
    expect(next("class")).toBe("zz_mystic");
    expect(next("subclass")).toBeNull();
    expect(get("class")).toBe("zz_brawler");
  });

  it("lists only what differs, generically, with 'from' and 'to'", () => {
    const before = model("abp=13,8,8,8,8,8");
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft("abp=13,8,8,8,8,8"), { race: "zz_rockfolk" })));
    const changes = diffSheets(before, after);
    // Constitution 8 -> 10 moves the modifier, so the dependent saving throw and skill totals change too (none are proficient here).
    expect(changes.map((c) => c.key)).toEqual(["ability.constitution", "save.constitution", "darkvision"]); // the race (recorded facts, no darkvision) now says "None"
    expect(changes[0]).toMatchObject({ from: "8", to: "10", newTags: [{ text: "+2 Rockfolk", step: "race" }] });
    expect(describeChange(changes[0]!)).toBe("Constitution 8 → 10");
  });

  it("reads class entries from nothing to something", () => {
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft(""), { class: "zz_brawler" })));
    const lines = diffSheets(model(""), after).map(describeChange);
    expect(lines).toContain("Strength saving throw −1 → +1");
    expect(lines).toContain("Hit dice: — → 1d10");
  });

  it("reports nothing when the choice is the current one, and a tag-only change as 'now also from'", () => {
    expect(diffSheets(model("class=zz_brawler"), model("class=zz_brawler"))).toEqual([]);
    const a = model("race=zz_rockfolk");
    const b = { ...a, "ability.constitution": { ...a["ability.constitution"]!, tags: [...a["ability.constitution"]!.tags, { text: "+0 Extra", step: "race" as const }] } };
    const [c] = diffSheets(a, b);
    expect(describeChange(c!)).toBe("Constitution: now also from +0 Extra");
  });

  it("a point-buy change moves the score, and the base tag changes with it", () => {
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft(""), { abp: "9,8,8,8,8,8" })));
    const [c] = diffSheets(model(""), after);
    expect(c).toMatchObject({ key: "ability.strength", from: "8", to: "9", newTags: [{ text: "Base 9", step: "abilities" }] });
  });
});

describe("proficiency bonus, saving throws and skills", () => {
  it("shows +2 at level 1 and totals every ability's save, proficient or not", () => {
    const m = model("class=zz_brawler");
    expect(m.profBonus).toMatchObject({ text: "+2", explain: expect.stringContaining("Level 1 character: +2") });
    // Base scores are 8 (modifier -1); Brawler is proficient in Strength and Constitution.
    expect(m["save.strength"]).toMatchObject({ text: "+1", proficient: true, tags: [{ text: "Brawler", step: "class" }] });
    expect(m["save.strength"]!.explain).toBe("Strength −1, proficient (Brawler) +2 = +1.");
    expect(m["save.dexterity"]).toMatchObject({ text: "−1", proficient: false, tags: [] });
    expect(m["save.dexterity"]!.explain).toBe("Dexterity modifier −1, not proficient = −1.");
  });

  it("uses the base class's saves only, never a subclass's", () => {
    const m = model("class=zz_zealot&subclass=zz_flameheart");
    expect(m["save.wisdom"]!.proficient).toBe(true);
    expect(m["save.charisma"]!.proficient).toBe(false);
  });

  it("gives skills the full name with the ability, sorted A-Z, with source tags in the right step colour", () => {
    const m = model("background=zz_wayfarer&race=zz_drifter&class=zz_zealot&subclass=zz_flameheart&abp=8,8,8,8,14,8");
    const keys = Object.keys(m).filter((k) => k.startsWith("skill."));
    expect(keys).toHaveLength(18);
    expect(keys).toEqual([...keys].sort());
    expect(m["skill.stealth"]).toMatchObject({ label: "Stealth (Dexterity)", short: "Stealth", sub: "Dexterity", text: "+1", proficient: true, tags: [{ text: "Wayfarer", step: "background" }] });
    // Insight (Wisdom 14, +2): granted by both the background and the species; proficient once, both tagged.
    expect(m["skill.insight"]).toMatchObject({ text: "+4", proficient: true, tags: [{ text: "Wayfarer", step: "background" }, { text: "Drifter", step: "race" }] });
    expect(m["skill.insight"]!.explain).toBe("Insight uses Wisdom: +2, proficient (Wayfarer and Drifter) +2 = +4.");
    expect(m["skill.arcana"]).toMatchObject({ text: "+1", proficient: true, tags: [{ text: "Flameheart", step: "class" }] });
    expect(m["skill.perception"]).toMatchObject({ text: "+2", proficient: false, tags: [] });
  });

  it("lists the skill and expertise choices still to make, each with its source", () => {
    const m = model("race=zz_drifter&class=zz_brawler");
    expect(m.skillChoices!.items).toEqual(["Brawler: choose 2 skills", "Drifter: choose 1 skill"]);
    expect(m.skillChoices!.itemTags).toEqual([[{ text: "Brawler", step: "class" }], [{ text: "Drifter", step: "race" }]]);
    expect(model("class=zz_zealot").skillChoices!.items).toEqual(["Zealot: choose 2 for expertise"]);
    expect(model("").skillChoices!.items).toEqual([]);
  });

  it("drops a choice from the still-to-choose list once it is complete, and counts picks with a problem as not complete", () => {
    const done = model(`class=zz_brawler&pk=${pk({ "zz_brawler#5": ["athletics", "history"] })}`);
    expect(done.skillChoices!.items).toEqual([]);
    const bad = model(`class=zz_brawler&pk=${pk({ "zz_brawler#5": ["athletics", "perception"] })}`);
    expect(bad.skillChoices!.items).toEqual(["Brawler: choose 1 more skill"]);
    // Linked and compared by the title, which a part-made choice keeps.
    expect(bad.skillChoices).toMatchObject({ itemIds: ["Brawler: choose 2 skills"], text: "Brawler: choose 2 skills" });
  });

  it("gives picked skills their totals and sources, and expertise doubles the bonus", () => {
    const m = model(`class=zz_zealot&background=zz_wayfarer&abp=8,14,8,8,8,8&pk=${pk({ "zz_zealot#2": ["stealth", "insight"] })}`);
    // Stealth: Dexterity +2, proficient (Wayfarer) +2, expertise (Zealot) +2.
    expect(m["skill.stealth"]).toMatchObject({ text: "+6", proficient: true, expert: true });
    expect(m["skill.stealth"]!.tags).toEqual([
      { text: "Wayfarer", step: "background" },
      { text: "Zealot", step: "class" },
    ]);
    expect(m["skill.stealth"]!.explain).toBe("Stealth uses Dexterity: +2, proficient (Wayfarer) +2, expertise (Zealot) +2 = +6.");
    expect(m["skill.athletics"]!.expert).toBe(false);
    expect(m.skillChoices!.items).toEqual([]);
  });

  it("an expertise pick on a skill the character does not have gives nothing, and is still to choose", () => {
    const m = model(`class=zz_zealot&pk=${pk({ "zz_zealot#2": ["stealth", "insight"] })}`);
    expect(m["skill.stealth"]).toMatchObject({ proficient: false, expert: false });
    expect(m.skillChoices!.items).toEqual(["Zealot: choose 2 for expertise"]);
  });

  it("lists languages from the records and the picks, each with its source, and what is still to choose", () => {
    const withLang = {
      ...OPTIONS,
      species: [
        ...OPTIONS.species,
        {
          summary: { id: "zz_polyglot", documentKey: "phb-2014", name: "Polyglot", parentSpecies: null },
          facts: [{ kind: "language", name: "Dwarvish", source: src("Languages") }, { kind: "languageChoice", count: 2, source: src("Languages") }],
        },
      ],
    } as unknown as BuilderOptionsResponse;
    const mk = (qs: string) => buildSheetModel(deriveSelection(withLang, draft(qs)));
    const none = mk("race=zz_polyglot");
    expect(none.languages).toMatchObject({ items: ["Dwarvish"], itemTags: [[{ text: "Polyglot", step: "race" }]] });
    expect(none.languageChoices!.items).toEqual(["Polyglot: choose 2 languages"]);
    const picked = mk(`race=zz_polyglot&pk=${pk({ "zz_polyglot#1": ["Elvish", "Dwarvish"] })}`);
    // Dwarvish is already given, so that pick does not count.
    expect(picked.languages!.items).toEqual(["Dwarvish", "Elvish"]);
    expect(picked.languageChoices!.items).toEqual(["Polyglot: choose 1 more language"]);
    const full = mk(`race=zz_polyglot&pk=${pk({ "zz_polyglot#1": ["Elvish", "Giant"] })}`);
    expect(full.languages!.items).toEqual(["Dwarvish", "Elvish", "Giant"]);
    expect(full.languageChoices!.items).toEqual([]);
  });

  it("lists a language once when a race and a background both give it, with both tags", () => {
    const both = {
      ...OPTIONS,
      species: [{ summary: { id: "zz_polyglot", documentKey: "phb-2014", name: "Polyglot", parentSpecies: null }, facts: [{ kind: "language", name: "Dwarvish", source: src("Languages") }] }],
      backgrounds: [{ summary: { id: "zz_scholar", documentKey: "phb-2014", name: "Scholar" }, facts: [{ kind: "language", name: "Dwarvish", source: src("Languages") }, { kind: "language", name: "Elvish", source: src("Languages") }] }],
    } as unknown as BuilderOptionsResponse;
    const m = buildSheetModel(deriveSelection(both, draft("race=zz_polyglot&background=zz_scholar")));
    expect(m.languages!.items).toEqual(["Dwarvish", "Elvish"]);
    expect(m.languages!.itemTags).toEqual([
      [{ text: "Polyglot", step: "race" }, { text: "Scholar", step: "background" }],
      [{ text: "Scholar", step: "background" }],
    ]);
  });

  it("changes the right entries when a background is picked, and the totals follow the ability scores", () => {
    const before = model("");
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft(""), { background: "zz_wayfarer" })));
    expect(diffSheets(before, after).map((c) => c.key).sort()).toEqual(["bg.skills", "skill.insight", "skill.stealth"]);
    const c = diffSheets(before, after).find((x) => x.key === "skill.stealth")!;
    expect(describeChange(c)).toBe("Stealth (Dexterity) −1 → +1");
    const more = diffSheets(model("background=zz_wayfarer"), model("background=zz_wayfarer&abp=8,14,8,8,8,8")).map((x) => x.key);
    expect(more).toContain("save.dexterity");
    expect(more).toContain("skill.stealth");
    expect(more).not.toContain("save.strength");
  });

  it("changes the save entries when a class is picked", () => {
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft(""), { class: "zz_brawler" })));
    const keys = diffSheets(model(""), after).map((c) => c.key);
    expect(keys).toContain("save.strength");
    expect(keys).toContain("save.constitution");
    expect(keys).not.toContain("save.wisdom");
  });
});

describe("vitals: what counts as recorded", () => {
  const withSpecies = {
    ...OPTIONS,
    species: [
      ...OPTIONS.species,
      { summary: { id: "zz_blank", documentKey: "phb-2014", name: "Blankfolk", parentSpecies: null }, facts: null },
      { summary: { id: "zz_blankling", documentKey: "phb-2014", name: "Blankling", parentSpecies: "zz_blank" }, facts: [{ kind: "abilityScoreIncrease", ability: "dexterity", amount: 1, source: src("Increase") }] },
    ],
  } as unknown as BuilderOptionsResponse;
  const m = (qs: string) => buildSheetModel(deriveSelection(withSpecies, draft(qs)));

  it("does not call darkvision, speed or size 'None' or known when the race has no recorded facts, even if the subrace does", () => {
    const sheet = m("race=zz_blank&subrace=zz_blankling");
    for (const k of ["darkvision", "speed", "size"]) {
      expect(sheet[k]!.text).toBe(NONE);
      expect(sheet[k]!.explain).toContain("Blankfolk is not recorded");
    }
  });

  it("says 'None' for darkvision when the race is recorded and has none", () => {
    expect(m("race=zz_rockfolk&subrace=none").darkvision!.text).toBe("None");
  });

  it("derives passive Perception from the Perception total, and says the ability scores are not set when they are not", () => {
    expect(m("abp=8,8,8,8,12,8")["passivePerception"]!.text).toBe("11");
    const unset = m("abm=array");
    expect(unset["passivePerception"]!.text).toBe(NONE);
    expect(unset["passivePerception"]!.explain).toContain("ability scores");
    expect(unset["passivePerception"]!.explain).not.toContain("Wisdom score");
  });

  it("gives hit points and hit dice their own tag arrays", () => {
    const sheet = m("class=zz_brawler&abp=8,8,14,8,8,8");
    expect(sheet.hp!.tags).not.toBe(sheet.hitDice!.tags);
    expect(sheet.hitDice!.tags).toEqual([{ text: "Brawler", step: "class" }]);
  });
});

describe("Armour Class and the Fighting Style on the sheet model", () => {
  const FS = {
    classes: [
      {
        summary: cls("zz_guardian", "Zorp-guardian"),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [
          { kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "notAllowed", level: 1, source: src("Zorp Defense") },
          { kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level: 1, source: src("Fighting Style") },
        ],
      },
      { summary: cls("zz_scout", "Zorp-scout"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "fightingStyle", options: [{ name: "Zz Guarding", effect: "defense" }], level: 2, source: src("Fighting Style") }] },
    ],
    species: [],
    backgrounds: [],
    packs: [],
  } as unknown as BuilderOptionsResponse;
  const sel = (qs: string) => deriveSelection(FS, draft(qs));
  const mod = (qs: string) => buildSheetModel(sel(qs));

  it("reads fs and wa/ws defensively, and drops a style the class does not offer", () => {
    expect(sel("class=zz_guardian&fs=zz_guardian:Zz%2520Guarding").fightingStyle).toBe("Zz Guarding");
    expect(sel("class=zz_guardian&fs=zz_guardian:Zz%2520Nonsense").fightingStyle).toBeNull();
    // Bound to its class: a pick made for another class, or the old bare name, does not count.
    expect(sel("class=zz_guardian&fs=zz_other:Zz%2520Guarding").fightingStyle).toBeNull();
    expect(sel("class=zz_guardian&fs=Zz%20Guarding").fightingStyle).toBeNull();
    expect(sel("class=zz_guardian").fightingStyle).toBeNull();
    expect(sel("fs=zz_guardian:Zz%2520Guarding").fightingStyle).toBeNull();
    expect(sel("class=zz_scout&fs=zz_scout:Zz%2520Guarding").fightingStyle).toBeNull();
    expect(sel("class=zz_scout&fs=zz_guardian:Zz%2520Guarding").fightingStyle).toBeNull();
    expect(sel("wa=none&ws=1").wearing).toEqual({ armorId: "none", shield: true });
    expect(sel("hm=zz_axe&ho=none").wearing).toEqual({ armorId: null, shield: null, main: "zz_axe", off: "none" });
    expect(sel("wa=&ws=maybe").wearing).toEqual({ armorId: null, shield: null });
  });

  it("only has a Fighting Style entry when the class offers one at level 1", () => {
    expect(mod("class=zz_guardian").fightingStyle).toMatchObject({ text: NONE, tags: [] });
    expect(mod("class=zz_guardian&fs=zz_guardian:Zz%2520Guarding").fightingStyle).toMatchObject({ text: "Zz Guarding", tags: [{ text: "Zorp-guardian", step: "class" }] });
    expect(mod("class=zz_guardian&fs=zz_guardian:Zz%2520Guarding").fightingStyle!.explain).toContain("+1 AC while wearing armour");
    expect(mod("class=zz_scout").fightingStyle).toBeUndefined();
    expect(mod("").fightingStyle).toBeUndefined();
  });

  it("works the Armour Class out from the recorded formula, with tags and a worked explanation", () => {
    // Dexterity 14 (+2) and Constitution 12 (+1): 10 + 2 + 1.
    const m = mod("class=zz_guardian&abp=8,14,12,8,8,8");
    expect(m.armorClass!.text).toBe("13");
    expect(m.armorClass!.explain).toBe("Enemies need 13 or more to hit you. Zorp Defense counts these:");
    expect(m.armorClass!.parts!.map((p) => `${p.value} ${p.label}`)).toEqual(["+2 Dexterity", "+1 Constitution"]);
    expect(m.armorClass!.tags.map((t) => t.text)).toEqual(["Zorp-guardian", "Dexterity", "Constitution"]);
    expect(m.armorClass!.tags.map((t) => t.step)).toEqual(["class", "abilities", "abilities"]);
  });

  it("is 10 plus Dexterity with no class, and not worked out while ability scores are missing", () => {
    expect(mod("abp=8,14,8,8,8,8").armorClass!.text).toBe("12");
    const unset = mod("abm=array");
    expect(unset.armorClass!.text).toBe(NONE);
    expect(unset.armorClass!.explain).toContain("ability scores");
  });
});

describe("martial arts on the sheet model", () => {
  const MA = {
    classes: [
      {
        summary: cls("zz_fister", "Zorp-fister"),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [{ kind: "martialArts", dice: [{ level: 1, dice: "1d4" }], weaponIds: [], simpleMelee: null, bonusUnarmedStrike: true, level: 1, source: src("Zorp Fists") }],
      },
    ],
    species: [],
    backgrounds: [],
    packs: [],
  } as unknown as BuilderOptionsResponse;

  it("changes the unarmed strike, and putting on armour turns it off", () => {
    const sel = deriveSelection(MA, draft("class=zz_fister&abp=8,15,8,8,8,8"));
    const mail = { id: "zz_mail", name: "Zorp mail", category: "heavy", acBase: 16, addsDexModifier: false, dexModifierCap: null, strengthRequired: null, stealthDisadvantage: false };
    const base = buildSheetModel(sel)["attack.unarmed"]!;
    expect(base.text).toBe("+4 · 1d4+2 bludgeoning");
    const env = {
      weapons: [],
      armors: new Map([["zz_mail", mail]]),
      packs: new Map(),
      groups: new Map(),
      shop: { items: [], failed: false },
      failed: { weapons: false, armors: false, packs: false, groups: false },
    } as never;
    const owned = { ...sel, cls: { ...sel.cls!, facts: [...sel.cls!.facts!, { kind: "startingEquipment", options: [{ entries: [{ kind: "item", ref: "armor", itemId: "zz_mail", name: "Zorp mail", quantity: 1 }] }], level: 1, source: src("Equipment") }] as never } };
    expect(buildSheetModel({ ...owned, wearing: { armorId: "none", shield: null } }, undefined, env)["attack.unarmed"]!.text).toBe("+4 · 1d4+2 bludgeoning");
    const on = buildSheetModel({ ...owned, wearing: { armorId: "zz_mail", shield: null } }, undefined, env)["attack.unarmed"]!;
    expect(on.text).toBe("+1 · 0 bludgeoning");
    expect(on.explain).toContain("Zorp Fists is off: you're wearing armour.");
  });
});

describe("Armour Class and passive Perception never show their fixed 10", () => {
  type Part = { label: string; value: number; from: string; owner: string | null };
  const part = (label: string, value: number, from: string, owner: string | null = null): Part => ({ label, value, from, owner });
  const ac = (parts: Part[], basis: string | null = null) => {
    const total = parts.reduce((n, p) => n + p.value, 0);
    return armorClassEntry({ result: { total, parts, basis, messages: [], missing: null }, armor: null, shield: null } as unknown as Wearing, []);
  };
  const chips = (e: SheetEntry) => e.parts!.map((p) => `${p.value} ${p.label}`);

  it.each([
    ["unarmoured", ac([part("Base", 10, "base"), part("Dexterity", 2, "ability")], "No armour"), 12, ["+2 Dexterity"], ""],
    ["a negative Dexterity", ac([part("Base", 10, "base"), part("Dexterity", -1, "ability")], "No armour"), 9, ["−1 Dexterity"], ""],
    ["worn armour", ac([part("Zorp mail", 16, "armor")]), 16, ["16 Zorp mail"], ""],
    ["armour and a shield", ac([part("Zorp hide", 12, "armor"), part("Dexterity (max 2)", 2, "ability"), part("Zorp shield", 2, "shield")]), 16, ["12 Zorp hide", "+2 Dexterity (max 2)", "+2 Zorp shield"], ""],
    ["a feature that starts from 10", ac([part("Base", 10, "feature", "Zorper"), part("Dexterity", 2, "ability"), part("Wisdom", 3, "ability")], "Zorp Calm"), 15, ["+2 Dexterity", "+3 Wisdom"], " Zorp Calm counts these:"],
    ["a feature with its own number", ac([part("Base", 13, "feature", "Zorper"), part("Dexterity", 2, "ability")], "Zorp Scales"), 15, ["13 Zorp Scales", "+2 Dexterity"], ""],
  ])("%s", (_, entry, total, expected, more) => {
    expect(chips(entry)).toEqual(expected);
    expect(entry.lead).toBe(`Enemies need ${total} or more to hit you.${more}`);
    expect(entry.explain).not.toMatch(/\b10\b|everyone starts/);
  });

  it.each([
    ["without proficiency", "abp=8,8,8,8,12,8", ["+1 Wisdom"]],
    ["with proficiency", "abp=8,8,8,8,12,8&race=zz_drifter&pk=" + encodeURIComponent(encodePicks({ "zz_drifter#2": ["perception"] })), ["+1 Wisdom", "+2"]],
  ])("passive Perception %s", (_, q, expected) => {
    const e = model(q).passivePerception!;
    expect(e.parts!.map((p) => (p.label === "Wisdom" ? `${p.value} ${p.label}` : p.value))).toEqual(expected);
    expect(e.lead).toBe(e.explain);
    expect(JSON.stringify([e.explain, e.parts])).not.toMatch(/\b10\b|everyone starts/);
  });
});

describe("changes that are not in the value or the tags", () => {
  const entry = (extra: Partial<SheetEntry>): SheetEntry => ({ key: "zz", label: "Zorp blade", kind: "text", text: "+1", tags: [], explain: "", ...extra });
  const lines = (before: Partial<SheetEntry>, after: Partial<SheetEntry>) => diffSheets({ zz: entry(before) }, { zz: entry(after) }).map(describeChange);
  const warn = (text: string, code = "a") => ({ kind: "warning" as const, code, text });
  const attack = (hand: "main" | "off" | "carried" | null, notes: string[] = []) => ({ bonus: "+1", damage: "1", notes, hand, state: "ok" as const });

  it("reports a warning or note added, removed or reworded", () => {
    expect(lines({ messages: [] }, { messages: [warn("Too zorpy.")] })).toEqual(["Zorp blade: new warning: Too zorpy"]);
    expect(lines({ messages: [warn("Too zorpy.")] }, { messages: [] })).toEqual(["Zorp blade: warning gone: Too zorpy"]);
    expect(lines({ messages: [warn("Old words.")] }, { messages: [warn("New words.")] })).toEqual(["Zorp blade: warning now reads: New words"]);
    expect(lines({ messages: [] }, { messages: [{ kind: "note", code: "b", text: "Quiet." }] })).toEqual(["Zorp blade: new note: Quiet"]);
    expect(lines({ messages: [warn("Same.")] }, { messages: [warn("Same.")] })).toEqual([]);
  });

  it("reports an attack line's hand and notes, but not a hand that is only now known", () => {
    expect(lines({ attack: attack("carried") }, { attack: attack("main") })).toEqual(["Zorp blade: now in your main hand"]);
    expect(lines({ attack: attack("main") }, { attack: attack("carried") })).toEqual(["Zorp blade: now carried"]);
    expect(lines({ attack: attack("main", ["reach"]) }, { attack: attack("off", ["heavy"]) })).toEqual(["Zorp blade: now in your off hand; new note: heavy; note gone: reach"]);
    expect(lines({ attack: attack(null) }, { attack: attack("main") })).toEqual([]);
  });

  it("adds them after the value when that changed too, and never ends on 'now also from' with nothing", () => {
    expect(lines({ messages: [] }, { text: "+2", messages: [warn("Too zorpy.")] })).toEqual(["Zorp blade: +1 → +2; new warning: Too zorpy"]);
    expect(lines({}, { text: "+2" })).toEqual(["Zorp blade: +1 → +2"]);
    expect(lines({ messages: [] }, { messages: [warn("Too zorpy.")], tags: [{ text: "Zorp", step: "class" }] })).toEqual(["Zorp blade: new warning: Too zorpy; now also from Zorp"]);
  });
});

describe("initiative and the parts behind each number", () => {
  const model = (q: string) => buildSheetModel(deriveSelection(OPTIONS as unknown as BuilderOptionsResponse, (k) => new URLSearchParams(q).get(k)));
  const num = (t: string) => Number(t.replace("−", "-").replace(/[^-0-9]/g, ""));
  const CHARACTERS = [
    "",
    "class=zz_brawler&race=zz_rockfolk&abp=8,14,12,10,13,8",
    "class=zz_zealot&subclass=zz_flameheart&race=zz_drifter&abm=manual&abn=3,4,1,18,7,16&abc=wisdom&pk=",
    "class=zz_mystic&race=zz_drifter&abm=standardArray&abs=8,15,14,13,12,10",
  ];

  it("has initiative as the Dexterity modifier, tagged and explained", () => {
    expect(model("abm=manual").initiative).toMatchObject({ text: NONE });
    const e = model("abm=manual&abn=10,7,10,10,10,10").initiative!;
    expect(e).toMatchObject({ label: "Initiative", text: "−2", tags: [{ text: "Dexterity", step: "abilities" }], parts: [{ value: "−2", label: "Dexterity" }] });
    expect(e.explain).toContain("Dexterity");
  });

  it.each(CHARACTERS)("adds the parts up to what is shown (%s)", (q) => {
    const withParts = Object.values(model(q)).filter((e) => e.parts !== undefined);
    expect(withParts.length).toBeGreaterThan(0);
    // Armour Class and passive Perception leave their fixed start out of the chips.
    for (const e of withParts.filter((x) => x.key !== "armorClass" && x.key !== "passivePerception")) {
      const shown = e.attack ? e.attack.bonus! : e.text;
      expect([e.key, e.parts!.reduce((n, p) => n + num(p.value), 0)]).toEqual([e.key, num(shown)]);
    }
  });

  it("gives parts to every number that has a value", () => {
    const m = model(CHARACTERS[1]!);
    for (const key of ["ability.strength", "save.strength", "skill.athletics", "armorClass", "hp", "initiative", "passivePerception", "profBonus", "attack.unarmed"]) expect([key, m[key]?.parts !== undefined]).toEqual([key, true]);
  });
});

describe("training that changes while the number cannot", () => {
  const row = (proficient: boolean, extra: Partial<SheetEntry> = {}): SheetEntry => ({ key: "zz", label: "Zorping", kind: "number", text: NONE, tags: proficient ? [{ text: "Zorper", step: "class" }] : [], explain: "", proficient, ...extra });
  const lines = (before: SheetEntry, after: SheetEntry) => diffSheets({ zz: before }, { zz: after }).map(describeChange);

  it("words a gain and a loss of training directly, never as 'also from'", () => {
    expect(lines(row(false), row(true))).toEqual(["Zorping: now trained (from Zorper)"]);
    expect(lines(row(true), row(false))).toEqual(["Zorping: no longer trained"]);
    expect(lines(row(true), row(true, { expert: true }))).toEqual(["Zorping: now expertise, so it counts twice"]);
    expect(lines(row(true, { expert: true }), row(true))).toEqual(["Zorping: no longer expertise"]);
  });

  it("does not report it twice when the number moves too", () => {
    expect(lines(row(false, { text: "+1" }), row(true, { text: "+3" }))).toEqual(["Zorping +1 → +3"]);
    expect(lines(row(true, { text: "+3" }), row(false, { text: "+1" }))).toEqual(["Zorping +3 → +1"]);
  });
});

describe("where worn armour came from", () => {
  const wearing = { armor: { id: "zz_coat", name: "Zorp coat", stats: null }, shield: { id: "zz_disc", name: "Zorp disc", stats: null }, result: { total: 14, missing: null, basis: null, speedPenalty: null, messages: [], parts: [{ label: "Zorp coat", value: 12, from: "armor" }, { label: "Zorp disc", value: 2, from: "shield" }] } } as never;
  const item = (itemId: string, role: string) => ({ ref: "armor", itemId, name: itemId, quantity: 1, origin: { role, owner: "Zorp", feature: "Equipment" } }) as never;

  it("tags armour and shield with the step each item was got in", () => {
    const e = armorClassEntry(wearing, [item("zz_coat", "class"), item("zz_disc", "background")]);
    expect(e.tags).toEqual([{ text: "Zorp coat", step: "class" }, { text: "Zorp disc", step: "background" }]);
    expect(e.parts!.map((p) => p.step)).toEqual(["class", "background"]);
  });

  it("uses Equipment for bought pieces, and no step for one nothing records", () => {
    const e = armorClassEntry(wearing, [item("zz_coat", "gold")]);
    expect(e.tags).toEqual([{ text: "Zorp coat", step: "equipment" }]);
    expect(e.parts!.map((p) => p.step)).toEqual(["equipment", undefined]);
  });
});

describe("features and traits entries", () => {
  const feat = (name: string, more: object = {}) => ({ kind: "feature", use: "turn", summary: `${name} in short.`, source: { featureId: `zz_${name}`, name }, ...more });
  const trait = (name: string) => ({ kind: "feature", use: "always", summary: `${name} in short.`, source: src(name) });
  const style = { kind: "fightingStyle", options: [{ name: "Zz Guarding", effect: "defense" }], level: 1, source: { featureId: "zz_Style", name: "Style" } };
  const options = {
    ...OPTIONS,
    classes: [
      { summary: cls("zz_fighter", "Fighter"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [feat("Surge", { level: 1 }), feat("Later", { level: 2 }), feat("Style", { level: 1 }), style] },
      { summary: cls("zz_path", "Path", { parentClass: { id: "zz_fighter", name: "Fighter" } }), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [feat("Early", { level: 1 })] },
    ],
    species: [{ summary: { id: "zz_folk", documentKey: "phb-2014", name: "Folk", parentSpecies: null }, facts: [trait("Compass")] }],
  } as unknown as BuilderOptionsResponse;
  const sheetOf = (values: Record<string, string>) => buildSheetModel(deriveSelection(options, (k) => values[k] ?? null));
  const features = (m: ReturnType<typeof sheetOf>) => Object.values(m).filter((e) => e.feature);

  it("makes one entry per feature, keyed by record and feature, tagged with its step", () => {
    const got = features(sheetOf({ class: "zz_fighter", race: "zz_folk" }));
    expect(got.map((e) => e.key)).toEqual(["feature.zz_fighter.zz_Surge", "feature.zz_fighter.zz_Style", "feature.zz_folk.Compass"]);
    expect(got[0]).toMatchObject({ label: "Surge", text: "Surge in short.", tags: [{ step: "class", text: "Fighter" }], feature: { use: "turn", role: "class", owner: "Fighter", inStylePanel: false } });
    expect(got[2]).toMatchObject({ tags: [{ step: "race", text: "Folk" }], feature: { featureId: null, use: "always" } });
  });
  it("marks the Fighting Style's own line, which the panel stands for", () => {
    expect(sheetOf({ class: "zz_fighter" })["feature.zz_fighter.zz_Style"]!.feature!.inStylePanel).toBe(true);
  });
  it("ignores a subclass the class does not choose at level 1", () => {
    expect(features(sheetOf({ class: "zz_fighter", subclass: "zz_path" })).map((e) => e.label)).toEqual(["Surge", "Style"]);
  });
  it("lists no change for the line the Fighting Style panel stands for, only for the style itself", () => {
    const keys = diffSheets(sheetOf({}), sheetOf({ class: "zz_fighter", fs: "zz_fighter:Zz%20Guarding" })).map((c) => c.key);
    expect(keys).not.toContain("feature.zz_fighter.zz_Style");
    expect(keys).toEqual(expect.arrayContaining(["fightingStyle", "feature.zz_fighter.zz_Surge"]));
  });
  it("shows as a change, named rather than spelled out", () => {
    const changes = diffSheets(sheetOf({}), sheetOf({ race: "zz_folk" }));
    expect(describeChange(changes.find((c) => c.key === "feature.zz_folk.Compass")!)).toBe("New feature: Compass");
  });
});
