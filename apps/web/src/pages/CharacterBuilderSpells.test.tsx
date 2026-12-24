import { act, cleanup, configure, fireEvent, getConfig, render, screen, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";
import { closeAllPopups } from "./builder/Popup.js";
import { forgetRulesTexts } from "./builder/rulesText.js";
import { SheetViewContext, type SheetView } from "./builder/sheetView.js";
import { SpellSection } from "./builder/SpellSection.js";
import type { SpellModel } from "./builderSpells.js";

// All classes, races and spells are invented.
const source = { featureId: null, name: "Zz Magic" };
const cls = (id: string, name: string, facts: unknown[], parent: string | null = null) => ({
  summary: { id, documentKey: "phb-2014", name, parentClass: parent ? { id: parent, name: parent } : null, hitDice: parent ? null : "D8", casterType: null },
  savingThrows: [],
  primaryAbilities: [],
  primaryAbilitiesJoin: null,
  facts,
});
const ability = (a: string) => ({ kind: "spellcastingAbility", ability: a, level: 1, source });
const cantrips = { kind: "cantripsKnown", count: 2, level: 1, source };
const slots = { kind: "spellSlots", slots: 2, recovery: "longRest", level: 1, source };
const race = (id: string, name: string, facts: unknown[]) => ({ summary: { id, documentKey: "phb-2014", name, parentSpecies: null }, facts });

const suggest = (spellLevel: number, ...spellIds: string[]) => ({ kind: "suggestedSpells", spellLevel, spellIds });
const OPTIONS = {
  classes: [
    cls("zz_brawler", "Zz Brawler", []),
    cls("zz_priest", "Zz Priest", [ability("wisdom"), cantrips, slots, { kind: "spellsPrepared", ability: "wisdom", levels: "full", level: 1, source }, { kind: "subclassChoice", level: 1, source: { featureId: null, name: "Zz Holy Order" } }]),
    cls("zz_order", "Zz Order", [{ kind: "spellGrant", spellIds: ["zz_ward"], prepared: "always", level: 1, source }], "zz_priest"),
    cls("zz_scholar", "Zz Scholar", [ability("intelligence"), cantrips, slots, { kind: "spellbook", count: 3, level: 1, source }, { kind: "spellsPrepared", ability: "intelligence", levels: "full", level: 1, source }, suggest(0, "zz_glow", "zz_spark", "zz_chill"), suggest(1, "zz_mend", "zz_bolt", "zz_calm", "zz_dig")]),
    cls("zz_singer", "Zz Singer", [ability("charisma"), cantrips, slots, { kind: "spellsKnown", count: 2, level: 1, source }, suggest(0, "zz_spark", "zz_chill", "zz_glow"), suggest(1, "zz_mend", "zz_bolt", "zz_calm", "zz_dig")]),
    cls("zz_binder", "Zz Binder", [ability("charisma"), cantrips, slots, { kind: "spellsKnown", count: 2, level: 1, source }, { kind: "subclassChoice", level: 1, source: { featureId: null, name: "Zz Patron" } }]),
    cls("zz_star", "Zz Star", [{ kind: "spellListAdditions", spellIds: ["zz_ward"], level: 1, source }], "zz_binder"),
    cls("zz_shaper", "Zz Shaper", [ability("charisma"), cantrips, slots, { kind: "spellsKnown", count: 2, level: 1, source }, { kind: "subclassChoice", level: 1, source: { featureId: null, name: "Zz Origin" } }]),
    cls("zz_scale", "Zz Scale", [], "zz_shaper"),
  ],
  packs: [],
  species: [
    { ...race("zz_dwarf", "Zz Dwarf", []) },
    { ...race("zz_hill", "Zz Hill Dwarf", []), summary: { id: "zz_hill", documentKey: "phb-2014", name: "Zz Hill Dwarf", parentSpecies: { id: "zz_dwarf", name: "Zz Dwarf" } } },
    race("zz_elf", "Zz Elf", [{ kind: "spellChoice", list: "zz-scholar", spellLevel: 0, count: 1, ability: "intelligence", source }]),
    race("zz_imp", "Zz Imp", [{ kind: "spellGrant", spellIds: ["zz_glow"], prepared: "cantrip", ability: "charisma", source }]),
    race("zz_plain", "Zz Plain", []),
  ],
  backgrounds: [],
};

const ALL = ["zz-scholar", "zz-singer", "zz-priest"];
const spell = (id: string, name: string, level: number, group: string, classes = ALL, over: object = {}) => ({
  id, documentKey: "phb-2014", name, level, school: "evocation", classes, concentration: false, ritual: false, castingTime: "action", range: "60 feet",
  attackRoll: false, savingThrow: null as string | null, damageRoll: null as string | null, damageTypes: [] as string[], materialCostGp: null, materialConsumed: false,
  facts: [{ kind: "spellLine", group, summary: `${name} in a line.` }],
  ...over,
});
const SPELLS: ReturnType<typeof spell>[] = [
  spell("zz_chill", "Zz Chill", 0, "hurt"),
  spell("zz_glow", "Zz Glow", 0, "handy", ALL, { attackRoll: true }),
  spell("zz_spark", "Zz Spark", 0, "hurt", ALL, { concentration: true, castingTime: "bonus-action" }),
  spell("zz_bolt", "Zz Bolt", 1, "hurt"),
  spell("zz_calm", "Zz Calm", 1, "hinder"),
  spell("zz_dig", "Zz Dig", 1, "handy", ALL, { ritual: true, castingTime: "1hour", materialCostGp: 50 }),
  spell("zz_mend", "Zz Mend", 1, "protect"),
  spell("zz_ward", "Zz Ward", 1, "protect", ["zz-priest"]),
];

const DETAIL = {
  document: { key: "phb-2014", name: "Zz Book", displayName: "Zz Book", publisher: "Zz", author: null, gameSystem: "5e-2014", licenses: [], attribution: "Zz", copyrightNotice: null, url: "https://example.com/zz", publicationDate: null, origin: "private", visibility: "private" },
  data: {
    ...SPELLS[0],
    facts: undefined,
    dmOnly: false,
    description: "The zz full words.",
    higherLevel: null,
    duration: "instantaneous",
    reactionCondition: null,
    components: { verbal: true, somatic: false, material: false, materialDescription: null, materialCostGp: null, materialConsumed: false },
    area: null,
    targetType: null,
    targetCount: null,
  },
};

let spellsStatus = 200;
/** Spells beyond the usual ones, for a list long enough to search. */
let more: typeof SPELLS = [];
const fetchStub = vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/api/builder/options")) return new Response(JSON.stringify(OPTIONS));
  if (url.includes("/api/builder/spells")) return new Response(JSON.stringify({ spells: [...SPELLS, ...more] }), { status: spellsStatus });
  if (url.includes("/api/rules/spells/")) return new Response(JSON.stringify(DETAIL));
  return new Response("{}", { status: 404 });
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

// Every findBy also lets React finish its effects (see CharacterBuilderPage.test.tsx).
const wrapper = getConfig().asyncWrapper;
configure({
  asyncWrapper: async (cb) => {
    const result = await wrapper(cb);
    await act(async () => {});
    return result;
  },
});

beforeEach(() => {
  spellsStatus = 200;
  more = [];
  fetchStub.mockClear();
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("fetch", fetchStub);
});
afterEach(() => {
  cleanup();
  forgetRulesTexts();
  closeAllPopups();
  vi.unstubAllGlobals();
});

const KEY = "table-forge.builder.draft.v1";
const draft = () => (JSON.parse(localStorage.getItem(KEY) ?? '{"values":{}}') as { values: Record<string, string> }).values;
/** The stored spell picks, as `choice=a,b;choice2=c`. */
const sp = () => decodeURIComponent(draft().sp ?? "");
const SCORES = { abp: "15,14,13,12,10,8" };

async function open(values: Record<string, string>) {
  localStorage.setItem(KEY, JSON.stringify({ v: 1, values }));
  const loc = memoryLocation({ path: "/builder", record: true });
  render(
    <Router hook={loc.hook} searchHook={loc.searchHook}>
      <CharacterBuilderPage />
    </Router>,
  );
  await screen.findByRole("navigation", { name: "Character steps" });
}
const stepBtn = (label: string) => within(screen.getByRole("navigation", { name: "Character steps" })).queryByRole("button", { name: new RegExp(`^${label}`) });
const section = () => document.querySelector(".sheet-spells") as HTMLElement;
const inSection = () => within(section());
const tabs = () => screen.getAllByRole("tab").map((t) => t.textContent!.replace(/,.*| ✓/g, "").trim());
const tab = (name: RegExp) => screen.getByRole("tab", { name });
const plus = (name: string) => screen.getByRole("button", { name: `Choose ${name}` });
const minus = (name: string) => screen.getByRole("button", { name: `Remove ${name}` });
const press = (el: HTMLElement) => fireEvent.click(el);
/** Opens the Spells step and waits for the list. */
async function openSpells() {
  press(stepBtn("Spells")!);
  await screen.findByRole("button", { name: /Zz Chill in a line/ });
}

describe("no magic", () => {
  it("has no section, no step and fetches no spells", async () => {
    await open({ class: "zz_brawler", race: "zz_plain" });
    expect(section()).toBeNull();
    expect(stepBtn("Spells")).toBeNull();
    expect(fetchStub.mock.calls.some(([u]) => String(u).includes("/api/builder/spells"))).toBe(false);
  });
});

describe("a class that knows its spells", () => {
  it("is chosen on the sheet, with counts, groups, marks and a limit", async () => {
    await open({ class: "zz_singer", ...SCORES });
    expect(stepBtn("Spells")).toBeTruthy();
    await openSpells();
    expect(tabs()).toEqual(["Cantrips 0 of 2", "Spells you know 0 of 2"]);
    // The coach says what, and never holds the list.
    const coach = within(screen.getByRole("region", { name: "Choose spells" }));
    expect(coach.queryByRole("button", { name: "Choose Zz Chill" })).toBeNull();
    expect(coach.getByRole("button", { name: /Spells you know 0 of 2/ })).toBeTruthy();
    expect(inSection().getByRole("group", { name: "Hurt enemies" })).toBeTruthy();
    expect(inSection().getByText("Concentration")).toBeTruthy();
    expect(inSection().getByText("Bonus action")).toBeTruthy();

    press(plus("Zz Chill"));
    press(plus("Zz Spark"));
    expect(sp()).toBe("zz_singer#cantrips=zz_chill,zz_spark");
    expect(minus("Zz Chill").getAttribute("aria-pressed")).toBe("true");
    expect(plus("Zz Glow").getAttribute("aria-disabled")).toBe("true");
    expect(inSection().getByText("All 2 chosen. To swap one, remove it first.")).toBeTruthy();
    press(plus("Zz Glow"));
    expect(sp()).toBe("zz_singer#cantrips=zz_chill,zz_spark");
    // The list stays on the finished choice until another tab is asked for.
    expect(tab(/^Cantrips/).getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(tab(/^Cantrips/), { key: "ArrowRight" });
    expect(tab(/^Spells you know/).getAttribute("aria-selected")).toBe("true");
    expect(inSection().getByText("Needs a 50 gp item")).toBeTruthy();
    expect(inSection().getByText("Takes 1 hour")).toBeTruthy();
    expect(inSection().getByText("Ritual")).toBeTruthy();
    press(plus("Zz Bolt"));
    press(plus("Zz Mend"));
    expect(stepBtn("Spells")!.textContent).toContain("(done)");
    press(minus("Zz Mend"));
    expect(stepBtn("Spells")!.textContent).not.toContain("(done)");
  });

  it("shows the sums, the slots and the full text when asked", async () => {
    await open({ class: "zz_singer", ...SCORES });
    expect(section().textContent).toContain("2 spell slots, back after a long rest");
    press(inSection().getByRole("button", { name: /Spell save DC/ }));
    // The answer and what moves it: no sum.
    expect(section().querySelector(".chip")).toBeNull();
    expect(section().textContent).toContain("need this number or more. Your number goes up as your proficiency bonus and Charisma do.");
    expect(section().textContent).not.toMatch(/8 to start|8 \+/);
    press(inSection().getByRole("button", { name: /Spell attack bonus/ }));
    expect([...section().querySelectorAll(".chip")].map((c) => c.textContent)).toEqual(["+2 proficiency", "−1 Charisma"]);
    await openSpells();
    expect(fetchStub.mock.calls.some(([u]) => String(u).includes("/api/rules/spells/"))).toBe(false);
    press(screen.getByRole("button", { name: /Zz Chill in a line/ }));
    const about = within(await screen.findByRole("region", { name: "About Zz Chill" }));
    expect(await about.findByText("The zz full words.")).toBeTruthy();
    expect(about.getByText("Casting time")).toBeTruthy();
    expect(about.getByText("60 feet")).toBeTruthy();
  });

  it("reads as the character's own spells once the step is left", async () => {
    await open({ class: "zz_singer", sp: "zz_singer%23cantrips=zz_spark;zz_singer%23known=zz_bolt", ...SCORES });
    // Another step: the section is only for reading.
    press(stepBtn("Race")!);
    expect(await inSection().findByRole("heading", { name: "Uses a spell slot (spells you know)" })).toBeTruthy();
    expect(inSection().queryByRole("tab")).toBeNull();
    expect(section().textContent).toContain("Zz Bolt");
    expect(section().textContent).not.toContain("Zz Calm");
    press(inSection().getByRole("button", { name: "Choose a cantrip" }));
    expect(stepBtn("Spells")!.getAttribute("aria-expanded")).toBe("true");
    expect(tab(/^Cantrips/).getAttribute("aria-selected")).toBe("true");
  });

  it("keeps the picks when the spells cannot be loaded, and says so", async () => {
    spellsStatus = 500;
    await open({ class: "zz_singer", sp: "zz_singer%23cantrips=zz_spark", ...SCORES });
    expect(await inSection().findByRole("alert")).toBeTruthy();
    expect(section().textContent).toContain("Your picks are kept.");
    expect(sp()).toBe("zz_singer#cantrips=zz_spark");
  });
});

describe("a class that prepares", () => {
  it("prepares from the class list, with the domain's spell already chosen", async () => {
    await open({ class: "zz_priest", subclass: "zz_order", ...SCORES });
    await openSpells();
    press(tab(/^Prepared spells/));
    // Wisdom 10 (+0) and level 1.
    expect(tabs()).toEqual(["Cantrips 0 of 2", "Prepared spells 0 of 1"]);
    const free = screen.getByRole("button", { name: "Zz Ward, already yours" });
    expect(free.getAttribute("aria-pressed")).toBe("true");
    expect(free.getAttribute("aria-disabled")).toBe("true");
    expect(section().textContent).toContain("Already yours from Zz Order.");
    press(plus("Zz Mend"));
    expect(sp()).toBe("zz_priest#ready=zz_mend");
  });

  it("cannot say how many without the ability scores", async () => {
    await open({ class: "zz_priest", subclass: "zz_order", abm: "array" });
    await openSpells();
    press(tab(/^Prepared spells/));
    expect(tab(/^Prepared spells/).textContent).toContain("0 of ?");
    expect(section().textContent).toContain("Set your ability scores first");
    expect(section().querySelector(".spell-about")!.textContent).toContain("Every spell on the Zz Priest list is open to you, but each day you can only cast the ones you prepare. Your ability scores decide how many. You can cast any of them while you have a spell slot, and change them after a long rest (a night's sleep).");
    expect(plus("Zz Mend").getAttribute("aria-disabled")).toBe("true");
  });

  it("wastes a pick that is given free, and one press on another replaces it", async () => {
    await open({ class: "zz_priest", subclass: "zz_order", sp: "zz_priest%23ready=zz_ward", ...SCORES });
    await openSpells();
    press(tab(/^Prepared spells/));
    expect(tab(/^Prepared spells/).textContent).toContain("0 of 1");
    expect(section().textContent).toContain("so this pick does not count");
    press(plus("Zz Calm"));
    expect(sp()).toBe("zz_priest#ready=zz_calm");
  });
});

describe("a class with a spellbook", () => {
  it("prepares only what is in the book, and a spell taken out is no longer prepared", async () => {
    await open({ class: "zz_scholar", ...SCORES });
    await openSpells();
    expect(tabs()).toEqual(["Cantrips 0 of 2", "Spellbook 0 of 3", "Prepared spells 0 of 2"]);
    press(tab(/^Prepared spells/));
    expect(section().textContent).toContain("Write spells in your spellbook first");
    expect(screen.queryByRole("button", { name: "Choose Zz Bolt" })).toBeNull();
    press(tab(/^Spellbook/));
    press(plus("Zz Bolt"));
    press(plus("Zz Calm"));
    press(tab(/^Prepared spells/));
    expect(screen.queryByRole("button", { name: "Choose Zz Mend" })).toBeNull();
    press(plus("Zz Bolt"));
    expect(sp()).toContain("zz_scholar#ready=zz_bolt");
    press(tab(/^Spellbook/));
    press(minus("Zz Bolt"));
    expect(sp()).toBe("zz_scholar#spellbook=zz_calm");
  });
});

describe("a race's magic", () => {
  it("gives a class without spells the race's one cantrip to choose", async () => {
    await open({ class: "zz_brawler", race: "zz_elf", ...SCORES });
    expect(inSection().queryByRole("button", { name: /Spell save DC/ })).toBeNull();
    press(stepBtn("Race")!);
    expect(await inSection().findByRole("button", { name: "Zz Elf: choose a cantrip" })).toBeTruthy();
    await openSpells();
    expect(tabs()).toEqual(["Zz Elf cantrip 0 of 1"]);
    press(plus("Zz Chill"));
    expect(sp()).toBe("zz_elf#0=zz_chill");
  });

  it("shows a free cantrip with its own numbers, and no step", async () => {
    await open({ class: "zz_brawler", race: "zz_imp", ...SCORES });
    expect(stepBtn("Spells")).toBeNull();
    expect(await inSection().findByText("Free from Zz Imp.")).toBeTruthy();
    expect(section().textContent).toContain("Uses Charisma: +1 to hit.");
    expect(inSection().queryByRole("button", { name: "Change spells" })).toBeNull();
  });

  it("does not let a free cantrip use up a pick", async () => {
    await open({ class: "zz_singer", race: "zz_imp", sp: "zz_singer%23cantrips=zz_glow,zz_spark", ...SCORES });
    await openSpells();
    expect(tab(/^Cantrips/).textContent).toContain("1 of 2");
    press(plus("Zz Chill"));
    expect(sp()).toBe("zz_singer#cantrips=zz_chill,zz_spark");
  });
});

describe("changing class", () => {
  it("drops only that class's picks", async () => {
    await open({ class: "zz_singer", race: "zz_elf", sp: "zz_singer%23cantrips=zz_spark;zz_elf%230=zz_chill", ...SCORES });
    press(stepBtn("Class")!);
    press(screen.getByRole("radio", { name: "Zz Brawler" }));
    expect(sp()).toBe("zz_elf#0=zz_chill");
    expect(section()).toBeTruthy();
  });

  it("says Spells once in what changed", async () => {
    await open(SCORES);
    press(screen.getByRole("radio", { name: "Zz Singer" }));
    const lines = [...document.querySelectorAll(".nextbar li")].map((l) => l.textContent!.trim());
    expect(lines.filter((l) => l.startsWith("Spells"))).toEqual(["Spells 2 cantrips, 2 spells to choose"]);
  });
});

describe("with the coach hidden", () => {
  beforeEach(() => localStorage.setItem("table-forge.builder.coach", "hidden"));

  it("chooses on the sheet, opened by its own button", async () => {
    await open({ class: "zz_singer", ...SCORES });
    expect(inSection().queryByRole("tab")).toBeNull();
    press(inSection().getByRole("button", { name: "Change spells" }));
    await screen.findByRole("button", { name: "Choose Zz Chill" });
    press(plus("Zz Chill"));
    expect(sp()).toBe("zz_singer#cantrips=zz_chill");
    press(inSection().getByRole("button", { name: "Clear spells" }));
    expect(sp()).toBe("");
    press(inSection().getByRole("button", { name: "Done" }));
    expect(inSection().queryByRole("tab")).toBeNull();
    press(inSection().getByRole("button", { name: "Choose 2 spells" }));
    expect(tab(/^Spells you know/).getAttribute("aria-selected")).toBe("true");
    expect(document.querySelector(".coach")!.hasAttribute("inert")).toBe(true);
  });
});

describe("on a phone", () => {
  beforeEach(() => void vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} }))));

  it("chooses in the Spells step, and the sheet shows what was chosen", async () => {
    await open({ class: "zz_singer", ...SCORES });
    press(stepBtn("Spells")!);
    const panel = within(screen.getByRole("region", { name: "Choose spells" }));
    press(await panel.findByRole("button", { name: "Choose Zz Spark" }));
    expect(sp()).toBe("zz_singer#cantrips=zz_spark");
    // It never changes view by itself.
    expect(screen.getByRole("region", { name: "Choose spells" })).toBeTruthy();
    press(screen.getByRole("button", { name: "Sheet" }));
    expect(inSection().queryByRole("tab")).toBeNull();
    expect(section().textContent).toContain("Zz Spark");
    press(inSection().getByRole("button", { name: "Choose 2 spells" }));
    expect(screen.getByRole("region", { name: "Choose spells" })).toBeTruthy();
    expect(tab(/^Spells you know/).getAttribute("aria-selected")).toBe("true");
  });
});

describe("the coach pointing at the sheet", () => {
  const lit = () => ({ frame: section().classList.contains("is-lit"), label: screen.queryByText("Choose your spells here") !== null });

  it("lights and names the section only while the coach is on the Spells step", async () => {
    await open({ class: "zz_singer", ...SCORES });
    expect(lit()).toEqual({ frame: false, label: false });
    await openSpells();
    expect(lit()).toEqual({ frame: true, label: true });
    expect(screen.getByRole("heading", { name: "Choose your spells on the sheet" })).toBeTruthy();
    press(stepBtn("Race")!);
    expect(lit()).toEqual({ frame: false, label: false });
    press(stepBtn("Spells")!);
    press(screen.getByRole("button", { name: "Hide coach" }));
    expect(lit()).toEqual({ frame: false, label: false });
    // Opened on the sheet by the player: the choosing, with no frame.
    press(inSection().getByRole("button", { name: "Change spells" }));
    expect(inSection().getAllByRole("tab").length).toBe(2);
    expect(lit()).toEqual({ frame: false, label: false });
  });

  it("goes there on request: the section in view, its tab focused and the frame pulsing again", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    scroll.mockClear();
    const frame = section().querySelector(".spell-frame");
    press(screen.getByRole("button", { name: "Show me the Spells section" }));
    expect(document.activeElement).toBe(tab(/^Cantrips/));
    expect(scroll.mock.contexts).toContain(section());
    expect(section().querySelector(".spell-frame")).not.toBe(frame);
    press(within(screen.getByRole("region", { name: "Choose spells" })).getByRole("button", { name: /Spells you know 0 of 2/ }));
    expect(document.activeElement).toBe(tab(/^Spells you know/));
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});

describe("what is being chosen, in words", () => {
  const about = () => section().querySelector(".spell-about")!.textContent;
  const noOldWords = () => expect(document.body.textContent).not.toMatch(/ready today|to ready/i);

  it("explains a spellbook and what is prepared from it", async () => {
    await open({ class: "zz_scholar", ...SCORES });
    await openSpells();
    expect(about()).toBe("Small spells you can cast as often as you like, for free.");
    press(tab(/^Spellbook/));
    expect(about()).toBe("Every spell you own, written in your book. You can only cast the ones you prepare, which you choose next.");
    press(plus("Zz Bolt"));
    press(tab(/^Prepared spells/));
    expect(about()).toBe(
      "Your spellbook holds all your spells, but each day you can only cast the ones you prepare. Choose 2 to prepare. You can cast any of them while you have a spell slot, and change them after a long rest (a night's sleep). Spells marked Ritual can also be cast straight from the book, without preparing them or using a slot, if you take 10 extra minutes.",
    );
    press(plus("Zz Bolt"));
    noOldWords();
    press(stepBtn("Race")!);
    expect(section().textContent).toContain("Uses a spell slot (prepared)");
    noOldWords();
  });

  it("explains a whole-list class preparing one, with a spell that is always prepared", async () => {
    await open({ class: "zz_priest", subclass: "zz_order", ...SCORES });
    await openSpells();
    press(tab(/^Prepared spells/));
    expect(about()).toBe(
      "Every spell on the Zz Priest list is open to you, but each day you can only cast the ones you prepare. Choose 1 to prepare. You can cast it while you have a spell slot, and change it after a long rest (a night's sleep). Zz Order's spells are always prepared and don't count.",
    );
    press(plus("Zz Mend"));
    expect(inSection().getByText("Chosen. To swap it, remove it first.")).toBeTruthy();
    noOldWords();
  });
});

describe("the section as it is read", () => {
  /** Opens with the coach on another step, so the section is only for reading. */
  async function read(values: Record<string, string>) {
    await open({ ...SCORES, ...values });
    press(stepBtn("Race")!);
  }
  const groups = () =>
    [...section().querySelectorAll(".spell-group-read")].map((g) => ({
      label: g.querySelector("h3")!.textContent,
      count: g.querySelector(".spell-count")?.textContent ?? null,
      spells: [...g.querySelectorAll(".spell-name b")].map((b) => b.textContent),
    }));
  const book = () => section().querySelector(".spell-book p")?.textContent ?? null;
  const picks = (p: Record<string, string>) => ({ sp: Object.entries(p).map(([k, v]) => `${k.replace("#", "%23")}=${v}`).join(";") });
  const listed = (name: string) => inSection().findByRole("button", { name: new RegExp(`${name} in a line`) });

  it("lists cantrips then what uses a slot, with the spellbook as one line and nothing unprepared in it", async () => {
    await read({ class: "zz_scholar", ...picks({ "zz_scholar#cantrips": "zz_chill,zz_spark", "zz_scholar#spellbook": "zz_bolt,zz_calm,zz_dig", "zz_scholar#ready": "zz_calm" }) });
    await listed("Zz Calm");
    expect(groups()).toEqual([
      { label: "Any time (cantrips)", count: null, spells: ["Zz Chill", "Zz Spark"] },
      { label: "Uses a spell slot (prepared)", count: "1 of 2", spells: ["Zz Calm"] },
    ]);
    expect(book()).toBe("Spellbook: 3 spells, 1 prepared");
    expect(section().textContent).not.toContain("Zz Bolt");
    expect(inSection().queryByRole("group", { name: "Hurt enemies" })).toBeNull();
    expect(inSection().getByRole("link", { name: "See your spellbook" }).getAttribute("href")).toBe("/builder/spells");
  });

  it("words the spellbook line for none, one and an unfinished book", async () => {
    await read({ class: "zz_scholar", ...picks({ "zz_scholar#spellbook": "zz_bolt,zz_calm,zz_dig" }) });
    await inSection().findByRole("button", { name: "Choose 2 spells to prepare" });
    expect(book()).toBe("Spellbook: 3 spells, none prepared");
    expect(groups().at(-1)).toEqual({ label: "Uses a spell slot (prepared)", count: "0 of 2", spells: [] });
    cleanup();
    await read({ class: "zz_scholar", ...picks({ "zz_scholar#spellbook": "zz_bolt" }) });
    expect(book()).toBe("Spellbook: 1 of 3 chosen");
    expect(inSection().getByRole("link", { name: "See your spellbook" })).toBeTruthy();
    press(inSection().getByRole("button", { name: "Choose 2 spells for your spellbook" }));
    expect(tab(/^Spellbook/).getAttribute("aria-selected")).toBe("true");
  });

  it("does not count a domain's free spell, and says where it comes from", async () => {
    await read({ class: "zz_priest", subclass: "zz_order" });
    await listed("Zz Ward");
    expect(groups()).toEqual([
      { label: "Any time (cantrips)", count: "0 of 2", spells: [] },
      { label: "Uses a spell slot (prepared)", count: "0 of 1", spells: ["Zz Ward"] },
    ]);
    expect(section().textContent).toContain("Free from Zz Order.");
    expect(book()).toBeNull();
  });

  it("names a knowing class's spells", async () => {
    await read({ class: "zz_singer", ...picks({ "zz_singer#known": "zz_bolt" }) });
    await listed("Zz Bolt");
    expect(groups().map((g) => g.label)).toEqual(["Any time (cantrips)", "Uses a spell slot (spells you know)"]);
    expect(inSection().getByRole("link", { name: "Your spells in full" }).getAttribute("href")).toBe("/builder/spells");
  });

  it("has cantrips only for a race's cantrip", async () => {
    await open({ class: "zz_brawler", race: "zz_elf", ...SCORES });
    expect(await inSection().findByRole("button", { name: "Zz Elf: choose a cantrip" })).toBeTruthy();
    expect(groups()).toEqual([{ label: "Any time (cantrips)", count: "0 of 1", spells: [] }]);
    // Nothing to read about yet.
    expect(inSection().queryByRole("link", { name: "Your spells in full" })).toBeNull();
  });

  it("links every choice still open to its own tab, beside its label", async () => {
    await open({ class: "zz_scholar", race: "zz_elf", ...SCORES });
    const links: [string, RegExp, string][] = [
      ["Choose 2 cantrips", /^Cantrips/, "Any time (cantrips)"],
      ["Zz Elf: choose a cantrip", /^Zz Elf cantrip/, "Any time (cantrips)"],
      ["Choose 2 spells to prepare", /^Prepared spells/, "Uses a spell slot (prepared)"],
      ["Choose 3 spells for your spellbook", /^Spellbook/, "Spellbook: 0 of 3 chosen"],
    ];
    for (const [name, onTab, beside] of links) {
      press(stepBtn("Race")!);
      if (stepBtn("Race")!.getAttribute("aria-expanded") !== "true") press(stepBtn("Race")!);
      const link = await inSection().findByRole("button", { name });
      expect(link.closest(".spell-group-read, .spell-book")!.textContent).toContain(beside);
      press(link);
      expect(tab(onTab).getAttribute("aria-selected")).toBe("true");
    }
  });

  it("keeps focus on the button after Done", async () => {
    await open({ class: "zz_singer", ...SCORES });
    press(screen.getByRole("button", { name: "Hide coach" }));
    const change = inSection().getByRole("button", { name: "Change spells" });
    change.focus();
    press(change);
    const done = inSection().getByRole("button", { name: "Done" });
    expect(document.activeElement).toBe(done);
    press(done);
    expect(document.activeElement).toBe(inSection().getByRole("button", { name: "Change spells" }));
  });
});

describe("a change to a spell that is only in the book", () => {
  const entry = (text: string) => ({ key: "spell.zz_bolt", label: "Zz Bolt", kind: "text" as const, text, tags: [], explain: "" });
  const model = {
    casting: { slots: { count: 2, recovery: "longRest" }, spellbook: {}, free: [], choices: [] },
    choices: [{ id: "zz#spellbook", kind: "spellbook", count: 1, spellLevel: 1, ownerName: "Zz", ownerRole: "class" }],
    checked: { "zz#spellbook": { valid: ["zz_bolt"], picks: ["zz_bolt"], complete: true, problems: [] } },
    state: { spells: [], failed: false },
    magic: true,
    byId: new Map(),
    lists: [],
  } as unknown as SpellModel;
  const line = (view: Partial<SheetView>) => {
    cleanup();
    render(
      <SheetViewContext.Provider value={{ committed: null, previewing: false, glow: new Map(), ...view }}>
        <SpellSection model={model} shown={model} display={{ "spell.zz_bolt": entry("new") }} choosing={false} tab={null} onTab={() => {}} onPick={() => {}} onChoose={() => {}} hold="" />
      </SheetViewContext.Provider>,
    );
    return section().querySelector(".spell-book")!.className;
  };

  it("glows or previews on the spellbook line", () => {
    expect(line({})).toBe("spell-book");
    expect(line({ glow: new Map([["spell.zz_bolt", "a"]]) })).toBe("spell-book glow-a");
    expect(line({ previewing: true, committed: { "spell.zz_bolt": entry("old") } })).toBe("spell-book is-preview");
  });
});

const tagged = () => [...section().querySelectorAll(".spell:has(.is-good) .spell-name b")].map((b) => b.textContent).sort();
const fillBtn = () => screen.queryByRole("button", { name: "Choose the rest for me" });
const listedNames = () => [...section().querySelectorAll(".spell-name b")].map((b) => b.textContent).sort();

describe("good picks", () => {
  it("tags as many as the choice asks for, and the tags stay put", async () => {
    await open({ class: "zz_singer", race: "zz_elf", ...SCORES });
    await openSpells();
    expect(tagged()).toEqual(["Zz Chill", "Zz Spark"]);
    press(plus("Zz Glow"));
    press(plus("Zz Spark"));
    expect(tagged()).toEqual(["Zz Chill", "Zz Spark"]);
    // The race's cantrip is tagged apart from the class's two.
    press(tab(/^Zz Elf cantrip/));
    expect(tagged()).toEqual(["Zz Glow"]);
  });

  it("offers up to three in the coach, which add the spell until the tab is full", async () => {
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    const coach = () => within(screen.getByRole("region", { name: "Choose spells" }));
    const offers = () => coach().queryAllByRole("button", { name: /^Add / }).map((b) => b.getAttribute("aria-label"));
    expect(offers()).toEqual(["Add Zz Spark", "Add Zz Chill", "Add Zz Glow"]);
    const first = coach().getByRole("button", { name: "Add Zz Spark" });
    first.focus();
    press(first);
    expect(sp()).toBe("zz_singer#cantrips=zz_spark");
    expect(offers()).toEqual(["Add Zz Chill", "Add Zz Glow"]);
    expect(document.activeElement).toBe(first);
    press(first);
    expect(offers()).toEqual([]);
    expect(document.activeElement!.getAttribute("data-todo")).toBe("spells:zz_singer#cantrips");
  });
});

describe("choose the rest for me", () => {
  it("keeps what was picked, fills the rest, and undo puts it back exactly", async () => {
    await open({ class: "zz_scholar", sp: "zz_scholar%23cantrips=zz_chill", ...SCORES });
    await openSpells();
    const button = fillBtn()!;
    button.focus();
    press(button);
    expect(sp()).toBe("zz_scholar#cantrips=zz_chill,zz_glow;zz_scholar#spellbook=zz_mend,zz_bolt,zz_calm;zz_scholar#ready=zz_mend,zz_bolt");
    expect(screen.getByText("Done: 6 spells chosen for you.")).toBeTruthy();
    expect(button.textContent).toBe("Undo");
    expect(document.activeElement).toBe(button);
    press(button);
    expect(sp()).toBe("zz_scholar#cantrips=zz_chill");
    expect(button.textContent).toBe("Choose the rest for me");
  });

  it.each([
    ["a spell is changed", () => press(minus("Zz Chill"))],
    ["another step is opened", () => (press(stepBtn("Race")!), press(stepBtn("Spells")!))],
    ["the race changes", () => (press(stepBtn("Race")!), press(screen.getByRole("radio", { name: "Zz Plain" })), press(stepBtn("Spells")!))],
  ])("cannot be undone once %s", async (_name, act) => {
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    press(fillBtn()!);
    act();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("is beside Clear spells on the sheet while the coach is hidden", async () => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    await open({ class: "zz_singer", ...SCORES });
    press(inSection().getByRole("button", { name: "Change spells" }));
    press(await inSection().findByRole("button", { name: "Choose the rest for me" }));
    expect(sp()).toContain("zz_singer#known=zz_mend,zz_bolt");
    expect(inSection().getByRole("button", { name: "Clear spells" })).toBeTruthy();
    press(inSection().getByRole("button", { name: "Undo" }));
    expect(sp()).toBe("");
  });

  it("is in the coach on a phone, with no separate good picks", async () => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
    await open({ class: "zz_singer", ...SCORES });
    press(stepBtn("Spells")!);
    press(await screen.findByRole("button", { name: "Choose the rest for me" }));
    expect(sp()).toContain("zz_singer#cantrips=zz_spark,zz_chill");
    expect(screen.getByText("Done: 4 spells chosen for you.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Add / })).toBeNull();
  });
});

describe("finding a spell", () => {
  beforeEach(() => {
    more = ["Ash", "Brim", "Cinder", "Dusk", "Éclair"].map((n, i) => spell(`zz_x${i}`, `Zz ${n}`, 0, "handy"));
  });
  const box = () => screen.queryByRole("searchbox", { name: "Find a spell" });
  const type = (value: string) => fireEvent.change(box()!, { target: { value } });
  const only = () => screen.getByRole("button", { name: "Only my picks" });

  it("searches names and summaries, every word, whatever the case or accents", async () => {
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    type("ECLAIR line");
    expect(listedNames()).toEqual(["Zz Éclair"]);
    expect(inSection().getByText("1 spell")).toBeTruthy();
    type("zorp");
    expect(inSection().getByText("No spell matches “zorp”.")).toBeTruthy();
    press(inSection().getByRole("button", { name: "Clear" }));
    expect(listedNames().length).toBe(8);
    type("ash");
    press(tab(/^Spells you know/));
    // Too few to need a search, and the last tab's is forgotten.
    expect(box()).toBeNull();
    press(tab(/^Cantrips/));
    expect((box() as HTMLInputElement).value).toBe("");
  });

  it("shows only my picks, keeping one taken out until asked again", async () => {
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    press(only());
    expect(inSection().getByText("Nothing picked yet.")).toBeTruthy();
    press(only());
    press(plus("Zz Ash"));
    press(plus("Zz Dusk"));
    press(only());
    expect(only().getAttribute("aria-pressed")).toBe("true");
    expect(listedNames()).toEqual(["Zz Ash", "Zz Dusk"]);
    press(minus("Zz Ash"));
    expect(listedNames()).toEqual(["Zz Ash", "Zz Dusk"]);
    type("zz");
    expect(listedNames()).toEqual(["Zz Dusk"]);
  });
});

describe("a subclass or subrace still to choose", () => {
  const sentence = () => document.querySelector(".who .sentence") as HTMLElement;
  const link = (name: string) => within(sentence()).queryByRole("button", { name });
  const hinted = () => section().querySelector(".spell-missing")?.textContent ?? null;
  const focused = () => (document.activeElement as HTMLElement).dataset.todo;

  it("is linked from the sentence in the class's own word, and opens the coach at the choice", async () => {
    await open({ class: "zz_priest", ...SCORES });
    press(stepBtn("Race")!);
    press(link("choose an order")!);
    expect(screen.getByRole("region", { name: "Choose a class" }).textContent).toContain("This is called an order.");
    expect(focused()).toBe("subclass");
    press(screen.getByRole("radio", { name: "Zz Order" }));
    expect(link("choose an order")).toBeNull();
  });

  it.each(["hidden", "phone"])("opens at the choice with the coach %s", async (mode) => {
    if (mode === "hidden") localStorage.setItem("table-forge.builder.coach", "hidden");
    else vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
    await open({ class: "zz_priest", ...SCORES });
    if (mode === "phone") press(screen.getByRole("button", { name: "Sheet" }));
    press(link("choose an order")!);
    expect(focused()).toBe("subclass");
    // The sheet's picker lists names; a phone asks first, in its tray.
    if (mode === "hidden") press(screen.getByRole("button", { name: /^Zz Order/ }));
    else {
      press(screen.getByRole("radio", { name: "Zz Order" }));
      press(screen.getByRole("button", { name: "Choose Zz Order" }));
      press(screen.getByRole("button", { name: "Sheet" }));
    }
    expect(link("choose an order")).toBeNull();
  });

  it("is not offered for a class that has none, and does the same for a subrace", async () => {
    await open({ class: "zz_singer", race: "zz_dwarf", ...SCORES });
    expect(sentence().querySelectorAll(".who-missing").length).toBe(1);
    press(link("choose a subrace")!);
    expect(focused()).toBe("subrace");
    press(screen.getByRole("radio", { name: "Zz Hill Dwarf" }));
    expect(link("choose a subrace")).toBeNull();
  });

  it.each([
    ["gives spells", "zz_priest", "Your order also gives you spells. Choose an order"],
    ["only adds to the list", "zz_binder", "Your patron adds spells to choose from. Choose a patron"],
    ["does neither", "zz_shaper", null],
  ])("says in the Spells section when the subclass %s", async (_name, id, words) => {
    await open({ class: id, ...SCORES });
    expect(hinted()).toBe(words);
    press(stepBtn("Spells")!);
    expect(hinted()).toBe(words);
  });

  it("leads from the Spells section, and on a phone from its choosing view", async () => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
    await open({ class: "zz_priest", ...SCORES });
    press(stepBtn("Spells")!);
    press(within(screen.getByRole("region", { name: "Choose spells" })).getByRole("button", { name: "Choose an order" }));
    expect(focused()).toBe("subclass");
  });
});

describe("cantrips that do damage, under Attacks", () => {
  const attacks = () => document.querySelector(".sheet-attacks") as HTMLElement;
  const rows = () => [...attacks().querySelectorAll('[data-key^="attack.cantrip."] .atk-btn')].map((r) => [".atk-name", ".atk-bonus", ".atk-damage", ".atk-notes"].map((c) => r.querySelector(c)?.textContent ?? ""));
  beforeEach(() => {
    more = [
      spell("zz_fire", "Zz Fire", 0, "hurt", ALL, { attackRoll: true, damageRoll: "1d10", damageTypes: ["fire"], range: "120 feet" }),
      spell("zz_flame", "Zz Flame", 0, "hurt", ALL, { savingThrow: "dexterity", damageRoll: "1d8", damageTypes: ["radiant"], castingTime: "bonus-action" }),
      spell("zz_blast", "Zz Blast", 1, "hurt", ALL, { attackRoll: true, damageRoll: "3d6", damageTypes: ["fire"] }),
    ];
  });

  it("shows an attack roll and a saving throw, and nothing that does no damage or is not a cantrip", async () => {
    await open({ class: "zz_singer", sp: "zz_singer%23cantrips=zz_fire,zz_flame;zz_singer%23known=zz_blast", ...SCORES });
    await within(attacks()).findByRole("button", { name: /Zz Fire/ });
    // Charisma 8 (-1) and proficiency +2.
    expect(rows()).toEqual([
      ["Zz Fire", "+1", "1d10 fire", "120 feet"],
      ["Zz Flame", "DC 9", "1d8 radiant", "Dexterity save, or no damage · 60 feet · Bonus action"],
    ]);
    expect(within(attacks()).getByText("Cantrips")).toBeTruthy();
    press(within(attacks()).getByRole("button", { name: /Zz Flame/ }));
    expect(attacks().textContent).toContain(
      "Enemies need 9 or more to resist this. The target rolls a d20 and adds its Dexterity save. On 8 or less it takes 1d8 radiant damage. On 9 or more it takes none. Your number goes up as your proficiency bonus and Charisma do.",
    );
    expect(attacks().querySelector(".chip")).toBeNull();
    expect(attacks().textContent).not.toMatch(/8 to start|8 \+/);
    press(within(attacks()).getByRole("button", { name: /Zz Fire/ }));
    expect([...attacks().querySelectorAll(".chip")].map((c) => c.textContent)).toEqual(["+2 proficiency", "−1 Charisma"]);
    expect(attacks().textContent).not.toContain("= +1");
  });

  it("uses the ability each is cast with, free ones too", async () => {
    await open({ class: "zz_singer", race: "zz_elf", sp: "zz_elf%230=zz_fire", ...SCORES, abp: "8,8,8,15,8,8" });
    await within(attacks()).findByRole("button", { name: /Zz Fire/ });
    // The race's own Intelligence 15, not the class's Charisma.
    expect(rows().map((r) => r.slice(0, 2))).toEqual([["Zz Fire", "+4"]]);
    cleanup();
    more = [spell("zz_glow2", "Zz Glimmer", 0, "hurt", ALL, { attackRoll: true, damageRoll: "1d4" }), ...more];
    SPELLS[1] = { ...SPELLS[1]!, damageRoll: "1d6" };
    await open({ class: "zz_brawler", race: "zz_imp", ...SCORES });
    await within(attacks()).findByRole("button", { name: /Zz Glow/ });
    expect(rows()).toEqual([["Zz Glow", "+1", "1d6", "60 feet"]]);
    SPELLS[1] = { ...SPELLS[1]!, damageRoll: null };
  });

  it("counts a save cantrip with the ability it is cast with, not the class's", async () => {
    await open({ class: "zz_singer", race: "zz_elf", sp: "zz_elf%230=zz_flame", ...SCORES, abp: "8,8,8,15,8,8" });
    press(await within(attacks()).findByRole("button", { name: /Zz Flame/ }));
    // Intelligence 15, not the class's Charisma.
    expect(attacks().textContent).toContain("Enemies need 12 or more to resist this.");
    expect(attacks().textContent).toContain("On 11 or less it takes 1d8 radiant damage. On 12 or more it takes none. Your number goes up as your proficiency bonus and Intelligence do.");
    expect(attacks().textContent).not.toMatch(/8 to start|8 \+/);
  });

  it("waits for the ability scores, and tells of a new cantrip once", async () => {
    await open({ class: "zz_singer", sp: "zz_singer%23cantrips=zz_fire", abm: "array" });
    await within(attacks()).findByRole("button", { name: /Zz Fire/ });
    expect(rows()[0]!.slice(0, 3)).toEqual(["Zz Fire", "—", "Needs ability scores"]);
    cleanup();
    await open({ class: "zz_singer", ...SCORES });
    await openSpells();
    press(plus("Zz Fire"));
    const lines = [...document.querySelectorAll(".nextbar li")].map((l) => l.textContent!);
    expect(lines.filter((l) => l.includes("Zz Fire"))).toEqual(["Spells Zz Fire"]);
  });
});
