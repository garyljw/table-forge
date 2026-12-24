import { describe, expect, it } from "vitest";
import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { analyseClassAbilities } from "./analysis.js";
import { builderChoices, checkPicks, encodePicks, NO_LANGUAGE, parsePicks, type ChoiceSources } from "./choices.js";
import { checkFeaturePick, featureChoices, featurePickValues, featurePickWords } from "./featureChoices.js";
import { ruleFactsOf } from "./factKinds.js";

const source = { featureId: "zz_quarry", name: "Zorp Quarry" };
const quarry: ClassFact = { kind: "featureChoice", choice: "favoredEnemy", options: [{ name: "Zorps" }, { name: "Two Folk", asksNames: 2 }], level: 1, source };
const tongue: ClassFact = { kind: "languageChoice", count: 1, mayHaveNone: true, level: 1, source };
const later: ClassFact = { ...quarry, choice: "favoredTerrain", level: 3 };
const ancestry: SpeciesFact = { kind: "featureChoice", choice: "dragonAncestor", options: [{ name: "Zz Ember" }, { name: "Zz Brine" }], source: { featureId: null, name: "Zorp Ancestry" } };

const sources: ChoiceSources = {
  cls: { id: "zz_tracker", name: "Tracker", facts: [quarry, tongue, later] },
  race: { id: "zz_wyrmfolk", name: "Wyrmfolk", facts: [ancestry] },
};
const [enemy, ancestor] = featureChoices(sources, 1);

describe("featureChoices", () => {
  it("lists those the level has reached, with the step and the fact's place", () => {
    expect(featureChoices(sources, 1).map((c) => [c.id, c.step, c.choice])).toEqual([
      ["zz_tracker#0", "class", "favoredEnemy"],
      ["zz_wyrmfolk#0", "race", "dragonAncestor"],
    ]);
    expect(featureChoices(sources, 3)).toHaveLength(3);
    expect(ancestor!.featureId).toBeNull();
  });

  it("is incomplete until an offered option is picked", () => {
    expect(checkFeaturePick(enemy!, undefined)).toMatchObject({ option: null, stale: null, complete: false });
    expect(checkFeaturePick(enemy!, ["Zorps"])).toMatchObject({ complete: true });
    expect(checkFeaturePick(enemy!, ["Gone"])).toMatchObject({ option: null, stale: "Gone", complete: false });
    expect(featurePickWords(checkFeaturePick(enemy!, ["Gone"]))).toEqual([]);
  });

  it("needs every asked name, trimmed, and no two alike", () => {
    const at = (...names: string[]) => checkFeaturePick(enemy!, featurePickValues("Two Folk", names));
    expect(checkFeaturePick(enemy!, ["Two Folk"])).toMatchObject({ names: ["", ""], namesLeft: 2, complete: false });
    expect(at("", "  Orcs ")).toMatchObject({ names: ["", "Orcs"], namesLeft: 1, complete: false });
    expect(at("Gnolls", "  ")).toMatchObject({ namesLeft: 1, complete: false });
    expect(at("Orcs", "orcs")).toMatchObject({ namesLeft: 0, duplicate: true, complete: false });
    expect(at("Gnolls", "Orcs")).toMatchObject({ duplicate: false, complete: true });
    expect(featurePickWords(at("Gnolls", "Orcs"))).toEqual(["Gnolls", "Orcs"]);
    expect(featurePickWords(at("", ""))).toEqual(["Two Folk"]);
  });

  it("keeps hostile and over-long names as capped text through the draft encoding", () => {
    const hostile = ['a;b=c,d%e<img src=x onerror="1">', `${"x".repeat(39)}\u{1F409}\u{1F409}`];
    const values = featurePickValues("Two Folk", hostile);
    const back = parsePicks(encodePicks({ [enemy!.id]: values }))[enemy!.id]!;
    expect(back).toEqual(values);
    const checked = checkFeaturePick(enemy!, back);
    expect(checked.names[0]).toBe(hostile[0]!.slice(0, 40));
    expect(Array.from(checked.names[1]!)).toHaveLength(40);
    // Half a surrogate pair cannot be encoded, so it is dropped rather than thrown on.
    expect(() => encodePicks({ a: featurePickValues("Two Folk", ["\uD800zz", "__proto__"]) })).not.toThrow();
    expect(checkFeaturePick(enemy!, ["Two Folk", "=".repeat(500), "no marker"]).names).toEqual(["=".repeat(40), ""]);
  });

  it("carries no weight in the ability analysis", () => {
    expect(ruleFactsOf([quarry, tongue])).toEqual([tongue]);
    expect(analyseClassAbilities({ facts: [quarry], savingThrows: [] })).toEqual(analyseClassAbilities({ facts: [], savingThrows: [] }));
  });
});

describe("a language choice that may have none", () => {
  const choices = builderChoices(sources, 1);
  const fixed = { skills: [], tools: [], languages: [] };
  const check = (...picks: string[]) => checkPicks(choices, { "zz_tracker#1": picks }, fixed)["zz_tracker#1"]!;

  it("is completed by the answer that there is none", () => {
    expect(choices).toHaveLength(1);
    expect(choices[0]).toMatchObject({ kind: "language", mayHaveNone: true });
    expect(check(NO_LANGUAGE)).toMatchObject({ complete: true, problems: [] });
    expect(check()).toMatchObject({ complete: false });
    expect(check("Elvish")).toMatchObject({ complete: true, valid: ["Elvish"] });
  });

  it("is not an option anywhere else", () => {
    const plain = [{ ...choices[0]!, mayHaveNone: undefined }];
    expect(checkPicks(plain, { "zz_tracker#1": [NO_LANGUAGE] }, fixed)["zz_tracker#1"]).toMatchObject({ complete: false, problems: [{ reason: "notAnOption" }] });
    expect(check(NO_LANGUAGE, "Elvish").complete).toBe(false);
  });
});
