import { describe, expect, it } from "vitest";
import type { BuilderChoice } from "@table-forge/core";
import { toolPrompt } from "./ToolPicks.js";

const choice = (count: number, options: string[]) => ({ kind: "tool", ownerName: "Zorp", count, options }) as unknown as BuilderChoice;

describe("what a tool choice from a fixed list says it is for", () => {
  it("names up to four options", () => {
    expect(toolPrompt(choice(1, ["Zorp hammer", "Zorp saw", "Zorp file"]))).toBe("Zorp: choose Zorp hammer, Zorp saw or Zorp file");
    expect(toolPrompt(choice(2, ["Zorp hammer", "Zorp saw", "Zorp file"]))).toBe("Zorp: choose 2 of Zorp hammer, Zorp saw or Zorp file");
  });

  it("says how many tools when there are too many to name", () => {
    const many = ["Zz a", "Zz b", "Zz c", "Zz d", "Zz e"];
    expect(toolPrompt(choice(1, many))).toBe("Zorp: choose 1 tool");
    expect(toolPrompt(choice(2, many))).toBe("Zorp: choose 2 tools");
  });
});
