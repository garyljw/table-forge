import { describe, expect, it } from "vitest";
import { NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { whatChanged } from "./whatChanged.js";

const entry = (key: string, label: string, text: string, more: Partial<SheetEntry> = {}): SheetEntry => ({ key, label, kind: "text", text, tags: [], explain: "", ...more });
const model = (...entries: SheetEntry[]): SheetModel => Object.fromEntries(entries.map((e) => [e.key, e]));
const said = (before: SheetModel, after: SheetModel) => whatChanged(before, after).map((l) => `${l.bold}${l.note ? ` | ${l.note}` : ""}`);
const list = (key: string, items: string[], more: Partial<SheetEntry> = {}) => entry(key, key, items.join(", ") || NONE, { items, ...more });
const skill = (name: string, text: string, more: Partial<SheetEntry> = {}) => entry(`skill.${name.toLowerCase()}`, `${name} (Zz)`, text, { short: name, proficient: false, expert: false, ...more });
const save = (ability: string, short: string, text: string, proficient: boolean) => entry(`save.${ability}`, `${short} saving throw`, text, { short, proficient });
const attack = (key: string, name: string, bonus: string, damage: string | null, hand: "main" | "off" | null = null) =>
  entry(`attack.${key}`, name, `${bonus} · ${damage}`, { attack: { bonus, damage, notes: [], hand, state: "ok" } });

describe("what a choice changed", () => {
  it("says it in a set order, with the unarmed strike last", () => {
    const before = model(
      entry("armorClass", "Armour Class", "10"),
      entry("hp", "Hit points", NONE),
      entry("speed", "Speed", NONE),
      entry("initiative", "Initiative", "+0"),
      entry("darkvision", "Darkvision", NONE),
      entry("passivePerception", "Passive Perception", "10"),
      entry("ability.strength", "Strength", "8", { modifier: -1 }),
      skill("Zorping", "-1"),
      save("strength", "Strength", "-1", false),
      skill("Climbing", "-1"),
      save("dexterity", "Dexterity", "+0", false),
      entry("hitDice", "Hit dice", NONE),
      entry("size", "Size", NONE),
      entry("fightingStyle", "Fighting Style", NONE),
      attack("unarmed", "Unarmed strike", "+1", "1"),
    );
    const after = model(
      attack("unarmed", "Unarmed strike", "+5", "4 bludgeoning"),
      entry("size", "Size", "Medium"),
      entry("hitDice", "Hit dice", "1d10"),
      save("dexterity", "Dexterity", "+1", false),
      skill("Climbing", "+2"),
      skill("Zorping", "+5", { proficient: true }),
      save("strength", "Strength", "+5", true),
      entry("ability.strength", "Strength", "16", { modifier: 3 }),
      entry("passivePerception", "Passive Perception", "12"),
      entry("fightingStyle", "Fighting Style", "Zz Guarding"),
      attack("weapon.axe", "Zorp axe", "+5", "1d8+3 slashing"),
      attack("off.axe", "Zorp axe", "+5", "1d6 slashing", "off"),
      entry("darkvision", "Darkvision", "60 ft"),
      entry("initiative", "Initiative", "+2"),
      entry("speed", "Speed", "30 ft"),
      entry("hp", "Hit points", "12"),
      entry("armorClass", "Armour Class", "16"),
    );
    expect(said(before, after)).toEqual([
      "Armour Class 16 | to be hit",
      "Hit points 12 | before you fall",
      "Speed 30 ft | a turn",
      "Initiative +2 | to act first",
      "Darkvision 60 ft | in the dark",
      "Zorp axe +5 | to hit, 1d8+3 slashing",
      "Zorp axe (off hand) +5 | to hit, 1d6 slashing",
      "Fighting Style Zz Guarding",
      "Zorping +5 | now trained",
      "Strength save +5 | now trained",
      "Passive Perception 12 | to notice things",
      "Strength 16 | modifier +3",
      "Climbing +2",
      "Dexterity save +1",
      "Hit dice 1d10",
      "Size Medium",
      "Unarmed strike +5 | to hit, 4 bludgeoning",
    ]);
  });

  it("names newly trained skills and saves without scores, and expertise", () => {
    const before = model(skill("Zorping", NONE), skill("Sneaking", "+2", { proficient: true }), save("wisdom", "Wisdom", NONE, false));
    const after = model(skill("Zorping", NONE, { proficient: true }), skill("Sneaking", "+4", { proficient: true, expert: true }), save("wisdom", "Wisdom", NONE, true));
    expect(said(before, after)).toEqual(["Zorping | now trained", "Sneaking +4 | now expert", "Wisdom save | now trained"]);
  });

  it("names only what a list gained: two, then a count, and nothing dimmed", () => {
    const before = model(list("languages", ["Zz Common"]), list("tools", ["Zz drum"]), list("equipment", ["Zz rope"]), list("weapons", ["Zz blades"]), list("armor", []));
    const after = model(
      list("armor", ["Light armour", "Shields"]),
      list("weapons", ["Zz blades", "Zz dirk (already covered)"], { itemDim: [false, true] }),
      list("tools", []),
      list("languages", ["Zz Common", "Zz Low", "Zz High", "Zz Deep"]),
      list("equipment", ["Zz rope", "Zz rope", "Zz tool to pick"], { itemDim: [false, false, true] }),
    );
    expect(said(before, after)).toEqual(["Armour training | Light armour, Shields", "Languages | Zz Low, Zz High and 1 more", "Equipment | Zz rope"]);
  });

  it("says new features as one line after the Fighting Style: two, then a count, and no removed ones", () => {
    const feature = (name: string, inStylePanel = false) =>
      entry(`feature.zz.${name}`, name, `${name} in short.`, { feature: { role: "class", recordId: "zz", featureId: name, use: "turn", owner: "Zz", inStylePanel } });
    const before = model(entry("fightingStyle", "Fighting Style", NONE), feature("Old"));
    const after = model(entry("fightingStyle", "Fighting Style", "Zz Guarding"), feature("Aye"), feature("Bee"), feature("Sea"), feature("Style", true), entry("size", "Size", "Medium"));
    expect(said(before, after)).toEqual(["Fighting Style Zz Guarding", "Features | Aye, Bee and 1 more", "Size Medium"]);
    // Going back only says what is new again; what went is not said.
    expect(said(after, before)).toEqual(["Features | Old"]);
    expect(said(model(feature("Aye")), model(feature("Aye")))).toEqual([]);
  });

  it("skips blanks, losses, unchanged values and darkvision that is none", () => {
    const before = model(entry("hp", "Hit points", "12"), entry("darkvision", "Darkvision", "60 ft"), skill("Zorping", "+5", { proficient: true }), save("wisdom", "Wisdom", "+3", true), attack("weapon.axe", "Zorp axe", "+5", "1d8"));
    const after = model(entry("hp", "Hit points", NONE), entry("darkvision", "Darkvision", "None"), skill("Zorping", "+3"), save("wisdom", "Wisdom", "+1", false), attack("weapon.axe", "Zorp axe", "+5", "1d8"));
    expect(said(before, after)).toEqual([]);
  });

  it("counts nothing the sheet does not show as a change", () => {
    const after = model(
      entry("fights", "Fights with", "Zz"),
      entry("best", "Best abilities", "Strength"),
      entry("subclass", "Subclass", "Zz"),
      list("bg.skills", ["Zz"]),
      list("skillChoices", ["Zz"]),
      list("languageChoices", ["Zz"]),
      list("equipmentChoices", ["Zz"]),
      entry("profBonus", "Proficiency bonus", "+2"),
    );
    expect(said({}, after)).toEqual([]);
  });

  it("words preparing a spell already there as that, not as a spell gained", () => {
    const spell = (id: string, text: string) => entry(`spell.zz_${id}`, `Zz ${id}`, text);
    const book = "in your spellbook";
    const ready = `${book}, prepared`;
    expect(said(model(spell("a", book)), model(spell("a", ready)))).toEqual(["Prepared | Zz a"]);
    expect(said(model(spell("a", ready)), model(spell("a", book)))).toEqual(["No longer prepared | Zz a"]);
    expect(said(model(), model(spell("a", book)))).toEqual(["Spells | Zz a"]);
    expect(said(model(), model(spell("a", ready)))).toEqual(["Spells | Zz a"]);
    expect(said(model(spell("a", ready)), model())).toEqual([]);
    expect(said(model(spell("a", book), spell("b", ready)), model(spell("a", ready), spell("b", book), spell("c", "cantrip")))).toEqual(["Spells | Zz c", "Prepared | Zz a", "No longer prepared | Zz b"]);
  });
});
