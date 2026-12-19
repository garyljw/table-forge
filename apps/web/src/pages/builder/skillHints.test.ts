import { describe, expect, it } from "vitest";
import { ABILITY_ORDER, SKILL_ABILITY } from "@table-forge/core";
import { hintForKey, SAVE_HINTS, SKILL_HINTS } from "./skillHints.js";

describe("beginner hints", () => {
  it("has one short sentence for every skill and every saving throw", () => {
    expect(Object.keys(SKILL_HINTS).sort()).toEqual(Object.keys(SKILL_ABILITY).sort());
    expect(Object.keys(SAVE_HINTS).sort()).toEqual([...ABILITY_ORDER].sort());
    for (const t of [...Object.values(SKILL_HINTS), ...Object.values(SAVE_HINTS)]) {
      expect(t.length).toBeGreaterThan(20);
      expect(t.length).toBeLessThanOrEqual(115);
      expect(t).toMatch(/[.]$/);
    }
  });

  it("finds a hint from a sheet row key, and nothing for other rows", () => {
    expect(hintForKey("skill.stealth")?.text).toBe(SKILL_HINTS.stealth);
    expect(hintForKey("save.dexterity")?.text).toBe(SAVE_HINTS.dexterity);
    expect(hintForKey("skill.toString")).toBeUndefined();
    expect(hintForKey("tools")).toBeUndefined();
  });
});
