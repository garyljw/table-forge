import { describe, expect, it } from "vitest";
import type { BackgroundEquipmentEntry, BackgroundFact, ClassFact } from "@table-forge/shared";
import {
  backgroundRuleFacts,
  backgroundToolPicks,
  classRuleFacts,
  describeEntry,
  encodeEquipmentPicks,
  equipmentGroups,
  isNonRuleFact,
  NON_RULE_KINDS,
  optionAvailability,
  packContentsById,
  parseEquipmentPicks,
  pruneEquipmentOrphans,
  ruleFactsOf,
  slotOf,
  startingEquipment,
  taglineOf,
  unavailableText,
  type EquipmentData,
  type EquipmentPick,
  type EquipmentPicks,
} from "./index.js";

const src = (name = "Equipment") => ({ featureId: null, name });
const item = (name: string, quantity = 1, ref: "items" | "weapons" | "armor" | "item_sets" = "items", itemId: string | null = null): BackgroundEquipmentEntry => ({ kind: "item", ref, itemId, name, quantity });
const any = (of: "simpleWeapon" | "martialWeapon" | "martialMeleeWeapon" | "musicalInstrument" | "artisansTools", quantity = 1): BackgroundEquipmentEntry => ({ kind: "anyOf", of, quantity });
const clsFact = (options: { entries: BackgroundEquipmentEntry[]; ifProficient?: true }[], name = "Equipment"): ClassFact => ({ kind: "startingEquipment", options: options as never, level: 1, source: src(name) });
const bgFact = (options: { entries: BackgroundEquipmentEntry[] }[]): BackgroundFact => ({ kind: "startingEquipment", options, source: src() });
const cls = (facts: ClassFact[]) => ({ id: "zz_knight", name: "Zorp-knight", facts });
const bg = (facts: BackgroundFact[]) => ({ id: "zz_hermit", name: "Zorp-hermit", facts });

const NO_TRAINING = { categories: [], specific: [] };
const data = (extra: Partial<EquipmentData> = {}): EquipmentData => ({
  weapons: [
    { id: "zz_zorp-axe", name: "Zorp axe", category: "martial", kind: "melee" },
    { id: "zz_zorp-bow", name: "Zorp bow", category: "martial", kind: "ranged" },
    { id: "zz_brine-staff", name: "Brine staff", category: "simple", kind: "melee" },
    { id: "zz_brine-sling", name: "Brine sling", category: "simple", kind: "ranged" },
  ],
  packs: new Map(),
  groups: new Map(),
  weaponTraining: NO_TRAINING,
  armorTraining: [],
  backgroundTools: [],
  ...extra,
});

describe("grouping", () => {
  it("makes one group per startingEquipment fact, with stable ids, for the class then the background", () => {
    const groups = equipmentGroups(
      { cls: cls([{ kind: "tagline", text: "x" }, clsFact([{ entries: [item("Zorp axe")] }, { entries: [any("simpleWeapon")] }]), clsFact([{ entries: [item("Glowing pebble", 10)] }])]), background: bg([bgFact([{ entries: [item("Zorp shovel")] }])]) },
      1,
    );
    expect(groups.map((g) => [g.id, g.role, g.ownerName, g.options.length])).toEqual([
      ["zz_knight#1", "class", "Zorp-knight", 2],
      ["zz_knight#2", "class", "Zorp-knight", 1],
      ["zz_hermit#0", "background", "Zorp-hermit", 1],
    ]);
  });
  it("has no groups without a class or background, or without facts", () => {
    expect(equipmentGroups({}, 1)).toEqual([]);
    expect(equipmentGroups({ cls: { id: "a", name: "A", facts: null }, background: bg([]) }, 1)).toEqual([]);
  });
  it("a one-option group needs no choice; a two-option group does", () => {
    const sources = { cls: cls([clsFact([{ entries: [item("Zorp axe")] }]), clsFact([{ entries: [item("A")] }, { entries: [item("B")] }])]) };
    const r = startingEquipment(sources, data(), {}, 1);
    expect(r.groups.map((g) => [g.option, g.complete])).toEqual([[0, true], [null, false]]);
    expect(r.items.map((i) => i.name)).toEqual(["Zorp axe"]);
    expect(r.complete).toBe(false);
    expect(r.progress).toEqual({ picked: 1, total: 2 });
  });
});

describe("choosing an option", () => {
  const sources = { cls: cls([clsFact([{ entries: [item("A", 2)] }, { entries: [item("B"), item("C", 3)] }])]) };
  it("gives the chosen option's items with quantity and source", () => {
    const r = startingEquipment(sources, data(), { "zz_knight#0": { option: 1, subs: [] } }, 1);
    expect(r.complete).toBe(true);
    expect(r.items).toMatchObject([
      { name: "B", quantity: 1, origin: { role: "class", owner: "Zorp-knight", feature: "Equipment" } },
      { name: "C", quantity: 3 },
    ]);
  });
  it("merges the same item given twice by one source", () => {
    const s = { cls: cls([clsFact([{ entries: [item("A"), item("A", 2)] }])]) };
    expect(startingEquipment(s, data(), {}, 1).items).toMatchObject([{ name: "A", quantity: 3 }]);
  });
});

describe("the ifProficient rule", () => {
  const axe = item("Zorp axe", 1, "weapons", "zz_zorp-axe");
  const staff = item("Brine staff", 1, "weapons", "zz_brine-staff");
  const plate = item("Zorp plate", 1, "armor", "zz_zorp-plate");
  const opt = (entries: BackgroundEquipmentEntry[]) => ({ entries, ifProficient: true });
  const martial = { categories: [{ category: "martial" as const, sources: [] }], specific: [] };

  it("an option without the flag is always available", () => {
    expect(optionAvailability({ entries: [axe], ifProficient: false }, data())).toEqual({ available: true, missing: [] });
  });
  it("is unavailable without the weapon's category, and says which", () => {
    const a = optionAvailability(opt([axe]), data());
    expect(a).toEqual({ available: false, missing: ["martial weapons"] });
    expect(unavailableText(a)).toBe("Needs training in martial weapons");
  });
  it("is available with the category, or with that very weapon trained", () => {
    expect(optionAvailability(opt([axe]), data({ weaponTraining: martial })).available).toBe(true);
    expect(optionAvailability(opt([axe]), data({ weaponTraining: { categories: [], specific: [{ weaponId: "zz_zorp-axe", name: "Zorp axe", sources: [], coveredBy: null }] } })).available).toBe(true);
  });
  it("checks 'any weapon of a category' by its category", () => {
    expect(optionAvailability(opt([any("martialWeapon")]), data()).available).toBe(false);
    expect(optionAvailability(opt([any("martialMeleeWeapon")]), data({ weaponTraining: martial })).available).toBe(true);
    expect(optionAvailability(opt([any("simpleWeapon")]), data()).missing).toEqual(["simple weapons"]);
  });
  it("checks armour by its category (a shield needs shields)", () => {
    const d = (c: "light" | "heavy" | "shield", trained: "light" | "heavy" | "shields") => data({ armorCategoryOf: () => c, armorTraining: [{ armor: trained, sources: [] }] });
    expect(optionAvailability(opt([plate]), d("heavy", "light"))).toEqual({ available: false, missing: ["heavy armour"] });
    expect(optionAvailability(opt([plate]), d("heavy", "heavy")).available).toBe(true);
    expect(optionAvailability(opt([plate]), d("shield", "light")).missing).toEqual(["shields"]);
  });
  it("lists every missing training once", () => {
    expect(optionAvailability(opt([axe, plate, any("martialWeapon")]), data({ armorCategoryOf: () => "heavy" })).missing).toEqual(["martial weapons", "heavy armour"]);
  });
  it("treats what it cannot tell as available (weapons not loaded, no id, other items, armour with no category data)", () => {
    expect(optionAvailability(opt([axe]), data({ weapons: null })).available).toBe(true);
    expect(optionAvailability(opt([item("Zorp axe", 1, "weapons", null)]), data()).available).toBe(true);
    expect(optionAvailability(opt([item("Zorp pack")]), data()).available).toBe(true);
    expect(optionAvailability(opt([plate]), data()).available).toBe(true);
    expect(optionAvailability(opt([any("musicalInstrument")]), data()).available).toBe(true);
  });
  it("marks a chosen option that is no longer allowed, gives no items from it, and keeps the pick", () => {
    const s = { cls: cls([clsFact([{ entries: [staff] }, { entries: [axe], ifProficient: true }])]) };
    const picks: EquipmentPicks = { "zz_knight#0": { option: 1, subs: [] } };
    const r = startingEquipment(s, data(), picks, 1);
    expect(r.groups[0]!.problems).toEqual([{ reason: "notAllowed", option: 1, missing: ["martial weapons"] }]);
    expect(r.groups[0]!.availability.map((a) => a.available)).toEqual([true, false]);
    expect(r.groups[0]!.option).toBe(1);
    expect(r.groups[0]!.complete).toBe(false);
    expect(r.items).toEqual([]);
    expect(startingEquipment(s, data({ weaponTraining: martial }), picks, 1).items.map((i) => i.name)).toEqual(["Zorp axe"]);
  });
});

describe("sub-picks", () => {
  it("any weapon of a category lists the visible weapons of that category (melee only when asked)", () => {
    const labels = (e: BackgroundEquipmentEntry) => (slotOf(e, data()) as unknown as { options: { label: string }[] }).options.map((o) => o.label);
    expect(labels(any("martialWeapon"))).toEqual(["Zorp axe", "Zorp bow"]);
    expect(labels(any("martialMeleeWeapon"))).toEqual(["Zorp axe"]);
    expect(labels(any("simpleWeapon"))).toEqual(["Brine staff", "Brine sling"]);
  });
  it("any weapon waits (no list) until the weapons are loaded, and does not judge stored values meanwhile", () => {
    const s = { cls: cls([clsFact([{ entries: [any("martialWeapon")] }])]) };
    const r = startingEquipment(s, data({ weapons: null }), { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_zorp-axe" }] } }, 1);
    expect(r.groups[0]!.problems).toEqual([]);
    expect(startingEquipment(s, data({ weapons: null }), {}, 1).groups[0]!.complete).toBe(false);
  });
  it("picks a weapon, with quantity picks, and gives the weapon items with their record ids", () => {
    const s = { cls: cls([clsFact([{ entries: [any("martialWeapon", 2), item("Zorp rope")] }])]) };
    const none = startingEquipment(s, data(), {}, 1);
    expect(none.groups[0]!.missing).toBe(2);
    expect(none.complete).toBe(false);
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_zorp-axe" }, { slot: 0, value: "zz_zorp-axe" }] } };
    const r = startingEquipment(s, data(), picks, 1);
    expect(r.complete).toBe(true);
    expect(r.items).toMatchObject([{ name: "Zorp axe", quantity: 2, ref: "weapons", itemId: "zz_zorp-axe" }, { name: "Zorp rope" }]);
  });
  it("picks an instrument or artisan's tools from the SRD lists, by name", () => {
    const s = { cls: cls([clsFact([{ entries: [any("musicalInstrument")] }, { entries: [any("artisansTools")] }])]) };
    expect(slotOf(any("musicalInstrument"), data())).toMatchObject({ type: "pick", of: "tool" });
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "Lute" }] } };
    const r = startingEquipment(s, data(), picks, 1);
    expect(r.items).toMatchObject([{ name: "Lute", ref: null, itemId: null }]);
    expect(r.groups[0]!.complete).toBe(true);
    expect(slotOf(any("artisansTools"), data())).toMatchObject({ options: expect.arrayContaining([{ value: "Smith's tools", label: "Smith's tools" }]) });
  });
  it("an item-set group the player picks one item from (two or more items), with its quantity", () => {
    const entry = item("Zorp focus", 1, "item_sets", "zz_focus");
    const groups = new Map([["zz_focus", [{ id: "zz_focus-orb", name: "Zorp orb" }, { id: "zz_focus-wand", name: "Zorp wand" }]]]);
    const s = { cls: cls([clsFact([{ entries: [entry] }])]) };
    expect(slotOf(entry, data({ groups }))).toMatchObject({ type: "pick", of: "group", count: 1 });
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_focus-wand" }] } };
    const r = startingEquipment(s, data({ groups }), picks, 1);
    expect(r.items).toMatchObject([{ name: "Zorp wand", ref: null, itemId: null, quantity: 1 }]);
    expect(startingEquipment(s, data({ groups }), {}, 1).complete).toBe(false);
  });
  it("an item picked from a group has no table or id (only a weapon pick does)", () => {
    const entry = item("Zorp focus", 1, "item_sets", "zz_focus");
    const groups = new Map([["zz_focus", [{ id: "zz_focus-orb", name: "Zorp orb" }, { id: "zz_focus-wand", name: "Zorp wand" }]]]);
    const s = { cls: cls([clsFact([{ entries: [entry] }])]) };
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_focus-wand" }] } };
    expect(startingEquipment(s, data({ groups }), picks, 1).items).toMatchObject([{ name: "Zorp wand", ref: null, itemId: null }]);
  });
  it("a group or the weapons that failed to load stay unpicked and are marked failed, never a plain line", () => {
    const entry = item("Zorp focus", 1, "item_sets", "zz_focus");
    const s = { cls: cls([clsFact([{ entries: [entry, any("simpleWeapon")] }])]) };
    const failed = data({ weapons: null, loadFailed: { weapons: true, groups: new Set(["zz_focus"]) } });
    expect(slotOf(entry, failed)).toMatchObject({ type: "pick", options: null, failed: true });
    expect(slotOf(any("simpleWeapon"), failed)).toMatchObject({ type: "pick", options: null, failed: true });
    expect(slotOf(entry, data())).toMatchObject({ options: null, failed: false });
    expect(startingEquipment(s, failed, {}, 1).complete).toBe(false);
  });
  it("sub-picks keep their position, and a pick without one fills the first free position", () => {
    expect(parseEquipmentPicks(encodeEquipmentPicks({ "zz_knight#0": { option: 1, subs: [{ slot: 0, value: "zz_zorp-axe", at: 1 }] } }))).toEqual({ "zz_knight#0": { option: 1, subs: [{ slot: 0, value: "zz_zorp-axe", at: 1 }] } });
    expect(parseEquipmentPicks("zz_knight%230=1,0%3Azz_zorp-axe")["zz_knight#0"]!.subs).toEqual([{ slot: 0, value: "zz_zorp-axe" }]);
    const s = { cls: cls([clsFact([{ entries: [any("martialWeapon", 2)] }])]) };
    const checked = (subs: EquipmentPick["subs"]) => startingEquipment(s, data(), { "zz_knight#0": { option: 0, subs } }, 1).groups[0]!.slots[0]!.picks.map((p) => [p.at, p.value]);
    expect(checked([{ slot: 0, value: "zz_zorp-axe", at: 1 }])).toEqual([[1, "zz_zorp-axe"]]);
    expect(checked([{ slot: 0, value: "zz_zorp-axe", at: 1 }, { slot: 0, value: "zz_zorp-bow" }])).toEqual([[0, "zz_zorp-bow"], [1, "zz_zorp-axe"]]);
    expect(checked([{ slot: 0, value: "zz_zorp-axe" }, { slot: 0, value: "zz_zorp-bow" }, { slot: 0, value: "zz_zorp-axe" }])).toEqual([[0, "zz_zorp-axe"], [1, "zz_zorp-bow"]]);
  });
  it("a group not loaded yet waits; one with fewer than two items is a plain line", () => {
    const entry = item("Zorp focus", 1, "item_sets", "zz_focus");
    const s = { cls: cls([clsFact([{ entries: [entry] }])]) };
    expect(startingEquipment(s, data(), {}, 1).complete).toBe(false);
    const lone = startingEquipment(s, data({ groups: new Map([["zz_focus", []]]) }), {}, 1);
    expect(lone.complete).toBe(true);
    expect(lone.items).toMatchObject([{ name: "Zorp focus", pack: false }]);
  });
  it("flags a sub-pick that is no longer a choice, keeps it, and gives no item for it", () => {
    const s = { cls: cls([clsFact([{ entries: [any("martialMeleeWeapon")] }])]) };
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_zorp-bow" }] } };
    const r = startingEquipment(s, data(), picks, 1);
    expect(r.groups[0]!.problems).toEqual([{ reason: "notAnOption", slot: 0, value: "zz_zorp-bow" }]);
    expect(r.groups[0]!.slots[0]!.picks).toEqual([{ value: "zz_zorp-bow", label: "zz_zorp-bow", valid: false, at: 0 }]);
    expect(r.groups[0]!.complete).toBe(false);
    expect(r.groups[0]!.missing).toBe(1);
    expect(r.items).toEqual([]);
  });
  it("flags an option number that does not exist, and keeps it", () => {
    const s = { cls: cls([clsFact([{ entries: [item("A")] }, { entries: [item("B")] }])]) };
    const r = startingEquipment(s, data(), { "zz_knight#0": { option: 5, subs: [] } }, 1);
    expect(r.groups[0]!.problems).toEqual([{ reason: "noSuchOption", option: 5 }]);
    expect(r.groups[0]!.option).toBeNull();
    expect(r.groups[0]!.complete).toBe(false);
  });
  it("treats a group with one option as that option, dropping picks saved under another number", () => {
    const s = { cls: cls([clsFact([{ entries: [any("martialWeapon")] }])]) };
    const at = (option: number | null) => startingEquipment(s, data(), { "zz_knight#0": { option, subs: [{ slot: 0, value: "zz_zorp-axe" }] } }, 1);
    const stale = at(7);
    expect([stale.groups[0]!.option, stale.groups[0]!.problems, stale.groups[0]!.missing, stale.items]).toEqual([0, [], 1, []]);
    for (const good of [at(0), at(null)]) expect(good.items.map((i) => i.name)).toEqual(["Zorp axe"]);
  });
  it("ignores sub-picks beyond what an entry asks for", () => {
    const s = { cls: cls([clsFact([{ entries: [any("martialWeapon")] }])]) };
    const picks: EquipmentPicks = { "zz_knight#0": { option: 0, subs: [{ slot: 0, value: "zz_zorp-axe" }, { slot: 0, value: "zz_zorp-bow" }] } };
    expect(startingEquipment(s, data(), picks, 1).items.map((i) => i.name)).toEqual(["Zorp axe"]);
  });
});

describe("followsToolChoice", () => {
  const follow: BackgroundEquipmentEntry = { kind: "followsToolChoice", pick: 0 };
  const s = { background: bg([bgFact([{ entries: [follow, item("Zorp shovel")] }])]) };
  const tools = (name: string | null) => ({ backgroundTools: [{ name, categories: ["gamingSet" as const] }] });

  it("becomes the tool picked in the Background step", () => {
    const r = startingEquipment(s, data(tools("Dice set")), {}, 1);
    expect(r.complete).toBe(true);
    expect(r.items).toMatchObject([{ name: "Dice set", followsBackground: true, pending: false, origin: { role: "background" } }, { name: "Zorp shovel" }]);
  });
  it("says it comes from the Background step when no tool is picked yet, and still lets the step be done", () => {
    const r = startingEquipment(s, data(tools(null)), {}, 1);
    expect(r.items[0]).toMatchObject({ name: "The tool you pick in the Background step", pending: true });
    expect(r.complete).toBe(true);
  });
  it("can be overridden with another tool of the same categories", () => {
    const picks: EquipmentPicks = { "zz_hermit#0": { option: 0, subs: [{ slot: 0, value: "Playing card set" }] } };
    const r = startingEquipment(s, data(tools("Dice set")), picks, 1);
    expect(r.items[0]).toMatchObject({ name: "Playing card set", followsBackground: false });
    expect(r.groups[0]!.complete).toBe(true);
  });
  it("flags an override that is not one of the choices", () => {
    const picks: EquipmentPicks = { "zz_hermit#0": { option: 0, subs: [{ slot: 0, value: "Lute" }] } };
    const r = startingEquipment(s, data(tools("Dice set")), picks, 1);
    expect(r.groups[0]!.problems).toEqual([{ reason: "notAnOption", slot: 0, value: "Lute" }]);
    expect(r.groups[0]!.complete).toBe(false);
    expect(r.items[0]).toMatchObject({ name: "Dice set" });
  });
  it("reads the background's tool picks in order across its toolChoice facts", () => {
    const facts: BackgroundFact[] = [
      { kind: "toolChoice", count: 2, categories: ["gamingSet"], source: src("Tools") },
      { kind: "toolProficiency", name: "Zorp tools", itemId: null, source: src("Tools") },
      { kind: "toolChoice", count: 1, categories: ["musicalInstrument"], source: src("Tools") },
    ];
    const r = backgroundToolPicks({ id: "b", name: "B", facts }, (i) => (i === 0 ? ["Dice set"] : i === 2 ? ["Lute"] : []));
    expect(r).toEqual([
      { name: "Dice set", categories: ["gamingSet"] },
      { name: null, categories: ["gamingSet"] },
      { name: "Lute", categories: ["musicalInstrument"] },
    ]);
  });
});

describe("packs and pouch gold", () => {
  const pack = item("Zorp pack", 1, "item_sets", "zz_zorp-pack");
  const s = { cls: cls([clsFact([{ entries: [pack] }])]), background: bg([bgFact([{ entries: [item("Zorp belt")] }]), { kind: "pouchGold", gp: 15, source: src() }]) };
  it("resolves a pack with its contents and quantities", () => {
    const contents = [{ kind: "item" as const, ref: "items" as const, itemId: null, name: "Glowing pebble", quantity: 10 }];
    const d = data({ packs: new Map([["zz_zorp-pack", contents]]) });
    expect(slotOf(pack, d)).toMatchObject({ type: "pack", contents });
    const r = startingEquipment(s, d, {}, 1);
    expect(r.items[0]).toMatchObject({ name: "Zorp pack", pack: true, contents, ref: "item_sets" });
    expect(r.complete).toBe(true);
  });
  it("a pack with no recorded contents is a plain line that does not open", () => {
    const r = startingEquipment(s, data({ groups: new Map([["zz_zorp-pack", []]]) }), {}, 1);
    expect(r.items[0]).toMatchObject({ name: "Zorp pack", pack: false, contents: null });
  });
  it("reads pack contents from the builder's pack facts, ignoring sets without them", () => {
    const entries = [{ kind: "item" as const, ref: "items" as const, itemId: null, name: "Glowing pebble", quantity: 2 }];
    const map = packContentsById([
      { summary: { id: "a" }, facts: [{ kind: "packContents", entries }] },
      { summary: { id: "b" }, facts: null },
      { summary: { id: "c" }, facts: [] },
    ]);
    expect([...map.keys()]).toEqual(["a"]);
  });
  it("gives the background's pouch gold with its source", () => {
    const r = startingEquipment(s, data(), {}, 1);
    expect(r.gold).toEqual([{ gp: 15, cp: 1500, origin: { role: "background", owner: "Zorp-hermit", feature: "Equipment" } }]);
  });
  it("gives no gold when none is recorded", () => {
    expect(startingEquipment({ background: bg([]) }, data(), {}, 1).gold).toEqual([]);
  });
});

describe("describeEntry", () => {
  it("words items, picks and tools", () => {
    const d = data({ backgroundTools: [{ name: "Dice set", categories: ["gamingSet"] }] });
    expect(describeEntry(item("Zorp axe", 2), d)).toBe("2 × Zorp axe");
    expect(describeEntry(item("Zorp axe"), d)).toBe("Zorp axe");
    expect(describeEntry(any("martialWeapon"), d)).toBe("a martial weapon");
    expect(describeEntry(any("simpleWeapon", 2), d)).toBe("2 simple weapons");
    expect(describeEntry({ kind: "followsToolChoice", pick: 0 }, d)).toBe("Dice set");
  });
});

describe("picks in the draft", () => {
  it("round-trips, including values with odd characters", () => {
    const picks: EquipmentPicks = { "zz_knight#0": { option: 1, subs: [{ slot: 0, value: "Smith's tools" }, { slot: 2, value: "a:b,c;d=e" }] }, "zz_hermit#1": { option: 0, subs: [] } };
    expect(parseEquipmentPicks(encodeEquipmentPicks(picks))).toEqual(picks);
  });
  it("leaves out a group with nothing picked, and reads nothing from nothing", () => {
    expect(encodeEquipmentPicks({ a: { option: null, subs: [] } })).toBe("");
    expect(parseEquipmentPicks(undefined)).toEqual({});
    expect(parseEquipmentPicks("")).toEqual({});
  });
  it("reads defensively: junk is skipped and nothing throws", () => {
    expect(parseEquipmentPicks("%E0%A4%A=1")).toEqual({});
    expect(parseEquipmentPicks("a=x,y,0:ok,99999:big,:no")).toEqual({ a: { option: null, subs: [{ slot: 0, value: "ok" }] } });
    expect(parseEquipmentPicks("a=2,1:x")).toEqual({ a: { option: 2, subs: [{ slot: 1, value: "x" }] } });
  });
  it("prunes only the picks of groups that no longer exist", () => {
    const groups = equipmentGroups({ cls: cls([clsFact([{ entries: [item("A")] }, { entries: [item("B")] }])]) }, 1);
    const picks: EquipmentPicks = { "zz_knight#0": { option: 9, subs: [] }, "zz_gone#0": { option: 0, subs: [] } };
    expect(pruneEquipmentOrphans(groups, picks)).toEqual({ "zz_knight#0": { option: 9, subs: [] } });
  });
});

describe("the non-rule fact kinds", () => {
  it("names every kind that is not a rule, in one place", () => {
    expect([...NON_RULE_KINDS].sort()).toEqual(["armorRestriction", "feature", "featureChoice", "goodFor", "martialArts", "packContents", "pouchGold", "spellChoice", "spellGrant", "spellListAdditions", "spellbook", "spellsKnown", "spellsPrepared", "startingEquipment", "startingWealth", "suggestedSpells", "tagline", "unarmoredArmorClass"]);
  });
  it("tells them from rules", () => {
    expect(isNonRuleFact({ kind: "tagline" })).toBe(true);
    expect(isNonRuleFact({ kind: "pouchGold" })).toBe(true);
    expect(isNonRuleFact({ kind: "speed" })).toBe(false);
    expect(ruleFactsOf([{ kind: "tagline" }, { kind: "speed" }, { kind: "startingWealth" }])).toEqual([{ kind: "speed" }]);
    expect(ruleFactsOf(null)).toEqual([]);
  });
  it("every skipper agrees: rule lists and taglines leave the equipment kinds out", () => {
    const cf: ClassFact[] = [{ kind: "tagline", text: "t" }, clsFact([{ entries: [item("A")] }]), { kind: "startingWealth", dice: 2, sides: 4, multiplier: 10, level: 1, source: src("Wealth") }, { kind: "savingThrowProficiency", ability: "strength", level: 1, source: src("P") }];
    expect(classRuleFacts(cf).map((f) => f.kind)).toEqual(["savingThrowProficiency"]);
    const bf: BackgroundFact[] = [{ kind: "tagline", text: "t" }, { kind: "goodFor", items: ["x"] }, bgFact([{ entries: [item("A")] }]), { kind: "pouchGold", gp: 5, source: src() }, { kind: "language", name: "Zorpish", source: src("L") }];
    expect(backgroundRuleFacts(bf).map((f) => f.kind)).toEqual(["language"]);
    expect(taglineOf(bf)).toBe("t");
  });
});
