import { describe, expect, it } from "vitest";
import { RecordFacts } from "./facts.js";

const source = { featureId: null, name: "Zorp Surge" };
const ancestry = (options: object[]) => ({ kind: "featureChoice", choice: "dragonAncestor", options, source: { featureId: null, name: "Zorp Ancestry" } });
const full = [
  { name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } },
  { name: "Zz Brine", damageType: "acid", breath: { shape: "line", lengthFeet: 30, widthFeet: 5, save: "dexterity" } },
];
const feature = (numbers: unknown[], more: object = {}) => ({ kind: "feature", use: "turn", summary: "Do a zz thing.", source, numbers, ...more });
const species = (...facts: object[]) => RecordFacts.safeParse({ table: "species", recordId: "zz_folk", documentKey: "phb-2014", facts });
const klass = (...facts: object[]) => RecordFacts.safeParse({ table: "classes", recordId: "zz_brawler", documentKey: "phb-2014", facts });
const dice = [{ level: 1, dice: "1d6" }];

describe("a feature's numbers", () => {
  it("accepts each kind", () => {
    const amounts = [
      { shows: "uses", per: "rest", amount: { ability: "wisdom", min: 1 } },
      { shows: "healing", amount: { dice, levels: { times: 1 } } },
      { shows: "healingPool", amount: { levels: { half: true } } },
      { shows: "damage", amount: { dice }, types: ["fire"] },
      { shows: "damageBonus", amount: { flat: [{ level: 1, amount: 2 }, { level: 9, amount: 3 }] } },
      { shows: "temporaryHitPoints", amount: { ability: "charisma" } },
      { shows: "die", amount: { dice } },
      { shows: "spellSlotLevels", amount: { levels: { half: true } } },
      { shows: "saveDC", save: "wisdom", ability: "charisma" },
      { shows: "check", skill: "history" },
    ];
    for (const n of amounts) expect(species(feature([n])).success, n.shows).toBe(true);
    const picked = [{ shows: "damage", amount: { dice }, types: "dragonAncestor" }, { shows: "saveDC", save: "dragonAncestor", ability: "constitution" }, { shows: "area" }, { shows: "resistance" }];
    expect(species(feature(picked), ancestry(full)).success).toBe(true);
    const background = { table: "backgrounds", recordId: "zz_bg", documentKey: "phb-2014", facts: [feature([{ shows: "check", skill: "history" }])] };
    expect(RecordFacts.safeParse(background).success).toBe(true);
  });

  it.each([
    ["an empty list", []],
    ["five numbers", ["healing", "healingPool", "damageBonus", "temporaryHitPoints", "spellSlotLevels"].map((shows) => ({ shows, amount: { levels: { times: 1 } } }))],
    ["two of a kind", [{ shows: "check", skill: "history" }, { shows: "check", skill: "nature" }]],
    ["an amount with nothing", [{ shows: "healing", amount: {} }]],
    ["only a minimum", [{ shows: "healing", amount: { min: 1 } }]],
    ["a minimum with dice", [{ shows: "healing", amount: { dice, min: 1 } }]],
    ["a die with an ability", [{ shows: "die", amount: { dice, ability: "wisdom" } }]],
    ["a bad roll", [{ shows: "die", amount: { dice: [{ level: 1, dice: "d6" }] } }]],
    ["steps out of order", [{ shows: "die", amount: { dice: [{ level: 1, dice: "1d6" }, { level: 1, dice: "1d8" }] } }]],
    ["a first step above the feature's level", [{ shows: "die", amount: { dice: [{ level: 3, dice: "1d6" }] } }]],
    ["uses with no period", [{ shows: "uses", amount: { ability: "wisdom" } }]],
    ["both times and half", [{ shows: "healing", amount: { levels: { times: 2, half: true } } }]],
    ["an unknown kind", [{ shows: "zorp" }]],
    ["an unknown field", [{ shows: "area", feet: 5 }]],
  ])("rejects %s", (_, numbers) => {
    expect(species(feature(numbers)).success).toBe(false);
  });

  it("starts a class feature's steps at its level", () => {
    const n = { shows: "die", amount: { dice: [{ level: 3, dice: "1d6" }] } };
    expect(klass(feature([n], { level: 3 })).success).toBe(true);
    expect(klass(feature([n], { level: 1 })).success).toBe(false);
  });

  it("needs a dragon ancestor choice that gives what is read", () => {
    const reads = [{ shows: "damage", amount: { dice }, types: "dragonAncestor" }, { shows: "resistance" }, { shows: "area" }, { shows: "saveDC", save: "dragonAncestor", ability: "constitution" }];
    for (const n of reads) expect(species(feature([n])).success, n.shows).toBe(false);
    const bare = ancestry([{ name: "Zz Ember" }, { name: "Zz Brine" }]);
    for (const n of reads) expect(species(feature([n]), bare).success, n.shows).toBe(false);
  });
});
