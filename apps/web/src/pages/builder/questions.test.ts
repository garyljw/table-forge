import { describe, expect, it } from "vitest";
import { article, backgroundQuestion, classQuestion, equipmentQuestion, raceQuestion, styleQuestion, subclassQuestion, subraceQuestion } from "./questions.js";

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
    expect(subclassQuestion("Oozer").lines[0]).toContain("An Oozer chooses it");
    expect(styleQuestion("Zorp").lines[0]).toContain("A Zorp picks one");
  });

  it("names the game term under a follow-up question", () => {
    expect(subclassQuestion("Zorp").lines[0]).toContain("subclass");
    expect(styleQuestion("Zorp").lines[0]).toContain("Fighting Style");
    expect(subraceQuestion("Zorp")).toEqual({ title: "What kind of Zorp are you?", lines: ["This is called your subrace. Pick one to finish this step."] });
  });

  it("gives why backgrounds are unranked in place of the ordering", () => {
    expect(backgroundQuestion("Zz hint.").lines[1]).toBe("Zz hint.");
    expect(backgroundQuestion(null).lines[1]).toContain("Ordered by how well");
  });

  it("points at Armour Class only when there is a choice to try, and not on a phone", () => {
    const watch = "Watch Armour Class and Attacks as you try each one.";
    expect(equipmentQuestion("choose", false).lines).toContain(watch);
    expect(equipmentQuestion("choose", true).lines).not.toContain(watch);
    expect(equipmentQuestion("fixed", false).lines).not.toContain(watch);
    expect(equipmentQuestion("gold", false).lines).toEqual([]);
  });
});
