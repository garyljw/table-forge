import { describe, expect, it } from "vitest";
import { NO_LANGUAGE, encodePicks, featurePickValues } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { featureCards } from "./builderLogic.js";
import { afterPress, pickOptions, choiceTitles, skillsProgress } from "./builderPicks.js";
import { buildSheetModel, deriveSelection, describeChange, diffSheets, finalModifiers, pickInput } from "./builderSheet.js";
import { featuresLeft, todoMessage } from "./builderSteps.js";
import { whatChanged } from "./builder/whatChanged.js";

const source = { featureId: "zz_quarry", name: "Zorp Quarry" };
const trait = { featureId: null, name: "Zorp Ancestry" };
const OPTIONS = {
  classes: [
    {
      summary: { id: "zz_tracker", documentKey: "phb-2014", name: "Tracker", parentClass: null, hitDice: "D10", casterType: null },
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [
        { kind: "feature", use: "always", summary: "You hunt.", level: 1, source },
        { kind: "featureChoice", choice: "favoredEnemy", options: [{ name: "Zorps" }, { name: "Two Folk", asksNames: 2 }], level: 1, source },
        { kind: "languageChoice", count: 1, mayHaveNone: true, level: 1, source },
      ],
    },
  ],
  species: [
    {
      summary: { id: "zz_wyrmfolk", documentKey: "phb-2014", name: "Wyrmfolk", parentSpecies: null },
      facts: [
        { kind: "feature", use: "turn", summary: "You breathe.", source: trait },
        {
          kind: "featureChoice",
          choice: "dragonAncestor",
          options: [{ name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } }, { name: "Zz Brine", damageType: "acid" }],
          source: trait,
        },
      ],
    },
  ],
  backgrounds: [],
  packs: [],
} as unknown as BuilderOptionsResponse;

const ENEMY = "zz_tracker#1";
const ANCESTOR = "zz_wyrmfolk#1";
const sel = (pk: Record<string, string[]> = {}) => {
  const draft: Record<string, string> = { class: "zz_tracker", race: "zz_wyrmfolk", pk: encodePicks(pk) };
  return deriveSelection(OPTIONS, (k) => draft[k] || null);
};
const model = (pk: Record<string, string[]> = {}) => buildSheetModel(sel(pk));
const line = (m: ReturnType<typeof model>, label: string) => Object.values(m).find((e) => e.feature && e.label === label)!;

describe("feature choices on the sheet", () => {
  it("keeps their picks, and drops those of records no longer picked", () => {
    const pk = { [ENEMY]: ["Zorps"], [ANCESTOR]: ["Zz Ember"] };
    expect(sel(pk).choicePicks).toEqual(pk);
    expect(deriveSelection(OPTIONS, (k) => (k === "pk" ? encodePicks(pk) : null)).choicePicks).toEqual({});
  });

  it("puts the pick on the line with the same source, or says it is still to make", () => {
    expect(line(model(), "Zorp Quarry").feature).toMatchObject({ todo: { step: "class", what: `feature:${ENEMY}` } });
    expect(line(model(), "Zorp Quarry").feature!.pick).toBeUndefined();
    const half = line(model({ [ENEMY]: featurePickValues("Two Folk", ["gnolls", ""]) }), "Zorp Quarry").feature!;
    expect(half.pick).toBe("gnolls");
    expect(half.todo).toBeDefined();
    const done = model({ [ENEMY]: featurePickValues("Two Folk", ["gnolls", "orcs"]), [ANCESTOR]: ["Zz Ember"] });
    expect(line(done, "Zorp Quarry").feature).toMatchObject({ pick: "gnolls and orcs" });
    expect(line(done, "Zorp Quarry").feature!.todo).toBeUndefined();
    expect(line(done, "Zorp Ancestry").feature!.pick).toBe("Zz Ember");
  });

  it("says a new or changed pick once", () => {
    const [none, ember, brine] = [model(), model({ [ANCESTOR]: ["Zz Ember"] }), model({ [ANCESTOR]: ["Zz Brine"] })];
    expect(diffSheets(none, ember).map(describeChange)).toEqual(["Zorp Ancestry: Zz Ember"]);
    expect(diffSheets(ember, none).map(describeChange)).toEqual(["Zorp Ancestry: not picked"]);
    expect(whatChanged(ember, brine).map((l) => l.bold)).toEqual(["Zorp Ancestry: Zz Brine"]);
    expect(whatChanged(brine, brine)).toEqual([]);
  });

  it("lists what the step still needs, in words", () => {
    const left = (pk: Record<string, string[]>, step: "class" | "race" = "class") => {
      const s = sel(pk);
      return featuresLeft(s.featureChoices, s.featureChecked, step).map((t) => t.label);
    };
    expect(left({})).toEqual(["a favoured enemy"]);
    expect(left({}, "race")).toEqual(["a dragon ancestor"]);
    expect(left({ [ENEMY]: ["Gone"] })).toEqual(["a favoured enemy"]);
    expect(left({ [ENEMY]: ["Two Folk"] })).toEqual(["2 kinds"]);
    expect(left({ [ENEMY]: featurePickValues("Two Folk", ["orcs"]) })).toEqual(["1 kind"]);
    expect(left({ [ENEMY]: featurePickValues("Two Folk", ["orcs", "Orcs"]) })).toEqual(["a repeated kind"]);
    expect(left({ [ENEMY]: ["Zorps"] })).toEqual([]);
    const s = sel();
    expect(todoMessage(featuresLeft(s.featureChoices, s.featureChecked, "class"))).toBe("1 more to choose: a favoured enemy");
  });

  it("builds a card's second line from the option's fields", () => {
    const [ancestor] = sel().featureChoices.filter((c) => c.step === "race");
    expect(featureCards(ancestor!).map((c) => c.tagline)).toEqual(["Fire damage · 15-foot cone", "Acid damage"]);
  });
});

describe("a language that may be none", () => {
  const input = (picks: string[]) => {
    const s = sel({ "zz_tracker#2": picks });
    return pickInput(s, finalModifiers(buildSheetModel(s)));
  };

  it("names the feature, and the answer of none completes it and adds nothing", () => {
    const none = input([NO_LANGUAGE]);
    const [choice] = none.choices;
    expect(choiceTitles(none).get(choice!.id)).toBe("Tracker: choose 1 language for Zorp Quarry");
    expect(skillsProgress(none.choices, none.checked)).toEqual({ picked: 1, total: 1, complete: true });
    expect(model({ "zz_tracker#2": [NO_LANGUAGE] }).languages!.items).toEqual([]);
    expect(pickOptions(none, choice!).map((o) => o.value)).not.toContain(NO_LANGUAGE);
  });

  it("swaps with a language either way", () => {
    const [choice] = input([]).choices;
    expect(afterPress(choice!, input(["Elvish"]).checked[choice!.id], NO_LANGUAGE, false)).toEqual([NO_LANGUAGE]);
    expect(afterPress(choice!, input([NO_LANGUAGE]).checked[choice!.id], "Elvish", false)).toEqual(["Elvish"]);
    expect(afterPress(choice!, input([NO_LANGUAGE]).checked[choice!.id], NO_LANGUAGE, false)).toEqual([]);
  });
});
