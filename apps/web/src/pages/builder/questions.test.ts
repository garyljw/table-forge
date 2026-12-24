import { describe, expect, it } from "vitest";
import { article, backgroundQuestion, classQuestion, equipmentQuestion, equipmentQuestions, raceQuestion, styleQuestion, subclassQuestion, subraceQuestion } from "./questions.js";

describe("the coach's questions", () => {
  it("says tap on a phone and point elsewhere, and names the race the classes are ordered for", () => {
    expect(classQuestion(false, null).lines).toEqual(["This is the biggest choice. Point at one and watch the sheet."]);
    expect(classQuestion(true, null).lines).toEqual(["This is the biggest choice. Tap one to see what it does to your sheet."]);
    expect(classQuestion(false, "Zorp").lines[1]).toBe("Ordered by how well each class suits your Zorp.");
  });

  it("promises the best matches only when the races are ranked", () => {
    expect(raceQuestion(null).lines).toEqual(["Each one nudges your numbers."]);
    expect(raceQuestion("Zorp").lines[1]).toBe("The best matches for a Zorp come first.");
    expect(raceQuestion("Oozer").lines[1]).toBe("The best matches for an Oozer come first.");
  });

  it("uses a or an", () => {
    expect(article("Zorp")).toBe("a");
    expect(article("oozer")).toBe("an");
    expect(subclassQuestion("Oozer", "subclass").lines[0]).toContain("An Oozer chooses it");
    expect(styleQuestion("Zorp").lines[0]).toContain("A Zorp picks one");
  });

  it("names the game term under a follow-up question", () => {
    expect(subclassQuestion("Zorp", "oath").lines[0]).toContain("This is called an oath.");
    expect(styleQuestion("Zorp").lines[0]).toContain("Fighting Style");
    expect(subraceQuestion("Zorp")).toEqual({ title: "What kind of Zorp are you?", lines: ["This is called your subrace. Pick one to finish this step."] });
  });

  it("gives why backgrounds are unranked in place of the ordering", () => {
    expect(backgroundQuestion("Zz hint.").lines[1]).toBe("Zz hint.");
    expect(backgroundQuestion(null).lines[1]).toContain("Ordered by how well");
  });

  it("asks by what a choice is, or else by name, and never twice alike", () => {
    const q = (kind: "weapon" | "armour" | "pack" | "roll" | "other", short: string, long = short) => ({ kind, named: { short, long } });
    expect(equipmentQuestions([q("weapon", "W?"), q("armour", "A?"), q("pack", "P?"), q("other", "Zorp mail or Zorp cloak?")])).toEqual(["Which weapon do you want?", "Which armour do you want?", "Which pack do you want?", "Zorp mail or Zorp cloak?"]);
    expect(equipmentQuestions([q("weapon", "W1?"), q("weapon", "W2?"), q("weapon", "Zz axe or Zz bow?")])).toEqual(["Which weapon do you want?", "Which other weapon do you want?", "Zz axe or Zz bow?"]);
    expect(equipmentQuestions([q("other", "Zz a or Zz b?", "Zz a and Zz c or Zz b?"), q("other", "Zz a or Zz b?", "Zz a and Zz d or Zz b?")])).toEqual(["Zz a and Zz c or Zz b?", "Zz a and Zz d or Zz b?"]);
    expect(equipmentQuestions([q("other", "Zz Symbols: which one?"), q("other", "Zz Symbols: which one?")])).toEqual(["Zz Symbols: which one? (1 of 2)", "Zz Symbols: which one? (2 of 2)"]);
  });

  it("points at Armour Class only when there is a choice to try, and not on a phone", () => {
    const watch = "Watch Armour Class and Attacks as you try each one.";
    expect(equipmentQuestion("choose", false).lines).toContain(watch);
    expect(equipmentQuestion("choose", true).lines).not.toContain(watch);
    expect(equipmentQuestion("fixed", false).lines).not.toContain(watch);
    expect(equipmentQuestion("gold", false).lines).toEqual([]);
  });
});
