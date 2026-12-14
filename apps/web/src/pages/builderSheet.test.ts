import { describe, expect, it } from "vitest";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { buildSheetModel, deriveSelection, describeChange, diffSheets, joinAnd, withPatch } from "./builderSheet.js";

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
      ],
    },
    {
      summary: cls("zz_zealot", "Zealot", { hitDice: "D8" }),
      savingThrows: ["Wisdom"],
      primaryAbilities: ["Wisdom"],
      primaryAbilitiesJoin: null,
      facts: [{ kind: "subclassChoice", level: 1, source: src("Calling") }],
    },
    {
      summary: cls("zz_flameheart", "Flameheart", { parentClass: { id: "zz_zealot", name: "Zealot" }, hitDice: null }),
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 1, source: src("Ember Skin") }],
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
    { summary: { id: "zz_drifter", documentKey: "phb-2014", name: "Drifter", parentSpecies: null }, facts: [{ kind: "abilityScoreChoice", count: 1, amount: 1, excludes: [], source: src("Increase") }] },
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
const model = (qs: string) => buildSheetModel(deriveSelection(OPTIONS, draft(qs)));

describe("the sheet model", () => {
  it("is empty-ish before anything is picked: abilities at the method's base, everything else 'nothing yet'", () => {
    const m = model("");
    expect(m["ability.strength"]!.text).toBe("8");
    expect(m["ability.strength"]!.tags).toEqual([{ text: "Base 8", step: "abilities" }]);
    expect(m.hitDie!.text).toBe("—");
    expect(m.saves!.tags).toEqual([]);
    expect(m.hitDie!.explain).toMatch(/Pick a class/);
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
    expect(m.hitDie).toMatchObject({ text: "d10", tags: [{ text: "Brawler", step: "class" }] });
    expect(m.saves!.text).toBe("Strength, Constitution");
    expect(m.saves!.explain).toBe("Saving throws: Strength and Constitution, from Brawler. You add your proficiency bonus to these.");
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
    expect(changes.map((c) => c.key)).toEqual(["ability.constitution"]);
    expect(changes[0]).toMatchObject({ from: "8", to: "10", newTags: [{ text: "+2 Rockfolk", step: "race" }] });
    expect(describeChange(changes[0]!)).toBe("Constitution 8 → 10");
  });

  it("reads class entries from nothing to something", () => {
    const after = buildSheetModel(deriveSelection(OPTIONS, withPatch(draft(""), { class: "zz_brawler" })));
    const lines = diffSheets(model(""), after).map(describeChange);
    expect(lines).toContain("Saving throws: — → Strength, Constitution");
    expect(lines).toContain("Hit die: — → d10");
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
