import { describe, expect, it } from "vitest";
import type { BuilderChoice, CheckedChoice, Modifiers } from "@table-forge/core";
import { activeAfterPick, activeChoice, afterPress, bestPicks, choiceTitles, pickOptions, rowPicks, type PickInput } from "./builderPicks.js";

const mods: Modifiers = { strength: 3, dexterity: 3, constitution: 0, intelligence: 0, wisdom: 1, charisma: 0 };

const choice = (over: Partial<BuilderChoice> & Pick<BuilderChoice, "id" | "options">): BuilderChoice => ({
  step: "skills",
  kind: "skill",
  count: 2,
  ownerName: "Fighter",
  ownerRole: "class",
  sourceName: "Skills",
  ...over,
});

const checked = (picks: string[], valid = picks): CheckedChoice => ({ picks, problems: [], valid, complete: false });

const input = (choices: BuilderChoice[], checkedMap: Record<string, CheckedChoice> = {}, m: Modifiers | null = mods): PickInput => ({
  choices,
  checked: checkedMap,
  proficiency: {},
  sources: {},
  level: 1,
  mods: m,
});

const values = (i: PickInput, c: BuilderChoice) => pickOptions(i, c).map((o) => o.value);

describe("pickOptions ordering", () => {
  it("orders by total, highest first, then alphabetically on ties", () => {
    const c = choice({ id: "a", options: ["perception", "stealth", "arcana", "athletics", "acrobatics"] });
    expect(values(input([c]), c)).toEqual(["acrobatics", "athletics", "stealth", "perception", "arcana"]);
  });

  it("puts taken options after all pickable ones, ordered the same way", () => {
    const c = choice({ id: "a", options: ["perception", "stealth", "arcana", "athletics", "acrobatics"] });
    const other = choice({ id: "b", options: ["acrobatics", "arcana"], ownerName: "Rogue" });
    const i = input([c, other], { b: checked(["acrobatics", "arcana"]) });
    const out = pickOptions(i, c);
    expect(out.map((o) => o.value)).toEqual(["athletics", "stealth", "perception", "acrobatics", "arcana"]);
    expect(out.slice(3).every((o) => o.takenBy === "Rogue")).toBe(true);
  });

  it("keeps picked options where the sort puts them", () => {
    const c = choice({ id: "a", options: ["perception", "stealth", "arcana"] });
    const i = input([c], { a: checked(["arcana"]) });
    expect(values(i, c)).toEqual(["stealth", "perception", "arcana"]);
  });

  it("falls back to alphabetical when abilities have no scores", () => {
    const c = choice({ id: "a", options: ["stealth", "arcana", "athletics"] });
    expect(values(input([c], {}, null), c)).toEqual(["arcana", "athletics", "stealth"]);
  });

  it("leaves flagged picks that are not options at the end", () => {
    const c = choice({ id: "a", options: ["arcana", "stealth"] });
    const i = input([c], { a: checked(["religion"], []) });
    expect(values(i, c)).toEqual(["stealth", "arcana", "religion"]);
  });

  it("orders expertise by the doubled total, with Thieves' tools last", () => {
    const c = choice({ id: "e", kind: "expertise", options: ["perception", "stealth", "arcana", "thievesTools"] });
    const own = choice({ id: "s", options: ["perception", "stealth", "arcana"], count: 3 });
    const tool = choice({ id: "t", kind: "tool", step: "class", options: ["thievesTools"], count: 1 });
    const i = input([c, own, tool], { s: checked(["perception", "stealth", "arcana"]), t: checked(["thievesTools"]) });
    expect(values(i, c)).toEqual(["stealth", "perception", "arcana", "thievesTools"]);
  });

  it("keeps languages in their list order", () => {
    const c = choice({ id: "l", kind: "language", options: ["Elvish", "Common", "Dwarvish"] });
    expect(values(input([c]), c)).toEqual(["Elvish", "Common", "Dwarvish"]);
  });
});

describe("choiceTitles", () => {
  it("tells apart choices that would read the same", () => {
    const list = [
      choice({ id: "a", options: [], sourceName: "Zorp Lore" }),
      choice({ id: "b", options: [], sourceName: "Zorp Tricks" }),
      choice({ id: "c", options: [], ownerName: "Zorper" }),
      choice({ id: "d", options: [], kind: "language", count: 1, sourceName: "Zorp Tongues" }),
      choice({ id: "e", options: [], kind: "language", count: 1, sourceName: "Zorp Tongues" }),
    ];
    expect([...choiceTitles(input(list)).values()]).toEqual([
      "Fighter: choose 2 skills (Zorp Lore)",
      "Fighter: choose 2 skills (Zorp Tricks)",
      "Zorper: choose 2 skills",
      "Fighter: choose 1 language (Zorp Tongues) (1 of 2)",
      "Fighter: choose 1 language (Zorp Tongues) (2 of 2)",
    ]);
  });
});

describe("picking on the sheet", () => {
  const a = choice({ id: "a", options: ["athletics", "perception", "stealth"] });
  const b = choice({ id: "b", options: ["history", "insight"], count: 1 });
  const lang = choice({ id: "l", kind: "language", options: ["Common"] });
  const done = (picks: string[]): CheckedChoice => ({ picks, problems: [], valid: picks, complete: true });

  it("says what a press leaves: toggle, taken, full, and a single pick swapping", () => {
    expect(afterPress(a, [], "stealth", false)).toEqual(["stealth"]);
    expect(afterPress(a, ["stealth"], "stealth", true)).toEqual([]);
    expect(afterPress(a, [], "stealth", true)).toBeNull();
    expect(afterPress(a, ["athletics", "stealth"], "perception", false)).toBeNull();
    expect(afterPress(b, ["history"], "insight", false)).toEqual(["insight"]);
  });

  it("the active choice is the one asked for, else the first unfinished, never a language one", () => {
    expect(activeChoice([lang, a, b], {}, null)?.id).toBe("a");
    expect(activeChoice([lang, a, b], { a: done(["athletics", "stealth"]) }, null)?.id).toBe("b");
    expect(activeChoice([a, b], { a: done(["athletics", "stealth"]) }, "a")?.id).toBe("a");
    expect(activeChoice([a, b], {}, "gone")?.id).toBe("a");
    expect(activeChoice([a, b], { a: done(["athletics", "stealth"]), b: done(["history"]) }, null)).toBeNull();
    expect(activeChoice([a, b], {}, "")).toBeNull();
    expect(activeChoice([lang], {}, null)).toBeNull();
  });

  it("moves on only when a pick completes the choice, to the next unfinished one if any", () => {
    const one = { a: checked(["athletics"]) };
    expect(activeAfterPick([a, b], {}, a, ["athletics"])).toBe("a");
    expect(activeAfterPick([a, b], one, a, ["athletics", "stealth"])).toBe("b");
    expect(activeAfterPick([a, b], { ...one, b: done(["history"]) }, a, ["athletics", "stealth"])).toBeNull();
    expect(activeAfterPick([a, b], { b: done(["history"]) }, b, ["insight"])).toBe("b");
  });

  it("offers the best untaken skills, none without scores", () => {
    const other = choice({ id: "o", options: ["athletics"], count: 1 });
    const i = input([a, other], { o: checked(["athletics"]) });
    expect(bestPicks(i, a).map((o) => o.value)).toEqual(["stealth", "perception"]);
    expect(bestPicks(input([a], {}, null), a)).toEqual([]);
  });

  it("gives each row its state", () => {
    const i = input([a], { a: checked(["athletics", "stealth"]) });
    expect(Object.fromEntries(rowPicks(i, a).map((r) => [r.skill, r.state]))).toEqual({ athletics: "picked", stealth: "picked", perception: "full" });
  });
});
