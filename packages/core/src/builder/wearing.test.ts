import { describe, expect, it } from "vitest";
import type { AbilityKey, ClassFact } from "@table-forge/shared";
import { encodeWearing, fightingStyleChoice, FIGHTING_STYLE_TEXT, parseWearing, encodeFightingStylePick, parseFightingStylePick, pickedFightingStyle, resolveWearing, wearablesOf, type ArmorClassInput, type ArmorStats, type WornPiece } from "./index.js";

const src = (name = "Feature") => ({ featureId: null, name });
const MODS: Record<AbilityKey, number> = { strength: 3, dexterity: 2, constitution: 3, intelligence: 0, wisdom: 0, charisma: 0 };
const stats = (category: ArmorStats["category"], acBase: number, addsDexModifier: boolean, dexModifierCap: number | null, extra: Partial<ArmorStats> = {}): ArmorStats => ({ category, acBase, addsDexModifier, dexModifierCap, ...extra });
const STATS: Record<string, ArmorStats> = {
  zz_leather: stats("light", 11, true, null),
  zz_scale: stats("medium", 14, true, 2),
  zz_mail: stats("heavy", 16, false, null, { strengthRequired: 13 }),
  zz_plate: stats("heavy", 18, false, null, { strengthRequired: 15 }),
  zz_buckler: stats("shield", 2, false, null),
};
const NAMES: Record<string, string> = { zz_leather: "Zorp leather", zz_scale: "Zorp scale", zz_mail: "Zorp mail", zz_plate: "Zorp plate", zz_buckler: "Zorp buckler" };
const owned = (...ids: string[]) => wearablesOf(ids.map((id) => ({ ref: "armor" as const, itemId: id, name: NAMES[id] ?? id })), (id) => STATS[id]);
const base = (o: Partial<Omit<ArmorClassInput, "armor" | "shield">> = {}): Omit<ArmorClassInput, "armor" | "shield"> => ({ mods: MODS, strength: 16, training: [{ armor: "light" }, { armor: "medium" }, { armor: "heavy" }, { armor: "shields" }], level: 1, fightingStyle: null, ...o });
const NONE = { armorId: null, shield: null };
const ids = (w: { armor: WornPiece | null; shield: WornPiece | null }) => [w.armor?.id ?? null, w.shield?.id ?? null];

describe("wearablesOf", () => {
  it("splits armour and shields by record, once each, in item order", () => {
    const w = owned("zz_mail", "zz_buckler", "zz_leather", "zz_mail");
    expect(w.armors.map((a) => a.id)).toEqual(["zz_mail", "zz_leather"]);
    expect(w.shields.map((a) => a.id)).toEqual(["zz_buckler"]);
  });
  it("lists armour-table items with no loaded record as unknown, and skips other items", () => {
    const w = wearablesOf([{ ref: "armor", itemId: "zz_gone", name: "Zorp gone" }, { ref: "armor", itemId: null, name: "Zorp cloak" }, { ref: "weapons", itemId: "zz_axe", name: "Zorp axe" }, { ref: null, itemId: null, name: "Rope" }], (id) => STATS[id]);
    expect(w).toEqual({ armors: [], shields: [], unknown: ["Zorp gone"] });
  });
});

describe("draft keys", () => {
  it("parses wa and ws defensively", () => {
    expect(parseWearing(null, null)).toEqual(NONE);
    expect(parseWearing("", "x")).toEqual(NONE);
    expect(parseWearing("none", "0")).toEqual({ armorId: "none", shield: false });
    expect(parseWearing("zz_mail", "1")).toEqual({ armorId: "zz_mail", shield: true });
    expect(parseWearing("a".repeat(500), "2")).toEqual(NONE);
  });
  it("reads and writes what is in each hand", () => {
    expect(parseWearing(null, null, "zz_axe", "none")).toEqual({ ...NONE, main: "zz_axe", off: "none" });
    expect(parseWearing(null, null, "", "a".repeat(500))).toEqual(NONE);
    expect(encodeWearing({ ...NONE, main: "zz_axe", off: "none" })).toEqual({ wa: undefined, ws: undefined, hm: "zz_axe", ho: "none" });
  });
  it("encodes back to the same", () => {
    expect(encodeWearing(NONE)).toEqual({ wa: undefined, ws: undefined });
    expect(encodeWearing({ armorId: "none", shield: false })).toEqual({ wa: "none", ws: "0" });
    expect(encodeWearing({ armorId: "zz_mail", shield: true })).toEqual({ wa: "zz_mail", ws: "1" });
    const e = encodeWearing({ armorId: "zz_scale", shield: false });
    expect(parseWearing(e.wa, e.ws)).toEqual({ armorId: "zz_scale", shield: false });
  });
});

describe("default wearing", () => {
  it("wears nothing when nothing is owned", () => {
    const w = resolveWearing(NONE, owned(), base());
    expect(ids(w)).toEqual([null, null]);
    expect(w.result.total).toBe(12);
    expect(w.armorChosen).toBe(false);
  });
  it("wears the highest Armour Class that raises no warning, shield included", () => {
    expect(ids(resolveWearing(NONE, owned("zz_leather", "zz_mail", "zz_plate", "zz_buckler"), base()))).toEqual(["zz_plate", "zz_buckler"]);
  });
  it("skips armour the character is not trained in", () => {
    const training = [{ armor: "light" as const }];
    const w = resolveWearing(NONE, owned("zz_leather", "zz_mail", "zz_buckler"), base({ training }));
    expect(ids(w)).toEqual(["zz_leather", null]);
    expect(w.result.messages.filter((m) => m.kind === "warning")).toEqual([]);
  });
  it("skips armour the Strength is too low for", () => {
    expect(ids(resolveWearing(NONE, owned("zz_mail", "zz_plate"), base({ strength: 14 })))[0]).toBe("zz_mail");
    expect(ids(resolveWearing(NONE, owned("zz_mail", "zz_plate"), base({ strength: 10 })))[0]).toBeNull();
  });
  it("prefers no armour when armour is not better", () => {
    const cls = { name: "Zz", facts: [{ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed", level: 1, source: src("Def") }] as ClassFact[] };
    // 10+2+3 = 15 beats leather (13); scale is 16.
    expect(ids(resolveWearing(NONE, owned("zz_leather"), base({ cls })))[0]).toBeNull();
    expect(ids(resolveWearing(NONE, owned("zz_scale"), base({ cls })))[0]).toBe("zz_scale");
  });
  it("breaks a tie towards no armour, then lighter armour", () => {
    // Medium 14 + Dex 2 = 16 ties with heavy 16.
    expect(ids(resolveWearing(NONE, owned("zz_mail", "zz_scale"), base()))[0]).toBe("zz_scale");
    expect(ids(resolveWearing(NONE, owned("zz_scale", "zz_mail"), base()))[0]).toBe("zz_scale");
    // Leather 11 + Dex 2 = 13 ties with an unarmoured formula of 10 + Dex 2 + Con 1 = 13.
    const cls = { name: "Zz", facts: [{ kind: "unarmoredArmorClass", base: 10, abilities: ["dexterity", "constitution"], shield: "allowed", level: 1, source: src("Def") }] as ClassFact[] };
    const w = resolveWearing(NONE, owned("zz_leather"), base({ cls, mods: { ...MODS, constitution: 1 } }));
    expect(w.armor).toBeNull();
    expect(w.result.total).toBe(13);
  });
  it("does not wear a shield the class may not use, or a restricted armour", () => {
    const cls = { name: "Zzmystic", facts: [{ kind: "armorRestriction", forbiddenArmorIds: ["zz_mail"], shields: "forbidden", level: 1, source: src("Prof") }] as ClassFact[] };
    expect(ids(resolveWearing(NONE, owned("zz_mail", "zz_leather", "zz_buckler"), base({ cls })))).toEqual(["zz_leather", null]);
  });
  it("falls to no armour while the scores are not set", () => {
    expect(ids(resolveWearing(NONE, owned("zz_leather"), base({ mods: null })))).toEqual([null, null]);
  });
  it("does not choose armour whose Armour Class cannot be worked out over armour that can", () => {
    // Stats map has no record for "zz_odd": it is unknown, never offered.
    const w = owned("zz_odd", "zz_leather");
    expect(w.unknown).toEqual(["zz_odd"]);
    expect(ids(resolveWearing(NONE, w, base()))[0]).toBe("zz_leather");
  });
});

describe("the player's picks", () => {
  const all = owned("zz_leather", "zz_plate", "zz_buckler");
  it("wearing nothing on purpose beats the default", () => {
    const w = resolveWearing({ armorId: "none", shield: null }, all, base());
    expect(w.armor).toBeNull();
    expect(w.armorChosen).toBe(true);
    // The shield is still the default (best) one.
    expect(w.shield?.id).toBe("zz_buckler");
    expect(w.shieldChosen).toBe(false);
  });
  it("a chosen armour is worn even with a warning", () => {
    const w = resolveWearing({ armorId: "zz_plate", shield: null }, all, base({ strength: 10 }));
    expect(w.armor?.id).toBe("zz_plate");
    expect(w.result.messages.map((m) => m.code)).toContain("strength");
  });
  it("the default for the shield respects the chosen armour", () => {
    const w = resolveWearing({ armorId: "zz_leather", shield: null }, all, base());
    expect(ids(w)).toEqual(["zz_leather", "zz_buckler"]);
  });
  it("a chosen shield setting is kept either way", () => {
    expect(resolveWearing({ armorId: null, shield: false }, all, base()).shield).toBeNull();
    expect(resolveWearing({ armorId: null, shield: false }, all, base()).shieldChosen).toBe(true);
    expect(resolveWearing({ armorId: "none", shield: true }, all, base()).shield?.id).toBe("zz_buckler");
  });
  it("a pick that is not owned (stale or hand-edited) counts as not picked", () => {
    const w = resolveWearing({ armorId: "zz_nothing", shield: null }, all, base());
    expect(w.armorChosen).toBe(false);
    expect(w.armor?.id).toBe("zz_plate");
  });
  it("a shield pick means nothing when no shield is owned", () => {
    const w = resolveWearing({ armorId: null, shield: true }, owned("zz_leather"), base());
    expect(w.shield).toBeNull();
    expect(w.shieldChosen).toBe(false);
  });
});

describe("fighting style", () => {
  const cls = (level = 1) => ({
    name: "Zzfighter",
    facts: [{ kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level, source: src("Fighting Style") }] as ClassFact[],
  });
  it("is offered at or after the level the class gains it, and not before", () => {
    expect(fightingStyleChoice(cls(1), 1)?.options.map((o) => o.name)).toEqual(["Zz Shooting", "Zz Guarding"]);
    expect(fightingStyleChoice(cls(1), 1)).toMatchObject({ owner: "Zzfighter", feature: "Fighting Style" });
    expect(fightingStyleChoice(cls(2), 1)).toBeNull();
    expect(fightingStyleChoice(cls(2), 2)).not.toBeNull();
  });
  it("is not offered with no facts or no class", () => {
    expect(fightingStyleChoice(null, 1)).toBeNull();
    expect(fightingStyleChoice({ name: "Zz", facts: null }, 1)).toBeNull();
    expect(fightingStyleChoice({ name: "Zz", facts: [] }, 1)).toBeNull();
  });
  it("a pick counts only while its name is offered", () => {
    const choice = fightingStyleChoice(cls(), 1);
    expect(pickedFightingStyle(choice, "Zz Guarding")).toEqual({ name: "Zz Guarding", effect: "defense" });
    expect(pickedFightingStyle(choice, "Zz Gone")).toBeNull();
    expect(pickedFightingStyle(choice, null)).toBeNull();
    expect(pickedFightingStyle(null, "Zz Guarding")).toBeNull();
  });
  it("has a plain line for every effect", () => {
    expect(Object.keys(FIGHTING_STYLE_TEXT).sort()).toEqual(["archery", "defense", "dueling", "greatWeaponFighting", "protection", "twoWeaponFighting"]);
    expect(FIGHTING_STYLE_TEXT.defense).toBe("+1 AC while wearing armour");
  });
  it("Defense raises the default Armour Class only while armour is worn", () => {
    const fs = { name: "Zz Guarding", effect: "defense" as const, owner: "Zzfighter" };
    expect(resolveWearing(NONE, owned("zz_scale"), base({ fightingStyle: fs })).result.total).toBe(17);
  });
});

describe("Fighting Style draft value", () => {
  it("round-trips for the class it was picked for, percent-encoding both parts", () => {
    expect(encodeFightingStylePick("zz_guardian", "Zz Guarding")).toBe("zz_guardian:Zz%20Guarding");
    expect(parseFightingStylePick(encodeFightingStylePick("zz_guardian", "Zz Guarding"), "zz_guardian")).toBe("Zz Guarding");
    expect(parseFightingStylePick(encodeFightingStylePick("zz:odd", "Zz: Odd"), "zz:odd")).toBe("Zz: Odd");
  });
  it("is ignored for another class, a bare name, or anything malformed", () => {
    const raw = encodeFightingStylePick("zz_guardian", "Zz Guarding");
    expect(parseFightingStylePick(raw, "zz_scout")).toBeNull();
    expect(parseFightingStylePick(raw, null)).toBeNull();
    for (const bad of [null, undefined, "", "Zz Guarding", ":Zz", "zz_guardian:", "zz_guardian:%E0%A4%A"]) expect(parseFightingStylePick(bad, "zz_guardian")).toBeNull();
  });
});
