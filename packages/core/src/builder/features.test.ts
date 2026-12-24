import { describe, expect, it } from "vitest";
import type { BackgroundFact, ClassFact, SpeciesFact } from "@table-forge/shared";
import { characterFeatures } from "./features.js";
import { classRuleFacts } from "./tagline.js";

const src = (name: string, featureId: string | null = null) => ({ featureId, name });
const cf = (name: string, level: number): ClassFact => ({ kind: "feature", use: "turn", summary: `${name} summary`, level, source: src(name, `zz_${name}`) });
const sf = (name: string): SpeciesFact & BackgroundFact => ({ kind: "feature", use: "always", summary: `${name} summary`, source: src(name) });
const rec = <F>(id: string, facts: F[] | null) => ({ id, name: id, facts });

describe("characterFeatures", () => {
  it("lists class, subclass, race, subrace then background, each in recorded order", () => {
    const got = characterFeatures(
      {
        background: rec("zz_bg", [sf("Welcome")]),
        subrace: rec("zz_sub_race", [sf("Nose")]),
        race: rec("zz_race", [sf("Compass"), { kind: "speed", feet: 30, source: src("Speed") }]),
        subclass: rec("zz_path", [cf("Path", 1)]),
        cls: rec("zz_class", [cf("Zed", 1), { kind: "tagline", text: "A zz." }, cf("Aye", 1)]),
      },
      1,
    );
    expect(got.map((f) => `${f.role}:${f.name}`)).toEqual(["class:Zed", "class:Aye", "subclass:Path", "race:Compass", "subrace:Nose", "background:Welcome"]);
    expect(got[0]).toEqual({ role: "class", recordId: "zz_class", name: "Zed", featureId: "zz_Zed", use: "turn", summary: "Zed summary" });
    expect(got[3]).toMatchObject({ featureId: null, use: "always" });
  });
  it("leaves out class features above the character's level", () => {
    const sources = { cls: rec("zz_class", [cf("Now", 1), cf("Later", 2)]) };
    expect(characterFeatures(sources, 1).map((f) => f.name)).toEqual(["Now"]);
    expect(characterFeatures(sources, 2).map((f) => f.name)).toEqual(["Now", "Later"]);
  });
  it("gives nothing for no records or no facts", () => {
    expect(characterFeatures({}, 1)).toEqual([]);
    expect(characterFeatures({ cls: rec<ClassFact>("zz_class", null), race: null }, 1)).toEqual([]);
  });
  it("carries a feature's recorded numbers", () => {
    const numbers = [{ shows: "check" as const, skill: "history" as const }];
    const got = characterFeatures({ race: rec("zz_race", [{ ...sf("Compass"), numbers } as SpeciesFact]) }, 1);
    expect(got[0]!.numbers).toEqual(numbers);
  });
  it("is not a rule fact", () => {
    expect(classRuleFacts([cf("Zed", 1)])).toEqual([]);
  });
});
