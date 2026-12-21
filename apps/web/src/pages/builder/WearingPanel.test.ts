import { describe, expect, it } from "vitest";
import { shieldLabel } from "./WearingPanel.js";

const stats = { category: "shield" as const, acBase: 2, addsDexModifier: false, dexModifierCap: null };

describe("shieldLabel", () => {
  it("leaves out the name when the record is just called Shield", () => {
    expect(shieldLabel({ name: "Shield", stats })).toBe("Shield · +2 AC");
    expect(shieldLabel({ name: "shield", stats })).toBe("Shield · +2 AC");
  });
  it("keeps the name when it is something else", () => expect(shieldLabel({ name: "Tower Shield", stats })).toBe("Tower Shield — Shield · +2 AC"));
  it("gives just the name with no stats", () => expect(shieldLabel({ name: "Shield", stats: null })).toBe("Shield"));
});
