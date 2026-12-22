import { describe, expect, it } from "vitest";
import { armorStatLine, itemDetailLine, itemStatLine, weaponDetailLine, weaponPropertiesText, weaponStatLine } from "./equipmentStats.js";

describe("weaponStatLine", () => {
  it("joins the dice and the type", () => expect(weaponStatLine({ damageDice: "1d8", damageType: "slashing" })).toBe("1d8 slashing"));
  it("prefixes the category and kind", () => {
    expect(weaponStatLine({ category: "simple", kind: "melee", damageDice: "1d6", damageType: "bludgeoning" })).toBe("Simple melee · 1d6 bludgeoning");
    expect(weaponStatLine({ category: "martial", kind: "ranged", damageDice: "1d8", damageType: "piercing" })).toBe("Martial ranged · 1d8 piercing");
  });
  it("leaves out a missing word, never guessing", () => {
    expect(weaponStatLine({ category: "martial", damageDice: "1d8", damageType: null })).toBe("Martial · 1d8");
    expect(weaponStatLine({ kind: "ranged", damageDice: "1d8", damageType: null })).toBe("Ranged · 1d8");
    expect(weaponStatLine({ category: "simple", kind: "melee" })).toBe("Simple melee");
  });
  it("gives the dice alone when the type is not recorded", () => expect(weaponStatLine({ damageDice: "1d6", damageType: null })).toBe("1d6"));
  it("gives a flat amount", () => expect(weaponStatLine({ damageDice: "1", damageType: "piercing" })).toBe("1 piercing"));
  it("gives nothing for a weapon that does no damage, or has none recorded", () => {
    expect(weaponStatLine({ damageDice: "0", damageType: null })).toBeNull();
    expect(weaponStatLine({})).toBeNull();
  });
});

describe("armorStatLine", () => {
  it("shows a flat AC when no Dexterity counts", () => expect(armorStatLine({ category: "heavy", acBase: 16, addsDexModifier: false, dexModifierCap: null })).toBe("Heavy · AC 16"));
  it("shows full Dexterity", () => expect(armorStatLine({ category: "light", acBase: 11, addsDexModifier: true, dexModifierCap: null })).toBe("Light · AC 11 + Dex"));
  it("shows a Dexterity cap", () => expect(armorStatLine({ category: "medium", acBase: 14, addsDexModifier: true, dexModifierCap: 2 })).toBe("Medium · AC 14 + Dex (max 2)"));
  it("reads a cap of 0 as no Dexterity", () => expect(armorStatLine({ category: "medium", acBase: 14, addsDexModifier: true, dexModifierCap: 0 })).toBe("Medium · AC 14"));
  it("shows a shield as a bonus", () => expect(armorStatLine({ category: "shield", acBase: 2, addsDexModifier: false, dexModifierCap: null })).toBe("Shield · +2 AC"));
});

describe("itemStatLine", () => {
  const data = {
    weapons: [{ id: "zz_zorp-axe", name: "Zorp axe", category: "martial" as const, kind: "melee" as const, damageDice: "1d8", damageType: "slashing" }],
    armorStatsOf: (id: string) => (id === "zz_zorp-mail" ? { category: "heavy" as const, acBase: 16, addsDexModifier: false, dexModifierCap: null } : undefined),
  };
  it("finds weapons and armour by table and id", () => {
    expect(itemStatLine("weapons", "zz_zorp-axe", data)).toBe("Martial melee · 1d8 slashing");
    expect(itemStatLine("armor", "zz_zorp-mail", data)).toBe("Heavy · AC 16");
  });
  it("gives nothing for other tables, missing ids or records that are not loaded", () => {
    expect(itemStatLine("items", "zz_zorp-axe", data)).toBeNull();
    expect(itemStatLine("weapons", null, data)).toBeNull();
    expect(itemStatLine("weapons", "zz_nope", data)).toBeNull();
    expect(itemStatLine("armor", "zz_nope", data)).toBeNull();
    expect(itemStatLine("weapons", "zz_zorp-axe", { weapons: null })).toBeNull();
  });
});

describe("weaponDetailLine", () => {
  const base = { category: "martial", kind: "melee", damageDice: "1d8", damageType: "slashing" };
  const range = { normalFeet: 20, longFeet: 60 };
  it("adds each shape of properties, in a stable order", () => {
    expect(weaponDetailLine({ ...base, properties: ["versatile"], versatileDice: "1d10" })).toBe("Martial melee · 1d8 slashing · versatile 1d10");
    expect(weaponDetailLine({ ...base, properties: ["thrown", "light", "finesse"], range })).toBe("Martial melee · 1d8 slashing · finesse, light, thrown 20/60 ft");
    expect(weaponDetailLine({ ...base, kind: "ranged", properties: ["two-handed", "range", "loading", "ammunition"], range: { normalFeet: 80, longFeet: 320 } })).toBe("Martial ranged · 1d8 slashing · ammunition, loading, two-handed, range 80/320 ft");
  });
  it("says versatile with no die, and nothing when properties are unknown or empty", () => {
    expect(weaponPropertiesText({ properties: ["versatile"], versatileDice: null })).toBe("versatile");
    expect(weaponPropertiesText({ properties: ["thrown"] })).toBe("thrown");
    expect(weaponDetailLine({ ...base, properties: null, range })).toBe("Martial melee · 1d8 slashing");
    expect(weaponDetailLine({ ...base, properties: [] })).toBe("Martial melee · 1d8 slashing");
  });
  it("is used by the detail line of an item, while the short line stays short", () => {
    const data = { weapons: [{ id: "zz_axe", name: "Zorp axe", category: "martial" as const, kind: "melee" as const, damageDice: "1d8", damageType: "slashing", properties: ["heavy"] }] };
    expect(itemDetailLine("weapons", "zz_axe", data)).toBe("Martial melee · 1d8 slashing · heavy");
    expect(itemStatLine("weapons", "zz_axe", data)).toBe("Martial melee · 1d8 slashing");
  });
});
