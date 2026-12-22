import { describe, expect, it } from "vitest";
import type { AbilityKey } from "@table-forge/shared";
import { parseWearing, resolveHands, wearablesOf, type ArmorStats, type EquipmentWeapon, type FightingStylePick, type HandsInput, type MartialArts, type OwnedWeapon, type WearingChoice } from "./index.js";

// Invented records only.
const MODS: Record<AbilityKey, number> = { strength: 3, dexterity: 2, constitution: 0, intelligence: 0, wisdom: 0, charisma: 0 };
const w = (id: string, o: Partial<EquipmentWeapon> = {}, quantity = 1): OwnedWeapon => ({ id, name: id, quantity, record: { id, name: id, category: "martial", kind: "melee", damageDice: "1d8", damageType: "slashing", properties: [], ...o } });
const sword = w("sword", { properties: ["versatile"], versatileDice: "1d10" });
const short = w("short", { damageDice: "1d6", properties: ["light", "finesse"] });
const dagger = w("dagger", { category: "simple", damageDice: "1d4", properties: ["light", "finesse"] });
const daggers = { ...dagger, quantity: 2 };
const great = w("great", { damageDice: "2d6", properties: ["heavy", "two-handed"] });
const bow = w("bow", { kind: "ranged", damageDice: "1d8", properties: ["two-handed"] });
const staff = w("staff", { category: "simple", damageDice: "1d6", properties: ["versatile"], versatileDice: "1d8" });

const STATS: Record<string, ArmorStats> = { buckler: { category: "shield", acBase: 2, addsDexModifier: false, dexModifierCap: null }, leather: { category: "light", acBase: 11, addsDexModifier: true, dexModifierCap: null } };
const wearables = (...ids: string[]) => wearablesOf(ids.map((id) => ({ ref: "armor" as const, itemId: id, name: id })), (id) => STATS[id]);
const SHIELD = wearables("buckler");
const style = (effect: FightingStylePick["effect"]): FightingStylePick => ({ name: "Zorp Style", effect, owner: "Zorper" });
const fists: MartialArts = { name: "Zorp Fists", die: "1d4", weaponIds: ["short"], simpleMelee: { exceptProperties: ["two-handed"] }, bonusUnarmedStrike: true };
const NONE: WearingChoice = { armorId: null, shield: null };

interface Opts {
  choice?: Partial<WearingChoice>;
  wear?: HandsInput["wearables"];
  fightingStyle?: FightingStylePick | null;
  martialArts?: MartialArts | null;
  training?: HandsInput["training"];
}
const TRAINED: HandsInput["training"] = { categories: [{ category: "simple", sources: [] }, { category: "martial", sources: [] }], specific: [] };
function run(weapons: readonly OwnedWeapon[] | null, o: Opts = {}) {
  const r = resolveHands({
    choice: { ...NONE, ...o.choice },
    wearables: o.wear ?? wearables(),
    weapons,
    armorInput: { mods: MODS, strength: 16, training: [{ armor: "light" }, { armor: "shields" }], level: 1, fightingStyle: o.fightingStyle ?? null },
    training: o.training ?? TRAINED,
    martialArts: o.martialArts ?? null,
  });
  return { main: r.hands.main?.id ?? null, off: r.hands.off?.id ?? null, shield: r.wearing.shield !== null, ac: r.wearing.result.total, mainChosen: r.hands.mainChosen, offChosen: r.hands.offChosen, shieldChosen: r.wearing.shieldChosen, resolved: r.hands.resolved };
}

describe("a two-handed main pick", () => {
  it("empties the off hand and puts the shield away, without forgetting either pick", () => {
    const choice = { main: "great", shield: true, off: "dagger" };
    expect(run([great, dagger], { wear: SHIELD, choice })).toMatchObject({ main: "great", off: null, shield: false, ac: 12, mainChosen: true, offChosen: false, shieldChosen: true });
    expect(run([great, dagger, sword], { wear: SHIELD, choice: { ...choice, main: "sword" } })).toMatchObject({ main: "sword", off: "dagger", shield: false });
    expect(run([great, sword], { wear: SHIELD, choice: { main: "sword", shield: true } })).toMatchObject({ main: "sword", shield: true, ac: 14 });
  });
});

describe("off-hand picks", () => {
  it("a picked weapon or an empty off hand means no shield", () => {
    expect(run([sword, dagger], { wear: SHIELD, choice: { off: "dagger" } })).toMatchObject({ main: "sword", off: "dagger", shield: false, offChosen: true });
    expect(run([sword], { wear: SHIELD, choice: { off: "none", shield: false } })).toMatchObject({ main: "sword", off: null, shield: false, offChosen: true });
  });
  it("ws=1 on its own (an older draft) keeps the shield", () => {
    expect(run([sword, short], { wear: SHIELD, choice: parseWearing(null, "1") })).toMatchObject({ main: "sword", off: null, shield: true, shieldChosen: true });
  });
  it("a stale off-hand pick with no shield pick falls back to the default, shield included", () => {
    expect(run([sword], { wear: SHIELD, choice: parseWearing(null, null, null, "gone") })).toMatchObject({ main: "sword", off: null, shield: true, shieldChosen: false, offChosen: false });
  });
  it("ws=0 on its own leaves the off hand to the default", () => {
    expect(run([short, dagger], { wear: SHIELD, choice: parseWearing(null, "0") })).toMatchObject({ main: "short", off: "dagger", shield: false });
  });
  it("ignores a two-handed weapon in the off hand", () => {
    expect(run([sword, great], { choice: { off: "great" } })).toMatchObject({ off: null, offChosen: false });
  });
});

describe("stale picks and quantities", () => {
  it("counts a pick of a weapon no longer owned as not picked", () => {
    expect(run([sword], { wear: SHIELD, choice: { main: "gone", off: "gone2" } })).toMatchObject({ main: "sword", off: null, shield: true, mainChosen: false, offChosen: false });
  });
  it("needs two copies to hold the same weapon in both hands", () => {
    const choice = { main: "dagger", off: "dagger" };
    expect(run([dagger], { choice })).toMatchObject({ main: "dagger", off: null, offChosen: false });
    expect(run([daggers], { choice })).toMatchObject({ main: "dagger", off: "dagger", offChosen: true });
  });
  it("does not default the only copy of the off-hand pick into the main hand", () => {
    expect(run([sword, dagger], { choice: { off: "sword" } })).toMatchObject({ main: "dagger", off: "sword" });
  });
});

describe("defaults", () => {
  it("sword and board: the best one-handed weapon beside the shield", () => {
    expect(run([great, sword, dagger], { wear: SHIELD })).toMatchObject({ main: "sword", off: null, shield: true, ac: 14, mainChosen: false });
  });
  it("uses the biggest damage with no shield, counting both hands on a versatile weapon", () => {
    expect(run([great, sword])).toMatchObject({ main: "great", off: null });
    expect(run([w("flail", { damageDice: "1d8" }), sword])).toMatchObject({ main: "sword" });
    expect(run([w("flail", { damageDice: "1d10" }), sword])).toMatchObject({ main: "flail" });
  });
  it("puts a second light weapon in the off hand, or a second copy", () => {
    expect(run([dagger, short])).toMatchObject({ main: "short", off: "dagger" });
    expect(run([daggers])).toMatchObject({ main: "dagger", off: "dagger" });
    expect(run([dagger])).toMatchObject({ main: "dagger", off: null });
  });
  it("adds no second weapon when the main one is not light", () => {
    expect(run([sword, dagger])).toMatchObject({ main: "sword", off: null });
  });
  it("ranks trained weapons first", () => {
    expect(run([great, dagger], { training: { categories: [{ category: "simple", sources: [] }], specific: [] } })).toMatchObject({ main: "dagger" });
  });
  it("breaks a tie towards melee, then the owned order", () => {
    const thrown = w("a", { kind: "ranged" });
    const b = w("b");
    const c = w("c");
    // The modifiers are Strength +3 and Dexterity +2, so make the ranged weapon's die make up the difference.
    expect(run([w("a", { kind: "ranged", damageDice: "1d12" }), b], { wear: SHIELD })).toMatchObject({ main: "a" });
    expect(run([thrown, b], { wear: SHIELD })).toMatchObject({ main: "b" });
    expect(run([b, c], { wear: SHIELD })).toMatchObject({ main: "b" });
    expect(run([c, b], { wear: SHIELD })).toMatchObject({ main: "c" });
  });
  it("breaks an exact damage tie towards melee", () => {
    // Finesse makes both use Strength +3.
    const ranged = w("r", { kind: "ranged", properties: ["finesse"] });
    expect(run([ranged, w("m")], { wear: SHIELD })).toMatchObject({ main: "m" });
  });
  it("carries no shield when every weapon is two-handed, unless the player says so", () => {
    expect(run([great, bow], { wear: SHIELD })).toMatchObject({ main: "great", shield: false, ac: 12, shieldChosen: false });
    expect(run([great], { wear: SHIELD, choice: { shield: true } })).toMatchObject({ main: null, off: null, shield: true });
  });
  it("carries it after all when the main hand is emptied on purpose, unless the player left it off", () => {
    expect(run([great, bow], { wear: SHIELD, choice: { main: "none" } })).toMatchObject({ main: null, off: null, shield: true, ac: 14, shieldChosen: false });
    expect(run([great], { wear: SHIELD, choice: { main: "none", shield: false } })).toMatchObject({ shield: false, ac: 12, shieldChosen: true });
    expect(run([great], { wear: SHIELD, choice: { main: "none", off: "none" } })).toMatchObject({ shield: false });
  });
  it("still carries a shield with no weapons at all", () => {
    expect(run([], { wear: SHIELD })).toMatchObject({ main: null, shield: true });
  });
  it("leaves the off hand empty when the main hand is chosen empty", () => {
    expect(run([short, dagger], { choice: { main: "none" } })).toMatchObject({ main: null, off: null, mainChosen: true });
  });
});

describe("Dueling", () => {
  const fightingStyle = style("dueling");
  it("adds no second weapon", () => {
    expect(run([short, dagger], { fightingStyle })).toMatchObject({ main: "short", off: null });
  });
  it("takes the better of one hand with the bonus and two hands", () => {
    // Strength +3: the sword is 9.5 in one hand with the bonus and 8.5 in two; 2d6 is 10; a two-handed d10 is 8.5.
    expect(run([sword, great], { fightingStyle })).toMatchObject({ main: "great" });
    expect(run([w("maul", { damageDice: "1d10", properties: ["two-handed"] }), sword], { fightingStyle })).toMatchObject({ main: "sword" });
  });
});

describe("martial arts", () => {
  it("prefers covered weapons and keeps the off hand empty", () => {
    expect(run([great, short, dagger], { martialArts: fists })).toMatchObject({ main: "short", off: null });
    expect(run([great, staff], { martialArts: fists })).toMatchObject({ main: "staff", off: null });
  });
  it("does not count with armour or a shield", () => {
    expect(run([great, staff], { martialArts: fists, wear: wearables("leather") })).toMatchObject({ main: "great" });
  });
  it("leaves the main hand empty rather than fill in a weapon it does not cover", () => {
    expect(run([great], { martialArts: fists })).toMatchObject({ main: null, off: null, mainChosen: false });
  });
  it("never fills in an uncovered weapon when a covered one fits, even an untrained one", () => {
    expect(run([great, short], { martialArts: fists, training: { categories: [], specific: [{ weaponId: "great", name: "great", sources: [], coveredBy: null }] } })).toMatchObject({ main: "short" });
  });
  it("fills in any weapon once a picked off-hand weapon has switched the feature off", () => {
    const hatchet = w("hatchet", { damageDice: "1d6", properties: ["light"] });
    expect(run([short, w("axe"), hatchet], { martialArts: fists, choice: { off: "hatchet" } })).toMatchObject({ main: "axe", off: "hatchet" });
    expect(run([w("axe"), short], { martialArts: fists, choice: { off: "short" } })).toMatchObject({ main: null, off: "short" });
  });
  it("keeps the player's pick of an uncovered weapon, and then offers a second light weapon", () => {
    const a = w("axe", { damageDice: "1d6", properties: ["light"] });
    expect(run([a, { ...a, id: "axe2" }], { martialArts: fists, choice: { main: "axe" } })).toMatchObject({ main: "axe", off: "axe2", mainChosen: true });
  });
});

describe("unrecorded and unresolved", () => {
  it("treats a weapon with unrecorded properties as one-handed and not light", () => {
    const odd = w("odd", { properties: null });
    expect(run([odd, dagger], { wear: SHIELD })).toMatchObject({ main: "odd", off: null, shield: true });
    expect(run([dagger, odd], { choice: { main: "dagger" } })).toMatchObject({ off: null });
  });
  it("holds nothing while the weapon records are not there, and wears as before", () => {
    expect(run(null, { wear: SHIELD, choice: { main: "great" } })).toMatchObject({ resolved: false, main: null, off: null, shield: true, ac: 14 });
    expect(run(null, { wear: SHIELD, choice: { shield: false, off: "dagger" } })).toMatchObject({ shield: false });
    expect(run(null, { wear: SHIELD, choice: { off: "none" } })).toMatchObject({ shield: false });
  });
});

describe("a weapon list that is not loaded", () => {
  it("does not fill in the shield when the off hand was given a weapon", () => {
    expect(run(null, { wear: SHIELD, choice: { off: "zz_dirk" } })).toMatchObject({ shield: false, ac: 12, resolved: false });
    expect(run(null, { wear: SHIELD, choice: { off: "none" } })).toMatchObject({ shield: false });
    expect(run(null, { wear: SHIELD })).toMatchObject({ shield: true, ac: 14 });
  });
});
