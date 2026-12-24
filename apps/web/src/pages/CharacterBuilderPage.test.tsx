import { act, cleanup, configure, fireEvent, getConfig, render, screen, waitFor, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodePicks, featurePickValues, parsePicks } from "@table-forge/core";
import { MainNav } from "../components/MainNav.js";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";
import { AbilityScores } from "./builder/AbilityScores.js";
import { abilityEntries } from "./builderSheet.js";
import { FOLD_MS } from "./builder/settle.js";
import { forgetRulesTexts } from "./builder/rulesText.js";
import { DEFAULT_ABILITY_STATE } from "./abilityScoreState.js";
import { closeAllPopups } from "./builder/Popup.js";

const src = (name: string) => ({ featureId: null, name });
const cls = (id: string, name: string, extra: object = {}) => ({ id, documentKey: "phb-2014", name, parentClass: null, hitDice: "D10", casterType: null, ...extra });
const sp = (id: string, name: string, parent: string | null = null, documentKey = "phb-2014") => ({
  id,
  documentKey,
  name,
  parentSpecies: parent ? { id: parent, name: parent } : null,
});

const bgSummary = (id: string, name: string, documentKey = "phb-2014") => ({ id, documentKey, name });

const OPTIONS = {
  classes: [
    {
      summary: cls("zz_brawler", "Brawler"),
      savingThrows: ["Strength", "Constitution"],
      primaryAbilities: ["Strength"],
      primaryAbilitiesJoin: null,
      facts: [
        { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "attack", level: 1, source: src("Heavy Fists") },
        { kind: "attackStyle", style: "meleeWeapon", level: 1, source: src("Heavy Fists") },
        { kind: "subclassChoice", level: 3, source: src("Path") },
        { kind: "savingThrowProficiency", ability: "strength", level: 1, source: src("Proficiencies") },
        { kind: "savingThrowProficiency", ability: "constitution", level: 1, source: src("Proficiencies") },
        { kind: "skillChoice", count: 2, from: ["athletics", "history", "nature"], expertise: false, level: 1, source: src("Proficiencies") },
        { kind: "tagline", text: "A zz bruiser who hits first." },
      ],
    },
    {
      summary: cls("zz_stonefist", "Stonefist", { parentClass: { id: "zz_brawler", name: "Brawler" }, hitDice: null }),
      savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null,
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 3, source: src("Stone Skin") }, { kind: "tagline", text: "A zz skin of stone." }],
    },
    {
      summary: cls("zz_zealot", "Zealot", { hitDice: "D8" }),
      savingThrows: ["Wisdom"], primaryAbilities: ["Wisdom"], primaryAbilitiesJoin: null,
      facts: [{ kind: "subclassChoice", level: 1, source: src("Calling") }, { kind: "tagline", text: "A zz fervent priest." }],
    },
    {
      summary: cls("zz_flameheart", "Flameheart", { parentClass: { id: "zz_zealot", name: "Zealot" }, hitDice: null }),
      savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null,
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 1, source: src("Ember Skin") }, { kind: "tagline", text: "A zz skin of embers." }],
    },
    {
      summary: cls("zz_mystic", "Mystic", { hitDice: "D6" }),
      savingThrows: ["Wisdom"], primaryAbilities: ["Wisdom"], primaryAbilitiesJoin: null,
      facts: [
        { kind: "spellcastingAbility", ability: "wisdom", level: 1, source: src("Spellcasting") },
        { kind: "spellSlots", slots: 5, recovery: "longRest", level: 3, source: src("Spellcasting") },
        { kind: "cantripsKnown", count: 3, level: 1, source: src("Spellcasting") },
        { kind: "savingThrowProficiency", ability: "wisdom", level: 1, source: src("Proficiencies") },
      ],
    },
    { summary: cls("zz_wanderer", "Wanderer"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: null },
    { summary: cls("zz_outsider", "Outsider", { documentKey: "zz-other" }), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: null },
  ],
  packs: [],
  species: [
    { summary: sp("zz_rockfolk", "Rockfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "constitution", amount: 2, source: src("Ability Score Increase") }, { kind: "tagline", text: "A zz hardy mountain people." }] },
    { summary: sp("zz_hillfolk", "Hillfolk", "zz_rockfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: src("Hill Ability Score Increase") }, { kind: "tagline", text: "A zz hill dweller." }] },
    { summary: sp("zz_skyfolk", "Skyfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "wisdom", amount: 2, source: src("Ability Score Increase") }] },
    { summary: sp("zz_drifter", "Drifter"), facts: [{ kind: "abilityScoreChoice", count: 2, amount: 1, excludes: ["charisma"], source: src("Ability Score Increase") }] },
    { summary: sp("zz_dustfolk", "Dustfolk", "zz_rockfolk"), facts: null },
    { summary: sp("zz_hollow", "Hollow"), facts: null },
    { summary: sp("zz_hollow_sub", "Hollowkin", "zz_hollow"), facts: [{ kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: src("Kin Increase") }] },
    { summary: sp("zz_mossling", "Mossling"), facts: null },
    { summary: sp("zz_stranger", "Stranger", null, "zz-other"), facts: null },
  ],
  backgrounds: [
    {
      summary: bgSummary("zz_wayfarer", "Wayfarer"),
      facts: [
        { kind: "skillProficiency", skill: "sleightOfHand", source: src("Skill Proficiencies") },
        { kind: "skillProficiency", skill: "insight", source: src("Skill Proficiencies") },
        { kind: "toolProficiency", name: "Glowsmith's tools", itemId: null, source: src("Tool Proficiencies") },
        { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: src("Tool Proficiencies") },
        { kind: "languageChoice", count: 2, source: src("Languages") },
        { kind: "tagline", text: "A zz road wanderer." },
        { kind: "goodFor", items: ["Zz sneaking", "Zz finding shelter"] },
      ],
    },
    { summary: bgSummary("zz_hermit", "Hermit"), facts: [{ kind: "languageChoice", count: 1, source: src("Languages") }] },
    { summary: bgSummary("zz_plain", "Plainfolk"), facts: null },
    { summary: bgSummary("zz_tagonly", "Tagonly"), facts: [{ kind: "tagline", text: "A zz tag only." }] },
    { summary: bgSummary("zz_outsider-bg", "Outsider Background", "zz-other"), facts: null },
  ],
};

/** A plain in-memory localStorage: Node's own (experimental) one hides jsdom's when no file is configured. */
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

/**
 * Every findBy* and waitFor in this file also lets React finish its effects before returning.
 * They can return the moment the DOM exists, before the mount effects have run (the pop-up store's subscription among them).
 * A click in that gap opens a pop-up nothing is listening to yet, so it never draws; a hover can likewise miss its listener.
 * On a busy machine the gap is wide enough to hit, which was the "flaky" builder tests. A user cannot click that fast, so this is a test-only race.
 */
const rtlAsyncWrapper = getConfig().asyncWrapper;
configure({
  asyncWrapper: async (cb) => {
    const result = await rtlAsyncWrapper(cb);
    await act(async () => {});
    return result;
  },
});

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(OPTIONS))));
});
afterEach(() => {
  cleanup();
  forgetRulesTexts();
  closeAllPopups();
  vi.unstubAllGlobals();
});

const DRAFT_KEY = "table-forge.builder.draft.v1";
/** What is stored in the draft, shown like a query string so the checks below can read it. */
const draftUrl = () => {
  const raw = localStorage.getItem(DRAFT_KEY);
  const values = raw ? (JSON.parse(raw) as { values: Record<string, string> }).values : {};
  const qs = new URLSearchParams(values).toString();
  return qs === "" ? "/builder" : `/builder?${qs}`;
};

/** Opens the builder with its draft seeded from the query string (the way a saved draft would be), at a clean address. */
function renderAt(path: string) {
  const [pathname, qs = ""] = path.split("?");
  const values = Object.fromEntries(new URLSearchParams(qs));
  if (Object.keys(values).length > 0) localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, values }));
  return renderRaw(pathname!);
}

/** Opens the builder at exactly this address, with whatever is already in storage. */
function renderRaw(path: string) {
  const loc = memoryLocation({ path, record: true });
  render(
    <Router hook={loc.hook} searchHook={loc.searchHook}>
      <CharacterBuilderPage />
    </Router>,
  );
  return loc;
}

/** The "wearing and holding" buttons: one group for each of the armour and the two hands. */
const slotBtns = (panel: ReturnType<typeof within>, label: string) => within(panel.getByRole("group", { name: label })).getAllByRole("button") as HTMLButtonElement[];
const optName = (b: HTMLElement) => b.querySelector(".eq-name")!.textContent!;
const chosenIn = (panel: ReturnType<typeof within>, label: string) => slotBtns(panel, label).filter((b) => b.getAttribute("aria-pressed") === "true").map(optName).join("|");
const optionsIn = (panel: ReturnType<typeof within>, label: string) => slotBtns(panel, label).map((b) => [optName(b), b.querySelector(".eq-fig")?.textContent].filter(Boolean).join(" — "));
const slotBtn = (panel: ReturnType<typeof within>, label: string, name: string) => slotBtns(panel, label).find((b) => optName(b) === name)!;
const chooseIn = (panel: ReturnType<typeof within>, label: string, name: string) => fireEvent.click(slotBtn(panel, label, name));
const offLocked = (panel: ReturnType<typeof within>) => slotBtns(panel, "Off hand").every((b) => b.getAttribute("aria-disabled") === "true");
/** Unfolds the choices of what to wear and hold. */
const unfoldWearing = async () => fireEvent.click(await screen.findByRole("button", { name: "Change what you wear and hold" }));
/** The field for typing a roll, unfolding it first. */
const rollField = (within_: Pick<ReturnType<typeof within>, "queryByLabelText" | "getByRole" | "getByLabelText">, label = "Or type in your own roll (1 to 100)") => {
  if (!within_.queryByLabelText(label)) fireEvent.click(within_.getByRole("button", { name: "Type a roll" }));
  return within_.getByLabelText(label);
};
const radio = (name: string) => screen.getByRole("radio", { name });
/** The part of a card that unfolds: what holds its "more" details. */
const foldOf = (name: string) => radio(name).closest(".b-card")!.querySelector(".b-fold > div") as HTMLElement;
/** Unfolds a card group that shows only its pick. */
const change = async (what: string) => fireEvent.click(await screen.findByRole("button", { name: `Change ${what}` }));
const cards = (group: string) => within(screen.getByRole("radiogroup", { name: group })).getAllByRole("radio").map((r) => r.closest(".b-card-item")!.textContent ?? "");
/** The whole builder: the sheet and the coach beside it. */
const sheet = () => within(document.querySelector(".cb") as HTMLElement);
/** The coach's row of six steps. */
const steps = () => within(screen.getByRole("navigation", { name: "Character steps" }));
/** The coach's button for a step. Its name starts with the step's full name, and its text holds the current pick. */
const stepBtn = (label: string) => steps().getByRole("button", { name: new RegExp(`^${label}`) });
const pickBtn = (label: "Class" | "Race" | "Background") => stepBtn(label);
/** Makes sure this step's selector is open (the first unfinished step is already open when the page loads). */
const openPick = async (label: "Class" | "Race" | "Background") => {
  await screen.findByRole("navigation", { name: "Character steps" });
  const btn = pickBtn(label);
  if (btn.getAttribute("aria-expanded") !== "true") fireEvent.click(btn);
  return btn;
};
/** Waits for the page, then makes sure the Ability scores step is open so its controls show. */
const openAbilities = async () => {
  await screen.findByLabelText("Character name");
  if (stepBtn("Ability scores").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Ability scores"));
};
/** An ability on the sheet: the head of its column. */
const FULL: Record<string, string> = { STR: "Strength", DEX: "Dexterity", CON: "Constitution", INT: "Intelligence", WIS: "Wisdom", CHA: "Charisma" };
const box = (abbr: string) => document.querySelector(`.ab-head[data-key="ability.${FULL[abbr]!.toLowerCase()}"]`) as HTMLElement;
/** Where an ability's score came from (read out with it, and what pointing at the sentence goes by). */
const tagsOf = (abbr: string) => [...box(abbr).querySelectorAll(".tag")].map((t) => t.textContent);
const mod = (abbr: string) => box(abbr).querySelector(".ab-mod")!.textContent;
const score = (abbr: string) => box(abbr).querySelector(".ab-score")!.textContent;
/** Opens a value or heading in place (by what it is about, as in "hit points") and returns what it says. */
const openDetail = (what: string) => {
  const btn = document.querySelector(`[data-explain="${what}"]`) as HTMLElement;
  if (btn.getAttribute("aria-expanded") !== "true") fireEvent.click(btn);
  return screen.getByRole("region", { name: `Where ${what} comes from` });
};
/** The sum shown in an opened value, one entry per chip. */
const partsOf = (what: string) => [...openDetail(what).querySelectorAll(".chip")].map((c) => c.textContent);
/** A saving throw or skill row in an ability column. */
const rowOf = (box: string, name: string) => {
  const key = box === "Skills" ? (skillKey(name) ?? name) : `save.${name.toLowerCase()}`;
  return document.querySelector(`.prof-row[data-key="${key}"]`) as HTMLElement;
};
const skillKey = (name: string) => `skill.${name.split(" ").map((w, i) => (i === 0 ? w.toLowerCase() : w[0]!.toUpperCase() + w.slice(1).toLowerCase())).join("")}`;
/** Whether a save or skill row carries the proficiency mark. */
const proficient = (row: HTMLElement) => row.querySelector(".prof-dot")!.classList.contains("on");

describe("character builder", () => {
  it("is one sheet: the name, class and race boxes, with the first step (Class) open at first", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(pickBtn("Class").getAttribute("aria-expanded")).toBe("true");
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByRole("radio", { name: "Brawler" })).toBeTruthy();
    expect(screen.getByText(/Not saved yet: saving comes next\./)).toBeTruthy();
    expect(sheet().getAllByText("Pick a class to see this.").length).toBeGreaterThan(0);
  });

  it("opens the class selector from the Class box, and clicking it again closes it", async () => {
    renderAt("/builder");
    const btn = await openPick("Class");
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    expect(btn.getAttribute("aria-controls")).toBeTruthy();
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.queryByRole("radio", { name: "Stonefist" })).toBeNull();
    fireEvent.click(btn);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(btn.getAttribute("aria-expanded")).toBe("false");
  });

  it("only one selector is open at a time", async () => {
    renderAt("/builder");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Brawler" });
    await openPick("Race");
    await screen.findByRole("radio", { name: "Rockfolk" });
    expect(screen.queryByRole("radio", { name: "Brawler" })).toBeNull();
    expect(pickBtn("Class").getAttribute("aria-expanded")).toBe("false");
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("true");
  });

  it("Escape closes the open selector and returns focus to its button", async () => {
    renderAt("/builder");
    const btn = await openPick("Race");
    const r = await screen.findByRole("radio", { name: "Rockfolk" });
    fireEvent.keyDown(r, { key: "Escape" });
    expect(screen.queryByRole("radio")).toBeNull();
    expect(document.activeElement).toBe(btn);
  });

  it("keeps the step open after a pick, so its Next button leads on", async () => {
    renderAt("/builder");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    await waitFor(() => expect(pickBtn("Race").textContent).toContain("Skyfolk"));
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("true");
    expect((radio("Skyfolk") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByRole("button", { name: "Next: Ability scores \u2192" })).toBeTruthy();
  });

  it("Escape from the name box does not close an open panel", async () => {
    renderAt("/builder");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Rockfolk" });
    fireEvent.keyDown(screen.getByLabelText("Character name"), { key: "Escape" });
    expect(screen.getByRole("radio", { name: "Rockfolk" })).toBeTruthy();
    fireEvent.keyDown(pickBtn("Race"), { key: "Escape" });
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("puts the vital numbers before the ability columns, with About this character at the bottom", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Mystic"));
    const vitals = sheet().getByRole("group", { name: /^Armour Class, hit points/ });
    const abilities = document.querySelector(".abs")!;
    const about = sheet().getByRole("region", { name: "About this character" });
    expect(vitals.compareDocumentPosition(abilities) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(abilities.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const n of ["Armour Class", "Hit points", "Initiative", "Speed", "Proficiency bonus", "Passive Perception"]) expect(within(vitals).getByRole("region", { name: n })).toBeTruthy();
    expect(sheet().queryByRole("region", { name: "Hit die" })).toBeNull();
  });

  it("picking a class fills the step, the sentence and the sheet", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Mystic"));
    expect(pickBtn("Class").textContent).toContain("Mystic");
    expect(within(sheet().getByRole("region", { name: "Hit dice" })).getByText("1d6")).toBeTruthy();
    expect(proficient(rowOf("Saves", "Wisdom"))).toBe(true);
    expect(document.querySelector('[data-slot="class"]')!.textContent).toContain("Mystic");
    expect(sheet().getByRole("link", { name: "Mystic" }).getAttribute("href")).toBe("/classes/zz_mystic");
    // The rules link is not inside the button.
    expect(pickBtn("Class").querySelector("a")).toBeNull();
    // Opening Race now ranks it for the class.
    await openPick("Race");
    await screen.findByRole("radio", { name: "Skyfolk" });
    expect(cards("Race: recommended")[0]).toContain("Skyfolk");
  });

  it("works race first too, ranking classes for the race, and the sheet shows the race", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    await waitFor(() => expect(pickBtn("Race").textContent).toContain("Skyfolk"));
    expect(pickBtn("Race").textContent).toContain("Skyfolk");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Mystic" });
    const rec = cards("Class: recommended");
    expect(rec[0]).toContain("Mystic");
    expect(rec[0]).toContain("★ Great match");
    const others = cards("Class: other options");
    expect(others[others.length - 1]).toContain("Wanderer");
    expect(others[others.length - 1]).toContain("Details not recorded yet");
    expect(sheet().getByRole("link", { name: "Skyfolk" }).getAttribute("href")).toBe("/races/zz_skyfolk");
  });

  it("shows fact chips on cards and keeps weights and reasons folded under More", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Rockfolk" });
    const rec = cards("Race: recommended");
    expect(rec[0]).toContain("Rockfolk");
    expect(rec[0]).toContain("★ Great match");
    expect(rec[0]).toContain("+2 Constitution");
    expect(cards("Race: recommended").some((t) => t.includes("Drifter") && t.includes("Flexible: +1 ×2"))).toBe(true);
    const fold = foldOf("Rockfolk");
    expect(fold.hasAttribute("inert")).toBe(true);
    const more = screen.getByRole("button", { name: "More about Rockfolk" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(more.closest("label")).toBeNull();
    fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(fold.hasAttribute("inert")).toBe(false);
    expect(fold.textContent).toContain("Strength is this class's top ability");
    expect(fold.textContent).toContain("Best with Hillfolk.");
    expect(fold.textContent).not.toMatch(/score/);
    // Reading is not choosing.
    expect((radio("Rockfolk") as HTMLInputElement).checked).toBe(false);
    expect(draftUrl()).not.toContain("race=");
    fireEvent.click(more);
    expect(fold.hasAttribute("inert")).toBe(true);
    const others = cards("Race: other options");
    expect(others[others.length - 1]).toContain("Mossling");
    expect(others[others.length - 1]).toContain("Details not recorded yet");
  });

  it("offers subrace cards with the race on its own, stays open for them, all in the open step", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Rockfolk" }));
    // Stays open: the subrace step remains.
    await screen.findByRole("radio", { name: "Hillfolk" });
    expect(radio("Just Rockfolk")).toBeTruthy();
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(radio("Hillfolk"));
    await waitFor(() => expect(pickBtn("Race").textContent).toContain("Hillfolk"));
    expect(pickBtn("Race").textContent).toContain("Rockfolk — Hillfolk");
    expect(sheet().getByRole("link", { name: "Hillfolk" }).getAttribute("href")).toBe("/races/zz_hillfolk");
    await openAbilities();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText(/Rockfolk: Ability Score Increase/)).toBeTruthy();
    expect(screen.getByText(/Hillfolk: Hill Ability Score Increase/)).toBeTruthy();
  });

  it("a level 1 subclass class: the picker explains it, the step stays open, and picking one changes the sheet", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Zealot" }));
    await screen.findByRole("radio", { name: "Flameheart" });
    expect(screen.getByText(/This is called a calling\. A Zealot chooses it at level 1, so pick one to finish this step\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Skip subclass/ })).toBeNull();
    expect(stepBtn("Class").classList.contains("is-done")).toBe(false);
    expect(sheet().getByRole("region", { name: "Calling" })).toBeTruthy();
    fireEvent.click(radio("Flameheart"));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Flameheart"));
    expect(pickBtn("Class").textContent).toContain("Zealot \u2014 Flameheart");
    expect(stepBtn("Class").classList.contains("is-done")).toBe(true);
    expect(sheet().getByRole("link", { name: "Flameheart" }).getAttribute("href")).toBe("/classes/zz_flameheart");
    openDetail("calling");
    expect(screen.getByText(/Armour class uses Dexterity/)).toBeTruthy();
  });

  it("a level 3 subclass class shows no Subclass picker and no Subclass box", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Brawler" }));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Brawler"));
    expect(screen.queryByRole("radio", { name: "Stonefist" })).toBeNull();
    expect(screen.queryByText(/chooses a path/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Skip subclass/ })).toBeNull();
    expect(sheet().queryByRole("region", { name: "Path" })).toBeNull();
    expect(stepBtn("Class").classList.contains("is-done")).toBe(true);
  });

  it("ignores a stored subclass for a level 3 class, everywhere", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler&subclass=zz_stonefist");
    await screen.findByLabelText("Character name");
    expect(pickBtn("Class").textContent).toContain("Brawler");
    expect(pickBtn("Class").textContent).not.toContain("Stonefist");
    expect(sheet().queryByRole("region", { name: "Path" })).toBeNull();
    expect(sheet().queryByRole("link", { name: "Stonefist" })).toBeNull();
    expect(sheet().queryByText("A zz skin of stone.")).toBeNull();
  });

  it("changing class clears the subclass", async () => {
    renderAt("/builder?name=Ada&class=zz_zealot&subclass=zz_flameheart");
    await screen.findByLabelText("Character name");
    expect(draftUrl()).toContain("subclass=zz_flameheart");
    await openPick("Class");
    await change("class");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(draftUrl()).not.toContain("subclass="));
    expect(draftUrl()).toContain("class=zz_mystic");
  });

  it("keeps the sheet short, with weights and reasons behind the headings", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await screen.findByRole("button", { name: /^Brawler.*\(change class\)/ });
    expect((screen.getByLabelText("Character name") as HTMLInputElement).value).toBe("Ada");
    expect(sheet().getAllByText("Strength, Constitution").length).toBe(1);
    expect(sheet().getByText("melee weapons")).toBeTruthy();
    expect(sheet().queryByText(/weight/)).toBeNull();
    expect(sheet().queryByText(/spend hit dice to heal during a short rest/)).toBeNull();
    openDetail("hit points");
    expect(screen.getByText(/spend hit dice to heal during a short rest/)).toBeTruthy();
    openDetail("best abilities");
    expect(screen.getAllByText(/weight/).length).toBe(6);
    openDetail("fights with");
    expect(screen.getByText("Spellcasting: none")).toBeTruthy();
    expect(screen.getAllByText(/Built around melee weapon attacks/).length).toBeGreaterThan(0);
  });

  it("shows spellcasting numbers for a caster, behind the Fights with heading", async () => {
    renderAt("/builder?name=Ada&class=zz_mystic");
    await screen.findByRole("button", { name: /^Mystic.*\(change class\)/ });
    openDetail("fights with");
    expect(screen.getByText("Spellcasting: main — 5 slots, 3 cantrips at level 3")).toBeTruthy();
    expect(within(sheet().getByRole("region", { name: "Hit dice" })).getByText("1d6")).toBeTruthy();
  });

  it("lets a pick be cleared", async () => {
    renderAt("/builder?name=Ada&class=zz_mystic");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("button", { name: "Clear class" }));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Not chosen"));
  });

  it("only offers Player's Handbook records, and ignores a draft naming anything else", async () => {
    renderAt("/builder?name=Ada&class=zz_outsider&race=zz_stranger");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.queryByRole("radio", { name: "Outsider" })).toBeNull();
    expect(pickBtn("Class").textContent).toContain("Not chosen");
    expect(pickBtn("Race").textContent).toContain("Not chosen");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Rockfolk" });
    expect(screen.queryByRole("radio", { name: "Stranger" })).toBeNull();
  });

  it("explains when no allowed records are available", async () => {
    const other = OPTIONS.classes.filter((c) => c.summary.documentKey !== "phb-2014");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ classes: other, species: [], backgrounds: [], packs: [] }))));
    renderAt("/builder");
    await screen.findByText(/Character building currently uses the Player's Handbook, which isn't available to you yet/);
  });
});

describe("ability scores on the sheet", () => {
  it("shows all six at 8 with a -1 modifier when nothing is picked", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    const names = [...document.querySelectorAll(".ab-name")].map((e) => e.textContent);
    expect(names).toEqual(["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]);
    for (const a of Object.keys(FULL)) {
      expect(score(a!)).toBe("8");
      expect(mod(a!)).toBe("\u22121");
    }
    expect(sheet().getByRole("button", { name: /^Strength/ })).toBeTruthy();
    await openAbilities();
    expect(sheet().getByText("Pick a race to add its bonuses.")).toBeTruthy();
    expect(document.querySelector(".ab-note")).toBeNull();
  });

  it("adds a race's fixed increases to the score, recomputes the modifier and notes where it came from", async () => {
    renderAt("/builder?race=zz_skyfolk");
    await screen.findByLabelText("Character name");
    expect(score("WIS")).toBe("10");
    expect(mod("WIS")).toBe("+0");
    expect(tagsOf("WIS")).toEqual(["Base 8", "+2 Skyfolk"]);
    expect(score("STR")).toBe("8");
    expect(mod("STR")).toBe("\u22121");
    expect(box("STR").querySelector(".ab-note")).toBeNull();
  });

  it("asks for a subrace, or just the race, until one is chosen", async () => {
    const ask = () => sheet().queryByRole("button", { name: "Choose a subrace, or just Rockfolk" });
    renderAt("/builder?race=zz_rockfolk");
    await openAbilities();
    fireEvent.click(ask()!);
    expect(screen.getByRole("region", { name: "Choose a race" })).toBeTruthy();
    cleanup();
    renderAt("/builder?race=zz_rockfolk&subrace=none");
    await openAbilities();
    expect(ask()).toBeNull();
    cleanup();
    renderAt("/builder?race=zz_skyfolk");
    await openAbilities();
    expect(sheet().queryByRole("button", { name: /^Choose a subrace/ })).toBeNull();
  });

  it("adds race and subrace increases together", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await openAbilities();
    expect(score("CON")).toBe("10");
    expect(score("STR")).toBe("9");
    expect(mod("STR")).toBe("\u22121");
    expect(tagsOf("STR")).toEqual(["Base 8", "+1 Hillfolk"]);
    expect(tagsOf("CON")).toEqual(["Base 8", "+2 Rockfolk"]);
    expect(sheet().queryByRole("button", { name: /^Choose a subrace/ })).toBeNull();
  });

  it("counts only the subrace's increases when they replace the race's", async () => {
    const facts = [{ kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: src("Own Increase") }, { kind: "replacesParentAbilityIncreases", source: src("Own Increase") }];
    const species = [...OPTIONS.species, { summary: sp("zz_apartfolk", "Apartfolk", "zz_rockfolk"), facts }];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...OPTIONS, species }))));
    renderAt("/builder?race=zz_rockfolk&subrace=zz_apartfolk");
    await openAbilities();
    expect(score("CON")).toBe("8");
    expect(score("STR")).toBe("9");
    expect(tagsOf("STR")).toEqual(["Base 8", "+1 Apartfolk"]);
    expect(tagsOf("CON")).toEqual(["Base 8"]);
    expect(partsOf("strength")).toEqual(["8 point buy", "+1 Apartfolk"]);
  });

  describe("free-choice increases", () => {
    const pick = (name: string) => within(screen.getByRole("region", { name: "Ability scores" })).getByRole("button", { name: new RegExp(`^${name}`) });
    const picked = () => ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"].filter((n) => pick(n).getAttribute("aria-pressed") === "true");

  it("shows where the free choice went in the opened score once the step is closed", async () => {
    renderAt("/builder?race=zz_drifter");
    await openAbilities();
    fireEvent.click(pick("Dexterity"));
    fireEvent.click(pick("Constitution"));
    fireEvent.click(stepBtn("Ability scores"));
    expect(screen.queryByText(/choose 2 different abilities/)).toBeNull();
    expect(partsOf("dexterity")).toContain("+1 Drifter (your choice)");
    expect(sheet().queryByRole("button", { name: "Pick your race's ability bonus" })).toBeNull();
  });

  it("asks for a free choice that has not been made, once the step is closed", async () => {
    renderAt("/builder?race=zz_drifter");
    await openAbilities();
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(sheet().getByRole("button", { name: "Pick your race's ability bonus" }));
    expect(stepBtn("Ability scores").getAttribute("aria-expanded")).toBe("true");
  });

  it("shows a chooser with the excluded ability disabled, and applies nothing until picked", async () => {
      renderAt("/builder?race=zz_drifter");
      await openAbilities();
      for (const a of ["STR", "DEX", "CON", "INT", "WIS", "CHA"]) expect(score(a)).toBe("8");
      expect(sheet().getByText("Drifter: choose 2 different abilities for +1 (not Charisma)")).toBeTruthy();
      expect(sheet().getByText("0 of 2 chosen")).toBeTruthy();
      expect((pick("Charisma") as HTMLButtonElement).disabled).toBe(true);
      expect((pick("Strength") as HTMLButtonElement).disabled).toBe(false);
    });

    it("adds each pick to its box, names the choice, and blocks a third pick until one is unpicked", async () => {
      renderAt("/builder?race=zz_drifter");
      await openAbilities();
      fireEvent.click(pick("Dexterity"));
      fireEvent.click(pick("Constitution"));
      expect(score("DEX")).toBe("9");
      expect(score("CON")).toBe("9");
      expect(tagsOf("DEX")).toEqual(["Base 8", "+1 Drifter (your choice)"]);
      expect(sheet().getByText("2 of 2 chosen")).toBeTruthy();
      expect((pick("Strength") as HTMLButtonElement).disabled).toBe(true);
      expect((pick("Dexterity") as HTMLButtonElement).disabled).toBe(false);
      await waitFor(() => expect(draftUrl()).toContain("abc=dexterity%2Cconstitution"));
      fireEvent.click(pick("Dexterity"));
      expect(score("DEX")).toBe("8");
      expect((pick("Strength") as HTMLButtonElement).disabled).toBe(false);
      expect(picked()).toEqual(["Constitution"]);
    });

    it("keeps picks across a reload (draft), and ignores excluded, duplicate, unknown and surplus ones", async () => {
      renderAt("/builder?race=zz_drifter&abc=charisma,dexterity,dexterity,sword,strength,wisdom");
      await openAbilities();
      expect(picked()).toEqual(["Strength", "Dexterity"]);
      expect(score("DEX")).toBe("9");
      expect(score("STR")).toBe("9");
      expect(score("CHA")).toBe("8");
      expect(score("WIS")).toBe("8");
    });

    it("clears the picks when the race changes, and on Start again", async () => {
      renderAt("/builder?race=zz_drifter&abc=dexterity,constitution");
      await openAbilities();
      expect(score("DEX")).toBe("9");
      fireEvent.click(await screen.findByRole("button", { name: /\((change|choose) race/ }));
      fireEvent.click(radio("Skyfolk"));
      await waitFor(() => expect(draftUrl()).not.toContain("abc"));
      fireEvent.click(await screen.findByRole("button", { name: /\((change|choose) race/ }));
      fireEvent.click(radio("Drifter"));
      await waitFor(() => expect(score("DEX")).toBe("8"));
      fireEvent.click(stepBtn("Ability scores"));
      fireEvent.click(pick("Strength"));
      await waitFor(() => expect(draftUrl()).toContain("abc=strength"));
      fireEvent.click(screen.getByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      await waitFor(() => expect(draftUrl()).toBe("/builder"));
    });

    it("marks the class's top allowed abilities as suggested, without picking them", async () => {
      renderAt("/builder?race=zz_drifter&class=zz_brawler");
      await openAbilities();
      expect(sheet().getByRole("button", { name: "Strength, suggested for your class" }).getAttribute("aria-pressed")).toBe("false");
      expect(picked()).toEqual([]);
    });

    it("shows no chooser for a race without free choices", async () => {
      renderAt("/builder?race=zz_rockfolk");
      await openAbilities();
      expect(sheet().queryByRole("group", { name: /choose/ })).toBeNull();
    });
  });

  const entriesFor = (race: unknown, subrace: unknown, inc: unknown) =>
    Object.fromEntries(abilityEntries({ race: race as never, subrace: subrace as never, increases: inc as never, abilities: DEFAULT_ABILITY_STATE, picks: [] }).map((e) => [e.key.slice("ability.".length), e]));

  it("shows a negative fixed increase with proper signs (built directly: the data schema only allows +1 and +2 today)", () => {
    const race = { summary: sp("zz_grump", "Grump"), facts: [{ kind: "abilityScoreIncrease", ability: "charisma", amount: -2, source: src("Surly") }] };
    const inc = { fixed: [{ ability: "charisma", amount: -2, sources: [src("Surly")] }], choices: [] };
    const cha = entriesFor(race, null, inc).charisma!;
    expect(cha.text).toBe("6");
    expect(cha.modifier).toBe(-2);
    expect(cha.tags.map((t) => t.text)).toEqual(["Base 8", "\u22122 Grump"]);
    render(<AbilityScores shown={{}} race={race as never} subrace={null} increases={inc as never} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText("\u22122 Charisma")).toBeTruthy();
    expect(screen.getByText(/Grump: Surly/)).toBeTruthy();
    expect(screen.queryByText(/\+-/)).toBeNull();
  });

  it("attributes each increase to its own record even when race and subrace share a source name", () => {
    const facts = (amount: number) => [{ kind: "abilityScoreIncrease", ability: "strength", amount, source: src("Ability Score Increase") }];
    const r = { summary: sp("zz_a", "Alpha"), facts: facts(2) };
    const sub = { summary: sp("zz_b", "Beta", "zz_a"), facts: facts(1) };
    const inc = { fixed: [{ ability: "strength", amount: 3, sources: [src("Ability Score Increase"), src("Ability Score Increase")] }], choices: [] };
    expect(entriesFor(r, sub, inc).strength!.tags.map((t) => t.text)).toEqual(["Base 8", "+2 Alpha", "+1 Beta"]);
    render(<AbilityScores shown={{}} race={r as never} subrace={sub as never} increases={inc as never} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText(/from Alpha: Ability Score Increase/)).toBeTruthy();
    expect(screen.getByText(/from Beta: Ability Score Increase/)).toBeTruthy();
  });

  it("applies nothing when the chosen subrace has no recorded facts", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_dustfolk");
    await openAbilities();
    expect(score("CON")).toBe("8");
    expect(sheet().getByText("Race bonuses are not recorded yet for this race.")).toBeTruthy();
  });
});

describe("character builder review fixes", () => {
  it("gives a base race with no facts no badge, even if a subrace has facts", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler&race=zz_skyfolk");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Hollow" });
    const hollow = cards("Race: other options").find((t) => t.includes("Hollow"))!;
    expect(hollow).toContain("Details not recorded yet");
    expect(hollow).not.toContain("match");
    expect(cards("Race: recommended").some((t) => t.includes("Hollow"))).toBe(false);
  });

  it("keeps 'just the race' and 'skip subclass' in the draft, and Clear resets them", async () => {
    renderAt("/builder?name=Ada&race=zz_rockfolk&subrace=none&class=zz_brawler");
    await screen.findByRole("button", { name: /^Rockfolk.*\(change race\)/ });
    expect(pickBtn("Race").textContent).not.toContain("—");
    expect(pickBtn("Class").textContent).toContain("Brawler");
    cleanup();
    // "none" is ignored when there is nothing to skip.
    renderAt("/builder?name=Ada&race=zz_skyfolk&subrace=none");
    await screen.findByRole("button", { name: /^Skyfolk.*\(change race\)/ });
    cleanup();
    renderAt("/builder?name=Ada&race=zz_rockfolk");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Just Rockfolk" }));
    await waitFor(() => expect(draftUrl()).toContain("subrace=none"));
    await openPick("Race");
    fireEvent.click(await screen.findByRole("button", { name: "Clear race" }));
    await waitFor(() => expect(draftUrl()).not.toContain("subrace"));
  });
});

describe("main nav", () => {
  it("has the Character builder link in the Characters group", () => {
    const { hook } = memoryLocation({ path: "/" });
    render(
      <Router hook={hook}>
        <MainNav isAdmin={false} />
      </Router>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Characters" }));
    expect(screen.getByRole("link", { name: "Character builder" }).getAttribute("href")).toBe("/builder");
  });

  describe("taglines", () => {
    it("shows them on class, subclass, race and subrace cards, and nothing when absent", async () => {
      renderAt("/builder?name=Ada&class=zz_zealot&race=zz_rockfolk");
      await openPick("Class");
      await screen.findByRole("radio", { name: "Flameheart" });
      expect(screen.getByText("A zz skin of embers.")).toBeTruthy();
      await change("class");
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Brawler"))).toContain("A zz bruiser who hits first.");
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Mystic"))).not.toContain("zz");
      expect(document.querySelectorAll(".b-card-item .b-tagline").length).toBeGreaterThan(0);
    });
    it("shows race and subrace taglines", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&race=zz_rockfolk");
      await openPick("Race");
      await screen.findByRole("radio", { name: "Hillfolk" });
      await change("race");
      expect(cards("Subrace: recommended").concat(cards("Subrace: other options")).find((t) => t.includes("Hillfolk"))).toContain("A zz hill dweller.");
      expect(cards("Subrace: recommended").concat(cards("Subrace: other options")).find((t) => t.includes("Just Rockfolk"))).toContain("A zz hardy mountain people.");
      await screen.findByRole("radio", { name: "Skyfolk" });
      expect(cards("Race: recommended").concat(cards("Race: other options")).find((t) => t.includes("Rockfolk"))).toContain("A zz hardy mountain people.");
      expect(cards("Race: recommended").concat(cards("Race: other options")).find((t) => t.includes("Skyfolk"))).not.toContain("zz");
    });
    it("never lists a tagline as a rules fact on the sheet", async () => {
      renderAt("/builder?name=Ada&class=zz_zealot&subclass=zz_flameheart");
      await waitFor(() => expect(sheet().getByText("A zz skin of embers.")).toBeTruthy());
      openDetail("calling");
      expect(screen.getAllByRole("listitem").length).toBeGreaterThan(0);
      expect(screen.getAllByRole("listitem").some((li) => li.textContent?.includes("A zz skin of stone"))).toBe(false);
    });
  });

  describe("Start again", () => {
    it("is not shown when nothing is picked", async () => {
      renderAt("/builder");
      await screen.findByLabelText("Character name");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
    it("asks first, Cancel keeps everything", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&race=zz_skyfolk");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      expect(screen.getByText("Clear all choices?")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("Clear all choices?")).toBeNull();
      expect(draftUrl()).toContain("class=zz_brawler");
      expect((screen.getByLabelText("Character name") as HTMLInputElement).value).toBe("Ada");
      expect(screen.getByRole("button", { name: "Start again" })).toBeTruthy();
    });
    it("does not write the name back after the debounce", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      vi.useFakeTimers();
      try {
        fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
        await vi.advanceTimersByTimeAsync(1000);
      } finally {
        vi.useRealTimers();
      }
      expect(draftUrl()).toBe("/builder");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
    it("shows the most specific tagline on the sheet", async () => {
      renderAt("/builder?name=Ada&class=zz_zealot&subclass=zz_flameheart&race=zz_rockfolk&subrace=zz_hillfolk");
      await screen.findByText("A zz skin of embers.");
      expect(sheet().getByText("A zz hill dweller.")).toBeTruthy();
      expect(sheet().queryByText("A zz hardy mountain people.")).toBeNull();
      expect(sheet().queryByText("A zz fervent priest.")).toBeNull();
    });
    it("reads name, badge, then tagline on a card", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler");
      await openPick("Race");
      await screen.findByRole("radio", { name: "Rockfolk" });
      const read = radio("Rockfolk").getAttribute("aria-describedby")!.split(" ").map((id) => document.getElementById(id)?.textContent);
      expect(read).toEqual(["\u2605 Great match", "A zz hardy mountain people."]);
    });
    it("Yes clears the draft and the sheet", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&race=zz_rockfolk&subrace=none");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      const input = (await screen.findByLabelText("Character name")) as HTMLInputElement;
      expect(input.value).toBe("");
      await waitFor(() => expect(draftUrl()).toBe("/builder"));
      expect(pickBtn("Class").textContent).toContain("Not chosen");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
  });
});

describe("builder draft storage", () => {
  const stored = () => JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");

  it("keeps the character across a refresh at a clean address", async () => {
    const loc = renderRaw("/builder");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    fireEvent.change(await screen.findByLabelText("Character name"), { target: { value: "Bob" } });
    await waitFor(() => expect(stored()?.values).toEqual({ class: "zz_mystic", name: "Bob" }));
    expect(loc.history?.at(-1) ?? "/builder").toBe("/builder");
    cleanup();
    renderRaw("/builder");
    await screen.findByRole("button", { name: /^Mystic.*\(change class\)/ });
    expect((screen.getByLabelText("Character name") as HTMLInputElement).value).toBe("Bob");
  });

  it("imports an old link into an empty draft and cleans the address", async () => {
    const loc = renderRaw("/builder?class=zz_mystic&name=Bob&other=1");
    await screen.findByRole("button", { name: /^Mystic.*\(change class\)/ });
    await waitFor(() => expect(stored().values).toEqual({ class: "zz_mystic", name: "Bob" }));
    await waitFor(() => expect(loc.history?.at(-1)).toBe("/builder?other=1"));
  });

  it("never overwrites an existing draft with an old link, but still cleans the address", async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, values: { race: "zz_skyfolk" } }));
    const loc = renderRaw("/builder?class=zz_mystic&name=Bob");
    await screen.findByRole("button", { name: /^Skyfolk.*\(change race\)/ });
    expect(pickBtn("Class").textContent).toContain("Not chosen");
    expect(stored().values).toEqual({ race: "zz_skyfolk" });
    await waitFor(() => expect(loc.history?.at(-1)).toBe("/builder"));
  });

  it("imports nothing from an empty-valued key", async () => {
    const loc = renderRaw("/builder?name=");
    await screen.findByLabelText("Character name");
    expect(localStorage.getItem(DRAFT_KEY)).toBeNull();
    await waitFor(() => expect(loc.history?.at(-1)).toBe("/builder"));
  });

  it("tells the player when the browser will not keep the draft", async () => {
    const mem = localStorage;
    vi.stubGlobal("localStorage", { ...mem, getItem: (k: string) => mem.getItem(k), setItem: () => { throw new Error("full"); } });
    renderRaw("/builder");
    await openPick("Class");
    expect(screen.queryByText(/isn't letting this page keep your character/)).toBeNull();
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    expect(await screen.findByText(/isn't letting this page keep your character/)).toBeTruthy();
    expect(pickBtn("Class").textContent).toContain("Mystic");
  });

  it("Start again removes the stored draft, also after a refresh", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    await waitFor(() => expect(localStorage.getItem(DRAFT_KEY)).toBeNull());
    cleanup();
    renderRaw("/builder");
    await screen.findByLabelText("Character name");
    expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
  });

  it("copes with a corrupt draft", async () => {
    localStorage.setItem(DRAFT_KEY, "{not json");
    renderRaw("/builder");
    expect(await screen.findByLabelText("Character name")).toBeTruthy();
  });

  it("only stores the builder's keys", async () => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ v: 1, values: { class: "zz_mystic", evil: "x" } }));
    renderRaw("/builder");
    await screen.findByRole("button", { name: /^Mystic.*\(change class\)/ });
    fireEvent.change(screen.getByLabelText("Character name"), { target: { value: "Cy" } });
    await waitFor(() => expect(stored().values).toEqual({ class: "zz_mystic", name: "Cy" }));
  });
});

describe("ability score methods", () => {
  const ABS = ["STR", "DEX", "CON", "INT", "WIS", "CHA"];
  const scores = () => ABS.map(score);
  const method = (name: string) => fireEvent.click(sheet().getByRole("button", { name }));
  const select = (name: string) => sheet().getByRole("combobox", { name: `${name} base score` }) as HTMLSelectElement;
  /** Makes the random source return these faces (1-6) in order, then 1s. */
  const mockDice = (faces: number[]) => {
    let i = 0;
    return vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(((arr: Uint32Array) => {
      arr[0] = (faces[i++] ?? 1) - 1;
      return arr;
    }) as never);
  };
  const lastUrl = () => draftUrl();

  afterEach(() => vi.restoreAllMocks());

  it("defaults to point buy: all 8s and 27 points", async () => {
    renderAt("/builder");
    await openAbilities();
    expect(scores()).toEqual(["8", "8", "8", "8", "8", "8"]);
    expect(sheet().getByText("Points left:").textContent).toContain("27");
    expect(sheet().getByRole("button", { name: "Point buy" }).getAttribute("aria-pressed")).toBe("true");
    expect((sheet().getByRole("button", { name: "Decrease Strength" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("point buy steps change score and points, and respect the limits", async () => {
    renderAt("/builder");
    await openAbilities();
    const up = (n: string) => fireEvent.click(sheet().getByRole("button", { name: `Increase ${n}` }));
    for (let i = 0; i < 7; i++) up("Strength"); // 8 -> 15 costs 9
    expect(score("STR")).toBe("15");
    expect(mod("STR")).toBe("+2");
    expect((sheet().getByRole("button", { name: "Increase Strength" }) as HTMLButtonElement).disabled).toBe(true);
    expect(sheet().getByText("Points left:").textContent).toContain("18");
    for (let i = 0; i < 7; i++) up("Dexterity");
    for (let i = 0; i < 7; i++) up("Constitution");
    expect(sheet().getByText("Points left:").textContent).toContain("0");
    expect(scores()).toEqual(["15", "15", "15", "8", "8", "8"]);
    expect((sheet().getByRole("button", { name: "Increase Intelligence" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(sheet().getByRole("button", { name: "Decrease Constitution" }));
    expect(score("CON")).toBe("14");
    expect(sheet().getByText("Points left:").textContent).toContain("2");
    await waitFor(() => expect(lastUrl()).toContain("abp=15%2C15%2C14%2C8%2C8%2C8"));
  });

  it("puts one control in each column on the sheet, under the score and above the save, for every method, with the coach hidden", async () => {
    mockDice([6, 5, 4, 3]);
    renderAt("/builder");
    await openAbilities();
    fireEvent.click(screen.getByRole("button", { name: "Hide coach" }));
    for (const m of ["Point buy", "Standard array", "Roll", "Manual"]) {
      method(m);
      if (m === "Roll") fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
      if (m === "Roll") expect(document.querySelectorAll(".ab-rolls .ab-roll")).toHaveLength(6);
      const columns = [...document.querySelectorAll(".abs > .ab")];
      expect(columns).toHaveLength(6);
      for (const column of columns) {
        const row = column.querySelectorAll(".ab-set");
        expect(row).toHaveLength(1);
        const ctl = row[0]!.querySelector(".ab-ctl")!;
        expect(column.querySelector(".ab-head-btn")!.compareDocumentPosition(ctl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(ctl.compareDocumentPosition(column.querySelector(".prof-list")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
      // Nothing is left in the coach, and nothing is there twice.
      expect(document.querySelector(".coach .ab-ctl")).toBeNull();
    }
  });

  it("refuses a step that costs more than what is left", async () => {
    renderAt("/builder?abp=15,15,14,9,8,8");
    await openAbilities();
    // 1 point left: 14 -> 15 costs 2, but 9 -> 10 costs 1.
    expect((sheet().getByRole("button", { name: "Increase Constitution" }) as HTMLButtonElement).disabled).toBe(true);
    expect((sheet().getByRole("button", { name: "Increase Intelligence" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("standard array: starts unassigned, assigns, and swaps a value already used", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Standard array");
    expect(scores()).toEqual(["—", "—", "—", "—", "—", "—"]);
    expect(mod("STR")).toBe("—");
    expect(sheet().getByText("Not assigned yet: 15, 14, 13, 12, 10, 8")).toBeTruthy();
    fireEvent.change(select("Strength"), { target: { value: "15" } });
    fireEvent.change(select("Dexterity"), { target: { value: "14" } });
    expect(score("STR")).toBe("15");
    expect(score("DEX")).toBe("14");
    expect(sheet().getByText("Not assigned yet: 13, 12, 10, 8")).toBeTruthy();
    // 15 is Strength's, so Dexterity no longer offers it; free it first.
    fireEvent.change(select("Strength"), { target: { value: "" } });
    fireEvent.change(select("Dexterity"), { target: { value: "15" } });
    expect(score("DEX")).toBe("15");
    expect(score("STR")).toBe("—");
  });

  it("standard array: hides values taken by another ability and offers them again when freed", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Standard array");
    const values = (label: string) =>
      Array.from((select(label) as HTMLSelectElement).options).map((o) => o.value);
    fireEvent.change(select("Strength"), { target: { value: "15" } });
    expect(values("Strength")).toContain("15");
    expect((select("Strength") as HTMLSelectElement).value).toBe("15");
    for (const n of ["Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]) {
      expect(values(n)).not.toContain("15");
      expect(values(n)).toContain("14");
    }
    fireEvent.change(select("Strength"), { target: { value: "" } });
    expect(values("Dexterity")).toContain("15");
  });

  it("each method keeps its own values when switching back and forth", async () => {
    renderAt("/builder");
    await openAbilities();
    fireEvent.click(sheet().getByRole("button", { name: "Increase Strength" }));
    method("Standard array");
    fireEvent.change(select("Strength"), { target: { value: "12" } });
    method("Point buy");
    expect(score("STR")).toBe("9");
    method("Standard array");
    expect(score("STR")).toBe("12");
  });

  it("rolls 4d6 drop lowest with the dice shown, then assigns the totals", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Roll");
    expect(scores().every((s) => s === "—")).toBe(true);
    // Set 1: 3,6,2,5 (drops the 2, total 14). Sets 2-6: 1,1,1,1 (total 3).
    mockDice([3, 6, 2, 5]);
    fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
    const items = within(sheet().getByRole("list", { name: "Your rolls" })).getAllByRole("listitem");
    expect(items).toHaveLength(6);
    expect(items[0]!.textContent).toContain("Roll 1");
    expect(items[0]!.textContent).toContain("= 14");
    expect(items[0]!.querySelectorAll(".ab-dropped")).toHaveLength(1);
    expect(items[0]!.querySelector(".ab-dropped")!.textContent).toBe("2 (dropped)");
    expect(items[1]!.textContent).toContain("= 3");
    expect(lastUrl()).toContain("abr=3625.1111");
    fireEvent.change(select("Strength"), { target: { value: "0" } });
    expect(score("STR")).toBe("14");
    expect(mod("STR")).toBe("+2");
    // Roll 1 is taken by Strength, so Dexterity can no longer pick it until Strength lets go.
    fireEvent.change(select("Strength"), { target: { value: "" } });
    expect(score("STR")).toBe("—");
    fireEvent.change(select("Dexterity"), { target: { value: "0" } });
    expect(score("DEX")).toBe("14");
  });

  it("asks before rolling again, and rerolling clears the assignment", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Roll");
    mockDice(Array(24).fill(6));
    fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
    fireEvent.change(select("Strength"), { target: { value: "2" } });
    expect(score("STR")).toBe("18");
    fireEvent.click(sheet().getByRole("button", { name: "Roll again" }));
    expect(score("STR")).toBe("18");
    fireEvent.click(sheet().getByRole("button", { name: "Cancel" }));
    expect(score("STR")).toBe("18");
    fireEvent.click(sheet().getByRole("button", { name: "Roll again" }));
    fireEvent.click(sheet().getByRole("button", { name: "Yes, roll again" }));
    expect(score("STR")).toBe("—");
  });

  it("drops an open roll-again confirm when the method is switched away and back", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Roll");
    mockDice(Array(24).fill(6));
    fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
    fireEvent.click(sheet().getByRole("button", { name: "Roll again" }));
    expect(sheet().getByText("Clear rolls?")).toBeTruthy();
    method("Point buy");
    method("Roll");
    expect(sheet().queryByText("Clear rolls?")).toBeNull();
    expect(sheet().getByRole("button", { name: "Roll again" })).toBeTruthy();
  });

  it("Escape in the roll-again confirm cancels and returns focus to Roll again", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Roll");
    mockDice(Array(24).fill(6));
    fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
    fireEvent.change(select("Strength"), { target: { value: "2" } });
    fireEvent.click(sheet().getByRole("button", { name: "Roll again" }));
    fireEvent.keyDown(sheet().getByRole("button", { name: "Yes, roll again" }), { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(sheet().getByRole("button", { name: "Roll again" })));
    expect(score("STR")).toBe("18");
  });

  it("asks about rolling again over its button, leaving what is underneath", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Roll");
    mockDice(Array(24).fill(6));
    fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
    const before = document.querySelector(".ab-text")!.textContent;
    fireEvent.click(sheet().getByRole("button", { name: "Roll again" }));
    const asked = within(sheet().getByRole("group", { name: "Confirm roll again" }));
    expect(document.activeElement).toBe(asked.getByRole("button", { name: "Yes, roll again" }));
    // The button keeps its room, hidden; the words, the dice and what is left to give out stay.
    expect(sheet().queryByRole("button", { name: "Roll again" })).toBeNull();
    expect(document.querySelector<HTMLElement>(".b-again > button")!.style.visibility).toBe("hidden");
    expect(document.querySelector(".ab-text")!.textContent).toBe(before);
    expect(sheet().getByText(/^Not assigned yet/)).toBeTruthy();
    fireEvent.click(asked.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.activeElement).toBe(sheet().getByRole("button", { name: "Roll again" })));
  });

  it("gives every ability control an accessible name with the full ability name, for every method", async () => {
    mockDice([6, 5, 4, 3]);
    renderAt("/builder");
    await openAbilities();
    const names = ["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"];
    for (const m of ["Point buy", "Standard array", "Roll", "Manual"]) {
      method(m);
      if (m === "Roll") fireEvent.click(sheet().getByRole("button", { name: "Roll dice" }));
      const rows = Array.from(document.querySelectorAll(".ab-set"));
      expect(rows).toHaveLength(6);
      rows.forEach((row, i) => {
        const ctls = Array.from(row.querySelectorAll("button, select, input, [role=group]"));
        expect(ctls.length).toBeGreaterThan(0);
        for (const c of ctls) expect(c.getAttribute("aria-label") ?? "").toContain(names[i]!);
      });
    }
  });

  it("manual entry takes whole numbers 1 to 20 and shows a dash for anything else", async () => {
    renderAt("/builder");
    await openAbilities();
    method("Manual");
    const input = (n: string) => sheet().getByRole("spinbutton", { name: `${n} base score, 1 to 20` }) as HTMLInputElement;
    fireEvent.change(input("Strength"), { target: { value: "17" } });
    expect(score("STR")).toBe("17");
    expect(mod("STR")).toBe("+3");
    fireEvent.change(input("Strength"), { target: { value: "25" } });
    expect(score("STR")).toBe("—");
    expect(input("Strength").value).toBe("25");
    fireEvent.change(input("Dexterity"), { target: { value: "1.5" } });
    expect(score("DEX")).toBe("—");
    fireEvent.change(input("Wisdom"), { target: { value: "0" } });
    expect(score("WIS")).toBe("—");
    fireEvent.change(input("Wisdom"), { target: { value: "20" } });
    expect(score("WIS")).toBe("20");
    fireEvent.change(input("Wisdom"), { target: { value: "" } });
    expect(score("WIS")).toBe("—");
    fireEvent.change(input("Charisma"), { target: { value: "10" } });
    expect(lastUrl()).toContain("abn=_%2C_%2C_%2C_%2C_%2C10");
  });

  it("adds the race's fixed bonus on top of the chosen base", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk&abm=manual&abn=14,_,12,_,_,_");
    await openAbilities();
    expect(score("STR")).toBe("15");
    expect(tagsOf("STR")).toEqual(["Base 14", "+1 Hillfolk"]);
    expect(score("DEX")).toBe("—");
    expect(score("CON")).toBe("14");
    expect(mod("CON")).toBe("+2");
    expect(tagsOf("CON")).toEqual(["Base 12", "+2 Rockfolk"]);
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText(/Each score starts from the method you chose/)).toBeTruthy();
  });

  it("Start again clears every ability parameter", async () => {
    renderAt("/builder?abm=array&abs=15,_,_,_,_,_&abp=9,8,8,8,8,8&abn=10,_,_,_,_,_&abr=1111.2222.3333.4444.5555.6666&abra=0,_,_,_,_,_");
    await openAbilities();
    expect(score("STR")).toBe("15");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    await waitFor(() => expect(draftUrl()).toBe("/builder"));
    expect(scores()).toEqual(["8", "8", "8", "8", "8", "8"]);
    fireEvent.click(stepBtn("Ability scores"));
    expect(sheet().getByText("Points left:").textContent).toContain("27");
  });

  it.each([
    ["point buy over budget", "abp=15,15,15,15,15,15"],
    ["point buy out of range", "abp=16,8,8,8,8,8"],
    ["point buy wrong length", "abp=8,8,8"],
    ["point buy not numbers", "abp=a,b,c,d,e,f"],
    ["unknown method", "abm=nonsense"],
  ])("falls back to the point-buy default for %s", async (_n, qs) => {
    renderAt(`/builder?${qs}`);
    await openAbilities();
    expect(scores()).toEqual(["8", "8", "8", "8", "8", "8"]);
    expect(sheet().getByText("Points left:").textContent).toContain("27");
  });

  it.each([
    ["array value used twice", "abm=array&abs=15,15,_,_,_,_"],
    ["array value not in the array", "abm=array&abs=11,_,_,_,_,_"],
    ["manual out of range", "abm=manual&abn=21,_,_,_,_,_"],
    ["manual garbage", "abm=manual&abn=x,_,_,_,_,_"],
    ["roll assignment uses a roll twice", "abm=roll&abr=1111.2222.3333.4444.5555.6666&abra=0,0,_,_,_,_"],
    ["roll assignment without rolls", "abm=roll&abra=0,_,_,_,_,_"],
    ["roll dice out of range", "abm=roll&abr=1117.2222.3333.4444.5555.6666&abra=0,_,_,_,_,_"],
    ["roll assignment index too big", "abm=roll&abr=1111.2222.3333.4444.5555.6666&abra=6,_,_,_,_,_"],
  ])("ignores a malformed %s", async (_n, qs) => {
    renderAt(`/builder?${qs}`);
    await openAbilities();
    expect(scores().every((s) => s === "—")).toBe(true);
  });

  it("offers each roll only to one ability, by roll index", async () => {
    renderAt("/builder?abm=roll&abr=1111.1111.2222.3333.4444.5555");
    await openAbilities();
    const opts = (n: string) => Array.from((select(n) as HTMLSelectElement).options).map((o) => o.textContent);
    // Rolls 1 and 2 share a total, and both are offered to everyone at first.
    expect(opts("Dexterity")).toContain("3 (roll 1)");
    expect(opts("Dexterity")).toContain("3 (roll 2)");
    fireEvent.change(select("Strength"), { target: { value: "0" } });
    for (const n of ["Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]) {
      expect(opts(n)).not.toContain("3 (roll 1)");
      expect(opts(n)).toContain("3 (roll 2)");
    }
    expect(opts("Strength")).toContain("3 (roll 1)");
    expect((select("Strength") as HTMLSelectElement).value).toBe("0");
    fireEvent.change(select("Strength"), { target: { value: "" } });
    expect(opts("Dexterity")).toContain("3 (roll 1)");
  });

  it("restores valid rolls and assignment from the draft", async () => {
    renderAt("/builder?abm=roll&abr=3625.1111.2222.3333.4444.5555&abra=_,0,_,_,_,5");
    await openAbilities();
    expect(score("STR")).toBe("—");
    expect(score("DEX")).toBe("14");
    expect(score("CHA")).toBe("15");
  });
});

describe("background", () => {
  const bgBox = () => within(sheet().getByRole("region", { name: "Background" }));
  const stored = () => JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null");

  it("opens from the Background box, one picker at a time, with cards showing the tagline and skill chips", async () => {
    renderAt("/builder");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Brawler" });
    const btn = await openPick("Background");
    await screen.findByRole("radio", { name: "Wayfarer" });
    expect(screen.queryByRole("radio", { name: "Brawler" })).toBeNull();
    expect(pickBtn("Class").getAttribute("aria-expanded")).toBe("false");
    expect(btn.getAttribute("aria-expanded")).toBe("true");
    const all = cards("Background");
    expect(all.map((c) => c.replace(/Details.*|A zz.*/, ""))).toHaveLength(4);
    expect(all[0]).toContain("Hermit");
    expect(all[1]).toContain("Tagonly");
    expect(all[2]).toContain("Wayfarer");
    expect(all[2]).toContain("A zz road wanderer.");
    expect(all[2]).toContain("Sleight of Hand");
    expect(all[2]).toContain("Insight");
    expect(all[2]).toContain("Good for: Zz sneaking and Zz finding shelter");
    expect(all[1]).not.toContain("Good for");
    expect(all[3]).toContain("Plainfolk");
    expect(all[3]).toContain("Details not recorded yet");
    expect(screen.queryByRole("radio", { name: "Outsider Background" })).toBeNull();
  });

  it("Escape closes it and returns focus to the button", async () => {
    renderAt("/builder");
    const btn = await openPick("Background");
    fireEvent.keyDown(await screen.findByRole("radio", { name: "Wayfarer" }), { key: "Escape" });
    expect(screen.queryByRole("radio")).toBeNull();
    expect(document.activeElement).toBe(btn);
  });

  it("picking one fills the box and the sheet from facts only, with sources, and links to the rules", async () => {
    renderAt("/builder");
    await openPick("Background");
    fireEvent.click(await screen.findByRole("radio", { name: "Wayfarer" }));
    // The background has a gaming set to pick, so its panel stays open until that is done.
    expect(await screen.findByRole("group", { name: "Wayfarer: choose 1 gaming set" })).toBeTruthy();
    expect(bgBox().getByText("1 gaming set of your choice \u2014 picked later")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dice set" }));
    await waitFor(() => expect(pickBtn("Background").textContent).toContain("(done)"));
    expect(pickBtn("Background").textContent).toContain("Wayfarer");
    expect(sheet().getByRole("link", { name: "Wayfarer" }).getAttribute("href")).toBe("/backgrounds/zz_wayfarer");
    expect(bgBox().getByText("Sleight of Hand")).toBeTruthy();
    expect(bgBox().getByText("Insight")).toBeTruthy();
    expect(bgBox().getByText("Glowsmith's tools")).toBeTruthy();
    expect(bgBox().getByText("Dice set")).toBeTruthy();
    expect(bgBox().getByText("2 of your choice \u2014 picked later")).toBeTruthy();
    // One tag per group (skills, tools, languages), in the background colour.
    expect(bgBox().getAllByText("Wayfarer")).toHaveLength(3);
    expect(bgBox().getAllByText("Wayfarer").every((t) => t.classList.contains("st-bg"))).toBe(true);
    // The card in the open step says it too; this is the one on the sheet itself.
    expect(within(document.querySelector(".cb-sheet") as HTMLElement).getByText("A zz road wanderer.")).toBeTruthy();
    await waitFor(() => expect(stored().values).toEqual({ background: "zz_wayfarer", pk: "zz_wayfarer%233=Dice%20set" }));
  });

  it("says so when the background has no recorded facts", async () => {
    renderAt("/builder?background=zz_plain");
    await screen.findByRole("button", { name: /^Plainfolk.*\(change background\)/ });
    expect(bgBox().getByText("No facts recorded yet.")).toBeTruthy();
  });

  it("shows the Good for tips on the sheet, and nothing when absent", async () => {
    renderAt("/builder?background=zz_wayfarer");
    await screen.findByRole("button", { name: /^Wayfarer.*\(change background\)/ });
    const g = document.querySelector(".sheet-goodfor")!;
    expect(g.textContent).toBe("Good for: Zz sneaking and Zz finding shelter");
    expect(g.tagName).toBe("P");
    const tag = screen.getAllByText("A zz road wanderer.").find((e) => e.classList.contains("sheet-tagline"))!;
    expect(tag.tagName).toBe("P");
    expect(tag.textContent).toBe("A zz road wanderer.");
    expect(tag).not.toBe(g);
    expect(tag.contains(g)).toBe(false);
    expect(bgBox().queryByText(/Good for/)).toBeNull();
  });

  it("shows no Good for line on the sheet when the fact is absent", async () => {
    renderAt("/builder?background=zz_tagonly");
    await screen.findByRole("button", { name: /^Tagonly.*\(change background\)/ });
    expect(document.querySelector(".sheet-goodfor")).toBeNull();
  });

  it("says nothing is recorded, not that facts are missing, when facts hold only a tagline", async () => {
    renderAt("/builder?background=zz_tagonly");
    await screen.findByRole("button", { name: /^Tagonly.*\(change background\)/ });
    expect(bgBox().getByText("No skills, tools or languages recorded.")).toBeTruthy();
    expect(bgBox().queryByText("No facts recorded yet.")).toBeNull();
  });

  describe("matching", () => {
    it("shows a plain list and asks for a class when none is picked", async () => {
      renderAt("/builder?abp=8,15,8,8,14,8");
      await openPick("Background");
      await screen.findByRole("radio", { name: "Wayfarer" });
      expect(screen.getByText("Pick a class to see which backgrounds suit it.")).toBeTruthy();
      expect(screen.queryByText("\u2605 Great match")).toBeNull();
      expect(cards("Background")[0]).toContain("Hermit");
    });

    it("asks for ability scores when a class is picked but every modifier is the same", async () => {
      renderAt("/builder?class=zz_mystic");
      await openPick("Background");
      await screen.findByRole("radio", { name: "Wayfarer" });
      expect(screen.getByText("Set your ability scores to see which backgrounds suit them.")).toBeTruthy();
      expect(screen.queryByText("\u2605 Great match")).toBeNull();
      expect(cards("Background")[0]).toContain("Hermit");
    });

    it("says the scores are level when they were set that way on purpose", async () => {
      renderAt("/builder?class=zz_mystic&abp=10,10,10,10,10,10");
      await openPick("Background");
      await screen.findByRole("radio", { name: "Wayfarer" });
      expect(screen.getByText("Your ability scores are all level, so every background suits them equally.")).toBeTruthy();
      expect(screen.queryByText("Set your ability scores to see which backgrounds suit them.")).toBeNull();
      expect(cards("Background")[0]).toContain("Hermit");
    });

    it("ranks by the final modifiers, with a badge and the reasons under More", async () => {
      renderAt("/builder?class=zz_mystic&abp=8,15,8,8,14,8");
      await openPick("Background");
      await screen.findByRole("radio", { name: "Wayfarer" });
      expect(screen.queryByText(/to see which backgrounds suit/)).toBeNull();
      const rec = cards("Background: recommended");
      expect(rec).toHaveLength(1);
      expect(rec[0]).toContain("Wayfarer");
      expect(rec[0]).toContain("\u2605 Great match");
      const others = cards("Background: other options");
      expect(others[others.length - 1]).toContain("Plainfolk");
      expect(foldOf("Wayfarer").hasAttribute("inert")).toBe(true);
      fireEvent.click(screen.getByRole("button", { name: "More about Wayfarer" }));
      expect(foldOf("Wayfarer").hasAttribute("inert")).toBe(false);
      expect(screen.getByText("Sleight of Hand uses Dexterity, where you have +2.")).toBeTruthy();
      expect(screen.getByText("Insight uses Wisdom, where you have +2.")).toBeTruthy();
      expect(screen.queryByText(/score \d/)).toBeNull();
    });
  });

  it("shows a prompt before one is picked", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(bgBox().getByText("Pick a background to see this.")).toBeTruthy();
  });

  it("keeps the pick across a remount and lets it be cleared", async () => {
    renderAt("/builder?background=zz_hermit");
    await screen.findByRole("button", { name: /^Hermit.*\(change background\)/ });
    cleanup();
    renderRaw("/builder");
    await screen.findByRole("button", { name: /^Hermit.*\(change background\)/ });
    await openPick("Background");
    fireEvent.click(await screen.findByRole("button", { name: "Clear background" }));
    await waitFor(() => expect(pickBtn("Background").textContent).toContain("Not chosen"));
  });

  it("ignores an unknown or out-of-book stored background id", async () => {
    renderAt("/builder?background=zz_nothing");
    await screen.findByLabelText("Character name");
    expect(pickBtn("Background").textContent).toContain("Not chosen");
    cleanup();
    localStorage.clear();
    renderAt("/builder?background=zz_outsider-bg");
    await screen.findByLabelText("Character name");
    expect(pickBtn("Background").textContent).toContain("Not chosen");
  });

  it("is cleared by Start again", async () => {
    renderAt("/builder?background=zz_wayfarer");
    fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    await waitFor(() => expect(pickBtn("Background").textContent).toContain("Not chosen"));
    await waitFor(() => expect(draftUrl()).toBe("/builder"));
  });
});

describe("the foot of each step on a phone", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
  });

  it("offers a way on from each unfinished step, and back to the sheet from the last", async () => {
    renderAt("/builder");
    await screen.findByText(/Step \d of 6/);
    for (const [from, to] of [[1, "Race"], [2, "Ability scores"], [3, "Background"], [4, "Skills and languages"], [5, "Equipment"]] as const) {
      expect(screen.getByText(new RegExp(`^Step ${from} of 6`))).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: `Skip to ${to} \u2192` }));
    }
    expect(screen.getByText("Step 6 of 6: Equipment")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Next:|Skip to) / })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to the sheet" }));
    expect(screen.queryByRole("region", { name: "Choose equipment" })).toBeNull();
  });
});

describe("the coach's step row on a wide screen", () => {
  const wrap = (label: string) => stepBtn(label).parentElement!;
  const summary = (label: string) => stepBtn(label).querySelector(".step-sum")!.textContent!;
  const num = (label: string) => stepBtn(label).querySelector(".step-num")!.textContent;
  const hasNext = (label: string) => wrap(label).querySelector(".step-next") !== null;
  const isOpen = (label: string) => stepBtn(label).getAttribute("aria-expanded") === "true";

  it("lists six numbered steps in order in the coach, each saying what is picked", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(screen.queryByRole("group", { name: "Show" })).toBeNull();
    expect(steps().getAllByRole("button")).toHaveLength(6);
    const labels = ["Class", "Race", "Ability scores", "Background", "Skills and languages", "Equipment"];
    expect(labels.map((l) => num(l))).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(steps().getAllByRole("button")).toEqual(labels.map((l) => stepBtn(l)));
    expect(summary("Class")).toBe("Not chosen");
    expect(summary("Ability scores")).toBe("27 points left");
    expect(summary("Skills and languages")).toBe("After class, race, background");
    expect(isOpen("Class")).toBe(true);
    expect(isOpen("Race")).toBe(false);
    // Class is next and already open, so no step is labelled.
    expect(steps().queryByText("Next")).toBeNull();
  });

  // The sentence's outline: `on` for the open step's slot, `next` when no step is on screen.
  const outlined = () => [...document.querySelectorAll(".sentence .slot.on, .sentence .slot.next")].map((s) => s.getAttribute("data-slot"));
  const sentenceSlot = (id: string) => document.querySelector(`[data-slot="${id}"]`)!;

  it("outlines the slot of the open step, and follows clicks in the sentence", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(outlined()).toEqual(["class"]);
    expect(sentenceSlot("class").textContent).not.toContain("next step");
    fireEvent.click(sentenceSlot("race"));
    expect(outlined()).toEqual(["race"]);
    expect(sentenceSlot("class").textContent).not.toContain("next step");
    expect(hasNext("Class")).toBe(true);
    fireEvent.click(sentenceSlot("background"));
    expect(outlined()).toEqual(["background"]);
    expect(sentenceSlot("background").getAttribute("aria-current")).toBe("step");
  });

  it("outlines a filled slot whose step is open", async () => {
    renderAt("/builder?class=zz_brawler");
    await openPick("Class");
    expect(outlined()).toEqual(["class"]);
    expect(sentenceSlot("class").classList.contains("empty")).toBe(false);
  });

  it("outlines no slot while a step without one is open", async () => {
    renderAt("/builder");
    await openAbilities();
    expect(outlined()).toEqual([]);
    expect(document.querySelector(".sentence")!.textContent).not.toContain("next step");
  });

  it("outlines the next empty slot when no step is on screen", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    fireEvent.click(sentenceSlot("background"));
    fireEvent.click(screen.getByRole("button", { name: "Hide coach" }));
    expect(outlined()).toEqual(["class"]);
    expect(sentenceSlot("class").classList.contains("next")).toBe(true);
    expect(sentenceSlot("class").textContent).toContain("next step");
    expect(sentenceSlot("background").textContent).not.toContain("next step");
  });

  it("ticks a step and moves the Next badge when a pick completes it", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(summary("Class")).toBe("Mystic"));
    expect(num("Class")).toBe("\u2713");
    // The step stays open, and Race is the first unfinished one.
    expect(hasNext("Race")).toBe(true);
    expect(isOpen("Class")).toBe(true);
  });

  it("does not tick a race that still needs a subrace, and shows class and subclass together", async () => {
    renderAt("/builder?class=zz_zealot&subclass=zz_flameheart&race=zz_rockfolk");
    await screen.findByLabelText("Character name");
    expect(summary("Class")).toBe("Zealot \u2014 Flameheart");
    expect(num("Class")).toBe("\u2713");
    expect(summary("Race")).toBe("Rockfolk");
    expect(num("Race")).toBe("2");
    expect(isOpen("Race")).toBe(true);
    fireEvent.click(radio("Just Rockfolk"));
    await waitFor(() => expect(num("Race")).toBe("\u2713"));
  });

  it("opens any step at any time, in the coach, one at a time; clicking it again closes it", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Background"));
    expect(isOpen("Background")).toBe(true);
    expect(isOpen("Class")).toBe(false);
    expect(sheet().getByRole("region", { name: "Choose a background" })).toBeTruthy();
    expect(sheet().queryByRole("region", { name: "Choose a class" })).toBeNull();
    fireEvent.click(stepBtn("Background"));
    expect(sheet().queryByRole("region", { name: "Choose a background" })).toBeNull();
    fireEvent.click(stepBtn("Race"));
    expect(sheet().getByRole("region", { name: "Choose a race" })).toBeTruthy();
  });

  it("opens nothing on load when every step is done", async () => {
    // Hermit's language is picked in the saved draft.
    renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_hermit&abp=15,14,13,12,10,8&pk=${encodeURIComponent("zz_hermit#0=Elvish")}&sp=${encodeURIComponent("zz_mystic%23cantrips=zz_one,zz_two,zz_three")}`);
    await screen.findByLabelText("Character name");
    for (const l of ["Class", "Race", "Ability scores", "Background", "Skills and languages", "Equipment"]) {
      expect(isOpen(l)).toBe(false);
      expect(hasNext(l)).toBe(false);
      expect(num(l)).toBe("\u2713");
    }
    expect(summary("Ability scores")).toBe("Scores set");
  });

  it("has no Next button on the last step once everything else is done", async () => {
    renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_hermit&abp=15,14,13,12,10,8&pk=${encodeURIComponent("zz_hermit#0=Elvish")}&sp=${encodeURIComponent("zz_mystic%23cantrips=zz_one,zz_two,zz_three")}`);
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Equipment"));
    expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Next: / })).toBeNull();
    expect(within(document.querySelector(".nextbar") as HTMLElement).getByRole("button", { name: "Finish" }).classList.contains("nextbar-main")).toBe(true);
  });

  it("opens the first unfinished step on load", async () => {
    renderAt("/builder?class=zz_mystic");
    await screen.findByLabelText("Character name");
    expect(isOpen("Race")).toBe(true);
  });

  it("the button at the foot of the coach opens the following step, and the last one leads back", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("button", { name: "Skip to Race \u2192" }));
    expect(isOpen("Race")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Skip to Ability scores \u2192" }));
    // The ability controls show only while the step is open, inside the step's panel.
    const area = within(sheet().getByRole("region", { name: "Ability scores" }));
    expect(area.getByRole("button", { name: "Point buy" })).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Scores" })).getByRole("button", { name: "Increase Strength" })).toBeTruthy();
    expect(stepBtn("Ability scores").getAttribute("aria-controls")).toBe(sheet().getByRole("region", { name: "Ability scores" }).id);
    fireEvent.click(screen.getByRole("button", { name: "Skip to Background \u2192" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip to Skills and languages \u2192" }));
    expect(isOpen("Skills and languages")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Skip to Equipment \u2192" }));
    expect(isOpen("Equipment")).toBe(true);
    // The last step leads back to the first thing still unfinished.
    fireEvent.click(screen.getByRole("button", { name: "Choose your class first \u2192" }));
    expect(isOpen("Class")).toBe(true);
    expect(sheet().queryByRole("button", { name: "Increase Strength" })).toBeNull();
    expect(sheet().queryByRole("button", { name: "Point buy" })).toBeNull();
  });

  it("Escape closes the Ability scores panel and returns focus to its box", async () => {
    renderAt("/builder");
    await openAbilities();
    fireEvent.keyDown(screen.getByRole("button", { name: "Point buy" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Point buy" })).toBeNull();
    expect(document.activeElement).toBe(stepBtn("Ability scores"));
  });

  it("an unfinished free-choice race bonus keeps Ability scores unticked until it is picked", async () => {
    renderAt("/builder?race=zz_drifter&abp=15,14,13,12,10,8");
    await screen.findByLabelText("Character name");
    expect(summary("Ability scores")).toBe("Race bonus to choose");
    fireEvent.click(stepBtn("Ability scores"));
    const panel = within(screen.getByRole("region", { name: "Ability scores" }));
    fireEvent.click(panel.getByRole("button", { name: /^Strength/ }));
    fireEvent.click(panel.getByRole("button", { name: /^Dexterity/ }));
    await waitFor(() => expect(summary("Ability scores")).toBe("Scores set"));
  });

  it("shows the ability controls only while the Ability scores step is open, and the scores stay on the sheet", async () => {
    renderAt("/builder?class=zz_mystic");
    await screen.findByLabelText("Character name");
    expect(score("STR")).toBe("8");
    expect(screen.queryByRole("button", { name: "Increase Strength" })).toBeNull();
    fireEvent.click(stepBtn("Ability scores"));
    expect(screen.getByRole("button", { name: "Increase Strength" })).toBeTruthy();
    fireEvent.click(stepBtn("Ability scores"));
    expect(screen.queryByRole("button", { name: "Increase Strength" })).toBeNull();
  });
});

describe("opening a value in place", () => {
  const head = (abbr: string) => box(abbr).querySelector<HTMLButtonElement>(".ab-head-btn")!;
  const opened = () => [...document.querySelectorAll(".explain-pop")];
  const glowing = () => [...document.querySelectorAll(".ab-head.glow-a, .ab-head.glow-b")].map((c) => c.querySelector(".ab-name")!.textContent);

  it("makes every ability a disclosure button, with aria-controls only while it is open", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByLabelText("Character name");
    const heads = Object.keys(FULL).map((a) => head(a));
    expect(heads.map((b) => b.getAttribute("aria-expanded"))).toEqual(Array(6).fill("false"));
    expect(heads.every((b) => !b.hasAttribute("aria-controls"))).toBe(true);
    fireEvent.click(head("STR"));
    expect(head("STR").getAttribute("aria-expanded")).toBe("true");
    expect(head("DEX").getAttribute("aria-expanded")).toBe("false");
    const detail = document.getElementById(head("STR").getAttribute("aria-controls")!)!;
    expect(screen.getByRole("region", { name: "Where strength comes from" })).toBe(detail);
    // In place: it is part of the column, not laid over the page.
    expect(box("STR").contains(detail)).toBe(true);
  });

  it("shows the sum, when to use it and what the two numbers are, and a second press closes it", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByLabelText("Character name");
    expect(partsOf("strength")).toEqual(["8 point buy", "+1 Hillfolk"]);
    expect(openDetail("strength").querySelector(".ab-pop-hint")!.textContent).toBeTruthy();
    expect(openDetail("strength").textContent).toContain("take 10 off it, halve it and round down");
    fireEvent.click(head("STR"));
    expect(opened()).toHaveLength(0);
    expect(head("STR").getAttribute("aria-expanded")).toBe("false");
  });

  it("opens one value at a time, across abilities, vital numbers, rows and headings", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_rockfolk");
    await screen.findByLabelText("Character name");
    for (const what of ["strength", "dexterity", "hit points", "athletics", "fights with"]) {
      openDetail(what);
      expect(opened()).toHaveLength(1);
      expect(document.querySelectorAll('[data-explain][aria-expanded="true"]')).toHaveLength(1);
    }
  });

  it("closes on Escape with focus back on its button", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByLabelText("Character name");
    head("STR").focus();
    fireEvent.click(head("STR"));
    fireEvent.keyDown(head("STR"), { key: "Escape" });
    expect(opened()).toHaveLength(0);
    expect(document.activeElement).toBe(head("STR"));
  });

  it("Escape on the sheet closes the value first and leaves the coach's step open", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    head("STR").focus();
    fireEvent.click(head("STR"));
    fireEvent.keyDown(head("STR"), { key: "Escape" });
    expect(opened()).toHaveLength(0);
    expect(pickBtn("Class").getAttribute("aria-expanded")).toBe("true");
  });

  describe("folding away", () => {
    // jsdom has nothing to animate with, so a fold shuts at once: this says otherwise.
    const root = document.documentElement as unknown as { animate?: unknown };
    beforeEach(() => void (root.animate = () => {}));
    afterEach(() => {
      delete root.animate;
    });

    const closing = () => [...document.querySelectorAll(".fold[data-closing]")];
    const open = async () => {
      renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
      await screen.findByLabelText("Character name");
      fireEvent.click(head("STR"));
    };

    it("keeps what it showed, out of reach, until it has shut", async () => {
      await open();
      const text = opened()[0]!.textContent;
      const id = head("STR").getAttribute("aria-controls")!;
      fireEvent.click(head("STR"));
      expect(head("STR").getAttribute("aria-expanded")).toBe("false");
      expect(closing()).toHaveLength(1);
      expect(closing()[0]!.hasAttribute("inert")).toBe(true);
      expect(opened()[0]!.textContent).toBe(text);
      expect(screen.queryByRole("region", { name: "Where strength comes from" })).toBeNull();
      expect(document.getElementById(id)).toBeNull();
      await waitFor(() => expect(opened()).toHaveLength(0));
      expect(closing()).toHaveLength(0);
    });

    it("stays when opened again part way", async () => {
      await open();
      const detail = opened()[0]!;
      fireEvent.click(head("STR"));
      fireEvent.click(head("STR"));
      expect(closing()).toHaveLength(0);
      expect(screen.getByRole("region", { name: "Where strength comes from" })).toBe(detail);
      await act(() => new Promise((done) => setTimeout(done, FOLD_MS + 50)));
      expect(opened()).toEqual([detail]);
    });

    it("shuts one as another opens", async () => {
      await open();
      fireEvent.click(head("DEX"));
      expect(opened()).toHaveLength(2);
      expect(closing()).toHaveLength(1);
      expect(screen.getByRole("region", { name: "Where dexterity comes from" })).toBeTruthy();
      expect(screen.queryByRole("region", { name: "Where strength comes from" })).toBeNull();
      await waitFor(() => expect(opened()).toHaveLength(1));
      expect(head("DEX").getAttribute("aria-expanded")).toBe("true");
    });

    describe("what is below, on a swap", () => {
      // Which elements are slid, to see that it is the one holding both boxes, and only on a swap.
      let slid: { el: Element; frames: unknown }[] = [];
      beforeEach(() => {
        slid = [];
        (Element.prototype as unknown as { animate: unknown }).animate = function (this: Element, frames: unknown) {
          slid.push({ el: this, frames });
          return { cancel: () => {} };
        };
      });
      afterEach(() => {
        delete (Element.prototype as unknown as { animate?: unknown }).animate;
      });

      it("slides what holds both, and leaves a lone open or close to the fold", async () => {
        await open();
        fireEvent.click(head("STR"));
        fireEvent.click(head("STR"));
        expect(slid).toHaveLength(0);
        fireEvent.click(head("DEX"));
        expect(slid).toHaveLength(1);
        expect(slid[0]!.el.contains(box("STR"))).toBe(true);
        expect(slid[0]!.el.contains(box("DEX"))).toBe(true);
        expect(slid[0]!.frames).toEqual([{ height: "0px" }, { height: "0px" }]);
        const shared = slid[0]!.el as HTMLElement;
        expect(shared.style.overflow).toBe("clip");
        await waitFor(() => expect(shared.style.overflow).toBe(""));
        // The copy it was measured from is gone.
        expect(document.querySelectorAll(".cb-sheet")).toHaveLength(1);
      });

      it("leaves no height held after presses in a row, and none with reduced motion", async () => {
        await open();
        for (const abbr of ["DEX", "CON", "STR"]) fireEvent.click(head(abbr));
        await waitFor(() => expect([...document.querySelectorAll<HTMLElement>(".cb-sheet, .cb-sheet *")].filter((x) => x.style.overflow || x.style.width)).toEqual([]));
        slid = [];
        vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("reduced-motion"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
        fireEvent.click(head("DEX"));
        expect(slid).toHaveLength(0);
      });
    });

    it("shuts at once with reduced motion", async () => {
      vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("reduced-motion"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
      await open();
      fireEvent.click(head("STR"));
      expect(opened()).toHaveLength(0);
      expect(closing()).toHaveLength(0);
    });
  });

  it("shows the previewed sum in an opened value", async () => {
    renderAt("/builder");
    await openAbilities();
    expect(partsOf("strength")).toEqual(["8 point buy"]);
    const plus = screen.getByRole("button", { name: "Increase Strength" });
    fireEvent.mouseEnter(plus);
    expect(partsOf("strength")).toEqual(["9 point buy"]);
    fireEvent.mouseLeave(plus);
    expect(partsOf("strength")).toEqual(["8 point buy"]);
  });

  it("is six columns of real buttons, each with the full ability name, showing modifier and score", async () => {
    renderAt("/builder?race=zz_skyfolk");
    await screen.findByLabelText("Character name");
    expect(Object.keys(FULL).map((a) => head(a).textContent)).toEqual(["Strength\u22121 modifier, score 8", "Dexterity\u22121 modifier, score 8", "Constitution\u22121 modifier, score 8", "Intelligence\u22121 modifier, score 8", "Wisdom+0 modifier, score 10", "Charisma\u22121 modifier, score 8"]);
    expect(score("WIS")).toBe("10");
    expect(mod("WIS")).toBe("+0");
  });

  it("marks and says 'was' on the scores a hovered point-buy '+' would change, and clears on leave", async () => {
    renderAt("/builder");
    await openAbilities();
    const plus = screen.getByRole("button", { name: "Increase Strength" });
    fireEvent.mouseEnter(plus);
    expect(box("STR").classList.contains("is-preview")).toBe(true);
    expect(score("STR")).toBe("9");
    expect(box("STR").textContent).toContain("was 8");
    expect(box("DEX").classList.contains("is-preview")).toBe(false);
    // Previewing commits nothing.
    expect(draftUrl()).toBe("/builder");
    fireEvent.mouseLeave(plus);
    expect(box("STR").classList.contains("is-preview")).toBe(false);
    expect(score("STR")).toBe("8");
  });

  it("marks the scores a hovered race card would change", async () => {
    renderAt("/builder?class=zz_mystic");
    await openPick("Race");
    fireEvent.mouseEnter((await screen.findByRole("radio", { name: "Skyfolk" })).closest(".b-card")!);
    expect(box("WIS").classList.contains("is-preview")).toBe(true);
    expect(box("WIS").textContent).toContain("was 8");
    expect(box("STR").classList.contains("is-preview")).toBe(false);
  });

  it("washes the scores a committed change touched, and only those", async () => {
    renderAt("/builder");
    await openAbilities();
    expect(glowing()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Increase Strength" }));
    expect(glowing()).toEqual(["Strength"]);
  });
});

describe("phone layout", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
  });

  it("keeps the phone layout: the step row and the Choose/Sheet switch, with one thing on screen at a time", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.getByRole("navigation", { name: "Character steps" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Show" })).toBeTruthy();
    expect(document.querySelector(".abs")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(document.querySelectorAll(".ab-head")).toHaveLength(6);
  });

  it("shows 'Step N of 5', and flips between the choices and the sheet", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.getByText("Step 1 of 6: Class")).toBeTruthy();
    // Choices showing: no name box.
    expect(screen.queryByLabelText("Character name")).toBeNull();
    expect(screen.getByRole("button", { name: "Choose" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(screen.getByLabelText("Character name")).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Brawler" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Choose" }));
    expect(screen.getByRole("radio", { name: "Brawler" })).toBeTruthy();
  });

  const pressed = (name: string) => screen.getByRole("button", { name }).getAttribute("aria-pressed") === "true";
  const onChoose = () => pressed("Choose") && screen.queryByLabelText("Character name") === null;
  const open = async (path = "/builder") => {
    renderAt(path);
    await screen.findByRole("navigation", { name: "Character steps" });
  };
  const rows = () => within(screen.getByRole("group", { name: "Scores" }));
  const main = () => document.querySelector(".nextbar-main") as HTMLButtonElement;
  const chooseCard = async (name: string) => {
    fireEvent.click(await screen.findByRole("radio", { name }));
    fireEvent.click(screen.getByRole("button", { name: `Choose ${name}` }));
  };

  it("moves on from a finished step after a pick, staying on the choices", async () => {
    await open();
    await chooseCard("Mystic");
    expect(onChoose()).toBe(true);
    expect(screen.getByRole("region", { name: "Choose a race" }).contains(document.activeElement)).toBe(true);
    expect(main().textContent).toBe("Choose a race");
  });

  it("never changes view by itself, from the class to the equipment", async () => {
    await open();
    await chooseCard("Mystic");
    expect(onChoose()).toBe(true);
    await chooseCard("Skyfolk");
    expect(onChoose()).toBe(true);
    expect(onChoose()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Not sure? Fill these in for me" }));
    expect(onChoose()).toBe(true);
    fireEvent.click(main());
    await chooseCard("Hermit");
    expect(onChoose()).toBe(true);
    // A finished background leads straight to the skills.
    expect(screen.getByRole("region", { name: "Choose skills and languages" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Elvish/ }));
    expect(onChoose()).toBe(true);
    fireEvent.click(main());
    // A class with spells has its own step, on the choices too.
    expect(screen.getByRole("region", { name: "Choose spells" })).toBeTruthy();
    expect(onChoose()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Skip to Equipment/ }));
    expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
    expect(onChoose()).toBe(true);
  });

  it("stays on the choices when a tool pick finishes a step", async () => {
    await open("/builder?background=zz_wayfarer");
    fireEvent.click(stepBtn("Background"));
    const tools = [...document.querySelectorAll<HTMLButtonElement>(".coach-body .tool-btn")];
    expect(tools.length).toBeGreaterThan(0);
    fireEvent.click(tools[0]!);
    expect(onChoose()).toBe(true);
    expect(screen.getByRole("region", { name: "Choose a background" })).toBeTruthy();
  });

  it("opens the Ability scores step on the choices, with a row for each ability", async () => {
    await open("/builder?class=zz_mystic&race=zz_skyfolk");
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    fireEvent.click(stepBtn("Ability scores"));
    expect(onChoose()).toBe(true);
    expect(screen.getByText("Your race's bonus is added for you.")).toBeTruthy();
    expect([...document.querySelectorAll(".ab-row-name")].map((n) => n.textContent!.replace(" key for your class", ""))).toEqual(["Strength", "Dexterity", "Constitution", "Intelligence", "Wisdom", "Charisma"]);
    expect(document.querySelectorAll(".ab-row .ab-key").length).toBeGreaterThan(0);
    expect(rows().getAllByRole("button", { name: /^Increase / })).toHaveLength(6);
    expect(screen.getAllByRole("button", { name: "Increase Strength" })).toHaveLength(1);
    expect(document.querySelector(".ab-row-total")!.textContent).toBe("8 (\u22121)");
    fireEvent.click(rows().getByRole("button", { name: "Increase Wisdom" }));
    expect(document.querySelectorAll(".ab-row-total")[4]!.textContent).toBe("11 (+0)");
    expect(screen.getByText("Points left:").textContent).toContain("26");
    expect(onChoose()).toBe(true);
  });

  it.each([
    ["array", "Strength base score"],
    ["manual", "Strength base score, 1 to 20"],
  ])("sets %s scores in the rows", async (abm, name) => {
    await open(`/builder?abm=${abm}`);
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(stepBtn("Ability scores"));
    const control = screen.getByLabelText(name);
    expect(screen.getByRole("group", { name: "Scores" }).contains(control)).toBe(true);
    fireEvent.change(control, { target: { value: "15" } });
    expect(document.querySelector(".ab-row-total")!.textContent).toBe("15 (+2)");
    expect(onChoose()).toBe(true);
  });

  it("leads from the foot bar to the rows, or to the dice when none are rolled", async () => {
    await open("/builder?abp=15,15,14,9,8,8");
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(screen.getByRole("button", { name: "1 point left to spend" }));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Scores" }));
    expect(onChoose()).toBe(true);
    cleanup();
    localStorage.clear();
    await open("/builder?abm=roll");
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(main());
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("rolls");
    expect(onChoose()).toBe(true);
  });

  it("shows a sheet with nothing to set, and its link for the scores goes back to the choices", async () => {
    await open();
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(document.querySelector(".ab-set")).toBeNull();
    expect(document.querySelector(".ab-ctl")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Choose" }));
    expect(screen.getByRole("button", { name: "Increase Strength" })).toBeTruthy();
    cleanup();
    localStorage.clear();
    await open("/builder?abm=array");
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    fireEvent.click(screen.getByRole("button", { name: "Set your ability scores" }));
    expect(onChoose()).toBe(true);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Ability scores" }));
  });

  it("closes the step on Escape without changing view", async () => {
    await open();
    fireEvent.click(stepBtn("Ability scores"));
    fireEvent.keyDown(screen.getByRole("button", { name: "Increase Strength" }), { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Increase Strength" })).toBeNull();
    expect(onChoose()).toBe(true);
    expect(document.activeElement).toBe(stepBtn("Ability scores"));
  });
});

describe("proficiency bonus, saving throws and skills on the sheet", () => {
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;

  it("shows the proficiency bonus, a save in each ability column in order and 18 skills with accessible proficiency markers", async () => {
    renderAt("/builder?class=zz_brawler&background=zz_wayfarer&abp=14,8,12,8,8,8");
    await screen.findByLabelText("Character name");
    expect(boxOf("Proficiency bonus").textContent).toContain("+2");
    const saves = [...document.querySelectorAll(".prof-row.is-save")];
    expect(saves.map((r) => r.getAttribute("data-key"))).toEqual(["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"].map((a) => `save.${a}`));
    // Strength 14 (+2) + 2; Dexterity 8 (-1); Constitution 12 (+1) + 2.
    expect(rowOf("Saves", "Strength").querySelector(".prof-total")!.textContent).toBe("+4");
    expect(rowOf("Saves", "Strength").textContent).toContain("proficient");
    expect(rowOf("Saves", "Strength").textContent).not.toContain("not proficient");
    expect(rowOf("Saves", "Strength").querySelector(".prof-dot")!.classList.contains("on")).toBe(true);
    expect(rowOf("Saves", "Strength").querySelector(".tag.st-class")!.textContent).toBe("Brawler");
    expect(rowOf("Saves", "Dexterity").querySelector(".prof-total")!.textContent).toBe("\u22121");
    expect(rowOf("Saves", "Dexterity").textContent).toContain("not proficient");
    expect(rowOf("Saves", "Dexterity").querySelector(".prof-dot")!.classList.contains("on")).toBe(false);
    expect(rowOf("Saves", "Constitution").querySelector(".prof-total")!.textContent).toBe("+3");
    expect(document.querySelectorAll('.prof-row[data-key^="skill."]')).toHaveLength(18);
    // A to Z within each ability's column.
    for (const column of document.querySelectorAll(".ab")) {
      const names = [...column.querySelectorAll('.prof-row[data-key^="skill."] .prof-name')].map((n) => n.firstChild!.textContent!);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
    // Sleight of Hand (Dexterity -1) + 2 from the background; Athletics (Strength +2) not proficient.
    expect(rowOf("Skills", "Sleight of Hand").querySelector(".prof-total")!.textContent).toBe("+1");
    expect(rowOf("Skills", "Sleight of Hand").querySelector(".tag.st-bg")!.textContent).toBe("Wayfarer");
    expect(rowOf("Skills", "Sleight of Hand").closest(".ab")!.getAttribute("aria-label")).toBe("Dexterity");
    expect(rowOf("Skills", "Athletics").querySelector(".prof-total")!.textContent).toBe("+2");
    expect(rowOf("Skills", "Athletics").textContent).toContain("not proficient");
  });

  it("says which skill choices are still to make, with the source tag, as a button that opens the Skills and languages step", async () => {
    renderAt("/builder?class=zz_brawler");
    await screen.findByLabelText("Character name");
    const open = sheet().getByRole("button", { name: "Brawler: choose 2 skills" });
    const note = open.closest("li")!;
    expect(note.querySelector(".tag.st-class")!.textContent).toBe("Brawler");
    fireEvent.click(open);
    expect(stepBtn("Skills and languages").getAttribute("aria-expanded")).toBe("true");
    expect(sheet().getByRole("region", { name: "Choose skills and languages" })).toBeTruthy();
  });

  it("previews a background's skills on hover and glows the changed rows after a pick", async () => {
    renderAt("/builder?class=zz_brawler");
    await openPick("Background");
    const card = (await screen.findByRole("radio", { name: "Wayfarer" })).closest(".b-card")!;
    fireEvent.mouseEnter(card);
    expect(rowOf("Skills", "Insight").classList.contains("is-preview")).toBe(true);
    expect(rowOf("Skills", "Insight").textContent).toContain("was \u22121");
    expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(false);
    fireEvent.mouseLeave(card);
    expect(rowOf("Skills", "Insight").classList.contains("is-preview")).toBe(false);
    fireEvent.click(radio("Wayfarer"));
    await waitFor(() => expect(rowOf("Skills", "Insight").classList.contains("glow-a")).toBe(true));
    expect(rowOf("Skills", "Insight").querySelector(".prof-total")!.textContent).toBe("+1");
  });
});

describe("explaining an ability (phone layout)", () => {
  it("opens in place under the ability and closes on a second press", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    renderAt("/builder?race=zz_rockfolk&class=zz_brawler");
    await screen.findByText(/Step \d of 6/);
    if (!screen.queryByLabelText("Character name")) fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(partsOf("constitution")).toEqual(["8 point buy", "+2 Rockfolk"]);
    expect(box("CON").classList.contains("is-explained")).toBe(true);
    fireEvent.click(box("CON").querySelector(".ab-head-btn")!);
    expect(screen.queryByRole("region", { name: "Where constitution comes from" })).toBeNull();
    expect(box("CON").classList.contains("is-explained")).toBe(false);
  });
});

describe("seeing where things come from", () => {
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  /** One row of the Saving throws or Skills box. */
  const cardOf = (name: string) => radio(name).closest(".b-card")!;

  it("hovering a card previews its effect with a dashed outline and a 'was' note, and leaving clears it", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Mystic" });
    fireEvent.mouseEnter(cardOf("Mystic"));
    expect(rowOf("Saves", "Wisdom").classList.contains("is-preview")).toBe(true);
    expect(rowOf("Saves", "Wisdom").textContent).toContain("was −1");
    expect(rowOf("Saves", "Wisdom").textContent).toContain("+1");
    expect(rowOf("Saves", "Strength").classList.contains("is-preview")).toBe(false);
    expect(boxOf("Hit dice").textContent).toContain("1d6");
    // Previewing commits nothing.
    expect(draftUrl()).toBe("/builder");
    // New source parts are drawn dashed.
    expect(boxOf("Hit dice").querySelector(".tag.tnew")?.textContent).toBe("Mystic");
    fireEvent.mouseLeave(cardOf("Mystic"));
    expect(rowOf("Saves", "Wisdom").classList.contains("is-preview")).toBe(false);
    expect(rowOf("Saves", "Wisdom").textContent).not.toContain("+1");
  });

  it("focusing a card previews it too, and blurring clears it", async () => {
    renderAt("/builder");
    fireEvent.focus(await screen.findByRole("radio", { name: "Mystic" }));
    expect(rowOf("Saves", "Wisdom").classList.contains("is-preview")).toBe(true);
    fireEvent.blur(radio("Mystic"));
    expect(rowOf("Saves", "Wisdom").classList.contains("is-preview")).toBe(false);
  });

  it("previews a race's effect on the scores, and does not change which card is selected", async () => {
    renderAt("/builder?class=zz_mystic");
    fireEvent.mouseEnter((await screen.findByRole("radio", { name: "Skyfolk" })).closest(".b-card")!);
    expect(box("WIS").classList.contains("is-preview")).toBe(true);
    expect(score("WIS")).toBe("10");
    expect(box("WIS").textContent).toContain("was 8");
    expect(box("STR").classList.contains("is-preview")).toBe(false);
    expect((radio("Skyfolk") as HTMLInputElement).checked).toBe(false);
  });

  it("previews a point-buy '+' and a free-choice ability button without committing", async () => {
    renderAt("/builder?race=zz_drifter");
    await openAbilities();
    fireEvent.mouseEnter(sheet().getByRole("button", { name: "Increase Strength" }));
    expect(score("STR")).toBe("9");
    expect(box("STR").classList.contains("is-preview")).toBe(true);
    expect(box("STR").textContent).toContain("was 8");
    fireEvent.mouseLeave(sheet().getByRole("button", { name: "Increase Strength" }));
    expect(score("STR")).toBe("8");
    fireEvent.focus(within(screen.getByRole("region", { name: "Ability scores" })).getByRole("button", { name: /^Dexterity/ }));
    expect(score("DEX")).toBe("9");
    expect(box("DEX").classList.contains("is-preview")).toBe(true);
    expect(box("DEX").textContent).toContain("was 8");
    // The button itself still shows the committed state.
    expect(within(screen.getByRole("region", { name: "Ability scores" })).getByRole("button", { name: /^Dexterity/ }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.blur(within(screen.getByRole("region", { name: "Ability scores" })).getByRole("button", { name: /^Dexterity/ }));
    expect(score("DEX")).toBe("8");
    expect(draftUrl()).toBe("/builder?race=zz_drifter");
  });

  it("glows whatever a pick changed, and replays on the next change", async () => {
    renderAt("/builder");
    const mystic = await screen.findByRole("radio", { name: "Mystic" });
    // Nothing to show yet, so there is no hit dice figure at all.
    expect(sheet().queryByRole("region", { name: "Hit dice" })).toBeNull();
    fireEvent.click(mystic);
    await waitFor(() => expect(boxOf("Hit dice").classList.contains("glow-a")).toBe(true));
    expect(rowOf("Saves", "Wisdom").classList.contains("glow-a")).toBe(true);
    expect(sheet().queryByRole("region", { name: "Path" })).toBeNull();
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Brawler" }));
    await waitFor(() => expect(boxOf("Hit dice").classList.contains("glow-b")).toBe(true));
    expect(boxOf("Hit dice").classList.contains("glow-a")).toBe(false);
  });

  it("does not glow anything on first load", async () => {
    renderAt("/builder?class=zz_brawler");
    await screen.findByLabelText("Character name");
    expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
  });

  it("marks where each value came from with its step's class", async () => {
    renderAt("/builder?race=zz_rockfolk&class=zz_brawler");
    await screen.findByLabelText("Character name");
    const tags = [...box("CON").querySelectorAll(".tag")];
    expect(tags.map((t) => t.textContent)).toEqual(["Base 8", "+2 Rockfolk"]);
    expect(tags[0]!.classList.contains("st-abil")).toBe(true);
    expect(tags[1]!.classList.contains("st-race")).toBe(true);
    expect(boxOf("Hit dice").querySelector(".tag")!.classList.contains("st-class")).toBe(true);
  });

  it("says on the sheet that any number can be pressed, and a save says its sum when opened", async () => {
    renderAt("/builder?race=zz_rockfolk&class=zz_brawler");
    await screen.findByLabelText("Character name");
    expect(screen.getByText("Press any number to see where it comes from.")).toBeTruthy();
    expect(document.querySelector(".explain-pop")).toBeNull();
    expect(partsOf("strength saving throw")).toEqual(["\u22121 Strength", "+2 trained by Brawler"]);
    expect(rowOf("Saves", "Strength").classList.contains("is-explained")).toBe(true);
    expect(openDetail("hit points").textContent).toContain("1d10: one d10 hit die, from Brawler.");
    expect(rowOf("Saves", "Strength").classList.contains("is-explained")).toBe(false);
  });

  it("asks each step in plain English and keeps the game term as the section's name", async () => {
    renderAt("/builder");
    for (const [step, region, question] of [
      ["Class", "Choose a class", "What do you want to do in a fight?"],
      ["Race", "Choose a race", "Who are your people?"],
      ["Ability scores", "Ability scores", "What are you naturally good at?"],
      ["Background", "Choose a background", "What did you do before all this?"],
      ["Skills and languages", "Choose skills and languages", "What have you learned to do?"],
      ["Equipment", "Choose equipment", "What are you carrying?"],
    ] as const) {
      await screen.findByLabelText("Character name");
      if (stepBtn(step).getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn(step));
      expect(within(screen.getByRole("region", { name: region })).getByRole("heading", { level: 2 }).textContent).toBe(question);
    }
  });

  it("unfolds the picked card's details in place, with no score and no More button", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Rockfolk" }));
    const fold = foldOf("Rockfolk");
    expect(fold.hasAttribute("inert")).toBe(false);
    expect(fold.textContent).toContain("+2 Constitution");
    expect(fold.textContent).toContain("Strength is this class's top ability");
    expect(fold.textContent).not.toMatch(/score/);
    expect(screen.queryByRole("button", { name: "More about Rockfolk" })).toBeNull();
    expect(radio("Rockfolk").getAttribute("aria-describedby")!.split(" ")).toContain(fold.parentElement!.id);
  });

  it("waits for the picked row to finish unfolding before scrolling to it", async () => {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => (finish = resolve));
    const proto = HTMLElement.prototype as unknown as { getAnimations?: () => { finished: Promise<void> }[] };
    proto.getAnimations = () => [{ finished }];
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    try {
      renderAt("/builder?name=Ada");
      await openPick("Race");
      fireEvent.click(await screen.findByRole("radio", { name: "Rockfolk" }));
      expect(scroll).not.toHaveBeenCalled();
      await act(async () => finish());
      expect(scroll).toHaveBeenCalledOnce();
    } finally {
      delete proto.getAnimations;
      scroll.mockRestore();
    }
  });
});

describe("re-choosing what is already picked", () => {
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const cardOf = (name: string) => radio(name).closest(".b-card")!;
  it("hovering the picked class card does not preview clearing its subclass", async () => {
    renderAt("/builder?class=zz_zealot&subclass=zz_flameheart");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Class"));
    fireEvent.mouseEnter(cardOf("Zealot"));
    expect(boxOf("Calling").textContent).toContain("Flameheart");
    expect(boxOf("Calling").textContent).not.toContain("was");
    fireEvent.click(radio("Zealot"));
    expect(draftUrl()).toContain("subclass=zz_flameheart");
  });
  it("hovering the picked race card keeps its subrace and free-choice picks", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Race"));
    fireEvent.mouseEnter(cardOf("Rockfolk"));
    expect(box("STR").textContent).not.toContain("was");
    fireEvent.click(radio("Rockfolk"));
    expect(draftUrl()).toContain("subrace=zz_hillfolk");
  });
  it("re-choosing the picked race keeps free-choice picks", async () => {
    renderAt("/builder?race=zz_drifter&abc=dexterity,constitution");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Race"));
    fireEvent.mouseEnter(cardOf("Drifter"));
    expect(document.querySelector(".is-preview")).toBeNull();
    fireEvent.click(radio("Drifter"));
    expect(draftUrl()).toContain("abc=dexterity%2Cconstitution");
  });
});

describe("phone: re-choosing the picked subrace", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
  });
  it("keeps the ability picks", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk&abc=strength");
    await screen.findByText(/Step \d of 6/);
    fireEvent.click(stepBtn("Race"));
    fireEvent.click(await screen.findByRole("radio", { name: "Hillfolk" }));
    fireEvent.click(screen.getByRole("button", { name: "Choose Hillfolk" }));
    expect(draftUrl()).toContain("abc=strength");
  });
});

describe("phone: re-choosing the picked class", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
  });
  it("says nothing changes, and Choose keeps the subclass", async () => {
    renderAt("/builder?class=zz_zealot&subclass=zz_flameheart");
    await screen.findByRole("radio", { name: "Skyfolk" });
    fireEvent.click(stepBtn("Class"));
    fireEvent.click(await screen.findByRole("radio", { name: "Zealot" }));
    const t = within(screen.getByRole("region", { name: /^If you choose/ }));
    expect(t.getByText("Nothing new: this is your current choice.")).toBeTruthy();
    fireEvent.click(t.getByRole("button", { name: "Choose Zealot" }));
    expect(draftUrl()).toContain("subclass=zz_flameheart");
  });
});

describe("tray and layout changes", () => {
  it("closes the phone tray when the screen becomes wide", async () => {
    let narrowNow = true;
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        get matches() {
          return narrowNow && query.includes("max-width");
        },
        media: query,
        addEventListener: (_: string, fn: () => void) => listeners.add(fn),
        removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
      })),
    );
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    expect(screen.getByRole("region", { name: /^If you choose/ })).toBeTruthy();
    narrowNow = false;
    act(() => listeners.forEach((fn) => fn()));
    await waitFor(() => expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull());
  });
});

describe("aria-controls", () => {
  it("points at the open panel on the laptop, and at the ability area when that step is open", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    const panel = screen.getByRole("region", { name: "Choose a class" });
    expect(stepBtn("Class").getAttribute("aria-controls")).toBe(panel.id);
    expect(stepBtn("Race").getAttribute("aria-controls")).toBeNull();
    fireEvent.click(stepBtn("Ability scores"));
    const id = stepBtn("Ability scores").getAttribute("aria-controls")!;
    expect(id).toBeTruthy();
    expect(document.getElementById(id)).toBeTruthy();
  });
  it("sets aria-controls on the wide Ability scores box only while its panel is rendered", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(stepBtn("Ability scores").getAttribute("aria-controls")).toBeNull();
    fireEvent.click(stepBtn("Ability scores"));
    expect(document.getElementById(stepBtn("Ability scores").getAttribute("aria-controls")!)).toBeTruthy();
    fireEvent.click(stepBtn("Ability scores"));
    expect(stepBtn("Ability scores").getAttribute("aria-controls")).toBeNull();
  });
  it("is left off on the phone Sheet view, where the panel is not rendered", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(stepBtn("Class").getAttribute("aria-controls")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(stepBtn("Class").getAttribute("aria-controls")).toBeNull();
    expect(pickBtn("Class").getAttribute("aria-controls")).toBeNull();
  });
});

describe("phone tray", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
  });
  const tray = () => screen.getByRole("region", { name: /^If you choose/ });

  it("a tap opens a tray listing what would change, and commits nothing yet", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    const t = within(tray());
    expect(t.getByText("If you choose Mystic, your sheet changes:")).toBeTruthy();
    expect(t.getByText("Wisdom saving throw −1 → +1")).toBeTruthy();
    expect(t.getByText("Hit dice: — → 1d6")).toBeTruthy();
    expect(draftUrl()).toBe("/builder");
    expect(document.activeElement).toBe(tray());
  });

  it("lists ability changes as 'Constitution 8 → 10'", async () => {
    renderAt("/builder?class=zz_mystic");
    // Race is the first unfinished step, so its cards are already open.
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    expect(within(tray()).getByText("Wisdom 8 → 10")).toBeTruthy();
  });

  it("Back closes it, keeps the draft, and returns focus to the card", async () => {
    renderAt("/builder");
    const mystic = await screen.findByRole("radio", { name: "Mystic" });
    mystic.focus();
    fireEvent.click(mystic);
    fireEvent.click(within(tray()).getByRole("button", { name: "Back" }));
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
    expect(draftUrl()).toBe("/builder");
    expect(document.activeElement).toBe(radio("Mystic"));
  });

  it("Escape closes it like Back", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    fireEvent.keyDown(tray(), { key: "Escape" });
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
  });

  it("Choose commits, stays on the choices, and glows what changed on the sheet", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    fireEvent.click(within(tray()).getByRole("button", { name: "Choose Mystic" }));
    await waitFor(() => expect(draftUrl()).toBe("/builder?class=zz_mystic"));
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
    expect(screen.queryByLabelText("Character name")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(sheet().getByRole("region", { name: "Hit dice" }).classList.contains("glow-a")).toBe(true);
  });

  it("Choose keeps what was saved while the tray was open", async () => {
    const choice = (choiceKind: string, name: string, options: object[]) => ({ kind: "featureChoice", choice: choiceKind, options, level: 1, source: src(name) });
    const tracker = {
      summary: cls("zz_tracker", "Tracker"),
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [
        choice("favoredEnemy", "Zorp Quarry", [{ name: "Zorps" }, { name: "Two Folk", asksNames: 2 }]),
        choice("favoredTerrain", "Zorp Ground", [{ name: "Zz Bog" }, { name: "Zz Dune" }]),
      ],
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...OPTIONS, classes: [...OPTIONS.classes, tracker] }))));
    const pk = () => parsePicks(new URLSearchParams(draftUrl().split("?")[1]).get("pk") ?? "");
    renderAt(`/builder?class=zz_tracker&pk=${encodeURIComponent(encodePicks({ "zz_tracker#0": featurePickValues("Two Folk") }))}`);
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Zz Bog" }));
    const [first, second] = ["First kind", "Second kind"].map((label) => screen.getByLabelText(label));
    fireEvent.change(first!, { target: { value: "gnolls" } });
    fireEvent.change(second!, { target: { value: "orcs" } });
    fireEvent.blur(second!);
    await waitFor(() => expect(pk()["zz_tracker#0"]).toEqual(featurePickValues("Two Folk", ["gnolls", "orcs"])));
    fireEvent.click(within(tray()).getByRole("button", { name: "Choose Zz Bog" }));
    await waitFor(() => expect(pk()["zz_tracker#1"]).toEqual(["Zz Bog"]));
    expect(pk()["zz_tracker#0"]).toEqual(featurePickValues("Two Folk", ["gnolls", "orcs"]));
  });

  it("Start again closes a waiting tray, so its card cannot be chosen into the empty draft", async () => {
    renderAt("/builder?class=zz_brawler");
    // Race is the first unfinished step, so its cards are already open.
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    expect(tray()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
    expect(draftUrl()).toBe("/builder");
  });

  it("Clear class closes a tray waiting on one of that class's choices", async () => {
    const tracker = {
      summary: cls("zz_tracker", "Tracker"),
      savingThrows: [],
      primaryAbilities: [],
      primaryAbilitiesJoin: null,
      facts: [{ kind: "featureChoice", choice: "favoredTerrain", options: [{ name: "Zz Bog" }, { name: "Zz Dune" }], level: 1, source: src("Zorp Ground") }],
    };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...OPTIONS, classes: [...OPTIONS.classes, tracker] }))));
    renderAt("/builder?class=zz_tracker");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Zz Bog" }));
    expect(tray()).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear class" }));
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
    expect(draftUrl()).toBe("/builder");
  });

  const choose = async (name: string) => {
    fireEvent.click(await screen.findByRole("radio", { name }));
    fireEvent.click(within(tray()).getByRole("button", { name: `Choose ${name}` }));
  };
  const note = () => document.querySelector(".nextbar .did")!.textContent;
  const panel = (name: string) => screen.getByRole("region", { name });

  it("a pick that finishes the step opens the next one, says what was chosen, and drops that at the next step change", async () => {
    renderAt("/builder");
    await choose("Brawler");
    await waitFor(() => expect(document.activeElement).toBe(panel("Choose a race")));
    expect(note()).toBe("Brawler chosen");
    expect(screen.queryByLabelText("Character name")).toBeNull();
    fireEvent.click(stepBtn("Class"));
    expect(note()).not.toContain("chosen");
  });

  it("a race with subraces goes to the subrace, then on", async () => {
    renderAt("/builder?class=zz_brawler");
    await choose("Rockfolk");
    await waitFor(() => expect(document.activeElement).toBe(within(panel("Choose a race")).getByRole("group", { name: "Subrace" })));
    expect(note()).toContain("Rockfolk chosen");
    await choose("Hillfolk");
    await waitFor(() => expect(document.activeElement).toBe(panel("Ability scores")));
    expect(note()).toBe("Hillfolk chosen");
  });

  it("a class with a Fighting Style goes to that choice, then on", async () => {
    const style = { kind: "fightingStyle", options: [{ name: "Zz Guarding", effect: "defense" }], level: 1, source: src("Fighting Style") };
    const guardian = { summary: cls("zz_guardian", "Guardian"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [style] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...OPTIONS, classes: [guardian] }))));
    renderAt("/builder");
    await choose("Guardian");
    await waitFor(() => expect(document.activeElement).toBe(within(panel("Choose a class")).getByRole("group", { name: "Fighting Style" })));
    await choose("Zz Guarding");
    await waitFor(() => expect(document.activeElement).toBe(panel("Choose a race")));
    expect(note()).toBe("Zz Guarding chosen");
  });

  it("says so when nothing would change", async () => {
    renderAt("/builder?class=zz_mystic");
    await screen.findByRole("radio", { name: "Skyfolk" });
    fireEvent.click(stepBtn("Class"));
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    expect(within(tray()).getByText("Nothing new: this is your current choice.")).toBeTruthy();
  });

  it("shows no hover preview on a phone", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Mystic" });
    fireEvent.mouseEnter(radio("Mystic").closest(".b-card")!);
    expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
    expect(document.querySelector(".is-preview")).toBeNull();
  });
});

describe("tool picks inside their step", () => {
  const MORE = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      { summary: cls("zz_minstrel", "Minstrel"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "toolChoice", count: 3, categories: ["musicalInstrument"], level: 1, source: src("Proficiencies") }] },
      { summary: cls("zz_ascetic", "Ascetic"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "toolChoice", count: 1, categories: ["artisansTools", "musicalInstrument"], level: 1, source: src("Proficiencies") }] },
    ],
    packs: [],
    species: [
      ...OPTIONS.species,
      {
        summary: sp("zz_deepfolk", "Deepfolk"),
        facts: [{ kind: "toolChoiceFromList", count: 1, options: [{ name: "Zz kit", itemId: null }, { name: "Brine set", itemId: null }, { name: "Salt tools", itemId: null }], source: src("Zz Training") }],
      },
    ],
  };
  const stored = () => {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as { values: Record<string, string> }).values : {};
  };
  const pk = (o: Record<string, string[]>) => `&pk=${encodeURIComponent(Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${v.map(encodeURIComponent).join(",")}`).join(";"))}`;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(MORE))));
  });

  it("a background with a gaming set is done only after one is picked, and the sheet then names it", async () => {
    renderAt("/builder?class=zz_mystic&race=zz_skyfolk");
    await openPick("Background");
    fireEvent.click(await screen.findByRole("radio", { name: "Wayfarer" }));
    const group = await screen.findByRole("group", { name: "Wayfarer: choose 1 gaming set" });
    expect(within(group).getByText(/0 of 1 picked/)).toBeTruthy();
    expect(stepBtn("Background").textContent).not.toContain("(done)");
    fireEvent.click(within(group).getByRole("button", { name: "Playing card set" }));
    await waitFor(() => expect(stepBtn("Background").textContent).toContain("(done)"));
    const tools = sheet().getByRole("region", { name: "Tools" });
    expect(within(tools).getByText("Playing card set")).toBeTruthy();
    expect(within(tools).getByText("Glowsmith's tools")).toBeTruthy();
    expect(within(tools).getAllByText("Wayfarer").every((t) => t.classList.contains("st-bg"))).toBe(true);
    expect(stored().pk).toBeTruthy();
  });

  it("a race with a list of tools shows exactly those, and a click on another swaps the single pick", async () => {
    renderAt("/builder");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Deepfolk" }));
    const group = await screen.findByRole("group", { name: "Deepfolk: choose Zz kit, Brine set or Salt tools" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Zz kit", "Brine set", "Salt tools"]);
    fireEvent.click(within(group).getByRole("button", { name: "Brine set" }));
    await waitFor(() => expect(stepBtn("Race").textContent).toContain("(done)"));
    const again = await screen.findByRole("group", { name: "Deepfolk: choose Zz kit, Brine set or Salt tools" });
    expect(within(again).getByRole("button", { name: "Brine set" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(within(again).getByRole("button", { name: "Salt tools" }));
    expect(within(again).getByRole("button", { name: "Brine set" }).getAttribute("aria-pressed")).toBe("false");
    expect(within(again).getByRole("button", { name: "Salt tools" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says on the sheet that a tool is still to pick, and leads to it", async () => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    renderAt("/builder?class=zz_ascetic&race=zz_deepfolk");
    await screen.findByLabelText("Character name");
    const tools = () => within(sheet().getByRole("region", { name: "Tools" }));
    expect(tools().getByRole("button", { name: "Deepfolk: choose Zz kit, Brine set or Salt tools" })).toBeTruthy();
    fireEvent.click(tools().getByRole("button", { name: "Ascetic: choose 1 artisan's tool or musical instrument" }));
    expect(screen.getByRole("button", { name: "Show coach" })).toBeTruthy();
    const picker = within(screen.getByRole("region", { name: "Choose a class" }));
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("tool:zz_ascetic#0");
    fireEvent.click(picker.getByRole("button", { name: "Lute" }));
    expect(tools().queryByRole("button", { name: /^Ascetic/ })).toBeNull();
    // With the coach on, the link opens its step.
    fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
    fireEvent.click(tools().getByRole("button", { name: "Deepfolk: choose Zz kit, Brine set or Salt tools" }));
    expect(stepBtn("Race").getAttribute("aria-expanded")).toBe("true");
  });

  it("a class that allows two kinds of tool offers both lists, and one pick finishes it", async () => {
    renderAt("/builder");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Ascetic" }));
    const group = await screen.findByRole("group", { name: "Ascetic: choose 1 artisan's tool or musical instrument" });
    expect(within(group).getByRole("button", { name: "Smith's tools" })).toBeTruthy();
    expect(within(group).getByRole("button", { name: "Lute" })).toBeTruthy();
    fireEvent.click(within(group).getByRole("button", { name: "Lute" }));
    await waitFor(() => expect(stepBtn("Class").textContent).toContain("(done)"));
  });

  it("a class with three instruments allows at most three, and finishes on the third", async () => {
    renderAt("/builder");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Minstrel" }));
    const group = await screen.findByRole("group", { name: "Minstrel: choose 3 musical instruments" });
    for (const n of ["Lute", "Drum"]) fireEvent.click(within(group).getByRole("button", { name: n }));
    expect(stepBtn("Class").textContent).not.toContain("(done)");
    expect(within(group).getByText(/2 of 3 picked/)).toBeTruthy();
    fireEvent.click(within(group).getByRole("button", { name: "Viol" }));
    await waitFor(() => expect(stepBtn("Class").textContent).toContain("(done)"));
    const full = await screen.findByRole("group", { name: "Minstrel: choose 3 musical instruments" });
    expect((within(full).getByRole("button", { name: "Flute" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("changing the background removes its pick", async () => {
    renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_wayfarer${pk({ "zz_wayfarer#3": ["Dice set"] })}`);
    await screen.findByLabelText("Character name");
    expect(stored().pk).toContain("Dice");
    await openPick("Background");
    await change("background");
    fireEvent.click(await screen.findByRole("radio", { name: "Hermit" }));
    await waitFor(() => expect(stored().pk).toBeUndefined());
  });

  it("a bad pick on a choice that still exists is kept and flagged", async () => {
    renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_wayfarer${pk({ "zz_wayfarer#3": ["Lute"] })}`);
    await openPick("Background");
    const group = await screen.findByRole("group", { name: "Wayfarer: choose 1 gaming set" });
    expect(within(group).getByRole("alert").textContent).toContain("Lute is not one of the options");
    expect(within(group).getByRole("button", { name: "Lute" }).getAttribute("aria-pressed")).toBe("true");
    expect(stored().pk).toContain("Lute");
    expect(stepBtn("Background").textContent).not.toContain("(done)");
  });

  it("a saved draft with picks survives a render before the options load, and when loading fails", async () => {
    const draft = `/builder?class=zz_mystic&background=zz_wayfarer${pk({ "zz_wayfarer#3": ["Dice set"] })}`;
    let release: (r: Response) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((res) => (release = res))));
    renderAt(draft);
    await new Promise((r) => setTimeout(r, 20));
    expect(stored().pk).toContain("Dice");
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    renderRaw("/builder");
    await new Promise((r) => setTimeout(r, 20));
    expect(stored().pk).toContain("Dice");
    release(new Response(JSON.stringify(MORE)));
  });

  it("a pick builds on the latest stored picks, not the ones this render saw", async () => {
    renderAt("/builder?class=zz_mystic&race=zz_skyfolk");
    await openPick("Background");
    fireEvent.click(await screen.findByRole("radio", { name: "Wayfarer" }));
    // Another tab saves a pick of its own before this click is handled.
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY)!);
    const group = await screen.findByRole("group", { name: "Wayfarer: choose 1 gaming set" });
    fireEvent.click(within(group).getByRole("button", { name: "Dice set" }));
    await waitFor(() => expect(stored().pk).toContain("Dice"));
    expect(raw.values.background).toBe("zz_wayfarer");
  });

  it("Start again clears the tool picks", async () => {
    renderAt("/builder");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Ascetic" }));
    fireEvent.click(await screen.findByRole("button", { name: "Lute" }));
    await waitFor(() => expect(stored().pk).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    await waitFor(() => expect(stored().pk).toBeUndefined());
    expect(draftUrl()).toBe("/builder");
  });
});

describe("skills and languages step", () => {
  // Invented records. Brawler: skills #5. Keenfolk: Insight (#0), Dwarvish (#1), a language to pick (#2). Wayfarer: Sleight of Hand, Insight, a gaming set (#3), two languages (#4).
  const SK = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_shadow", "Shadow"),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [
          { kind: "skillProficiency", skill: "stealth", level: 1, source: src("Proficiencies") },
          { kind: "toolProficiency", name: "Thieves' tools", itemId: null, level: 1, source: src("Proficiencies") },
          { kind: "expertiseChoice", count: 2, includeThievesTools: true, level: 1, source: src("Mastery") },
        ],
      },
      { summary: cls("zz_loremaster", "Loremaster"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "skillChoice", count: 2, from: ["arcana", "history"], expertise: true, level: 1, source: src("Lore") }] },
    ],
    packs: [],
    species: [
      ...OPTIONS.species,
      {
        summary: sp("zz_keenfolk", "Keenfolk"),
        facts: [
          { kind: "skillProficiency", skill: "insight", source: src("Keen Senses") },
          { kind: "language", name: "Dwarvish", source: src("Languages") },
          { kind: "languageChoice", count: 1, source: src("Languages") },
        ],
      },
    ],
    backgrounds: [...OPTIONS.backgrounds, { summary: bgSummary("zz_drill", "Drillhand"), facts: [{ kind: "skillProficiency", skill: "athletics", source: src("Skill Proficiencies") }] }],
  };
  const stored = () => {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as { values: Record<string, string> }).values : {};
  };
  const pk = (o: Record<string, string[]>) => `&pk=${encodeURIComponent(Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${v.map(encodeURIComponent).join(",")}`).join(";"))}`;
  const BASE = "/builder?class=zz_brawler&race=zz_keenfolk&background=zz_wayfarer&abp=14,8,12,8,10,8";
  const DUP = "Wayfarer and Keenfolk both give Insight: choose another skill";
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const names = (group: HTMLElement) => within(group).getAllByRole("button").map((b) => b.querySelector(".pick-name")!.firstChild!.textContent);
  const opt = (group: HTMLElement, name: string) => within(group).getByRole("button", { name: new RegExp(`^${name}`) }) as HTMLButtonElement;
  const summary = (label: string) => stepBtn(label).querySelector(".step-sum")!.textContent!;
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(SK))));
  });
  const phone = () => vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
  const openOnPhone = async () => {
    await screen.findByText(/Step \d of 6/);
    if (stepBtn("Skills and languages").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Skills and languages"));
    return screen.findByRole("region", { name: "Choose skills and languages" });
  };
  const openSkills = async () => {
    await screen.findByLabelText("Character name");
    if (stepBtn("Skills and languages").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Skills and languages"));
    return screen.findByRole("region", { name: "Choose skills and languages" });
  };

  it("shows one group per choice in order, with the duplicate-skill replacement, source tags in the owner's colour, and counts", async () => {
    phone();
    renderAt(BASE);
    const panel = within(await openOnPhone());
    const groups = panel.getAllByRole("group").map((g) => g.querySelector("h3")!.textContent);
    expect(groups).toEqual(["Brawler: choose 2 skills", "Keenfolk: choose 1 language", "Wayfarer: choose 2 languages", DUP]);
    const brawler = panel.getByRole("group", { name: "Brawler: choose 2 skills" });
    expect(brawler.querySelector(".tag")!.closest(".st-class")).toBeTruthy();
    expect(panel.getByRole("group", { name: "Keenfolk: choose 1 language" }).classList.contains("st-race")).toBe(true);
    expect(panel.getByRole("group", { name: DUP }).classList.contains("st-bg")).toBe(true);
    // Only the options in that choice's list, with the ability and the total it would give (Strength 14 is +2, plus the +2 bonus).
    expect(names(brawler)).toEqual(["Athletics", "History", "Nature"]);
    expect(opt(brawler, "Athletics").textContent).toContain("Strength");
    expect(opt(brawler, "Athletics").textContent).toContain("+4");
    expect(within(brawler).getByText("0 of 2 picked")).toBeTruthy();
    expect(summary("Skills and languages")).toBe("0 of 6 picked");
    expect(stepBtn("Skills and languages").querySelector(".step-num")!.textContent).toBe("5");
    expect(stepBtn("Skills and languages").parentElement!.classList.contains("st-skills")).toBe(true);
  });

  it("marks what the character already has as taken: disabled, in words", async () => {
    phone();
    renderAt(BASE);
    const panel = within(await openOnPhone());
    const dup = panel.getByRole("group", { name: DUP });
    const insight = opt(dup, "Insight");
    expect(insight.getAttribute("aria-disabled")).toBe("true");
    expect(insight.textContent).toContain("Have · Wayfarer and Keenfolk");
    expect(opt(dup, "Athletics").getAttribute("aria-disabled")).not.toBe("true");
    const lang = panel.getByRole("group", { name: "Keenfolk: choose 1 language" });
    expect(opt(lang, "Dwarvish").getAttribute("aria-disabled")).toBe("true");
    expect(opt(lang, "Dwarvish").textContent).toContain("Have · Keenfolk");
    expect(opt(lang, "Common").getAttribute("aria-disabled")).not.toBe("true");
    // Standard languages first, then the exotic ones under their own heading.
    expect(names(lang).slice(0, 8)).toEqual(["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc"]);
    expect(within(lang).getByRole("heading", { name: "Exotic — ask your DM" })).toBeTruthy();
    expect(names(lang)[8]).toBe("Abyssal");
    // A skill taken by a pick in another choice is taken here too.
    fireEvent.click(opt(dup, "Athletics"));
    const brawler = panel.getByRole("group", { name: "Brawler: choose 2 skills" });
    expect(opt(brawler, "Athletics").getAttribute("aria-disabled")).toBe("true");
    expect(opt(brawler, "Athletics").textContent).toContain("Have · Wayfarer");
  });


  it("language picks show in the Languages box with their source, and the Background box shows the picked names", async () => {
    renderAt(`${BASE}${pk({ "zz_keenfolk#2": ["Common"], "zz_wayfarer#4": ["Elvish"] })}`);
    await screen.findByLabelText("Character name");
    const langs = within(boxOf("Languages"));
    expect(langs.getByText("Dwarvish").closest("li")!.querySelector(".tag.st-race")!.textContent).toBe("Keenfolk");
    expect(langs.getByText("Common").closest("li")!.querySelector(".tag.st-race")!.textContent).toBe("Keenfolk");
    expect(langs.getByText("Elvish").closest("li")!.querySelector(".tag.st-bg")!.textContent).toBe("Wayfarer");
    // One language of Wayfarer's two is still to pick.
    const bg = within(boxOf("Background"));
    expect(bg.getByText("Elvish")).toBeTruthy();
    expect(bg.getByText("1 of your choice — picked later")).toBeTruthy();
    expect(langs.getByRole("button", { name: "Wayfarer: choose 1 more language" })).toBeTruthy();
  });

  it("expertise offers only skills the character is proficient in (and thieves' tools), shows current and doubled totals, and doubles the sheet row", async () => {
    renderAt("/builder?class=zz_shadow&race=zz_skyfolk&background=zz_wayfarer&abp=8,14,8,8,8,8");
    const panel = within(await openSkills());
    const group = panel.getByRole("group", { name: "Shadow: choose 2 for expertise" });
    expect(names(group)).toEqual(["Sleight of Hand", "Stealth", "Insight", "Thieves' tools"]);
    // Dexterity 14 is +2, plus +2 proficiency, doubled to +6.
    expect(opt(group, "Stealth").textContent).toContain("+4 → +6");
    fireEvent.click(opt(group, "Stealth"));
    const row = rowOf("Skills", "Stealth");
    expect(row.querySelector(".prof-total")!.textContent).toBe("+6");
    expect(row.querySelector(".prof-dot")!.classList.contains("expert")).toBe(true);
    expect(row.textContent).toContain("expertise");
    expect(row.querySelectorAll(".tag").length).toBeGreaterThan(0);
    expect([...row.querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(["Shadow"]);
  });

  it("a class skill choice that doubles proficiency says so and gives expertise", async () => {
    renderAt("/builder?class=zz_loremaster&race=zz_skyfolk&background=zz_wayfarer&abp=8,8,8,14,8,8");
    const panel = within(await openSkills());
    const group = panel.getByRole("group", { name: "Loremaster: choose 2 skills (double proficiency)" });
    fireEvent.click(opt(group, "Arcana"));
    // Intelligence 14 is +2; proficiency +2 twice.
    expect(rowOf("Skills", "Arcana").querySelector(".prof-total")!.textContent).toBe("+6");
    expect(rowOf("Skills", "Arcana").querySelector(".prof-dot")!.classList.contains("expert")).toBe(true);
  });


  it("hovering an option previews the skill row, and leaving clears it", async () => {
    renderAt(BASE);
    const panel = within(await openSkills());
    const btn = opt(panel.getByRole("group", { name: "Brawler: choose 2 skills" }), "Athletics");
    expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(false);
    fireEvent.mouseEnter(btn);
    expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(true);
    expect(rowOf("Skills", "Athletics").textContent).toContain("was +2");
    expect(rowOf("Skills", "Athletics").querySelector(".prof-total")!.textContent).toBe("+4");
    expect(stored().pk).toBeUndefined();
    fireEvent.mouseLeave(btn);
    expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(false);
    fireEvent.focus(btn);
    expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(true);
    fireEvent.blur(btn);
    expect(document.querySelector(".is-preview")).toBeNull();
  });

  it("clicking an option commits it and clears the preview", async () => {
    renderAt(BASE);
    const panel = within(await openSkills());
    const btn = opt(panel.getByRole("group", { name: "Brawler: choose 2 skills" }), "Athletics");
    fireEvent.focus(btn);
    expect(document.querySelector(".is-preview")).not.toBeNull();
    fireEvent.click(btn);
    expect(document.querySelector(".is-preview")).toBeNull();
    expect(stored().pk).toContain("athletics");
  });

  it("a single pick swaps when another option is clicked", async () => {
    renderAt(`${BASE}`);
    const panel = within(await openSkills());
    const lang = panel.getByRole("group", { name: "Keenfolk: choose 1 language" });
    fireEvent.click(opt(lang, "Common"));
    fireEvent.click(opt(lang, "Giant"));
    expect(opt(lang, "Common").getAttribute("aria-pressed")).toBe("false");
    expect(opt(lang, "Giant").getAttribute("aria-pressed")).toBe("true");
    expect(within(lang).getByText(/1 of 1 picked/)).toBeTruthy();
  });

  it("Start again clears the skill and language picks", async () => {
    renderAt(`${BASE}${pk({ "zz_keenfolk#2": ["Common"] })}`);
    await screen.findByLabelText("Character name");
    expect(stored().pk).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    await waitFor(() => expect(stored().pk).toBeUndefined());
    expect(draftUrl()).toBe("/builder");
  });

  describe("on a phone", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
      );
    });
    it("offers the way on to Equipment", async () => {
      renderAt(BASE);
      await screen.findByText(/Step \d of 6/);
      fireEvent.click(stepBtn("Skills and languages"));
      expect(screen.queryByRole("button", { name: "Done \u2014 back to the sheet" })).toBeNull();
      fireEvent.click(await screen.findByRole("button", { name: "Skip to Equipment \u2192" }));
      expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
    });
    it("is the fifth step of the bar, and a pick commits straight away without the tray", async () => {
      renderAt(BASE);
      await screen.findByText(/Step \d of 6/);
      fireEvent.click(stepBtn("Skills and languages"));
      expect(screen.getByText("Step 5 of 6: Skills and languages")).toBeTruthy();
      const group = await screen.findByRole("group", { name: "Brawler: choose 2 skills" });
      fireEvent.click(opt(group, "Athletics"));
      expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
      expect(opt(group, "Athletics").getAttribute("aria-pressed")).toBe("true");
      expect(stored().pk).toContain("athletics");
    });
  });

  describe("on a wide screen: the coach while it shows, otherwise the sheet's rows", () => {
    const BRAWLER = "Brawler: choose 2 skills";
    const onSheet = () => document.querySelector(".cb-sheet") as HTMLElement;
    const rowBtn = (name: string) => rowOf("Skills", name).querySelector("button")!;
    const marked = () => [...onSheet().querySelectorAll("[data-pick]")].map((r) => `${r.getAttribute("data-key")!.slice(6)}:${r.getAttribute("data-pick")}`).sort();
    const choiceBtn = (title: string) => within(onSheet()).getByRole("button", { name: new RegExp(`^${title}`) });
    const activeTitle = () => onSheet().querySelector('[data-choice-id][aria-pressed="true"]')!.textContent!.split(" \u00b7")[0];
    const hide = () => fireEvent.click(screen.getByRole("button", { name: "Hide coach" }));
    const hidden = async (path: string) => {
      renderAt(path);
      await screen.findByLabelText("Character name");
      hide();
    };

    it("lets go of the sheet's held heights when the coach has finished folding", async () => {
      renderAt(BASE);
      await openSkills();
      hide();
      const low = onSheet().querySelector(".low") as HTMLElement;
      low.style.minHeight = "999px";
      fireEvent.transitionEnd(document.querySelector(".cb")!, { propertyName: "opacity" });
      expect(low.style.minHeight).toBe("999px");
      fireEvent.transitionEnd(document.querySelector(".cb")!, { propertyName: "grid-template-columns" });
      expect(low.style.minHeight).toBe("");
    });

    it("offers every choice in the coach and none on the sheet while the coach shows", async () => {
      renderAt(BASE);
      const panel = within(await openSkills());
      expect(panel.getByRole("group", { name: BRAWLER })).toBeTruthy();
      expect(panel.getByRole("group", { name: "Keenfolk: choose 1 language" })).toBeTruthy();
      expect(marked()).toEqual([]);
      expect(onSheet().querySelector(".sheet-tools, .ab-set, .ab-bonus")).toBeNull();
      expect(openDetail("athletics")).toBeTruthy();
    });

    it("stars the best ones once scores are set, without moving any, with words for screen readers", async () => {
      renderAt(BASE);
      const panel = within(await openSkills());
      const group = panel.getByRole("group", { name: BRAWLER });
      expect(panel.getByText("\u2605 = you would be best at these.")).toBeTruthy();
      expect(names(group)).toEqual(["Athletics", "History", "Nature"]);
      expect(opt(group, "Athletics").querySelector(".pick-name")!.textContent).toBe("Athletics \u2605, you would be best at this");
      cleanup();
      renderAt("/builder?class=zz_brawler&race=zz_skyfolk&background=zz_wayfarer&abm=array");
      const bare = within(await openSkills());
      expect(bare.getByText(/Set your ability scores to see/)).toBeTruthy();
      expect(bare.getByRole("group", { name: BRAWLER }).textContent).not.toContain("you would be best at this");
    });

    it("with the coach hidden, the rows pick with no step open, and move on when a choice is complete", async () => {
      await hidden(BASE);
      expect(activeTitle()).toBe(BRAWLER);
      expect(marked()).toEqual(["athletics:open", "history:open", "nature:open"]);
      expect(rowBtn("Athletics").textContent).toContain("Press to pick this skill");
      expect(openDetail("stealth").querySelector(".ab-pop-hint")).toBeTruthy();
      fireEvent.click(rowBtn("Athletics"));
      expect(rowBtn("Athletics").getAttribute("aria-pressed")).toBe("true");
      fireEvent.click(rowBtn("History"));
      expect(activeTitle()).toBe(DUP);
      expect(stored().pk).toContain("history");
      // Picked for the other choice: a press goes to that choice, where it can be put back.
      expect(rowOf("Skills", "History").getAttribute("data-pick")).toBe("other");
      fireEvent.click(rowBtn("History"));
      expect(activeTitle()).toBe(BRAWLER);
      expect(marked()).toEqual(["athletics:picked", "history:picked"]);
      fireEvent.click(rowBtn("History"));
      expect(marked()).toEqual(["athletics:picked", "history:open", "nature:open"]);
    });

    it("previews a row on hover, and a single pick swaps", async () => {
      await hidden(`${BASE}${pk({ "dup#insight": ["perception"] })}`);
      fireEvent.mouseEnter(rowBtn("Athletics"));
      expect(rowOf("Skills", "Athletics").classList.contains("is-preview")).toBe(true);
      fireEvent.mouseLeave(rowBtn("Athletics"));
      expect(document.querySelector(".prof-row.is-preview")).toBeNull();
      fireEvent.click(choiceBtn("Wayfarer and Keenfolk"));
      fireEvent.click(rowBtn("Stealth"));
      expect(rowOf("Skills", "Stealth").getAttribute("data-pick")).toBe("picked");
      expect(rowOf("Skills", "Perception").getAttribute("data-pick")).toBe("open");
      expect(rowOf("Skills", "Insight").hasAttribute("data-pick")).toBe(false);
    });

    it("keeps the picks as the coach is toggled, and focus on the toggle", async () => {
      renderAt(BASE);
      const panel = within(await openSkills());
      fireEvent.click(opt(panel.getByRole("group", { name: BRAWLER }), "Athletics"));
      const toggle = screen.getByRole("button", { name: "Hide coach" });
      toggle.focus();
      fireEvent.click(toggle);
      expect(document.activeElement).toBe(toggle);
      expect(rowOf("Skills", "Athletics").getAttribute("data-pick")).toBe("picked");
      fireEvent.click(rowBtn("Nature"));
      fireEvent.click(toggle);
      expect(marked()).toEqual([]);
      const again = within(screen.getByRole("region", { name: "Choose skills and languages" })).getByRole("group", { name: BRAWLER });
      expect(opt(again, "Athletics").getAttribute("aria-pressed")).toBe("true");
      expect(opt(again, "Nature").getAttribute("aria-pressed")).toBe("true");
    });

    it("expertise is picked on the rows, with thieves' tools above them", async () => {
      await hidden("/builder?class=zz_shadow&race=zz_skyfolk&background=zz_wayfarer&abp=8,14,8,8,8,8");
      expect(marked()).toEqual(["insight:open", "sleightOfHand:open", "stealth:open"]);
      fireEvent.click(rowBtn("Stealth"));
      expect(rowOf("Skills", "Stealth").querySelector(".prof-dot")!.classList.contains("expert")).toBe(true);
      fireEvent.click(choiceBtn("Thieves' tools"));
      expect(choiceBtn("Thieves' tools").getAttribute("aria-pressed")).toBe("true");
      // Finished: the rows are ordinary until the choice's button is pressed.
      expect(marked()).toEqual([]);
      fireEvent.click(onSheet().querySelector("[data-choice-id]") as HTMLElement);
      expect(marked()).toEqual(["stealth:picked"]);
    });

    it("a pick made invalid later can be removed with the coach hidden", async () => {
      await hidden(`/builder?class=zz_brawler&race=zz_skyfolk&background=zz_drill&abp=14,8,12,8,10,8${pk({ "zz_brawler#5": ["athletics", "nature"] })}`);
      expect(within(onSheet()).getByRole("alert").textContent).toContain("Drillhand already gives you Athletics, so choose another skill.");
      fireEvent.click(within(onSheet()).getByRole("button", { name: "Remove Athletics" }));
      expect(within(onSheet()).queryByRole("alert")).toBeNull();
      expect(stored().pk).not.toContain("athletics");
    });

    /** A pick of Athletics that the background then gives too, beside a good one. */
    const WASTED = `/builder?class=zz_brawler&race=zz_skyfolk&background=zz_drill&abp=14,8,12,8,10,8${pk({ "zz_brawler#5": ["athletics", "nature"] })}`;
    const LEFT = "Brawler: choose 1 more skill";

    it("counts only good picks, and one press replaces a wasted one (coach hidden)", async () => {
      await hidden(WASTED);
      expect(choiceBtn(BRAWLER).textContent).toContain("1 of 2");
      // The wasted pick looks like any taken skill, and is not said to be pressed.
      expect(rowOf("Skills", "Athletics").hasAttribute("data-pick")).toBe(false);
      expect(rowBtn("Athletics").hasAttribute("aria-pressed")).toBe(false);
      expect(rowBtn("Athletics").textContent).toContain("your pick is wasted: press to remove it");
      expect(rowOf("Skills", "History").getAttribute("data-pick")).toBe("open");
      // The line says what is left, and leads to the choice as before.
      fireEvent.click(choiceBtn(BRAWLER));
      expect(marked()).toEqual([]);
      fireEvent.click(within(onSheet()).getByRole("button", { name: LEFT }));
      expect(activeTitle()).toBe(BRAWLER);
      expect(document.activeElement!.closest("[data-pick]")).not.toBeNull();
      fireEvent.click(rowBtn("History"));
      expect(stored().pk).toContain("history");
      expect(stored().pk).toContain("nature");
      expect(stored().pk).not.toContain("athletics");
      expect(within(onSheet()).queryByRole("alert")).toBeNull();
      expect(within(onSheet()).queryByRole("button", { name: LEFT })).toBeNull();
      expect(choiceBtn(BRAWLER).textContent).toContain("2 of 2");
      expect(marked()).toEqual([]);
    });

    it("can also just take the wasted pick away by pressing its row", async () => {
      await hidden(WASTED);
      fireEvent.click(rowBtn("Athletics"));
      expect(stored().pk).not.toContain("athletics");
      expect(stored().pk).toContain("nature");
    });

    it("counts only good picks, and one press replaces a wasted one (coach shown)", async () => {
      renderAt(WASTED);
      const panel = within(await openSkills());
      const group = panel.getByRole("group", { name: BRAWLER });
      expect(within(group).getByText("1 of 2 picked")).toBeTruthy();
      expect(within(group).getByRole("alert").textContent).toBe("Drillhand already gives you Athletics, so choose another skill.");
      expect(within(onSheet()).getByRole("button", { name: LEFT })).toBeTruthy();
      expect(opt(group, "History").getAttribute("aria-disabled")).toBeNull();
      fireEvent.click(opt(group, "History"));
      expect(within(group).getByText("2 of 2 picked \u2713")).toBeTruthy();
      expect(within(group).queryByRole("alert")).toBeNull();
      expect(opt(group, "Nature").getAttribute("aria-pressed")).toBe("true");
      expect(within(onSheet()).queryByRole("button", { name: LEFT })).toBeNull();
    });

    it("does the same for a language", async () => {
      await hidden(`${BASE}${pk({ "zz_wayfarer#4": ["Dwarvish", "Common"] })}`);
      fireEvent.click(within(onSheet()).getByRole("button", { name: "Wayfarer: choose 1 more language" }));
      const group = within(screen.getByRole("region", { name: "Choose languages" })).getByRole("group", { name: "Wayfarer: choose 2 languages" });
      expect(within(group).getByText("1 of 2 picked")).toBeTruthy();
      fireEvent.click(opt(group, "Giant"));
      expect(within(group).getByText("2 of 2 picked \u2713")).toBeTruthy();
      expect(stored().pk).toContain("Common");
      expect(stored().pk).not.toContain("Dwarvish");
    });

    it("'Still to choose' leads to the rows without opening the coach, and languages open their picker", async () => {
      await hidden(BASE);
      fireEvent.click(within(onSheet()).getByRole("button", { name: DUP }));
      expect(screen.getByRole("button", { name: "Show coach" })).toBeTruthy();
      expect(activeTitle()).toBe(DUP);
      expect(document.activeElement!.closest("[data-pick]")).not.toBeNull();
      // Escape here closes no hidden step.
      fireEvent.keyDown(document.activeElement!, { key: "Escape" });
      fireEvent.click(within(onSheet()).getByRole("button", { name: "Keenfolk: choose 1 language" }));
      expect(screen.getByRole("button", { name: "Show coach" })).toBeTruthy();
      expect(screen.getByRole("region", { name: "Choose languages" })).toBeTruthy();
    });

    it("with every choice made, a chosen skill's row explains it and unpicks nothing", async () => {
      const done = `${BASE}${pk({ "zz_brawler#5": ["athletics", "history"], "dup#insight": ["perception"] })}`;
      await hidden(done);
      expect(marked()).toEqual([]);
      expect(onSheet().querySelector('[data-choice-id][aria-pressed="true"]')).toBeNull();
      const before = stored().pk;
      expect(openDetail("athletics")).toBeTruthy();
      expect(stored().pk).toBe(before);
      // Asked for by its button, the rows pick again; pressed once more, they stop.
      fireEvent.click(choiceBtn(BRAWLER));
      expect(marked()).toContain("athletics:picked");
      fireEvent.click(choiceBtn(BRAWLER));
      expect(marked()).toEqual([]);
    });

    it("goes back to ordinary rows when the last choice is finished by hand, and a mis-pick is easy to undo", async () => {
      await hidden(`${BASE}${pk({ "dup#insight": ["perception"] })}`);
      fireEvent.click(rowBtn("Athletics"));
      fireEvent.click(rowBtn("History"));
      expect(marked()).toEqual([]);
      fireEvent.click(choiceBtn(BRAWLER));
      fireEvent.click(rowBtn("History"));
      expect(stored().pk).not.toContain("history");
      expect(activeTitle()).toBe(BRAWLER);
      fireEvent.click(rowBtn("Nature"));
      expect(marked()).toEqual([]);
    });

    it("can switch an unfinished choice off, and toggling the coach forgets what was asked for", async () => {
      await hidden(BASE);
      fireEvent.click(onSheet().querySelector('[data-choice-id="zz_brawler#5"]') as HTMLElement);
      expect(marked()).toEqual([]);
      fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
      hide();
      expect(activeTitle()).toBe(BRAWLER);
    });

    it("shows nothing to pick before a class is chosen", async () => {
      await hidden("/builder");
      expect(marked()).toEqual([]);
      expect(onSheet().querySelector("[data-choice-id]")).toBeNull();
    });

    it("a phone keeps its own buttons, and its sheet is read-only", async () => {
      phone();
      renderAt(BASE);
      await openOnPhone();
      fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
      expect(marked()).toEqual([]);
      expect(document.querySelector(".sheet-tools")).toBeNull();
    });
  });

  describe("beginner hints", () => {
    const tip = () => document.querySelector('[role="tooltip"]');
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    let focusSpy: { mockRestore: () => void } | undefined;
    afterEach(() => {
      vi.useRealTimers();
      focusSpy?.mockRestore();
      focusSpy = undefined;
    });
    // jsdom cannot tell keyboard focus from other focus, so say every focus is the keyboard's.
    const keyboardFocus = () => {
      const real = Element.prototype.matches;
      focusSpy = vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, q: string) {
        return q === ":focus-visible" ? true : real.call(this, q);
      });
    };

    it("leads with the hint when a skill or saving throw is opened", async () => {
      renderAt(BASE);
      await screen.findByLabelText("Character name");
      expect(openDetail("stealth").querySelector(".ab-pop-hint")!.textContent).toContain("Sneaking past guards or hiding without being noticed.");
      expect(openDetail("dexterity saving throw").querySelector(".ab-pop-hint")!.textContent).toContain("Diving out of the way of a fireball, a trap or a falling rock.");
    });

    it("a mouse press hides the hint, and focus that is not from the keyboard shows nothing", async () => {
      phone();
      renderAt(BASE);
      const panel = within(await openOnPhone());
      const btn = opt(panel.getByRole("group", { name: "Brawler: choose 2 skills" }), "Athletics");
      vi.useFakeTimers();
      fireEvent.pointerEnter(btn, { pointerType: "mouse" });
      wait(400);
      expect(tip()).not.toBeNull();
      fireEvent.pointerDown(btn, { pointerType: "mouse" });
      expect(tip()).toBeNull();
      // A press also cancels a hint that was still waiting to appear.
      fireEvent.pointerEnter(btn, { pointerType: "mouse" });
      wait(100);
      fireEvent.pointerDown(btn, { pointerType: "mouse" });
      wait(400);
      expect(tip()).toBeNull();
      const real = Element.prototype.matches;
      focusSpy = vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, q: string) {
        return q === ":focus-visible" ? false : real.call(this, q);
      });
      act(() => btn.focus());
      expect(tip()).toBeNull();
    });

    it("a skill pick button shows its hint on hover and focus", async () => {
      phone();
      renderAt(BASE);
      const panel = within(await openOnPhone());
      const brawler = panel.getByRole("group", { name: "Brawler: choose 2 skills" });
      const btn = opt(brawler, "Athletics");
      keyboardFocus();
      vi.useFakeTimers();
      fireEvent.mouseEnter(btn);
      fireEvent.pointerEnter(btn, { pointerType: "mouse" });
      wait(400);
      expect(tip()!.textContent).toContain("Raw muscle");
      expect(btn.getAttribute("aria-describedby")).toBe(tip()!.id);
      fireEvent.mouseLeave(btn);
      fireEvent.pointerLeave(btn, { pointerType: "mouse" });
      expect(tip()).toBeNull();
      act(() => btn.focus());
      expect(tip()!.textContent).toContain("Raw muscle");
      act(() => btn.blur());
      expect(tip()).toBeNull();
      // Languages have no hint.
      const lang = panel.getByRole("group", { name: "Keenfolk: choose 1 language" });
      act(() => opt(lang, "Common").focus());
      expect(tip()).toBeNull();
    });


    it("a click on the row still opens its pop-up alongside the hint handlers", async () => {
      renderAt(BASE);
      await screen.findByLabelText("Character name");
      const row = rowOf("Skills", "Stealth");
      fireEvent.pointerEnter(row, { pointerType: "mouse" });
      fireEvent.click(within(row).getByText("Stealth", { selector: ".prof-name" }));
      expect(document.querySelector(".explain-pop")).not.toBeNull();
    });

    it("taken and full options still show the hint but cannot be picked", async () => {
      phone();
      renderAt(BASE);
      const panel = within(await openOnPhone());
      const dup = panel.getByRole("group", { name: DUP });
      const insight = opt(dup, "Insight");
      expect(insight.getAttribute("aria-disabled")).toBe("true");
      vi.useFakeTimers();
      fireEvent.pointerEnter(insight, { pointerType: "mouse" });
      wait(400);
      expect(tip()!.textContent).toContain("Reading people");
      fireEvent.click(insight);
      expect(insight.getAttribute("aria-pressed")).toBe("false");
      expect(within(dup).getByText("0 of 1 picked")).toBeTruthy();
    });
  });
});

describe("the vitals row: hit points, hit dice, speed, size and senses", () => {
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const WITH_VITALS = {
    ...OPTIONS,
    classes: OPTIONS.classes.map((c) =>
      c.summary.id === "zz_brawler" ? { ...c, facts: [...(c.facts ?? []), { kind: "hitPointsPerLevel", amount: 1, level: 3, source: src("Late Hide") }] } : c,
    ),
    packs: [],
    species: [
      ...OPTIONS.species,
      {
        summary: sp("zz_stoutfolk", "Stoutfolk"),
        facts: [
          { kind: "speed", feet: 25, source: src("Speed") },
          { kind: "size", size: "small", source: src("Size") },
          { kind: "darkvision", feet: 60, source: src("Darkvision") },
        ],
      },
      {
        summary: sp("zz_hillstout", "Hillstout", "zz_stoutfolk"),
        facts: [
          { kind: "hitPointsPerLevel", amount: 1, source: src("Stout") },
          { kind: "speed", feet: 30, source: src("Fleet") },
        ],
      },
    ],
  };
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(WITH_VITALS))));
  });
  const explain = (what: string) => openDetail(what).textContent;

  it("shows hit points with their breakdown for a class, Constitution and no race bonus", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_stoutfolk&subrace=none&abp=8,8,14,8,8,8");
    await screen.findByLabelText("Character name");
    expect(boxOf("Hit points").textContent).toContain("12");
    expect(boxOf("Hit dice").textContent).toContain("1d10");
    expect([...boxOf("Hit points").querySelectorAll(".vit-main > .tags > .tag")].map((x) => x.textContent)).toEqual(["Brawler", "Constitution"]);
    expect(partsOf("hit points")).toEqual(["10 Brawler's hit die", "+2 Constitution"]);
  });

  it("adds a subrace's bonus hit points, tagged with the subrace in the race colour (a level 3 class fact does not count yet)", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_stoutfolk&subrace=zz_hillstout&abp=8,8,14,8,8,8");
    await screen.findByLabelText("Character name");
    expect(boxOf("Hit points").textContent).toContain("13");
    const tag = [...boxOf("Hit points").querySelectorAll(".tag")].find((x) => x.textContent === "Hillstout")!;
    expect(tag.classList.contains("st-race")).toBe(true);
    expect(partsOf("hit points")).toContain("+1 Hillstout (Stout)");
  });

  it("shows speed, size and darkvision from the race, with the subrace's speed replacing the race's", async () => {
    renderAt("/builder?race=zz_stoutfolk&subrace=zz_hillstout");
    await screen.findByLabelText("Character name");
    expect(boxOf("Speed").textContent).toContain("30 ft");
    expect(boxOf("Size").textContent).toContain("Small");
    expect(boxOf("Passive Perception").textContent).toContain("60 ft");
    expect(explain("speed")).toContain("Speed 30 ft, from Hillstout (replaces the Stoutfolk's 25 ft).");
    cleanup();
    closeAllPopups();
    renderAt("/builder?race=zz_stoutfolk&subrace=none");
    await screen.findByLabelText("Character name");
    expect(boxOf("Speed").textContent).toContain("25 ft");
    expect(explain("speed")).toContain("Speed 25 ft, from Stoutfolk.");
  });

  it("says what is missing: no class, no race, or nothing recorded", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(within(boxOf("Hit points")).getByText("Pick a class to see this.")).toBeTruthy();
    expect(within(boxOf("Speed")).getByText("Pick a race to see this.")).toBeTruthy();
    cleanup();
    renderAt("/builder?race=zz_rockfolk&subrace=none");
    await screen.findByLabelText("Character name");
    expect(within(boxOf("Speed")).getByText("Not recorded.")).toBeTruthy();
    expect(boxOf("Passive Perception").textContent).toContain("None");
  });

  it("says 'Not recorded' for a small value the picked race does not record, and shows nothing before the pick", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    for (const n of ["Size", "Darkvision", "Hit dice"]) expect(sheet().queryByRole("region", { name: n })).toBeNull();
    cleanup();
    renderAt("/builder?race=zz_rockfolk&subrace=none");
    await screen.findByLabelText("Character name");
    expect(boxOf("Size").textContent).toContain("Not recorded");
    cleanup();
    renderAt("/builder?race=zz_rockfolk&subrace=zz_dustfolk");
    await screen.findByLabelText("Character name");
    expect(boxOf("Darkvision").textContent).toContain("Not recorded");
  });

  it("fades at one level only, so nothing is faded twice over", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_stoutfolk&subrace=none&background=zz_hermit");
    await screen.findByLabelText("Character name");
    for (const slot of ["class", "race", "background"]) {
      fireEvent.mouseEnter(document.querySelector(`[data-slot="${slot}"]`)!);
      expect(document.querySelectorAll(".dim").length).toBeGreaterThan(0);
      expect(document.querySelectorAll(".dim .dim")).toHaveLength(0);
      fireEvent.mouseLeave(document.querySelector(`[data-slot="${slot}"]`)!);
    }
  });

  it("keeps a skill lit for the step that trains it before there are any scores", async () => {
    renderAt("/builder?background=zz_wayfarer&abm=manual");
    await screen.findByLabelText("Character name");
    fireEvent.mouseEnter(document.querySelector('[data-slot="background"]')!);
    expect(rowOf("Skills", "Insight").classList.contains("dim")).toBe(false);
    expect(rowOf("Skills", "Arcana").classList.contains("dim")).toBe(true);
  });

  it("explains the dots, naming the rarer marks only while one is shown", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    const legend = () => screen.getByRole("list", { name: "What the dots mean" }).textContent;
    expect(legend()).toContain("Filled dot: you are trained");
    expect(legend()).not.toContain("expertise");
    expect(document.querySelector(".prof-dot.expert")).toBeNull();
  });

  it("fades a vital number and the small value under it each by its own source", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_stoutfolk&subrace=none");
    await screen.findByLabelText("Character name");
    fireEvent.mouseEnter(document.querySelector('[data-slot="race"]')!);
    const passive = boxOf("Passive Perception");
    // Passive Perception owes nothing to the race, but the darkvision under it does: it must stay bright.
    expect(passive.classList.contains("dim")).toBe(false);
    expect(passive.querySelector(".vit-btn")!.classList.contains("dim")).toBe(true);
    expect(boxOf("Darkvision").classList.contains("dim")).toBe(false);
    // And the other way about: hit points come from the class, the speed from the race.
    fireEvent.mouseEnter(document.querySelector('[data-slot="class"]')!);
    expect(boxOf("Hit points").querySelector(".vit-btn")!.classList.contains("dim")).toBe(false);
    expect(boxOf("Darkvision").classList.contains("dim")).toBe(true);
    expect(boxOf("Speed").querySelector(".vit-btn")!.classList.contains("dim")).toBe(true);
  });

  it("shows passive Perception from the Perception total, without its fixed start", async () => {
    renderAt("/builder?abp=8,8,8,8,12,8");
    await screen.findByLabelText("Character name");
    expect(boxOf("Passive Perception").textContent).toContain("11");
    const opened = explain("passive perception");
    expect(opened).toContain("You notice things this well without looking. The DM compares it with how well something is hidden.");
    expect(opened).toContain("+1 Wisdom");
    expect(opened).not.toMatch(/10|everyone starts|How well you notice/);
  });

  it("previews hit points when a point-buy '+' on Constitution is hovered, and clears on leave", async () => {
    renderAt("/builder?class=zz_brawler&abp=8,8,9,8,8,8");
    await openAbilities();
    expect(boxOf("Hit points").textContent).toContain("9");
    const plus = sheet().getByRole("button", { name: "Increase Constitution" });
    fireEvent.mouseEnter(plus);
    expect(boxOf("Hit points").classList.contains("is-preview")).toBe(true);
    expect(boxOf("Hit points").textContent).toContain("10");
    expect(boxOf("Hit points").textContent).toContain("was 9");
    fireEvent.mouseLeave(plus);
    expect(boxOf("Hit points").classList.contains("is-preview")).toBe(false);
    expect(boxOf("Hit points").textContent).not.toContain("was");
  });

  it("previews the bonus when a subrace card is hovered", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_stoutfolk&abp=8,8,14,8,8,8");
    await openPick("Race");
    fireEvent.mouseEnter((await screen.findByRole("radio", { name: "Hillstout" })).closest(".b-card")!);
    expect(boxOf("Hit points").textContent).toContain("13");
    expect(boxOf("Hit points").textContent).toContain("was 12");
    expect(boxOf("Speed").textContent).toContain("was 25 ft");
  });
});

describe("the armour and weapons boxes", () => {
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const items = (title: string) => [...boxOf(title).querySelectorAll(".tool-list li")].map((li) => li.textContent);
  const weapon = (id: string, name: string, category: "simple" | "martial") => ({ id, documentKey: "phb-2014", name, category, kind: "melee", damageDice: "1d8", damageType: "slashing", range: null, properties: [] });
  const WEAPONS = { items: [weapon("zz_zorp-blade", "Zorp blade", "martial"), weapon("zz_brine-staff", "Brine staff", "simple")], page: 1, pageSize: 100, total: 2, totalPages: 1 };
  const WITH_TRAINING = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_warden", "Warden", { hitDice: "D10" }),
        savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null,
        facts: [
          { kind: "armorTraining", armor: "light", level: 1, source: src("Proficiencies") },
          { kind: "armorTraining", armor: "medium", level: 1, source: src("Proficiencies") },
          { kind: "armorTraining", armor: "shields", level: 1, source: src("Proficiencies") },
          { kind: "weaponTraining", category: "simple", level: 1, source: src("Proficiencies") },
          { kind: "weaponTraining", category: "martial", level: 1, source: src("Proficiencies") },
        ],
      },
      {
        summary: cls("zz_scholar", "Scholar", { hitDice: "D6" }),
        savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null,
        facts: [{ kind: "weaponTraining", category: "simple", level: 1, source: src("Proficiencies") }],
      },
    ],
    packs: [],
    species: [
      ...OPTIONS.species,
      { summary: sp("zz_stonefolk", "Stonefolk"), facts: [{ kind: "weaponTrainingSpecific", weaponId: null, name: "Zorp hammer", source: src("Stone Training") }] },
      { summary: sp("zz_hillstone", "Hillstone", "zz_stonefolk"), facts: [{ kind: "armorTraining", armor: "medium", source: src("Hill Armor Training") }, { kind: "armorTraining", armor: "heavy", source: src("Hill Armor Training") }] },
      {
        summary: sp("zz_leaffolk", "Leaffolk"),
        facts: [
          { kind: "weaponTrainingSpecific", weaponId: "zz_zorp-blade", name: "Zorp blade", source: src("Leaf Training") },
          { kind: "weaponTrainingSpecific", weaponId: "zz_brine-staff", name: "Brine staff", source: src("Leaf Training") },
        ],
      },
    ],
  };
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => new Response(JSON.stringify(String(url).startsWith("/api/rules/weapons") ? WEAPONS : WITH_TRAINING))),
    );
  });
  const explain = (what: string) => openDetail(what).textContent;

  it("lists a category once with both the class and the subrace as sources", async () => {
    renderAt("/builder?class=zz_warden&race=zz_stonefolk&subrace=zz_hillstone");
    await screen.findByLabelText("Character name");
    expect(items("Armour").map((t) => t?.replace(/Warden|Hillstone/g, "").trim())).toEqual(["Light armour", "Medium armour", "Heavy armour", "Shields"]);
    const medium = boxOf("Armour").querySelectorAll(".tool-list li")[1]!;
    const tags = [...medium.querySelectorAll(".tag")];
    expect(tags.map((t) => t.textContent)).toEqual(["Warden", "Hillstone"]);
    expect(tags[0]!.classList.contains("st-class")).toBe(true);
    expect(tags[1]!.classList.contains("st-race")).toBe(true);
    expect(explain("armour")).toContain("Medium armour (Warden, Proficiencies; Hillstone, Hill Armor Training)");
  });

  it("previews a list by marking only what is new and striking through what would go", async () => {
    renderAt("/builder?class=zz_scholar");
    await openPick("Race");
    const card = (await screen.findByRole("radio", { name: "Leaffolk" })).closest(".b-card")!;
    await waitFor(() => expect(items("Weapons")).toHaveLength(1));
    fireEvent.mouseEnter(card);
    const box = boxOf("Weapons");
    await waitFor(() => expect(box.querySelectorAll("li")).toHaveLength(3));
    // Only the real gain is marked: the staff is already covered by simple weapons, and the category itself was there.
    const added = [...box.querySelectorAll("li.is-added")];
    expect(added).toHaveLength(1);
    expect(added[0]!.textContent).toContain("new: Zorp blade");
    const covered = [...box.querySelectorAll("li")].find((li) => li.textContent!.includes("Brine staff"))!;
    expect(covered.classList.contains("is-covered")).toBe(true);
    expect(covered.textContent).not.toContain("new:");
    expect(box.classList.contains("is-list")).toBe(true);
    expect(box.querySelector(".was")).toBeNull();
    fireEvent.mouseLeave(card);
    expect(boxOf("Weapons").querySelector(".is-added")).toBeNull();
    fireEvent.click(radio("Leaffolk"));
    await waitFor(() => expect(items("Weapons")).toHaveLength(3));
    fireEvent.mouseEnter(radio("Stonefolk").closest(".b-card")!);
    const gone = [...boxOf("Weapons").querySelectorAll("li.is-removed")];
    expect(gone.map((li) => li.querySelector("s")!.textContent)).toContain("Zorp blade");
    expect(gone[0]!.textContent).toMatch(/^removed: /);
  });

  it("marks a specific weapon as already covered when the class has its whole category (once the weapons load)", async () => {
    renderAt("/builder?class=zz_warden&race=zz_leaffolk");
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(items("Weapons").join("|")).toContain("Zorp blade (already have: martial weapons)"));
    const li = [...boxOf("Weapons").querySelectorAll(".tool-list li")];
    expect(li.map((x) => x.textContent?.replace(/Warden|Leaffolk/g, ""))).toEqual([
      "Simple weapons",
      "Martial weapons",
      "Zorp blade (already have: martial weapons)",
      "Brine staff (already have: simple weapons)",
    ]);
    expect(li[2]!.classList.contains("is-covered")).toBe(true);
    expect(li[3]!.classList.contains("is-covered")).toBe(true);
    expect(explain("weapons")).toContain("already included in martial weapons");
  });

  it("covers only the weapons of a category the class has (simple but not martial)", async () => {
    renderAt("/builder?class=zz_scholar&race=zz_leaffolk");
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(items("Weapons")).toHaveLength(3));
    expect(items("Weapons").join("|")).toContain("Brine staff (already have: simple weapons)");
    expect(items("Weapons").join("|")).not.toContain("Zorp blade (already");
  });

  it("has no covered marks when the weapons cannot be loaded, and a specific weapon with no id is never covered", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).startsWith("/api/rules/weapons") ? new Response("nope", { status: 500 }) : new Response(JSON.stringify(WITH_TRAINING)))));
    renderAt("/builder?class=zz_warden&race=zz_leaffolk");
    await screen.findByLabelText("Character name");
    expect(items("Weapons").join("|")).toContain("Zorp blade");
    expect(items("Weapons").join("|")).not.toContain("already have");
    cleanup();
    closeAllPopups();
    renderAt("/builder?class=zz_warden&race=zz_stonefolk&subrace=none");
    await screen.findByLabelText("Character name");
    expect(items("Weapons").join("|")).toContain("Zorp hammer");
    expect(items("Weapons").join("|")).not.toContain("already have");
  });

  it("says what is missing: nothing picked, nothing recorded, or no training", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(within(boxOf("Armour")).getByText("Pick a class or race to see this.")).toBeTruthy();
    cleanup();
    renderAt("/builder?class=zz_wanderer");
    await screen.findByLabelText("Character name");
    expect(within(boxOf("Weapons")).getByText("Not recorded.")).toBeTruthy();
    cleanup();
    renderAt("/builder?class=zz_scholar");
    await screen.findByLabelText("Character name");
    expect(within(boxOf("Armour")).getByText("None.")).toBeTruthy();
    expect(within(boxOf("Armour")).queryByText("Not recorded.")).toBeNull();
  });
});

describe("the arrival of weapon categories", () => {
  it("does not make the Weapons box glow when the weapons finish loading", async () => {
    const weapon = { id: "zz_zorp-blade", documentKey: "phb-2014", name: "Zorp blade", category: "martial", kind: "melee", damageDice: "1d8", damageType: "slashing", range: null, properties: [] };
    const OPT = {
      ...OPTIONS,
      classes: [{ summary: cls("zz_warden2", "Warden"), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "weaponTraining", category: "martial", level: 1, source: src("Proficiencies") }] }],
      packs: [],
      species: [{ summary: sp("zz_leaf2", "Leaffolk"), facts: [{ kind: "weaponTrainingSpecific", weaponId: "zz_zorp-blade", name: "Zorp blade", source: src("Leaf Training") }] }],
    };
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).startsWith("/api/rules/weapons")) {
          await gate;
          return new Response(JSON.stringify({ items: [weapon], page: 1, pageSize: 100, total: 1, totalPages: 1 }));
        }
        return new Response(JSON.stringify(OPT));
      }),
    );
    renderAt("/builder?class=zz_warden2&race=zz_leaf2");
    await screen.findByLabelText("Character name");
    const box = sheet().getByRole("region", { name: "Weapons" }) as HTMLElement;
    expect(box.textContent).not.toContain("already have");
    release();
    await waitFor(() => expect(box.textContent).toContain("already have: martial weapons"));
    expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
  });
});

describe("equipment step", () => {
  const item = (name: string, quantity = 1, ref = "items", itemId: string | null = null) => ({ kind: "item", ref, itemId, name, quantity });
  const anyOf = (of: string, quantity = 1) => ({ kind: "anyOf", of, quantity });
  const weapon = (id: string, name: string, category: "simple" | "martial", kind = "melee") => ({ id, documentKey: "phb-2014", name, category, kind, damageDice: "1d8", damageType: "slashing", range: null, properties: [] });
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: 1 });
  const WEAPONS = page([weapon("zz_zorp-axe", "Zorp axe", "martial"), weapon("zz_zorp-bow", "Zorp bow", "martial", "ranged"), weapon("zz_brine-staff", "Brine staff", "simple")]);
  const ARMOR = page([{ dmOnly: false, id: "zz_zorp-plate", documentKey: "phb-2014", name: "Zorp plate", category: "heavy", acBase: 18, addsDexModifier: false, dexModifierCap: null, strengthRequired: null, stealthDisadvantage: false, acDisplay: "18" }]);
  const FOCUS = {
    data: { id: "zz_focus", documentKey: "phb-2014", name: "Zorp focus", itemCount: 2, dmOnly: false, description: "", items: [{ id: "zz_focus-orb", name: "Zorp orb" }, { id: "zz_focus-wand", name: "Zorp wand" }] },
    document: { key: "phb-2014", name: "PHB", displayName: "PHB", publisher: "x", author: null, gameSystem: "5e-2014", licenses: [], attribution: "x", copyrightNotice: null, url: null, publicationDate: null, origin: "private", visibility: "private" },
  };
  const shopItem = (id: string, name: string, category: string, costGp: number) => ({ id, documentKey: "phb-2014", name, category, costGp, weightLb: null, weaponId: category === "weapon" ? id : null, armorId: category === "armor" ? id : null });
  const SHOP_ITEMS = page([
    shopItem("zz_zorp-axe", "Zorp axe", "weapon", 10),
    shopItem("zz_zorp-plate", "Zorp plate", "armor", 100),
    shopItem("zz_glow-rope", "Glow rope", "adventuring-gear", 0.1),
    shopItem("zz_glow-pebble", "Glow pebble", "adventuring-gear", 0.05),
    shopItem("zz_free-thing", "Free thing", "adventuring-gear", 0),
    shopItem("zz_big-gem", "Big gem", "trade-good", 500),
  ]);
  const ODDMENTS = {
    data: { id: "zz_oddments", documentKey: "phb-2014", name: "Zorp oddments", category: "trinket", dice: "d100", dmOnly: false, description: null, columns: ["Oddment"], rows: [{ min: 1, max: 50, cells: ["A zorp thimble"] }, { min: 51, max: 100, cells: ["A zorp whistle"] }] },
    document: FOCUS.document,
  };
  const packFacts = [{ kind: "packContents", costGp: 7, entries: [item("Glowing pebble", 10), item("Zorp rope", 1)], source: src("Contents") }];
  const EQ = {
    ...OPTIONS,
    packs: [
      { summary: { id: "zz_zorp-pack", documentKey: "phb-2014", name: "Zorp pack", itemCount: 2 }, facts: packFacts },
      { summary: { id: "zz_bare-pack", documentKey: "phb-2014", name: "Bare pack", itemCount: 1 }, facts: null },
      { summary: { id: "zz_other-pack", documentKey: "zz-other", name: "Elsewhere pack", itemCount: 1 }, facts: packFacts },
      { summary: { id: "zz_focus", documentKey: "phb-2014", name: "Zorp focus", itemCount: 2 }, facts: null },
    ],
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_knight", "Zorp-knight", { hitDice: "D10" }),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [
          { kind: "armorTraining", armor: "light", level: 1, source: src("Proficiencies") },
          { kind: "weaponTraining", category: "simple", level: 1, source: src("Proficiencies") },
          {
            kind: "startingEquipment",
            options: [{ entries: [item("Zorp axe", 1, "weapons", "zz_zorp-axe")], ifProficient: true }, { entries: [anyOf("simpleWeapon")] }],
            level: 1,
            source: src("Equipment"),
          },
          { kind: "startingEquipment", options: [{ entries: [item("Zorp plate", 1, "armor", "zz_zorp-plate")], ifProficient: true }, { entries: [item("Zorp cloak")] }], level: 1, source: src("Equipment") },
          { kind: "startingEquipment", options: [{ entries: [item("Zorp pack", 1, "item_sets", "zz_zorp-pack")] }, { entries: [item("Bare pack", 1, "item_sets", "zz_bare-pack")] }], level: 1, source: src("Equipment") },
          { kind: "startingEquipment", options: [{ entries: [item("Zorp focus", 1, "item_sets", "zz_focus"), item("Zorp dagger", 2)] }], level: 1, source: src("Equipment") },
          { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: src("Starting Wealth") },
        ],
      },
      { summary: cls("zz_plain-class", "Plain-knight", { hitDice: "D8" }), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [{ kind: "tagline", text: "x" }] },
    ],
    backgrounds: [
      ...OPTIONS.backgrounds,
      {
        summary: bgSummary("zz_collector", "Zorp-collector"),
        facts: [{ kind: "startingEquipment", options: [{ entries: [item("Zorp charm")] }, { entries: [{ kind: "rollOnTable", tableId: "zz_oddments", name: "Oddment", quantity: 1 }] }], source: src("Equipment") }],
      },
      {
        summary: bgSummary("zz_gambler", "Zorp-gambler"),
        facts: [
          { kind: "toolChoice", count: 1, categories: ["gamingSet"], source: src("Tool Proficiencies") },
          { kind: "startingEquipment", options: [{ entries: [{ kind: "followsToolChoice", pick: 0 }, item("Zorp shovel")] }], source: src("Equipment") },
          { kind: "pouchGold", gp: 15, source: src("Equipment") },
        ],
      },
    ],
  };
  const stored = () => {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as { values: Record<string, string> }).values : {};
  };
  const eq = (o: Record<string, string[]>) => `&eq=${encodeURIComponent(Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${v.map(encodeURIComponent).join(",")}`).join(";"))}`;
  const BASE = "/builder?class=zz_knight&race=zz_skyfolk&background=zz_gambler";
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const lines = (title: string) => [...boxOf(title).querySelectorAll(".equip-list > li")].map((li) => li.textContent);
  const summary = (label: string) => stepBtn(label).querySelector(".step-sum")!.textContent!;
  const group = (panel: ReturnType<typeof within>, name: string, nth = 0) => panel.getAllByRole("group", { name })[nth]!;
  const optBtn = (g: HTMLElement, text: string) => within(g).getByRole("button", { name: new RegExp(text) }) as HTMLButtonElement;
  const questions = () => [...document.querySelectorAll<HTMLElement>(".eq-q")];
  const rowTexts = (list: HTMLElement) => [...list.querySelectorAll("button[aria-pressed]")].map((b) => b.textContent);
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        if (u.startsWith("/api/rules/items")) return new Response(JSON.stringify(SHOP_ITEMS));
        if (u.startsWith("/api/rules/roll-tables?")) return new Response(JSON.stringify(page([])));
        if (u.startsWith("/api/rules/roll-tables/zz_oddments")) return new Response(JSON.stringify(ODDMENTS));
        if (u.startsWith("/api/rules/item-sets/zz_focus")) return new Response(JSON.stringify(FOCUS));
        // A group that loads with fewer than two items stays a plain line.
        if (u.startsWith("/api/rules/item-sets/zz_bare-pack")) return new Response(JSON.stringify({ ...FOCUS, data: { ...FOCUS.data, id: "zz_bare-pack", name: "Bare pack", itemCount: 1, items: [{ id: "zz_bare-rope", name: "Zorp rope" }] } }));
        return new Response(JSON.stringify(EQ));
      }),
    );
  });
  const openEquipment = async () => {
    await screen.findByLabelText("Character name");
    if (stepBtn("Equipment").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Equipment"));
    return within(await screen.findByRole("region", { name: "Choose equipment" }));
  };

  it("is step 6 with its own colour, and opens", async () => {
    renderAt(BASE);
    await openEquipment();
    expect(stepBtn("Equipment").querySelector(".step-num")!.textContent).toBe("6");
    expect(stepBtn("Equipment").parentElement!.classList.contains("st-equipment")).toBe(true);
    expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
    const groups = questions();
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual(["Zorp-knight: Zorp axe or a simple weapon", "Zorp-knight: Zorp plate or Zorp cloak", "Zorp-knight: Zorp pack or Bare pack", "Zorp-knight: pick one of: Zorp focus", "Zorp-gambler: your items"]);
    // One plain question each, from what the options are, and no two alike. Where it comes from shows beside it.
    await waitFor(() => expect(questions().map((g) => g.querySelector("h3")!.textContent)).toEqual(["Which weapon do you want?", "Zorp plate or Zorp cloak?", "Zorp pack or Bare pack?", "Zorp focus: which one?", "Which tool do you want?"]));
    expect(groups[0]!.querySelector(".eq-from")!.textContent).toContain("Zorp-knight");
    expect(groups[0]!.classList.contains("st-class")).toBe(true);
    expect(groups[4]!.classList.contains("st-bg")).toBe(true);
    // The background group has nothing to choose, so it starts complete.
    expect(summary("Equipment")).toBe("1 of 5 chosen");
  });

  it("asks for a class and background first", async () => {
    renderAt("/builder?class=zz_plain-class");
    const panel = await openEquipment();
    expect(panel.getByText(/Pick your class and background first/)).toBeTruthy();
    expect(summary("Equipment")).toBe("After class and background");
    cleanup();
    renderAt("/builder?class=zz_plain-class&background=zz_gambler");
    const again = await openEquipment();
    expect(again.queryAllByRole("group", { name: /^Zorp-gambler/ }).length).toBe(1);
    expect(questions()).toHaveLength(1);
  });

  it("an option fills the Equipment box, the pick is stored, and choosing again swaps it", async () => {
    renderAt(BASE);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp plate or Zorp cloak");
    fireEvent.click(optBtn(g, "Zorp cloak"));
    expect(optBtn(g, "Zorp cloak").getAttribute("aria-pressed")).toBe("true");
    expect(stored().eq).toContain("zz_knight%233=1");
    expect(lines("Equipment").join("|")).toContain("Zorp cloak");
    fireEvent.click(optBtn(g, "Zorp cloak"));
    expect(lines("Equipment").join("|")).not.toContain("Zorp cloak");
  });

  it("an ifProficient option is unavailable without the training, with the reason, and aria-disabled", async () => {
    renderAt(BASE);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp axe or a simple weapon");
    // The class has simple weapons but not martial ones; the axe needs martial (once the weapons have loaded).
    await waitFor(() => expect(optBtn(g, "Zorp axe").getAttribute("aria-disabled")).toBe("true"));
    expect(optBtn(g, "Zorp axe").textContent).toContain("Needs training in martial weapons");
    fireEvent.click(optBtn(g, "Zorp axe"));
    expect(stored().eq).toBeUndefined();
    const armor = group(panel, "Zorp-knight: Zorp plate or Zorp cloak");
    await waitFor(() => expect(optBtn(armor, "Zorp plate").getAttribute("aria-disabled")).toBe("true"));
    expect(optBtn(armor, "Zorp plate").textContent).toContain("heavy armour");
  });

  it("a sub-pick under the chosen option fills the box; the step is done when every group and pick is made", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1", "0:zz_brine-staff"], "zz_knight#3": ["1"], "zz_knight#4": ["0"] })}`);
    const panel = await openEquipment();
    expect(summary("Equipment")).toBe("4 of 5 chosen");
    // The single-option group with a focus: pick one of the group's items (loaded from its item set).
    const focus = group(panel, "Zorp-knight: pick one of: Zorp focus");
    const list = within(await within(focus).findByRole("group", { name: "Zorp focus" }));
    expect(stepBtn("Equipment").classList.contains("is-done")).toBe(false);
    fireEvent.click(list.getByRole("button", { name: "Zorp wand" }));
    expect(lines("Equipment").join("|")).toContain("Zorp wand");
    expect(lines("Equipment").join("|")).toContain("2 × Zorp dagger");
    expect(lines("Equipment").join("|")).toContain("Brine staff");
    // What needs no choosing is one line, without stat lines; the group with a tool to change still asks about that.
    expect(panel.getByText(/^You also get:/).textContent).toBe("You also get: 2 × Zorp dagger, Zorp shovel, 15 gp.");
    await waitFor(() => expect(summary("Equipment")).toBe("All chosen"));
    expect(stepBtn("Equipment").classList.contains("is-done")).toBe(true);
  });

  it("picking a weapon with the first option's sub-pick lists only the weapons of that kind", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1"] })}`);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp axe or a simple weapon");
    const list = await within(g).findByRole("group", { name: "Simple weapon" });
    expect(rowTexts(list)).toEqual(["Brine staff Simple melee · 1d8 slashing"]);
    fireEvent.click(within(list).getByRole("button", { name: /Brine staff/ }));
    expect(stored().eq).toContain("0%3Azz_brine-staff");
    expect(lines("Equipment").join("|")).toContain("Brine staff");
  });

  it("with two weapons to pick, a pick stays in the list it was made in", async () => {
    const two = { ...EQ, classes: EQ.classes.map((c) => (c.summary.id !== "zz_knight" ? c : { ...c, facts: (c.facts as { kind: string; options?: unknown[] }[]).map((f) => (f.kind === "startingEquipment" && JSON.stringify(f).includes("simpleWeapon") ? { ...f, options: [f.options![0], { entries: [anyOf("simpleWeapon", 2)] }] } : f)) })) };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        if (u.startsWith("/api/rules/item-sets/zz_focus")) return new Response(JSON.stringify(FOCUS));
        return new Response(JSON.stringify(two));
      }),
    );
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1"] })}`);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp axe or 2 simple weapons");
    const first = () => within(g).getByRole("group", { name: "First simple weapon" });
    const second = await within(g).findByRole("group", { name: "Second simple weapon" });
    fireEvent.click(within(second).getByRole("button", { name: /Brine staff/ }));
    await waitFor(() => expect(stored().eq).toContain("1,0.1%3Azz_brine-staff"));
    expect(within(first()).getByRole("button", { name: /Brine staff/ }).getAttribute("aria-pressed")).toBe("false");
    expect(within(second).getByRole("button", { name: /Brine staff/ }).getAttribute("aria-pressed")).toBe("true");
    // The same weapon may be picked twice.
    fireEvent.click(within(first()).getByRole("button", { name: /Brine staff/ }));
    await waitFor(() => expect(lines("Equipment").join("|")).toContain("2 × Brine staff"));
  });

  it("says so when the weapons list cannot be loaded, and the step stays unfinished", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response("{}", { status: 500 });
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        if (u.startsWith("/api/rules/item-sets/zz_focus")) return new Response(JSON.stringify(FOCUS));
        return new Response(JSON.stringify(EQ));
      }),
    );
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1"] })}`);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp axe or a simple weapon");
    await waitFor(() => expect(within(g).getByRole("alert").textContent).toContain("The weapons list could not be loaded. Reload the page to try again."));
    expect(within(g).queryByText(/Loading the list/)).toBeNull();
    expect(summary("Equipment")).not.toBe("All chosen");
    // Other groups are still to choose, but the bar says only to reload, and leads to the group that failed.
    const main = document.querySelector(".nextbar-main") as HTMLButtonElement;
    expect(main.textContent).toBe("Reload: a list did not load");
    fireEvent.click(main);
    expect(document.activeElement).toBe(g);
  });

  it("says so when an item-set group cannot be loaded, and does not turn it into a plain line", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        if (u.startsWith("/api/rules/item-sets/zz_focus")) return new Response("{}", { status: 500 });
        return new Response(JSON.stringify(EQ));
      }),
    );
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1", "0:zz_brine-staff"], "zz_knight#3": ["1"], "zz_knight#4": ["0"] })}`);
    const panel = await openEquipment();
    const focus = group(panel, "Zorp-knight: pick one of: Zorp focus");
    await waitFor(() => expect(within(focus).getByRole("alert").textContent).toContain("could not be loaded. Reload the page to try again."));
    expect(summary("Equipment")).toBe("4 of 5 chosen");
    expect(stepBtn("Equipment").classList.contains("is-done")).toBe(false);
  });

  it("the Background tool becomes the equipment item, shows where it comes from when not picked, and can be changed here", async () => {
    renderAt(`${BASE}&pk=${encodeURIComponent("zz_gambler#0=Dice set")}`);
    const panel = await openEquipment();
    await waitFor(() => expect(lines("Equipment").join("|")).toContain("Dice set"));
    const bg = group(panel, "Zorp-gambler: your items");
    const list = within(await within(bg).findByRole("group", { name: /Dice set comes from your Background pick/ }));
    expect(list.getByRole("button", { name: "Dice set (your Background pick)" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(list.getByRole("button", { name: "Playing card set" }));
    expect(lines("Equipment").join("|")).toContain("Playing card set");
    expect(lines("Equipment").join("|")).not.toContain("Dice set");
    expect(stored().pk).toContain("Dice");
    cleanup();
    localStorage.clear();
    renderAt(BASE);
    await openEquipment();
    await waitFor(() => expect(lines("Equipment").join("|")).toContain("The tool you pick in the Background step"));
  });

  it("shows pouch gold as a line with its tag", async () => {
    renderAt(BASE);
    await openEquipment();
    // The line is the amount, then the background's tag.
    await waitFor(() => expect(lines("Equipment")).toContain("15 gpZorp-gambler"));
    expect(boxOf("Equipment").querySelector(".st-bg")).toBeTruthy();
  });

  it("a pack is one line that opens to its contents with quantities, and one without recorded contents does not open", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#4": ["0"] })}`);
    await openEquipment();
    const toggle = await within(boxOf("Equipment")).findByRole("button", { name: /Zorp pack/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(within(boxOf("Equipment")).queryByText("10 × Glowing pebble")).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(within(boxOf("Equipment")).getByText("10 × Glowing pebble")).toBeTruthy();
    expect(within(boxOf("Equipment")).getByText("Zorp rope")).toBeTruthy();
    fireEvent.click(toggle);
    expect(within(boxOf("Equipment")).queryByText("10 × Glowing pebble")).toBeNull();
    // The other pack has no contents recorded: a plain line.
    cleanup();
    localStorage.clear();
    renderAt(`${BASE}${eq({ "zz_knight#4": ["1"] })}`);
    await openEquipment();
    await waitFor(() => expect(lines("Equipment").join("|")).toContain("Bare pack"));
    expect(within(boxOf("Equipment")).queryByRole("button", { name: /Bare pack/ })).toBeNull();
    expect(lines("Equipment").join("|")).toContain("Bare pack");
  });

  it("shows an invalid pick, keeps it, and does not give its items", async () => {
    // Option 9 does not exist; the axe option needs martial training the class lacks.
    renderAt(`${BASE}${eq({ "zz_knight#2": ["0", "0:zz_zorp-axe"], "zz_knight#3": ["9"] })}`);
    const panel = await openEquipment();
    await waitFor(() => expect(panel.getAllByRole("alert").length).toBe(2));
    const texts = panel.getAllByRole("alert").map((a) => a.textContent);
    expect(texts.join("|")).toContain("Needs training in martial weapons");
    expect(texts.join("|")).toContain("not one of the options any more");
    expect(lines("Equipment").join("|")).not.toContain("Zorp axe");
    const g = group(panel, "Zorp-knight: Zorp axe or a simple weapon");
    expect(optBtn(g, "Zorp axe").getAttribute("aria-pressed")).toBe("true");
    // Still stored, never dropped.
    expect(stored().eq).toContain("zz_knight%232=0");
    expect(summary("Equipment")).not.toBe("All chosen");
  });

  it("folds a list to the picked row, with Change to see the rest; pressing the picked row puts it back", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1"] })}`);
    const panel = await openEquipment();
    const list = await within(group(panel, "Zorp-knight: Zorp axe or a simple weapon")).findByRole("group", { name: "Simple weapon" });
    const row = () => within(list).getByRole("button", { name: /Brine staff/ });
    const folded = (el: Element) => el.closest("[inert]") !== null;
    expect(within(list).queryByRole("button", { name: /^Change/ })).toBeNull();
    fireEvent.click(row());
    const change = within(list).getByRole("button", { name: "Change simple weapon" });
    expect(change.getAttribute("aria-expanded")).toBe("false");
    expect(folded(row())).toBe(false);
    fireEvent.click(change);
    expect(change.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(row());
    fireEvent.click(row());
    expect(stored().eq).not.toContain("brine");
    expect(within(list).queryByRole("button", { name: /^Change/ })).toBeNull();
  });

  it("keeps a weapon that is no longer a choice, says so, and lets it be replaced", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1", "0:zz_zorp-axe"] })}`);
    const panel = await openEquipment();
    const g = group(panel, "Zorp-knight: Zorp axe or a simple weapon");
    await waitFor(() => expect(within(g).getByRole("alert").textContent).toContain("not one of the choices any more"));
    expect(within(g).getByRole("button", { name: /not available any more/ }).getAttribute("aria-pressed")).toBe("true");
    expect(stored().eq).toContain("zz_zorp-axe");
    const staff = within(g).getByRole("button", { name: /Brine staff/ });
    expect(staff.closest("[inert]")).toBeNull();
    fireEvent.click(staff);
    expect(stored().eq).toContain("zz_brine-staff");
    expect(within(g).queryByRole("alert")).toBeNull();
  });

  it("puts each question on the sheet as one line of buttons with the coach hidden, above the lower boxes, and opens at the choice asked for", async () => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    renderAt(`${BASE}${eq({ "zz_knight#2": ["1", "0:zz_brine-staff"] })}`);
    await screen.findByLabelText("Character name");
    const pending = () => boxOf("Equipment").querySelector(".prof-pending") as HTMLElement;
    await waitFor(() => expect(pending().textContent).toContain("Zorp plate or Zorp cloak"));
    fireEvent.click(within(pending()).getByRole("button", { name: "Zorp-knight: Zorp plate or Zorp cloak" }));
    const picker = screen.getByRole("region", { name: "Choose equipment" });
    expect(document.activeElement).toBe(within(picker).getByRole("group", { name: "Zorp-knight: Zorp plate or Zorp cloak" }));
    // Across the whole sheet, above the lower boxes, not inside the Equipment box.
    expect(boxOf("Equipment").contains(picker)).toBe(false);
    expect(picker.closest(".pick-fold")!.nextElementSibling!.classList.contains("low")).toBe(true);
    // No questions: the group's title labels its line, and a picked list stays open.
    const q = within(picker).getByRole("group", { name: "Zorp-knight: Zorp axe or a simple weapon" });
    expect(q.querySelector("h3")!.textContent).toBe("Zorp-knight: Zorp axe or a simple weapon");
    expect(picker.textContent).not.toContain("do you want");
    expect(within(q).getByRole("button", { name: /Brine staff/ }).closest("[inert]")).toBeNull();
    expect(within(q).queryByRole("button", { name: /^Change/ })).toBeNull();
  });

  it("removes only the picks of groups that no longer exist", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#3": ["1"], "zz_gone#1": ["0"] })}`);
    await openEquipment();
    await waitFor(() => expect(stored().eq).not.toContain("zz_gone"));
    expect(stored().eq).toContain("zz_knight%233=1");
  });

  it("lists what is still to choose on the sheet, and its button opens the step", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Equipment"));
    fireEvent.click(stepBtn("Equipment"));
    expect(screen.queryByRole("region", { name: "Choose equipment" })).toBeNull();
    await waitFor(() => expect(boxOf("Equipment").querySelector(".prof-pending")?.textContent).toContain("Zorp-knight: Zorp axe or a simple weapon"));
    const pending = boxOf("Equipment").querySelector(".prof-pending")!;
    fireEvent.click(within(pending as HTMLElement).getAllByRole("button")[0]!);
    expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
  });

  it("explains where the equipment comes from", async () => {
    renderAt(`${BASE}${eq({ "zz_knight#3": ["1"] })}`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(boxOf("Equipment").textContent).toContain("Zorp cloak"));
    openDetail("equipment");
    expect((await screen.findByRole("region", { name: "Where equipment comes from" })).textContent).toContain("Zorp cloak (Zorp-knight, Equipment)");
  });

  describe("stat lines", () => {
    const armor = (id: string, name: string, category: string, acBase: number, addsDexModifier: boolean, dexModifierCap: number | null) => ({ dmOnly: false, id, documentKey: "phb-2014", name, category, acBase, addsDexModifier, dexModifierCap, strengthRequired: null, stealthDisadvantage: false, acDisplay: "" });
    const STATS_ARMOR = page([armor("zz_zorp-vest", "Zorp vest", "light", 11, true, null), armor("zz_zorp-buckler", "Zorp buckler", "shield", 2, false, null)]);
    const STATS = {
      ...EQ,
      classes: [
        ...EQ.classes,
        {
          summary: cls("zz_stat-knight", "Stat-knight", { hitDice: "D10" }),
          savingThrows: [],
          primaryAbilities: [],
          primaryAbilitiesJoin: null,
          facts: [
            { kind: "startingEquipment", options: [{ entries: [item("Zorp vest", 1, "armor", "zz_zorp-vest"), item("Zorp buckler", 1, "armor", "zz_zorp-buckler"), item("Zorp axe", 1, "weapons", "zz_zorp-axe"), item("Zorp cloak")] }], level: 1, source: src("Equipment") },
            { kind: "startingEquipment", options: [{ entries: [item("Zorp axe", 1, "weapons", "zz_zorp-axe")] }, { entries: [item("Zorp cloak")] }], level: 1, source: src("Equipment") },
            { kind: "startingEquipment", options: [{ entries: [anyOf("simpleWeapon")] }, { entries: [item("Zorp cloak")] }], level: 1, source: src("Equipment") },
          ],
        },
      ],
    };
    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          const u = String(url);
          if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
          if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(STATS_ARMOR));
          return new Response(JSON.stringify(STATS));
        }),
      );
    });
    const URL_ = "/builder?class=zz_stat-knight&race=zz_skyfolk&background=zz_gambler";

    it("gathers what needs no choosing into one line, without stat lines", async () => {
      renderAt(URL_);
      const panel = await openEquipment();
      await waitFor(() => expect(panel.getByText(/^You also get:/).textContent).toBe("You also get: Zorp vest, Zorp buckler, Zorp axe, Zorp cloak, Zorp shovel, 15 gp."));
    });

    it("shows the stats on an option button", async () => {
      renderAt(URL_);
      const panel = await openEquipment();
      const g = group(panel, "Stat-knight: Zorp axe or Zorp cloak");
      // No scores are set yet, so the weapon shows its own stat line; an item with no record shows nothing.
      await waitFor(() => expect(optBtn(g, "Zorp axe").textContent).toBe("Zorp axe Martial melee · 1d8 slashing"));
      expect(optBtn(g, "Zorp cloak").textContent).toBe("Zorp cloak");
    });

    it("shows what this character would roll with each weapon once scores are set, exactly as the sheet shows it after the pick", async () => {
      renderAt(`${URL_}&abp=15,14,13,12,10,8${eq({ "zz_stat-knight#2": ["0"] })}`);
      const panel = await openEquipment();
      const g = group(panel, "Stat-knight: a simple weapon or Zorp cloak");
      const row = await within(g).findByRole("button", { name: /Brine staff/ });
      const figure = row.querySelector(".eq-fig")!.textContent!;
      expect(figure).toMatch(/^[+−]\d to hit, 1d8.* slashing$/);
      fireEvent.click(row);
      const attack = [...boxOf("Attacks").querySelectorAll("li")].find((li) => li.textContent!.includes("Brine staff"))!;
      expect(`${attack.querySelector(".atk-bonus")!.textContent} to hit, ${attack.querySelector(".atk-damage")!.textContent}`).toBe(figure);
    });

    it("shows the Armour Class armour would give, exactly as the sheet shows it after the pick", async () => {
      const facts = { kind: "startingEquipment", options: [{ entries: [item("Zorp vest", 1, "armor", "zz_zorp-vest")] }, { entries: [item("Zorp cloak")] }], level: 1, source: src("Equipment") };
      const trained = { kind: "armorTraining", armor: "light", level: 1, source: src("Proficiencies") };
      let training = [trained];
      const armoured = () => ({ ...STATS, classes: STATS.classes.map((c) => (c.summary.id !== "zz_stat-knight" ? c : { ...c, facts: [...training, facts] })) });
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          const u = String(url);
          if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
          if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(STATS_ARMOR));
          return new Response(JSON.stringify(armoured()));
        }),
      );
      renderAt(`${URL_}&abp=15,14,13,12,10,8`);
      const panel = await openEquipment();
      const vest = () => optBtn(group(panel, "Stat-knight: Zorp vest or Zorp cloak"), "Zorp vest");
      await waitFor(() => expect(vest().textContent).toMatch(/Armour Class \d+/));
      const figure = vest().querySelector(".eq-fig")!.textContent!;
      fireEvent.click(vest());
      expect(figure).toMatch(/^Armour Class \d+$/);
      expect(document.querySelector('[data-key="armorClass"]')!.textContent).toContain(figure.replace("Armour Class ", ""));
      // Untrained armour is not put on for the player, so the row says the figure is for wearing it.
      cleanup();
      localStorage.clear();
      training = [];
      renderAt(`${URL_}&abp=15,14,13,12,10,8`);
      await openEquipment();
      await waitFor(() => expect(document.querySelector(".eq-fig")?.textContent).toMatch(/^Armour Class \d+ if you wear it$/));
    });

    it("shows the figures or stats in a weapon list without changing the stored pick", async () => {
      renderAt(`${URL_}${eq({ "zz_stat-knight#2": ["0"] })}`);
      const panel = await openEquipment();
      const list = await within(group(panel, "Stat-knight: a simple weapon or Zorp cloak")).findByRole("group", { name: "Simple weapon" });
      expect(rowTexts(list)).toEqual(["Brine staff Simple melee · 1d8 slashing"]);
      fireEvent.click(within(list).getByRole("button", { name: /Brine staff/ }));
      expect(lines("Equipment").join("|")).toContain("Brine staff — Simple melee · 1d8 slashing");
      expect(stored().eq).toContain("0%3Azz_brine-staff");
    });

    it("shows the stats on the Equipment box lines", async () => {
      renderAt(`${URL_}${eq({ "zz_stat-knight#1": ["1"] })}`);
      await screen.findByLabelText("Character name");
      await waitFor(() => expect(lines("Equipment").some((l) => l!.includes("Zorp vest — Light · AC 11 + Dex"))).toBe(true));
      const text = lines("Equipment");
      expect(text.some((l) => l!.includes("Zorp buckler — Shield · +2 AC"))).toBe(true);
      expect(text.some((l) => l!.includes("Zorp axe — Martial melee · 1d8 slashing"))).toBe(true);
      expect(text.find((l) => l!.includes("Zorp cloak"))).not.toContain("—");
    });
  });

  describe("a roll on a table", () => {
    const ROLL = "/builder?class=zz_knight&race=zz_skyfolk&background=zz_collector";
    const tableCalls = () => (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter((c) => String(c[0]).startsWith("/api/rules/roll-tables/"));
    const chosen = () => eq({ "zz_collector#0": ["1"] });
    afterEach(() => vi.restoreAllMocks());

    it("fetches the table only for a background that rolls on it", async () => {
      renderAt(BASE);
      await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp shovel"));
      expect(tableCalls()).toHaveLength(0);
    });

    it("rolls the table's die, shows the result, puts its text on the sheet and asks before rolling again", async () => {
      vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(((arr: Uint32Array) => {
        arr[0] = 36;
        return arr;
      }) as never);
      renderAt(ROLL);
      const panel = await openEquipment();
      fireEvent.click(panel.getByRole("button", { name: /Roll for an oddment/ }));
      fireEvent.click(await panel.findByRole("button", { name: "Roll d100" }));
      expect(decodeURIComponent(stored().eq!)).toContain("0.0:37");
      expect(panel.getByText(/You rolled 37/).textContent).toBe("You rolled 37: A zorp thimble");
      expect(lines("Equipment").join("|")).toContain("A zorp thimble");
      openDetail("equipment");
      expect((await screen.findByRole("region", { name: "Where equipment comes from" })).textContent).toContain("rolled 37 on the Zorp oddments table");
      fireEvent.click(panel.getByRole("button", { name: "Roll again" }));
      expect(panel.getByText("Clear roll?")).toBeTruthy();
    });

    it("keeps the roll when the choice is put back or changed, and glows on leaving the background", async () => {
      renderAt(`${ROLL}${eq({ "zz_collector#0": ["1", "0.0:37"] })}`);
      const panel = await openEquipment();
      expect((await panel.findByText(/You rolled 37/)).textContent).toBe("You rolled 37: A zorp thimble");
      fireEvent.click(panel.getByRole("button", { name: /Zorp charm/ }));
      expect(lines("Equipment").join("|")).not.toContain("thimble");
      fireEvent.click(panel.getByRole("button", { name: /Roll for an oddment/ }));
      fireEvent.click(panel.getByRole("button", { name: /Roll for an oddment/ }));
      expect(lines("Equipment").join("|")).not.toContain("thimble");
      fireEvent.click(panel.getByRole("button", { name: /Roll for an oddment/ }));
      expect(panel.getByText(/You rolled 37/)).toBeTruthy();
    });

    it("glows on leaving a background that rolls, since that is the player's change", async () => {
      renderAt(`${ROLL}${eq({ "zz_collector#0": ["1", "0.0:37"] })}`);
      await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("A zorp thimble"));
      expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
      fireEvent.click(stepBtn("Background"));
      fireEvent.click(radio("Hermit"));
      await waitFor(() => expect(document.querySelector(".glow-a, .glow-b")).toBeTruthy());
    });

    it("takes a typed roll in range and refuses one outside it", async () => {
      renderAt(`${ROLL}${chosen()}`);
      const panel = await openEquipment();
      await panel.findByRole("button", { name: "Type a roll" });
      let input = rollField(panel);
      const live = document.querySelector(".roll-result")!;
      expect(live.getAttribute("aria-live")).toBe("polite");
      expect(live.textContent).toBe("");
      fireEvent.change(input, { target: { value: "101" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this roll" }));
      expect(panel.getByRole("alert").textContent).toBe("Type a whole number from 1 to 100.");
      input = rollField(panel);
      fireEvent.change(input, { target: { value: "88" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this roll" }));
      expect(lines("Equipment").join("|")).toContain("A zorp whistle");
      expect(live.textContent).toBe("You rolled 88: A zorp whistle");
    });

    it("says so when the table cannot be loaded, and keeps the number", async () => {
      vi.stubGlobal("fetch", vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/roll-tables?")) return new Response(JSON.stringify(page([])));
        if (u.startsWith("/api/rules/roll-tables")) return new Response("{}", { status: 500 });
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        return new Response(JSON.stringify(EQ));
      }));
      renderAt(`${ROLL}${eq({ "zz_collector#0": ["1", "0.0:12"] })}`);
      const panel = await openEquipment();
      expect((await panel.findByText(/The list for Oddment could not be loaded/)).textContent).toContain("Reload the page");
      expect(lines("Equipment").join("|")).toContain("Oddment (rolled 12)");
      expect(decodeURIComponent(stored().eq ?? "")).toContain("0.0:12");
    });
  });

  describe("the free trinket", () => {
    const LIST = page([{ id: "zz_oddments", documentKey: "phb-2014", name: "Zorp oddments", category: "trinket", dice: "d100" }]);
    const mockTables = (list: () => Response, one: () => Response = () => new Response(JSON.stringify(ODDMENTS))) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          const u = String(url);
          if (u.startsWith("/api/rules/roll-tables?")) return list();
          if (u.startsWith("/api/rules/roll-tables/")) return one();
          if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
          if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
          if (u.startsWith("/api/rules/items")) return new Response(JSON.stringify(SHOP_ITEMS));
          return new Response(JSON.stringify(EQ));
        }),
      );
    const found = () => new Response(JSON.stringify(LIST));
    beforeEach(() => mockTables(found));
    const section = async () => within(await screen.findByRole("region", { name: "Free trinket (optional)" }));
    const typeRoll = (s: Awaited<ReturnType<typeof section>>, value: string) => {
      fireEvent.change(rollField(s), { target: { value } });
      fireEvent.click(s.getByRole("button", { name: "Use this roll" }));
    };

    it("is offered with the equipment, goes on the sheet with its tag, and does not change the step's count", async () => {
      renderAt(BASE);
      await openEquipment();
      const s = await section();
      expect(s.getByText("You can also have a free trinket (optional)")).toBeTruthy();
      const before = summary("Equipment");
      const pending = boxOf("Equipment").querySelector(".prof-pending")!.textContent;
      expect(s.queryByRole("button", { name: "No trinket" })).toBeNull();
      typeRoll(s, "37");
      expect(stored().tk).toBe("37");
      expect(lines("Equipment")).toContain("A zorp thimbleFree trinket");
      expect(s.getByText("Your trinket: A zorp thimble").getAttribute("aria-live")).toBe("polite");
      expect(summary("Equipment")).toBe(before);
      expect(boxOf("Equipment").querySelector(".prof-pending")!.textContent).toBe(pending);
      openDetail("equipment");
      expect((await screen.findByRole("region", { name: "Where equipment comes from" })).textContent).toContain("A zorp thimble (Free trinket; rolled 37 on the Zorp oddments table)");
      fireEvent.click(s.getByRole("button", { name: "Roll again" }));
      expect(s.getByText("Clear roll?")).toBeTruthy();
    });

    const footOffer = () => within(document.querySelector(".nextbar") as HTMLElement).queryByRole("button", { name: "Add a free trinket (optional)" });
    const trinketSection = () => screen.getByRole("region", { name: "Free trinket (optional)" });

    it("asks about rolling again over its button, and a typed roll answers the question", async () => {
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      const result = () => trinketSection().querySelector(".roll-result")!.textContent;
      const before = result();
      const ask = () => fireEvent.click(s.getByRole("button", { name: "Roll again" }));
      const asked = () => s.queryByRole("group", { name: "Confirm roll again" });
      const backOnButton = () => waitFor(() => expect(document.activeElement).toBe(s.getByRole("button", { name: "Roll again" })));
      ask();
      expect(within(asked()!).getByText("Clear roll?")).toBeTruthy();
      expect(document.activeElement).toBe(s.getByRole("button", { name: "Yes, roll again" }));
      expect(document.querySelector<HTMLElement>(".free-trinket .b-again > button")!.style.visibility).toBe("hidden");
      expect(result()).toBe(before);
      fireEvent.keyDown(asked()!, { key: "Escape" });
      await backOnButton();
      expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
      ask();
      fireEvent.click(within(asked()!).getByRole("button", { name: "Cancel" }));
      await backOnButton();
      expect(stored().tk).toBe("37");
      ask();
      typeRoll(s, "88");
      expect(asked()).toBeNull();
      await backOnButton();
      expect(stored().tk).toBe("88");
    });

    it("is one quiet line at the very end of the step, in both modes, with no field until asked for", async () => {
      renderAt(BASE);
      await openEquipment();
      const s = await section();
      const last = () => screen.getByRole("region", { name: "Choose equipment" }).lastElementChild;
      expect(last()).toBe(trinketSection());
      expect(document.querySelectorAll(".free-trinket")).toHaveLength(1);
      expect(s.queryByRole("textbox")).toBeNull();
      expect(s.getByRole("button", { name: "Type a roll" }).getAttribute("aria-expanded")).toBe("false");
      typeRoll(s, "37");
      await waitFor(() => expect(s.queryByRole("textbox")).toBeNull());
      expect(s.getByRole("button", { name: "Roll again" })).toBeTruthy();
      expect(document.activeElement).toBe(s.getByRole("button", { name: "Type a roll" }));
      fireEvent.click(s.getByRole("button", { name: "No trinket" }));
      expect(s.getByText("You can also have a free trinket (optional)")).toBeTruthy();
      cleanup();
      renderAt(`${BASE}&gm=1&gr=t.11`);
      await openEquipment();
      await section();
      await waitFor(() => expect(document.querySelector(".shop")).toBeTruthy());
      expect(last()).toBe(trinketSection());
    });

    it("is last in the sheet's picker too", async () => {
      localStorage.setItem("table-forge.builder.coach", "hidden");
      renderAt(BASE);
      await screen.findByLabelText("Character name");
      fireEvent.click(screen.getByRole("button", { name: "Change equipment" }));
      await section();
      expect(document.querySelector(".picker-body")!.lastElementChild).toBe(trinketSection());
    });

    it("is offered at the foot only once the step's own choices are made, and never counts as one of them", async () => {
      renderAt(`${BASE}&gm=1`);
      const panel = await openEquipment();
      const s = await section();
      expect(footOffer()).toBeNull();
      fireEvent.change(panel.getByLabelText(/Or type in your own roll as gold/), { target: { value: "110" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this gold" }));
      const main = document.querySelector(".nextbar-main")!.textContent;
      expect(stepBtn("Equipment").textContent).toContain("(done)");
      fireEvent.click(footOffer()!);
      expect(document.activeElement).toBe(trinketSection());
      typeRoll(s, "37");
      expect(footOffer()).toBeNull();
      expect(document.querySelector(".nextbar-main")!.textContent).toBe(main);
      expect(stepBtn("Equipment").textContent).toContain("(done)");
    });

    it("keeps its offer beside Finish once every step is done", async () => {
      renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_hermit&abp=15,14,13,12,10,8&pk=${encodeURIComponent("zz_hermit#0=Elvish")}&sp=${encodeURIComponent("zz_mystic%23cantrips=zz_one,zz_two,zz_three")}`);
      await screen.findByLabelText("Character name");
      await openEquipment();
      await section();
      expect(document.querySelector(".nextbar-main")!.textContent).toBe("Finish");
      expect(footOffer()!.classList.contains("nextbar-skip")).toBe(true);
    });

    it("is offered at the foot when the equipment leaves nothing to choose", async () => {
      renderAt("/builder?class=zz_plain-class&background=zz_gambler");
      await openEquipment();
      await section();
      await waitFor(() => expect(footOffer()).toBeTruthy());
      expect(stepBtn("Equipment").textContent).toContain("(done)");
    });

    it("is not announced without a table, or when it cannot be loaded", async () => {
      for (const [list, one] of [
        [() => new Response(JSON.stringify(page([]))), undefined],
        [() => new Response("{}", { status: 500 }), undefined],
        [found, () => new Response("{}", { status: 500 })],
      ] as const) {
        mockTables(list, one);
        renderAt("/builder?class=zz_plain-class&background=zz_gambler&tk=37");
        await openEquipment();
        await act(async () => {});
        await waitFor(() => expect(screen.queryByRole("button", { name: "Roll d100" })).toBeNull());
        expect(screen.queryByText("You can also have a free trinket (optional)")).toBeNull();
        expect(footOffer()).toBeNull();
        cleanup();
      }
    });

    it("is offered with gold too, costs nothing, and stays when switching between the two", async () => {
      renderAt(`${BASE}&gm=1&gr=t.11&gb=zz_zorp-axe:1`);
      const panel = await openEquipment();
      const s = await section();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp axe"));
      const before = summary("Equipment");
      const money = lines("Equipment").filter((l) => l!.includes("gp"));
      typeRoll(s, "88");
      expect(lines("Equipment").join("|")).toContain("A zorp whistle");
      expect(lines("Equipment").filter((l) => l!.includes("gp"))).toEqual(money);
      expect(summary("Equipment")).toBe(before);
      fireEvent.click(panel.getByRole("button", { name: "Take the equipment" }));
      expect(lines("Equipment").join("|")).toContain("A zorp whistle");
    });

    it("'No trinket' removes the roll and moves focus to the roll button", async () => {
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      fireEvent.click(s.getByRole("button", { name: "No trinket" }));
      expect(stored().tk).toBeUndefined();
      expect(lines("Equipment").join("|")).not.toContain("thimble");
      expect(s.queryByRole("button", { name: "No trinket" })).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(s.getByRole("button", { name: "Roll d100" })));
    });

    it("says calmly that a stored roll does not fit, and leaves it off the sheet", async () => {
      renderAt(`${BASE}&tk=500`);
      await openEquipment();
      const s = await section();
      expect(s.getByText(/Your saved roll of 500 does not fit d100/)).toBeTruthy();
      expect(s.queryByRole("alert")).toBeNull();
      expect(lines("Equipment").join("|")).not.toContain("500");
      expect(stored().tk).toBe("500");
    });

    it("sits alongside the roll a background gives", async () => {
      renderAt(`/builder?class=zz_knight&race=zz_skyfolk&background=zz_collector&tk=88${eq({ "zz_collector#0": ["1", "0.0:37"] })}`);
      await openEquipment();
      await section();
      await waitFor(() => expect(lines("Equipment")).toEqual(expect.arrayContaining(["A zorp thimbleZorp-collector", "A zorp whistleFree trinket"])));
    });

    it("shows nothing, and ignores a stored roll, when there is no trinket table", async () => {
      mockTables(() => new Response(JSON.stringify(page([]))));
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).not.toContain("rolled 37"));
      expect(screen.queryByRole("region", { name: "Free trinket (optional)" })).toBeNull();
      expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
    });

    it("keeps the number when the table cannot be loaded, without glowing", async () => {
      mockTables(found, () => new Response("{}", { status: 500 }));
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      expect(s.getByRole("alert").textContent).toContain("could not be loaded");
      expect(lines("Equipment").join("|")).toContain("Trinket (rolled 37)");
      expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
    });

    it("calls a row with no words a trinket", async () => {
      mockTables(found, () => new Response(JSON.stringify({ ...ODDMENTS, data: { ...ODDMENTS.data, rows: [{ min: 1, max: 100, cells: [" "] }] } })));
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      expect(s.getByText(/Your trinket/).textContent).toBe("Your trinket: Trinket");
    });

    it("shows nothing when the list cannot be loaded and no roll is stored", async () => {
      mockTables(() => new Response("{}", { status: 500 }));
      renderAt(BASE);
      await openEquipment();
      await waitFor(() => expect((fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.some((c) => String(c[0]).startsWith("/api/rules/roll-tables?"))).toBe(true));
      await act(async () => {});
      expect(screen.queryByRole("region", { name: "Free trinket (optional)" })).toBeNull();
    });

    it("keeps a stored roll removable when the list cannot be loaded", async () => {
      mockTables(() => new Response("{}", { status: 500 }));
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      expect(s.getByRole("alert").textContent).toContain("could not be loaded");
      fireEvent.click(s.getByRole("button", { name: "No trinket" }));
      expect(stored().tk).toBeUndefined();
      await waitFor(() => expect(document.activeElement).toBe(s.getByRole("alert")));
    });

    it("can still remove a stored trinket when the table cannot be loaded", async () => {
      mockTables(found, () => new Response("{}", { status: 500 }));
      renderAt(`${BASE}&tk=37`);
      await openEquipment();
      const s = await section();
      fireEvent.click(s.getByRole("button", { name: "No trinket" }));
      expect(stored().tk).toBeUndefined();
      expect(lines("Equipment").join("|")).not.toContain("rolled 37");
      expect(s.queryByRole("button", { name: "No trinket" })).toBeNull();
      await waitFor(() => expect(document.activeElement).toBe(s.getByRole("alert")));
    });

    it("does not glow when the table arrives, and 'Start again' clears the roll", async () => {
      renderAt(`${BASE}&tk=37`);
      await screen.findByLabelText("Character name");
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("A zorp thimble"));
      expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      expect(stored().tk).toBeUndefined();
    });
  });

  describe("gold instead", () => {
    const GOLD = "&gm=1";
    const dice = (faces: number[], rest = 1) => {
      let i = 0;
      return vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(((arr: Uint32Array) => {
        arr[0] = (faces[i++] ?? rest) - 1;
        return arr;
      }) as never);
    };
    const itemCalls = () => (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.filter((c) => String(c[0]).startsWith("/api/rules/items"));
    const modeBtn = (panel: ReturnType<typeof within>, name: RegExp) => panel.getByRole("button", { name }) as HTMLButtonElement;
    const buy = (panel: ReturnType<typeof within>, name: string, times = 1) => {
      for (let n = 0; n < times; n++) fireEvent.click(panel.getByRole("button", { name: `Buy one more ${name}` }));
    };
    const total = (panel: ReturnType<typeof within>) => panel.getByText(/spent$/).closest("p")!.textContent!.replace(/\s+/g, " ");
    const unfold = (panel: ReturnType<typeof within>, group: string) => fireEvent.click(panel.getByRole("button", { name: new RegExp(`^${group}`) }));
    const unavailable = (b: HTMLElement) => b.getAttribute("aria-disabled") === "true";
    afterEach(() => vi.restoreAllMocks());

    it("offers the choice with the class's own dice, and fetches no items until gold is taken", async () => {
      renderAt(BASE);
      const panel = await openEquipment();
      expect(modeBtn(panel, /Take the equipment/).getAttribute("aria-pressed")).toBe("true");
      expect(modeBtn(panel, /Take gold instead \(4d4 × 10 gp\)/)).toBeTruthy();
      expect(itemCalls()).toHaveLength(0);
      fireEvent.click(modeBtn(panel, /Take gold instead/));
      expect(stored().gm).toBe("1");
      await waitFor(() => expect(itemCalls().length).toBeGreaterThan(0));
    });

    it("says in the bar that the gold is not set", async () => {
      renderAt(`${BASE}${GOLD}`);
      await openEquipment();
      expect(document.querySelector(".nextbar-main")!.textContent).toBe("Set your starting gold");
    });

    it("says in the bar that the basket is over the gold", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      await panel.findByRole("region", { name: "Equipment packs" });
      unfold(panel, "Equipment packs");
      const name = panel.getAllByRole("button", { name: /^Buy one more / })[0]!.getAttribute("aria-label")!.replace("Buy one more ", "");
      // Keep buying while the gold lasts, so the basket is worth more than the least that can be rolled.
      for (let n = 0; n < 20; n++) buy(panel, name);
      // Less gold than what is already in the basket.
      fireEvent.change(panel.getByRole("textbox", { name: /Or type in your own roll as gold/ }), { target: { value: "40" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this gold" }));
      await waitFor(() => expect(document.querySelector(".nextbar-main")!.textContent).toBe("Over your gold: take something out"));
    });

    it("cannot be taken by a class with no recorded wealth", async () => {
      renderAt("/builder?class=zz_plain-class&race=zz_skyfolk&background=zz_gambler");
      const panel = await openEquipment();
      const btn = modeBtn(panel, /Take gold instead/);
      expect(btn.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(btn);
      expect(stored().gm).toBeUndefined();
    });

    it("replaces the class and background equipment and the pouch gold, and asks for the gold first", async () => {
      renderAt(`${BASE}${eq({ "zz_knight#3": ["1"] })}`);
      const panel = await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp cloak"));
      expect(lines("Equipment").join("|")).toContain("15 gp");
      fireEvent.click(modeBtn(panel, /Take gold instead/));
      expect(panel.queryAllByRole("group", { name: /^Zorp-knight: / })).toHaveLength(0);
      await waitFor(() => expect(boxOf("Equipment").textContent).toContain("None yet."));
      expect(boxOf("Equipment").textContent).toContain("Roll or type in your starting gold.");
      expect(boxOf("Equipment").textContent).not.toContain("Zorp shovel");
      expect(stepBtn("Equipment").classList.contains("is-done")).toBe(false);
    });

    it("rolls the dice in the app, shows each die and the gold, and the step is done", async () => {
      dice([3, 3, 2, 4]);
      renderAt(`${BASE}${GOLD}`);
      const panel = await openEquipment();
      fireEvent.click(panel.getByRole("button", { name: "Roll 4d4" }));
      expect(stored().gr).toBe("r.3.3.2.4");
      const shown = await panel.findByLabelText("Your dice");
      expect([...shown.querySelectorAll(".ab-die")].map((d) => d.textContent)).toEqual(["3", "3", "2", "4"]);
      expect(panel.getByText("120 gp").closest("p")!.textContent).toContain("3324 = 120 gp");
      expect(lines("Equipment")).toEqual(["120 gpBought"]);
      await waitFor(() => expect(stepBtn("Equipment").classList.contains("is-done")).toBe(true));
      expect(summary("Equipment")).toBe("All chosen");
      openDetail("equipment");
      expect((await screen.findByRole("region", { name: "Where equipment comes from" })).textContent).toContain("Bought with starting gold (rolled 4d4 × 10 = 120 gp)");
    });

    it("asks before rolling again", async () => {
      dice([], 4);
      renderAt(`${BASE}${GOLD}&gr=r.1.1.1.1`);
      const panel = await openEquipment();
      fireEvent.click(panel.getByRole("button", { name: "Roll again" }));
      expect(stored().gr).toBe("r.1.1.1.1");
      fireEvent.click(panel.getByRole("button", { name: "Yes, roll again" }));
      expect(stored().gr).toBe("r.4.4.4.4");
    });

    it("sells a pack with a price, shows what is inside and puts it on the sheet as a pack", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      const packsGroup = within(await panel.findByRole("region", { name: "Equipment packs" }));
      expect(panel.getAllByRole("region").map((r) => r.getAttribute("aria-label"))[0]).toBe("Equipment packs");
      unfold(panel, "Equipment packs");
      fireEvent.click(packsGroup.getByRole("button", { name: /Zorp pack, show what is inside/ }));
      expect(packsGroup.getByRole("list", { name: "Inside Zorp pack" }).textContent).toContain("10 × Glowing pebble");
      expect(packsGroup.queryByText(/Elsewhere pack/)).toBeNull();
      buy(panel, "Zorp pack");
      expect(stored().gb).toBe("pack.zz_zorp-pack:1");
      expect(total(panel)).toBe("103 gp left · 7 gp spent");
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp pack"));
      fireEvent.click(within(boxOf("Equipment")).getByRole("button", { name: /Zorp pack, show what is inside/ }));
      expect(boxOf("Equipment").querySelector(".pack-contents")!.textContent).toContain("Zorp rope");
      expect(lines("Equipment")[0]).toContain("Bought");
    });

    it("takes a typed-in roll within the range, and refuses one outside it", async () => {
      renderAt(`${BASE}${GOLD}`);
      const panel = await openEquipment();
      const input = panel.getByLabelText(/Or type in your own roll as gold \(40 to 160 gp\)/);
      // Out of range, and in range but not a number the dice can make.
      for (const bad of ["170", "115", "11"]) {
        fireEvent.change(input, { target: { value: bad } });
        fireEvent.click(panel.getByRole("button", { name: "Use this gold" }));
        expect(panel.getByRole("alert").textContent).toBe("Type an amount from 40 to 160 gp, in tens.");
        expect(stored().gr).toBeUndefined();
      }
      fireEvent.change(input, { target: { value: "110" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this gold" }));
      expect(stored().gr).toBe("t.11");
      expect(panel.getByText(/Typed in:/).textContent).toBe("Typed in: 110 gp");
      openDetail("equipment");
      expect((await screen.findByRole("region", { name: "Where equipment comes from" })).textContent).toContain("typed in");
    });

    it("buys items with a running total, stats and the leftover gold on the sheet", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      await panel.findByText("Zorp axe", { exact: false });
      expect(total(panel)).toBe("110 gp left · 0 gp spent");
      unfold(panel, "Adventuring gear");
      buy(panel, "Zorp axe", 2);
      buy(panel, "Glow rope", 3);
      expect(total(panel)).toBe("89 gp 7 sp left · 20 gp 3 sp spent");
      expect(stored().gb).toBe("zz_zorp-axe:2,zz_glow-rope:3");
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("2 × Zorp axe — Martial melee · 1d8 slashing"));
      expect(lines("Equipment").join("|")).toContain("3 × Glow rope");
      expect(lines("Equipment").join("|")).toContain("89 gp 7 sp");
      fireEvent.click(panel.getByRole("button", { name: "Buy one fewer Glow rope" }));
      expect(total(panel)).toBe("89 gp 8 sp left · 20 gp 2 sp spent");
      expect(stepBtn("Equipment").classList.contains("is-done")).toBe(true);
    });

    it("lists weapons with their damage and armour with its AC, leaves out items with no price, and says so", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      const axe = (await panel.findByText("Zorp axe", { exact: false })).closest("li")!;
      await waitFor(() => expect(axe.textContent).toContain("1d8 slashing"));
      expect(axe.textContent).toContain("10 gp");
      await waitFor(() => expect(panel.getByText("Zorp plate", { exact: false }).closest("li")!.textContent).toContain("AC 18"));
      expect(panel.queryByText("Free thing")).toBeNull();
      expect(panel.getByText(/1 item has no listed price/)).toBeTruthy();
    });

    it("will not let a player buy what they cannot afford", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      await panel.findByText("Zorp plate", { exact: false });
      // 110 gp: a 500 gp gem is out of reach, a 100 gp plate is not.
      unfold(panel, "Other");
      const gem = panel.getByRole("button", { name: "Buy one more Big gem" });
      expect(unavailable(gem)).toBe(true);
      expect(gem.closest("li")!.textContent).toContain("Not enough gold");
      fireEvent.click(gem);
      expect(stored().gb).toBeUndefined();
      buy(panel, "Zorp plate");
      expect(total(panel)).toBe("10 gp left · 100 gp spent");
      expect(unavailable(panel.getByRole("button", { name: "Buy one more Zorp axe" }))).toBe(false);
      buy(panel, "Zorp axe");
      expect(unavailable(panel.getByRole("button", { name: "Buy one more Zorp axe" }))).toBe(true);
    });

    it("folds the groups, with weapons and armour open, counts in the headings, and a search shows every match", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      await panel.findByText("Zorp plate", { exact: false });
      const head = (group: string) => panel.getByRole("button", { name: new RegExp(`^${group}`) });
      const expanded = () => Object.fromEntries([...document.querySelectorAll<HTMLElement>(".shop-head")].map((b) => [b.closest("section")!.getAttribute("aria-label"), b.getAttribute("aria-expanded")]));
      const atFirst = { Weapons: "true", "Armour and shields": "true", "Equipment packs": "false", "Adventuring gear": "false", Other: "false" };
      expect(expanded()).toEqual(atFirst);
      expect(head("Adventuring gear").textContent).toContain("2 items");
      expect(panel.queryByText("Glow rope", { exact: false })).toBeNull();
      expect(panel.queryByLabelText("Show")).toBeNull();
      unfold(panel, "Adventuring gear");
      buy(panel, "Glow rope", 2);
      unfold(panel, "Adventuring gear");
      await waitFor(() => expect(panel.queryByText("Glow rope", { exact: false })).toBeNull());
      expect(head("Adventuring gear").textContent).toContain("2 bought");
      const search = panel.getByLabelText("Search the items");
      fireEvent.change(search, { target: { value: "glow" } });
      expect(expanded()).toEqual({ "Adventuring gear": "true" });
      expect(panel.getByText("Glow pebble", { exact: false })).toBeTruthy();
      fireEvent.click(head("Adventuring gear"));
      expect(head("Adventuring gear").getAttribute("aria-expanded")).toBe("true");
      fireEvent.change(search, { target: { value: "" } });
      expect(expanded()).toEqual(atFirst);
    });

    it("keeps what is left in view above the list, with no basket line on a wide screen", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:2`);
      const panel = await openEquipment();
      await panel.findByText("Zorp plate", { exact: false });
      expect(document.querySelector(".shop > .shop-total")).toBeTruthy();
      expect(panel.getByRole("heading", { name: "What do you want to buy?" })).toBeTruthy();
      expect(document.querySelector(".basket-line")).toBeNull();
    });

    it("says on a phone what is in the basket", async () => {
      vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:2,zz_glow-rope:1`);
      await screen.findByText(/Step \d of 6/);
      fireEvent.click(stepBtn("Equipment"));
      await waitFor(() => expect(document.querySelector(".basket-line")!.textContent).toBe("Basket: 2 × Zorp axe, Glow rope"));
    });

    it("shows beside a weapon and armour the figure the sheet then shows", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.16&abp=15,14,13,12,10,8`);
      const panel = await openEquipment();
      const fig = (name: string) => panel.getByRole("button", { name: `Buy one more ${name}` }).closest("li")!.querySelector(".eq-fig")!.textContent!;
      await waitFor(() => expect(fig("Zorp axe")).toMatch(/to hit/));
      const axe = fig("Zorp axe");
      buy(panel, "Zorp axe");
      await waitFor(() => {
        const li = [...boxOf("Attacks").querySelectorAll("li.sheet-attack")].find((x) => x.querySelector(".atk-name")!.textContent === "Zorp axe")!;
        expect(`${li.querySelector(".atk-bonus")!.textContent} to hit, ${li.querySelector(".atk-damage")!.textContent}`).toBe(axe);
      });
      const plate = fig("Zorp plate");
      // Plate is not put on for a character who is not trained in it, so the row says the figure is for wearing it.
      expect(plate).toMatch(/^Armour Class \d+ if you wear it$/);
      buy(panel, "Zorp plate");
      await unfoldWearing();
      chooseIn(within(screen.getByRole("region", { name: "What you're wearing and holding" })), "Armour", "Zorp plate");
      await waitFor(() => expect(`Armour Class ${boxOf("Armour Class").querySelector(".sheet-value")!.textContent} if you wear it`).toBe(plate));
    });

    it("has the basket beside the items in the sheet's picker", async () => {
      localStorage.setItem("table-forge.builder.coach", "hidden");
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      await screen.findByLabelText("Character name");
      fireEvent.click(screen.getByRole("button", { name: "Change equipment" }));
      const basket = within(await screen.findByRole("group", { name: "Your basket" }));
      const shop = within(document.querySelector(".picker") as HTMLElement);
      expect(basket.getByText("Nothing bought yet.")).toBeTruthy();
      expect(shop.queryByRole("heading", { name: "What do you want to buy?" })).toBeNull();
      buy(shop, "Zorp axe");
      expect(total(basket)).toBe("100 gp left · 10 gp spent");
      fireEvent.click(basket.getByRole("button", { name: "Buy one more Zorp axe" }));
      expect(stored().gb).toBe("zz_zorp-axe:2");
      expect(basket.getByText("20 gp")).toBeTruthy();
      fireEvent.click(basket.getByRole("button", { name: "Buy one fewer Zorp axe" }));
      expect(stored().gb).toBe("zz_zorp-axe:1");
      fireEvent.click(basket.getByRole("button", { name: "Empty basket" }));
      fireEvent.click(basket.getByRole("button", { name: "Yes, empty it" }));
      expect(basket.getByText("Nothing bought yet.")).toBeTruthy();
    });

    it("says in the sheet's basket when it costs more than the gold", async () => {
      localStorage.setItem("table-forge.builder.coach", "hidden");
      renderAt(`${BASE}${GOLD}&gr=t.4&gb=zz_zorp-plate:1`);
      await screen.findByLabelText("Character name");
      fireEvent.click(screen.getByRole("button", { name: "Change equipment" }));
      const basket = within(await screen.findByRole("group", { name: "Your basket" }));
      await waitFor(() => expect(total(basket)).toBe("60 gp over · 100 gp spent"));
      expect(basket.getByRole("alert").textContent).toContain("60 gp more than your gold");
    });

    it("marks a basket that costs more than the gold, keeps it, and leaves the step unfinished", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.4&gb=zz_zorp-plate:1`);
      const panel = await openEquipment();
      await waitFor(() => expect(total(panel)).toBe("60 gp over · 100 gp spent"));
      expect(panel.getByRole("alert").textContent).toContain("60 gp more than your gold");
      expect(lines("Equipment").join("|")).toContain("Zorp plate");
      expect(stored().gb).toBe("zz_zorp-plate:1");
      expect(stepBtn("Equipment").classList.contains("is-done")).toBe(false);
      expect(boxOf("Equipment").querySelector(".prof-pending")!.textContent).toContain("more than your gold");
      fireEvent.click(panel.getByRole("button", { name: "Buy one fewer Zorp plate" }));
      expect(stored().gb).toBeUndefined();
    });

    it("keeps an item that left the list and offers to take it out", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_vanished:2`);
      const panel = await openEquipment();
      await panel.findByText("Not for sale any more");
      expect(stored().gb).toBe("zz_vanished:2");
      fireEvent.click(panel.getByRole("button", { name: "Take zz_vanished out" }));
      expect(stored().gb).toBeUndefined();
    });

    it("shows the item list problem under Still to choose when it fails to load with a basket", async () => {
      const base = fetch as unknown as (u: string) => Promise<Response>;
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          if (String(url).startsWith("/api/rules/items")) return new Response("{}", { status: 500 });
          return base(url);
        }),
      );
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:1`);
      await screen.findByLabelText("Character name");
      await waitFor(() => expect(boxOf("Equipment").querySelector(".prof-pending")!.textContent).toContain("The item list could not be loaded. Reload the page to try again."));
      expect(stored().gb).toBe("zz_zorp-axe:1");
      expect(stepBtn("Equipment").classList.contains("is-done")).toBe(false);
    });

    it("typing a roll while the throw-away question is open closes the question", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      fireEvent.click(panel.getByRole("button", { name: "Roll again" }));
      expect(panel.getByText("Clear gold?")).toBeTruthy();
      fireEvent.change(panel.getByLabelText(/Or type in your own roll/), { target: { value: "80" } });
      fireEvent.click(panel.getByRole("button", { name: "Use this gold" }));
      expect(stored().gr).toBe("t.8");
      await waitFor(() => expect(panel.queryByText("Clear gold?")).toBeNull());
      await waitFor(() => expect(document.activeElement).toBe(panel.getByRole("button", { name: "Roll again" })));
    });

    it("Empty basket shows only with items, asks first, and keeps the gold", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      let panel = await openEquipment();
      await panel.findByRole("button", { name: "Buy one more Zorp axe" });
      expect(panel.queryByRole("button", { name: "Empty basket" })).toBeNull();
      cleanup();
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:1`);
      panel = await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp axe"));
      fireEvent.click(await panel.findByRole("button", { name: "Empty basket" }));
      expect(panel.getByText("Put everything back?")).toBeTruthy();
      fireEvent.click(panel.getByRole("button", { name: "Cancel" }));
      expect(stored().gb).toBe("zz_zorp-axe:1");
      await waitFor(() => expect(document.activeElement).toBe(panel.getByRole("button", { name: "Empty basket" })));
      fireEvent.click(panel.getByRole("button", { name: "Empty basket" }));
      fireEvent.keyDown(panel.getByRole("group", { name: "Confirm empty basket" }), { key: "Escape" });
      expect(stored().gb).toBe("zz_zorp-axe:1");
      await waitFor(() => expect(panel.queryByText("Put everything back?")).toBeNull());
      fireEvent.click(panel.getByRole("button", { name: "Empty basket" }));
      fireEvent.click(panel.getByRole("button", { name: "Yes, empty it" }));
      expect(stored().gb).toBeUndefined();
      expect(stored().gr).toBe("t.11");
      expect(stored().gm).toBe("1");
      await waitFor(() => expect(lines("Equipment").join("|")).not.toContain("Zorp axe"));
      expect(panel.queryByRole("button", { name: "Empty basket" })).toBeNull();
    });

    it("an Empty basket question does not come back once the last item is removed another way", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      const panel = await openEquipment();
      const buy = await panel.findByRole("button", { name: "Buy one more Zorp axe" });
      fireEvent.click(buy);
      fireEvent.click(await panel.findByRole("button", { name: "Empty basket" }));
      expect(panel.getByText("Put everything back?")).toBeTruthy();
      fireEvent.click(panel.getByRole("button", { name: "Buy one fewer Zorp axe" }));
      expect(panel.queryByText("Put everything back?")).toBeNull();
      fireEvent.click(buy);
      expect(await panel.findByRole("button", { name: "Empty basket" })).toBeTruthy();
      expect(panel.queryByText("Put everything back?")).toBeNull();
    });

    it("disables + at the quantity cap and says why", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_glow-pebble:99`);
      const panel = await openEquipment();
      await panel.findByRole("button", { name: /^Adventuring gear/ });
      unfold(panel, "Adventuring gear");
      const plus = panel.getByRole("button", { name: "Buy one more Glow pebble" });
      expect(unavailable(plus)).toBe(true);
      expect(plus.closest("li")!.textContent).toContain("At most 99");
      expect(document.getElementById(plus.getAttribute("aria-describedby")!)!.textContent).toBe("At most 99");
    });

    it("switching back to the equipment restores the picks, and the gold is kept for later", async () => {
      renderAt(`${BASE}${eq({ "zz_knight#3": ["1"] })}${GOLD}&gr=t.11&gb=zz_zorp-axe:1`);
      const panel = await openEquipment();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp axe"));
      expect(lines("Equipment").join("|")).not.toContain("Zorp cloak");
      fireEvent.click(modeBtn(panel, /Take the equipment/));
      expect(stored().gm).toBeUndefined();
      expect(stored().eq).toContain("zz_knight%233=1");
      expect(stored().gr).toBe("t.11");
      expect(stored().gb).toBe("zz_zorp-axe:1");
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp cloak"));
      expect(lines("Equipment").join("|")).toContain("15 gp");
      fireEvent.click(modeBtn(panel, /Take gold instead/));
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp axe"));
    });

    it("a saved roll that does not fit the class is flagged, not thrown away", async () => {
      renderAt(`${BASE}${GOLD}&gr=r.1.1.1`);
      await screen.findByLabelText("Character name");
      await waitFor(() => expect(boxOf("Equipment").querySelector(".prof-pending")!.textContent).toContain("does not fit 4d4 × 10 gp"));
      expect(stored().gr).toBe("r.1.1.1");
    });

    it("the arrival of the item list does not make the sheet glow", async () => {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      const base = fetch as unknown as (u: string) => Promise<Response>;
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          if (String(url).startsWith("/api/rules/items")) await gate;
          return base(url);
        }),
      );
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:1`);
      await screen.findByLabelText("Character name");
      expect(lines("Equipment").join("|")).not.toContain("Zorp axe");
      release();
      await waitFor(() => expect(lines("Equipment").join("|")).toContain("Zorp axe"));
      expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
    });

    it("Start again clears the gold mode, the roll and the basket", async () => {
      renderAt(`${BASE}${GOLD}&gr=t.11&gb=zz_zorp-axe:1`);
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      expect(stored().gm).toBeUndefined();
      expect(stored().gr).toBeUndefined();
      expect(stored().gb).toBeUndefined();
    });

    it("on a phone it commits straight away, with no tray", async () => {
      vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
      renderAt(`${BASE}${GOLD}&gr=t.11`);
      await screen.findByText(/Step \d of 6/);
      fireEvent.click(stepBtn("Equipment"));
      const buyBtn = await screen.findByRole("button", { name: "Buy one more Zorp axe" });
      fireEvent.click(buyBtn);
      expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
      expect(stored().gb).toBe("zz_zorp-axe:1");
    });
  });

  describe("on a phone", () => {
    beforeEach(() => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
      );
    });
    it("is the sixth step of the bar, a pick commits without the tray, and the bar returns to the sheet", async () => {
      renderAt(BASE);
      await screen.findByText(/Step \d of 6/);
      fireEvent.click(stepBtn("Equipment"));
      expect(screen.getByText("Step 6 of 6: Equipment")).toBeTruthy();
      const g = await screen.findByRole("group", { name: "Zorp-knight: Zorp plate or Zorp cloak" });
      fireEvent.click(optBtn(g, "Zorp cloak"));
      expect(screen.queryByRole("region", { name: /^If you choose/ })).toBeNull();
      expect(optBtn(g, "Zorp cloak").getAttribute("aria-pressed")).toBe("true");
      expect(stored().eq).toContain("zz_knight%233=1");
      fireEvent.click(screen.getByRole("button", { name: "Back to the sheet" }));
      expect(screen.queryByRole("region", { name: "Choose equipment" })).toBeNull();
      expect(screen.getByLabelText("Character name")).toBeTruthy();
    });
  });
});

describe("Armour Class and the Fighting Style (step 6, piece 2)", () => {
  const item = (name: string, ref = "items", itemId: string | null = null) => ({ kind: "item", ref, itemId, name, quantity: 1 });
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: 1 });
  const armor = (id: string, name: string, category: string, acBase: number, addsDexModifier: boolean, dexModifierCap: number | null, extra: object = {}) => ({ dmOnly: false, id, documentKey: "phb-2014", name, category, acBase, addsDexModifier, dexModifierCap, strengthRequired: null, stealthDisadvantage: false, acDisplay: "", ...extra });
  const ARMOR = page([
    armor("zz_zorp-leather", "Zorp leather", "light", 11, true, null),
    armor("zz_zorp-plate", "Zorp plate", "heavy", 18, false, null, { strengthRequired: 15, stealthDisadvantage: true }),
    armor("zz_zorp-buckler", "Zorp buckler", "shield", 2, false, null),
  ]);
  const fsFact = (level: number) => ({ kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level, source: src("Fighting Style") });
  const gear = { kind: "startingEquipment", options: [{ entries: [item("Zorp leather", "armor", "zz_zorp-leather"), item("Zorp plate", "armor", "zz_zorp-plate"), item("Zorp buckler", "armor", "zz_zorp-buckler")] }], level: 1, source: src("Equipment") };
  const AC = {
    ...OPTIONS,
    species: [
      ...(OPTIONS.species as { summary: { id: string }; facts: unknown[] }[]).map((x) => (x.summary.id === "zz_skyfolk" ? { ...x, facts: [...x.facts, { kind: "speed", feet: 30, source: src("Speed") }] } : x)),
      { summary: sp("zz_ironfolk", "Ironfolk"), facts: [{ kind: "speed", feet: 25, source: src("Speed") }, { kind: "heavyArmorNoSpeedPenalty", source: src("Zorp Stride") }] },
    ],
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_guardian", "Zorp-guardian", { hitDice: "D10" }),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [
          { kind: "armorTraining", armor: "light", level: 1, source: src("Proficiencies") },
          { kind: "armorTraining", armor: "shields", level: 1, source: src("Proficiencies") },
          fsFact(1),
          gear,
        ],
      },
      { summary: cls("zz_scout", "Zorp-scout", { hitDice: "D10" }), savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [fsFact(2), gear] },
    ],
  };
  const BASE = "/builder?class=zz_guardian&race=zz_skyfolk&background=zz_hermit";
  const stored = () => {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as { values: Record<string, string> }).values : {};
  };
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const acValue = () => boxOf("Armour Class").querySelector(".sheet-value")!.textContent!;
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(page([])));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        return new Response(JSON.stringify(AC));
      }),
    );
  });
  const openEquipment = async () => {
    await screen.findByLabelText("Character name");
    if (stepBtn("Equipment").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Equipment"));
    const panel = within(await screen.findByRole("region", { name: "Choose equipment" }));
    await unfoldWearing();
    return panel;
  };
  const isDone = (label: string) => stepBtn(label).classList.contains("is-done");

  it("an armour bought from the item list is worn through the armour record the item links to", async () => {
    const wealth = { kind: "startingWealth", dice: 4, sides: 4, multiplier: 10, level: 1, source: src("Starting Wealth") };
    const withWealth = { ...AC, classes: AC.classes.map((c) => (c.summary.id === "zz_guardian" ? { ...c, facts: [...(c.facts as unknown[]), wealth] } : c)) };
    const quilted = armor("zz_quilted", "Quilted armor", "light", 12, true, null);
    const ITEMS = page([{ id: "zz_quilted-armor", documentKey: "phb-2014", name: "Quilted armor", category: "armor", costGp: 5, weightLb: null, weaponId: null, armorId: "zz_quilted" }]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(page([])));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(page([quilted])));
        if (u.startsWith("/api/rules/items")) return new Response(JSON.stringify(ITEMS));
        return new Response(JSON.stringify(withWealth));
      }),
    );
    renderAt(`${BASE}&gm=1&gr=t.12&gb=zz_quilted-armor:1`);
    const panel = await openEquipment();
    // The shop row shows the stat line of the linked record.
    await waitFor(() => expect(document.querySelector(".shop-row.is-bought")!.textContent).toContain("AC 12 + Dex"));
    // Scores are all 8 (modifier -1): 12 - 1 = 11, and the armour is not reported as unusable.
    await waitFor(() => expect(acValue()).toContain("11"));
    expect(document.body.textContent).not.toContain("cannot be worn yet");
    expect(chosenIn(panel, "Armour")).toBe("Quilted armor");
  });

  it("the Class step is not done until a Fighting Style is picked, then it is, and the pick shows on the sheet", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    expect(isDone("Class")).toBe(false);
    expect(screen.getByText(/This is your Fighting Style\. A Zorp-guardian picks one at level 1/)).toBeTruthy();
    expect(boxOf("Fighting Style").textContent).toContain("Not picked yet");
    fireEvent.click(radio("Zz Guarding"));
    expect(stored().fs).toBe("zz_guardian:Zz%20Guarding");
    expect(isDone("Class")).toBe(true);
    expect(boxOf("Fighting Style").querySelector(".sheet-value")!.textContent).toBe("Zz Guarding");
    expect(boxOf("Fighting Style").querySelector(".tag")!.textContent).toBe("Zorp-guardian");
  });

  it("says what the chosen style does when the Fighting Style heading is opened", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    expect(openDetail("fighting style").textContent).toMatch(/Fighting Style: Zz Guarding \(.+\), from Zorp-guardian\./);
  });

  it("shows our own one-line summary on each style card", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    expect(cards("Fighting Style").join("|")).toContain("+1 AC while wearing armour");
    expect(cards("Fighting Style").join("|")).toContain("+2 to hit with ranged weapons");
  });

  it("offers no Fighting Style before the level the class gains it, and a stored one is ignored", async () => {
    renderAt("/builder?class=zz_scout&race=zz_skyfolk&background=zz_hermit&fs=zz_scout:Zz%2520Guarding");
    await screen.findByLabelText("Character name");
    expect(screen.queryByRole("radiogroup", { name: "Fighting Style" })).toBeNull();
    expect(sheet().queryByRole("region", { name: "Fighting Style" })).toBeNull();
    expect(isDone("Class")).toBe(true);
  });

  it("ignores a style picked for another class, and the old bare-name form", async () => {
    renderAt(`${BASE}&fs=zz_scout:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    expect(isDone("Class")).toBe(false);
    cleanup();
    localStorage.clear();
    renderAt(`${BASE}&fs=Zz%20Guarding`);
    await screen.findByLabelText("Character name");
    expect(isDone("Class")).toBe(false);
  });

  it("ignores a stored style the class does not offer", async () => {
    renderAt(`${BASE}&fs=Zz%20Nonsense`);
    await screen.findByLabelText("Character name");
    expect(isDone("Class")).toBe(false);
    expect(boxOf("Fighting Style").textContent).toContain("Not picked yet");
  });

  it("clears the style when the class changes, and 'Start again' clears every new key", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding&wa=none&ws=0`);
    await screen.findByLabelText("Character name");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    expect(stored().fs).toBeUndefined();
    expect(stored().wa).toBeUndefined();
    expect(stored().ws).toBeUndefined();
  });

  it("shows Armour Class from the best choice that gives no warning, with a note that it was chosen for the player", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding`);
    const panel = await openEquipment();
    // Scores are all 8 (modifier -1). Leather 11 - 1 + shield 2 + Defense 1 = 13; the heavy plate is untrained.
    await waitFor(() => expect(acValue()).toContain("13"));
    expect(chosenIn(panel, "Armour")).toBe("Zorp leather");
    expect(chosenIn(panel, "Off hand")).toBe("Zorp buckler — Shield · +2 AC");
    expect(panel.queryByRole("group", { name: "Main hand" })).toBeNull();
    expect(panel.getByText(/Chosen for you/)).toBeTruthy();
    expect(boxOf("Armour Class").textContent).not.toContain("Not trained");
  });

  it("changing the armour changes the Armour Class and stores the pick", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding`);
    const panel = await openEquipment();
    await waitFor(() => expect(acValue()).toContain("13"));
    chooseIn(panel, "Armour", "None");
    expect(stored().wa).toBe("none");
    // No armour: 10 - 1 Dexterity + shield 2 (Defense needs armour).
    await waitFor(() => expect(acValue()).toContain("11"));
    chooseIn(panel, "Off hand", "Empty");
    expect(stored().ws).toBeUndefined();
    expect(stored().ho).toBe("none");
    await waitFor(() => expect(acValue()).toContain("9"));
  });

  it("glows the Armour Class when only its warnings change", async () => {
    renderAt(`${BASE}&wa=zz_zorp-plate&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(boxOf("Armour Class").querySelector(".ac-warn")).toBeTruthy());
    expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
    fireEvent.click(stepBtn("Race"));
    fireEvent.click(radio("Ironfolk"));
    await waitFor(() => expect(boxOf("Armour Class").classList.contains("glow-a")).toBe(true));
    expect(acValue()).toContain("21");
  });

  it("warns, never blocks, about armour the character is not trained in", async () => {
    renderAt(`${BASE}&wa=zz_zorp-plate&fs=zz_guardian:Zz%2520Guarding`);
    const panel = await openEquipment();
    await waitFor(() => expect(acValue()).toContain("21"));
    const warnings = [...boxOf("Armour Class").querySelectorAll(".ac-warn")].map((l) => l.textContent);
    expect(warnings.join("|")).toContain("Not trained in heavy armour: disadvantage on Strength and Dexterity checks, saves and attacks, and no spellcasting.");
    expect(warnings.join("|")).toContain("Too heavy: needs Strength 15, speed −10 ft.");
    expect([...boxOf("Armour Class").querySelectorAll(".ac-note")].map((l) => l.textContent)).toContain("Disadvantage on Stealth checks.");
    // The same warnings are on the panel in the Equipment step.
    expect(panel.getByText(/Not trained in heavy armour/)).toBeTruthy();
    expect(chosenIn(panel, "Armour")).toBe("Zorp plate");
    expect(panel.queryByText(/Chosen for you/)).toBeNull();
  });

  it("lowers the Speed box by 10 ft when worn armour needs more Strength, and explains it", async () => {
    renderAt(`${BASE}&wa=zz_zorp-plate&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(boxOf("Speed").textContent).toContain("20 ft"));
    expect(boxOf("Speed").textContent).not.toContain("30 ft");
    openDetail("speed");
    expect(document.querySelector(".explain-pop")!.textContent).toContain("Speed 20 ft: 30 ft (Skyfolk) − 10 ft (Zorp plate needs Strength 15).");
  });

  it("keeps the Speed unchanged, with a note instead of a warning, when a species fact says heavy armour never slows it", async () => {
    renderAt(`/builder?class=zz_guardian&race=zz_ironfolk&background=zz_hermit&wa=zz_zorp-plate&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(acValue()).toContain("21"));
    expect(boxOf("Speed").textContent).toContain("25 ft");
    expect([...boxOf("Armour Class").querySelectorAll(".ac-warn")].map((l) => l.textContent).join("|")).not.toContain("Too heavy");
    expect([...boxOf("Armour Class").querySelectorAll(".ac-note")].map((l) => l.textContent)).toContain("Needs Strength 15, but your speed isn't reduced.");
  });

  it("leaves the Speed box alone when the armour is not too heavy", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(acValue()).toContain("13"));
    expect(boxOf("Speed").textContent).toContain("30 ft");
  });

  it("explains the sum in 'Where from?' with a tag for each source", async () => {
    renderAt(`${BASE}&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(acValue()).toContain("13"));
    const tags = [...boxOf("Armour Class").querySelectorAll(".tag")].map((t) => t.textContent);
    expect(tags).toEqual(expect.arrayContaining(["Zorp leather", "Dexterity", "Zorp buckler", "Zorp-guardian"]));
    expect(partsOf("armour class")).toEqual(["11 Zorp leather", "\u22121 Dexterity", "+2 Zorp buckler", "+1 Zz Guarding"]);
  });

  it("shows what is wrong with the armour on the sheet without anything being opened", async () => {
    renderAt(`${BASE}&wa=zz_zorp-plate&fs=zz_guardian:Zz%2520Guarding`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(boxOf("Armour Class").querySelector(".ac-warn")).toBeTruthy());
    const warning = boxOf("Armour Class").querySelector(".ac-warn")!;
    expect(warning.closest(".fold")).toBeNull();
    expect(document.querySelector(".explain-pop")).toBeNull();
    expect(warning.textContent).toContain("Not trained in heavy armour");
  });

  it("shows the Armour Class before any equipment, without glowing when armour data arrives", async () => {
    renderAt(`/builder?class=zz_brawler&race=zz_skyfolk`);
    await screen.findByLabelText("Character name");
    expect(acValue()).toContain("9");
    expect(boxOf("Armour Class").classList.contains("glow-a")).toBe(false);
    expect(boxOf("Armour Class").classList.contains("glow-b")).toBe(false);
  });

  it("on a phone, a Fighting Style pick goes through the tray, and the Armour Class box is on the sheet", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    renderAt(BASE);
    await screen.findByText(/Step \d of 6/);
    fireEvent.click(radio("Zz Guarding"));
    const tray = within(screen.getByRole("region", { name: "If you choose Zz Guarding" }));
    expect(tray.getByText(/Fighting Style: — → Zz Guarding/)).toBeTruthy();
    expect(stored().fs).toBeUndefined();
    fireEvent.click(tray.getByRole("button", { name: "Choose Zz Guarding" }));
    expect(stored().fs).toBe("zz_guardian:Zz%20Guarding");
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    await waitFor(() => expect(acValue()).toContain("13"));
  });

  it("hides the 'What you're wearing' panel when nothing wearable is owned", async () => {
    renderAt("/builder?class=zz_brawler&race=zz_skyfolk&background=zz_hermit");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Equipment"));
    await screen.findByRole("region", { name: "Choose equipment" });
    expect(screen.queryByRole("region", { name: "What you're wearing and holding" })).toBeNull();
  });
});

describe("Attacks (step 6, piece 3)", () => {
  const item = (name: string, ref = "items", itemId: string | null = null) => ({ kind: "item", ref, itemId, name, quantity: 1 });
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: 1 });
  const weapon = (id: string, name: string, category: string, kind: string, damageDice: string, properties: { name: string; detail: string | null }[], range: { normalFeet: number; longFeet: number } | null = null) => ({ id, documentKey: "phb-2014", name, category, kind, damageDice, damageType: "slashing", range, properties });
  const WEAPONS = page([
    weapon("zz_zorp-blade", "Zorp blade", "martial", "melee", "1d8", [{ name: "Versatile", detail: "1d10" }]),
    weapon("zz_zorp-bow", "Zorp bow", "martial", "ranged", "1d6", [{ name: "Ammunition", detail: null }], { normalFeet: 80, longFeet: 320 }),
    weapon("zz_zorp-net", "Zorp net", "martial", "ranged", "0", [{ name: "Special", detail: null }]),
  ]);
  const fsFact = { kind: "fightingStyle", options: [{ name: "Zz Shooting", effect: "archery" }, { name: "Zz Guarding", effect: "defense" }], level: 1, source: src("Fighting Style") };
  const gear = { kind: "startingEquipment", options: [{ entries: [item("Zorp blade", "weapons", "zz_zorp-blade"), item("Zorp bow", "weapons", "zz_zorp-bow"), item("Zorp net", "weapons", "zz_zorp-net")] }], level: 1, source: src("Equipment") };
  const DATA = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_ranger", "Zorp-ranger", { hitDice: "D10" }),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [{ kind: "weaponTraining", category: "martial", level: 1, source: src("Proficiencies") }, fsFact, gear],
      },
      {
        summary: cls("zz_novice", "Zorp-novice", { hitDice: "D8" }),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [gear],
      },
    ],
  };
  const BASE = "/builder?class=zz_ranger&race=zz_skyfolk&background=zz_hermit";
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const rowOf = (name: string) => [...boxOf("Attacks").querySelectorAll("li.sheet-attack")].find((li) => li.querySelector(".atk-name")!.textContent === name) as HTMLElement;
  const bonusOf = (name: string) => rowOf(name).querySelector(".atk-bonus")!.textContent!;
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(page([])));
        return new Response(JSON.stringify(DATA));
      }),
    );
  });

  it("lists a line for each owned weapon, then the unarmed strike", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp blade")).toBeTruthy());
    const names = [...boxOf("Attacks").querySelectorAll(".atk-name")].map((n) => n.textContent);
    expect(names).toEqual(["Zorp blade", "Unarmed strike", "Zorp bow", "Zorp net"]);
    expect(rowOf("Zorp blade").querySelector(".atk-damage")!.textContent).toMatch(/^1d8[+-]?\d* slashing \(1d10[+-]?\d* two-handed\)$/);
    expect(rowOf("Zorp bow").querySelector(".atk-notes")!.textContent).toBe("range 80/320 ft · ammunition");
    expect(rowOf("Zorp net").querySelector(".atk-damage")!.textContent).toBe("Special");
    expect(rowOf("Unarmed strike").querySelector(".atk-damage")!.textContent).toMatch(/bludgeoning$/);
  });

  it("hovering a Fighting Style previews the changed attack, without committing it", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp bow")).toBeTruthy());
    const before = bonusOf("Zorp bow");
    fireEvent.mouseEnter(radio("Zz Shooting"));
    await waitFor(() => expect(rowOf("Zorp bow").classList.contains("is-preview")).toBe(true));
    expect(rowOf("Zorp bow").textContent).toContain(`was ${before} ·`);
    expect(rowOf("Zorp blade").classList.contains("is-preview")).toBe(false);
  });

  it("picking Archery adds 2 to a ranged weapon's bonus and leaves a melee weapon alone", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp bow")).toBeTruthy());
    const bow = Number(bonusOf("Zorp bow").replace("−", "-"));
    const blade = bonusOf("Zorp blade");
    fireEvent.click(radio("Zz Shooting"));
    await waitFor(() => expect(Number(bonusOf("Zorp bow").replace("−", "-"))).toBe(bow + 2));
    expect(bonusOf("Zorp blade")).toBe(blade);
  });

  it("explains the sum in 'Where from?', and adds the style as a tag", async () => {
    renderAt(`${BASE}&fs=zz_ranger:Zz%2520Shooting`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp bow")).toBeTruthy());
    openDetail("zorp bow attack");
    const text = document.querySelector(".explain-pop")!.textContent!;
    expect(text).toMatch(/Zorp bow: Dexterity [+−]\d+ \+ proficiency \+2 \+ Zz Shooting \+2 = [+−]\d+/);
    expect(text).toContain("damage 1d6 − Dexterity 1 = 1d6-1 slashing");
    expect([...rowOf("Zorp bow").querySelectorAll(".tag")].map((t) => t.textContent)).toEqual(expect.arrayContaining(["Zorp bow", "Dexterity", "Zz Shooting"]));
  });

  it("says when a weapon is not trained", async () => {
    renderAt("/builder?class=zz_novice&race=zz_skyfolk&background=zz_hermit");
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp blade")).toBeTruthy());
    expect(rowOf("Zorp blade").querySelector(".atk-notes")!.textContent).toContain("Not trained: no proficiency bonus");
  });

  it("does not glow when the weapon records finish loading", async () => {
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rowOf("Zorp blade")).toBeTruthy());
    for (const li of boxOf("Attacks").querySelectorAll("li.sheet-attack")) {
      expect(li.classList.contains("glow-a") || li.classList.contains("glow-b")).toBe(false);
    }
  });
});

describe("Weapons in hand", () => {
  const item = (name: string, ref: string, itemId: string) => ({ kind: "item", ref, itemId, name, quantity: 1 });
  const page = (items: unknown[]) => ({ items, page: 1, pageSize: 100, total: items.length, totalPages: 1 });
  const weapon = (id: string, name: string, damageDice: string, properties: string[]) => ({ id, documentKey: "phb-2014", name, category: "martial", kind: "melee", damageDice, damageType: "slashing", range: null, properties: properties.map((p) => ({ name: p, detail: null })) });
  const WEAPONS = page([weapon("zz_short", "Zorp shortblade", "1d6", ["Light"]), weapon("zz_dirk", "Zorp dirk", "1d4", ["Light"]), weapon("zz_maul", "Zorp maul", "2d6", ["Two-Handed"])]);
  const ARMOR = page([{ dmOnly: false, id: "zz_buckler", documentKey: "phb-2014", name: "Zorp buckler", category: "shield", acBase: 2, addsDexModifier: false, dexModifierCap: null, strengthRequired: null, stealthDisadvantage: false, acDisplay: "" }]);
  const gear = { kind: "startingEquipment", options: [{ entries: [item("Zorp shortblade", "weapons", "zz_short"), item("Zorp dirk", "weapons", "zz_dirk"), item("Zorp maul", "weapons", "zz_maul"), item("Zorp buckler", "armor", "zz_buckler")] }], level: 1, source: src("Equipment") };
  const DATA = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_duellist", "Zorp-duellist", { hitDice: "D10" }),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [{ kind: "weaponTraining", category: "martial", level: 1, source: src("Proficiencies") }, { kind: "armorTraining", armor: "shields", level: 1, source: src("Proficiencies") }, gear],
      },
    ],
  };
  const hauler = { kind: "startingEquipment", options: [{ entries: [item("Zorp maul", "weapons", "zz_maul"), item("Zorp buckler", "armor", "zz_buckler")] }], level: 1, source: src("Equipment") };
  DATA.classes.push({ ...DATA.classes.at(-1)!, summary: cls("zz_hauler", "Zorp-hauler", { hitDice: "D10" }), facts: [...(DATA.classes.at(-1)!.facts as unknown[]).slice(0, 2), hauler] } as never);
  const BASE = "/builder?class=zz_duellist&race=zz_skyfolk&background=zz_hermit";
  const failWeapons = () =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response("{}", { status: 500 });
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        return new Response(JSON.stringify(DATA));
      }),
    );
  const stored = () => (JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "{\"values\":{}}") as { values: Record<string, string> }).values;
  const boxOf = (title: string) => sheet().getByRole("region", { name: title }) as HTMLElement;
  const acValue = () => boxOf("Armour Class").querySelector(".sheet-value")!.textContent!;
  const rows = () => [...boxOf("Attacks").querySelectorAll("li.sheet-attack")].map((li) => `${li.querySelector(".atk-hand")?.textContent ?? "-"}: ${li.querySelector(".atk-name")!.textContent}`);
  const openPanel = async () => {
    await screen.findByLabelText("Character name");
    if (stepBtn("Equipment").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Equipment"));
    const panel = within(await screen.findByRole("region", { name: "What you're wearing and holding" }));
    await unfoldWearing();
    return panel;
  };
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/weapons")) return new Response(JSON.stringify(WEAPONS));
        if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOR));
        return new Response(JSON.stringify(DATA));
      }),
    );
  });

  const attackRow = (name: string) => [...boxOf("Attacks").querySelectorAll("li.sheet-attack")].find((li) => li.querySelector(".atk-name")!.textContent === name)!;
  const glows = (el: Element) => el.classList.contains("glow-a") || el.classList.contains("glow-b");

  it("previews a choice on hover and focus without storing it, but not the one already in effect", async () => {
    renderAt(BASE);
    const panel = await openPanel();
    await waitFor(() => expect(acValue()).toContain("11"));
    const empty = slotBtn(panel, "Off hand", "Empty");
    for (const [on, off] of [[fireEvent.mouseEnter, fireEvent.mouseLeave], [fireEvent.focus, fireEvent.blur]] as const) {
      on(empty);
      await waitFor(() => expect(acValue()).toContain("9"));
      expect(boxOf("Armour Class").classList.contains("is-preview")).toBe(true);
      expect(boxOf("Armour Class").textContent).toContain("was 11");
      expect(stored()).toEqual(expect.not.objectContaining({ ho: expect.anything() }));
      off(empty);
      await waitFor(() => expect(acValue()).toContain("11"));
    }
    fireEvent.mouseEnter(slotBtn(panel, "Off hand", "Zorp buckler — Shield · +2 AC"));
    expect(document.querySelector(".is-preview")).toBeNull();
  });

  it("marks a line whose hand alone would change, with no 'was', and glows it once picked", async () => {
    renderAt(BASE);
    const panel = await openPanel();
    await waitFor(() => expect(attackRow("Zorp shortblade")).toBeTruthy());
    const dirk = slotBtn(panel, "Main hand", "Zorp dirk");
    fireEvent.mouseEnter(dirk);
    await waitFor(() => expect(attackRow("Zorp shortblade").classList.contains("is-preview")).toBe(true));
    expect(attackRow("Zorp shortblade").querySelector(".was")).toBeNull();
    fireEvent.click(dirk);
    expect(stored().hm).toBe("zz_dirk");
    await waitFor(() => expect(glows(attackRow("Zorp shortblade"))).toBe(true));
    expect(document.querySelector(".is-preview")).toBeNull();
  });

  it("a locked off hand takes no click and gives no preview", async () => {
    renderAt(`${BASE}&hm=zz_maul`);
    const panel = await openPanel();
    await waitFor(() => expect(offLocked(panel)).toBe(true));
    const shield = slotBtn(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
    fireEvent.mouseEnter(shield);
    fireEvent.focus(shield);
    expect(document.querySelector(".is-preview")).toBeNull();
    fireEvent.click(shield);
    expect(stored().ws).toBeUndefined();
  });

  it("does not preview on a phone", async () => {
    vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
    renderAt(BASE);
    await screen.findByText(/Step \d of 6/);
    fireEvent.click(stepBtn("Equipment"));
    const panel = within(await screen.findByRole("region", { name: "What you're wearing and holding" }));
    await unfoldWearing();
    await waitFor(() => expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy());
    const empty = slotBtn(panel, "Off hand", "Empty");
    fireEvent.mouseEnter(empty);
    fireEvent.focus(empty);
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(document.querySelector(".is-preview")).toBeNull();
    expect(acValue()).toContain("11");
  });

  it("does not glow when the weapons fail to load", async () => {
    failWeapons();
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rows()).toContain("-: Zorp maul"));
    expect(document.querySelector(".glow-a, .glow-b")).toBeNull();
  });

  it("lists a weapon's properties where it is chosen, but not on the sheet's Equipment box", async () => {
    renderAt(BASE);
    const panel = await openPanel();
    await waitFor(() => expect(optionsIn(panel, "Main hand")).toContain("Zorp shortblade — Martial melee · 1d6 slashing · light"));
    expect(optionsIn(panel, "Off hand").join("|")).toContain("1d4 slashing · light");
    expect(optionsIn(panel, "Main hand").join("|")).toContain("2d6 slashing · two-handed");
    expect(boxOf("Equipment").textContent).toContain("2d6 slashing");
    expect(boxOf("Equipment").textContent).not.toContain("two-handed");
  });

  it("fills in a weapon and shield, and lets the player put a second weapon in the off hand", async () => {
    renderAt(BASE);
    const panel = await openPanel();
    await waitFor(() => expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy());
    expect(chosenIn(panel, "Main hand")).toBe("Zorp shortblade");
    expect(chosenIn(panel, "Off hand")).toBe("Zorp buckler — Shield · +2 AC");
    expect(optionsIn(panel, "Off hand")).toEqual(["Empty", "Zorp dirk — Martial melee · 1d4 slashing · light", "Zorp buckler — Shield · +2 AC"]);
    expect(panel.getByText(/Chosen for you/)).toBeTruthy();
    chooseIn(panel, "Off hand", "Zorp dirk");
    expect(stored().ho).toBe("zz_dirk");
    expect(stored().ws).toBeUndefined();
    await waitFor(() => expect(acValue()).toContain("9"));
    expect(rows()).toEqual(["Main hand: Zorp shortblade", "Off hand: Zorp dirk", "-: Unarmed strike", "Carried: Zorp maul"]);
    expect(panel.queryByText(/Chosen for you/)).toBeNull();
    chooseIn(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
    expect(stored().ws).toBe("1");
    expect(stored().ho).toBeUndefined();
    await waitFor(() => expect(acValue()).toContain("11"));
  });

  it("a two-handed main hand takes both hands and the shield off the Armour Class, and changing back restores them", async () => {
    renderAt(`${BASE}&ws=1`);
    const panel = await openPanel();
    await waitFor(() => expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy());
    expect(acValue()).toContain("11");
    chooseIn(panel, "Main hand", "Zorp maul");
    expect(stored()).toMatchObject({ hm: "zz_maul", ws: "1" });
    await waitFor(() => expect(acValue()).toContain("9"));
    expect(offLocked(panel)).toBe(true);
    expect(panel.getByText("Both hands are on the Zorp maul.")).toBeTruthy();
    expect(rows()[0]).toBe("Main hand: Zorp maul");
    chooseIn(panel, "Main hand", "Zorp shortblade");
    await waitFor(() => expect(acValue()).toContain("11"));
    expect(chosenIn(panel, "Off hand")).toBe("Zorp buckler — Shield · +2 AC");
  });

  it("'Start again' clears the hand picks", async () => {
    renderAt(`${BASE}&hm=zz_maul&ho=none`);
    await screen.findByLabelText("Character name");
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    expect(stored().hm).toBeUndefined();
    expect(stored().ho).toBeUndefined();
  });

  it("explains the off-hand attack", async () => {
    renderAt(`${BASE}&ho=zz_dirk&ws=0`);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(document.querySelector('[data-explain="zorp dirk off hand attack"]')).not.toBeNull());
    openDetail("zorp dirk off hand attack");
    expect(document.querySelector(".explain-pop")!.textContent).toContain(
      "Zorp dirk (off hand): Strength −1 + proficiency +2 = +1; damage 1d4 − Strength 1 = 1d4-1 slashing. Strength is added to this damage because it is a penalty, which always counts. Bonus action, after you attack with your main hand.",
    );
  });

  it("while the weapons cannot be loaded, choosing the shield replaces the stored off-hand weapon", async () => {
    failWeapons();
    renderAt(`${BASE}&ho=zz_dirk&ws=0`);
    const panel = await openPanel();
    await waitFor(() => expect(panel.getByText(/could not be loaded/)).toBeTruthy());
    expect(chosenIn(panel, "Off hand")).toBe("Empty");
    chooseIn(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
    expect(stored().ws).toBe("1");
    expect(stored().ho).toBeUndefined();
  });

  it("while the weapons cannot be loaded, leaves the shield off and keeps the stored off-hand weapon", async () => {
    failWeapons();
    renderAt(`${BASE}&ho=zz_dirk`);
    const panel = await openPanel();
    await waitFor(() => expect(panel.getByText(/could not be loaded/)).toBeTruthy());
    // The stored weapon can't be checked, but it is what the off hand was given, so no shield is filled in.
    await waitFor(() => expect(chosenIn(panel, "Off hand")).toBe("Empty"));
    chooseIn(panel, "Off hand", "Empty");
    expect(stored()).toMatchObject({ ho: "zz_dirk" });
  });

  it("says nowhere for a weapon line while the weapons cannot be loaded", async () => {
    failWeapons();
    renderAt(BASE);
    await screen.findByLabelText("Character name");
    await waitFor(() => expect(rows()).toContain("-: Zorp maul"));
    expect(boxOf("Attacks").querySelectorAll(".atk-hand")).toHaveLength(0);
  });

  it("clicking the choice already in effect changes nothing", async () => {
    renderAt("/builder?class=zz_hauler&race=zz_skyfolk&background=zz_hermit");
    const panel = await openPanel();
    await waitFor(() => expect(chosenIn(panel, "Main hand")).toBe("Zorp maul"));
    const before = localStorage.getItem(DRAFT_KEY);
    const hint = () => screen.getByRole("region", { name: "What you're wearing and holding" }).querySelector(".eq-summary")!.textContent;
    const shown = hint();
    expect(chosenIn(panel, "Off hand")).toBe("Empty");
    chooseIn(panel, "Off hand", "Empty");
    chooseIn(panel, "Main hand", "Zorp maul");
    expect(localStorage.getItem(DRAFT_KEY)).toBe(before);
    expect(hint()).toBe(shown);
  });

  it("does not lock the off hand for a two-handed weapon that was only filled in", async () => {
    renderAt("/builder?class=zz_hauler&race=zz_skyfolk&background=zz_hermit");
    const panel = await openPanel();
    await waitFor(() => expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy());
    expect(chosenIn(panel, "Main hand")).toBe("Zorp maul");
    expect(offLocked(panel)).toBe(false);
    expect(panel.getByText("Both hands are on the Zorp maul. Choose something here to put it away.")).toBeTruthy();
    expect(panel.getByText(/shield left off because your weapons need both hands/i)).toBeTruthy();
    chooseIn(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
    await waitFor(() => expect(acValue()).toContain("11"));
    expect(chosenIn(panel, "Main hand")).toBe("Empty");
  });

  it("fills in the shield once the main hand is emptied, though every weapon is two-handed", async () => {
    renderAt("/builder?class=zz_hauler&race=zz_skyfolk&background=zz_hermit");
    const panel = await openPanel();
    await waitFor(() => expect(chosenIn(panel, "Main hand")).toBe("Zorp maul"));
    chooseIn(panel, "Main hand", "Empty");
    expect(stored().ws).toBeUndefined();
    await waitFor(() => expect(chosenIn(panel, "Off hand")).toBe("Zorp buckler — Shield · +2 AC"));
    expect(acValue()).toContain("11");
    expect(panel.queryByText(/shield left off/i)).toBeNull();
  });

  describe("the line in the coach, and the sheet's own pickers", () => {
    const hide = { dmOnly: false, id: "zz_hide", documentKey: "phb-2014", name: "Zorp hide", category: "medium", acBase: 14, addsDexModifier: true, dexModifierCap: 2, strengthRequired: null, stealthDisadvantage: false, acDisplay: "" };
    const kit = (entries: unknown[]) => ({ kind: "startingEquipment", options: [{ entries }], level: 1, source: src("Equipment") });
    const trained = (armor: string) => ({ kind: "armorTraining", armor, level: 1, source: src("Proficiencies") });
    const knightClass = (id: string, name: string, entries: unknown[], armour: string[] = []) => ({ ...DATA.classes.at(-1)!, summary: cls(id, name, { hitDice: "D10" }), facts: [{ kind: "weaponTraining", category: "martial", level: 1, source: src("Proficiencies") }, ...["shields", ...armour].map(trained), kit(entries)] });
    const hideItem = item("Zorp hide", "armor", "zz_hide");
    const MORE = {
      ...DATA,
      classes: [
        ...DATA.classes,
        knightClass("zz_knight", "Zorp-warden", [hideItem, item("Zorp shortblade", "weapons", "zz_short"), item("Zorp dirk", "weapons", "zz_dirk"), item("Zorp buckler", "armor", "zz_buckler")], ["medium"]),
        knightClass("zz_novice", "Zorp-novice", [hideItem]),
        knightClass("zz_twin", "Zorp-twin", [{ ...item("Zorp dirk", "weapons", "zz_dirk"), quantity: 2 }]),
      ],
    };
    const KNIGHT = "/builder?class=zz_knight&race=zz_skyfolk&background=zz_hermit&abp=15,14,13,12,10,8";
    const ARMOURS = page([...ARMOR.items, hide]);
    const serve = (failed = false) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string) => {
          const u = String(url);
          if (u.startsWith("/api/rules/weapons")) return failed ? new Response("{}", { status: 500 }) : new Response(JSON.stringify(WEAPONS));
          if (u.startsWith("/api/rules/armor")) return new Response(JSON.stringify(ARMOURS));
          return new Response(JSON.stringify(MORE));
        }),
      );
    beforeEach(() => serve());

    it("keeps a load failure on show while folded", async () => {
      // The novice owns no weapon; the knight does, so there is something to fail to load.
      serve(true);
      renderAt(KNIGHT);
      const panel = await line();
      await waitFor(() => expect(panel.getByText(/could not be loaded/)).toBeTruthy());
      expect(panel.queryByRole("group")).toBeNull();
    });

    const line = async () => {
      await screen.findByLabelText("Character name");
      if (stepBtn("Equipment").getAttribute("aria-expanded") !== "true") fireEvent.click(stepBtn("Equipment"));
      return within(await screen.findByRole("region", { name: "What you're wearing and holding" }));
    };
    const summary = () => document.querySelector(".eq-summary")!.textContent;
    const figure = (panel: ReturnType<typeof within>, group: string, name: string) => slotBtn(panel, group, name).querySelector(".eq-fig")!.textContent;
    const attack = (name: string, hand: string) => {
      const li = [...boxOf("Attacks").querySelectorAll("li.sheet-attack")].find((x) => x.querySelector(".atk-name")!.textContent === name && x.querySelector(".atk-hand")?.textContent === hand)!;
      return `${li.querySelector(".atk-bonus")!.textContent} to hit, ${li.querySelector(".atk-damage")!.textContent}`;
    };

    it("says what is in effect in one sentence, filled in or chosen", async () => {
      renderAt(KNIGHT);
      const panel = await line();
      await waitFor(() => expect(summary()).toBe("Chosen for you: Zorp hide, Zorp shortblade and Zorp buckler."));
      expect(panel.queryByRole("group", { name: "Armour" })).toBeNull();
      await unfoldWearing();
      chooseIn(panel, "Off hand", "Zorp dirk");
      await waitFor(() => expect(summary()).toBe("Your choice: Zorp hide, Zorp shortblade and Zorp dirk."));
      chooseIn(panel, "Armour", "None");
      chooseIn(panel, "Main hand", "Empty");
      chooseIn(panel, "Off hand", "Empty");
      await waitFor(() => expect(summary()).toBe("Your choice: nothing worn or held."));
    });

    it("counts the same weapon in both hands", async () => {
      renderAt("/builder?class=zz_twin&race=zz_skyfolk&background=zz_hermit&hm=zz_dirk&ho=zz_dirk");
      await line();
      await waitFor(() => expect(summary()).toBe("Your choice: 2 × Zorp dirk."));
    });

    it("unfolds with Change and folds with Done", async () => {
      renderAt(KNIGHT);
      const panel = await line();
      const change = await screen.findByRole("button", { name: "Change what you wear and hold" });
      expect(change.getAttribute("aria-expanded")).toBe("false");
      fireEvent.click(change);
      expect(change.getAttribute("aria-expanded")).toBe("true");
      expect(change.textContent).toBe("Done");
      expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy();
      fireEvent.click(change);
      await waitFor(() => expect(panel.queryByRole("group", { name: "Main hand" })).toBeNull());
      expect(change.textContent).toBe("Change");
    });

    it("shows beside each choice the figure the sheet then shows", async () => {
      renderAt(KNIGHT);
      const panel = await line();
      await unfoldWearing();
      await waitFor(() => expect(panel.getByRole("group", { name: "Main hand" })).toBeTruthy());

      const main = figure(panel, "Main hand", "Zorp dirk");
      chooseIn(panel, "Main hand", "Zorp dirk");
      await waitFor(() => expect(attack("Zorp dirk", "Main hand")).toBe(main));

      const off = figure(panel, "Off hand", "Zorp shortblade");
      chooseIn(panel, "Off hand", "Zorp shortblade");
      await waitFor(() => expect(attack("Zorp shortblade", "Off hand")).toBe(off));

      const none = figure(panel, "Armour", "None");
      chooseIn(panel, "Armour", "None");
      await waitFor(() => expect(`Armour Class ${acValue()}`).toBe(none));
      const worn = figure(panel, "Armour", "Zorp hide");
      expect(worn).not.toBe(none);
      chooseIn(panel, "Armour", "Zorp hide");
      await waitFor(() => expect(`Armour Class ${acValue()}`).toBe(worn));

      const shield = figure(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
      chooseIn(panel, "Off hand", "Zorp buckler — Shield · +2 AC");
      await waitFor(() => expect(`Armour Class ${acValue()}`).toBe(shield));
      // Giving up the shield says what that leaves; an empty main hand has nothing to say.
      expect(figure(panel, "Off hand", "Empty")).toMatch(/^Armour Class \d+$/);
      expect(slotBtn(panel, "Main hand", "Empty").querySelector(".eq-fig")).toBeNull();
    });

    it("keeps warnings on show while folded", async () => {
      serve(true);
      renderAt("/builder?class=zz_novice&race=zz_skyfolk&background=zz_hermit&wa=zz_hide&hm=zz_maul");
      const panel = await line();
      await waitFor(() => expect(panel.getByText(/Not trained in medium armour/)).toBeTruthy());
      expect(panel.queryByRole("group")).toBeNull();
    });

    describe("with the coach hidden", () => {
      const openSheet = async (path = KNIGHT) => {
        localStorage.setItem("table-forge.builder.coach", "hidden");
        renderAt(path);
        await screen.findByLabelText("Character name");
      };
      const dialog = () => document.querySelector(".pick-fold:not([inert]) .picker") as HTMLElement | null;
      const picker = () => within(dialog()!);
      const armourLine = () => screen.findByRole("button", { name: /^Change armour: / });

      it("changes the armour and the shield under Armour Class", async () => {
        await openSheet();
        const button = await armourLine();
        await waitFor(() => expect(button.textContent).toBe("Zorp hide + Zorp buckler"));
        fireEvent.click(button);
        expect(dialog()!.querySelector("h2")!.textContent).toBe("Armour");
        expect(dialog()!.querySelector(".picker-left")!.textContent).toBe("");
        expect(chosenIn(picker(), "Shield")).toBe("Carried");
        chooseIn(picker(), "Shield", "Not carried");
        expect(stored().ho).toBe("none");
        await waitFor(() => expect(button.textContent).toBe("Zorp hide"));
        chooseIn(picker(), "Armour", "None");
        await waitFor(() => expect(button.textContent).toBe("No armour"));
        chooseIn(picker(), "Shield", "Carried");
        expect(stored().ws).toBe("1");
        await waitFor(() => expect(button.textContent).toBe("No armour + Zorp buckler"));
        fireEvent.keyDown(document, { key: "Escape" });
        await waitFor(() => expect(dialog()).toBeNull());
        expect(document.activeElement).toBe(button);
      });

      it("locks the shield while a picked two-handed weapon needs both hands", async () => {
        await openSheet("/builder?class=zz_hauler&race=zz_skyfolk&background=zz_hermit&hm=zz_maul");
        fireEvent.click(await armourLine());
        await waitFor(() => expect(picker().getByText("Both hands are on the Zorp maul.")).toBeTruthy());
        expect(slotBtns(picker(), "Shield").every((b) => b.getAttribute("aria-disabled") === "true")).toBe(true);
        chooseIn(picker(), "Shield", "Carried");
        expect(stored().ws).toBeUndefined();
      });

      it("changes what is held from the Attacks box, one picker at a time", async () => {
        await openSheet();
        fireEvent.click(await armourLine());
        fireEvent.click(await screen.findByRole("button", { name: "Change what you hold" }));
        await waitFor(() => expect(document.querySelectorAll(".pick-fold:not([inert]) .picker")).toHaveLength(1));
        expect(boxOf("Attacks").contains(dialog())).toBe(true);
        chooseIn(picker(), "Main hand", "Zorp dirk");
        expect(stored().hm).toBe("zz_dirk");
        fireEvent.click(picker().getByRole("button", { name: "Close" }));
        await waitFor(() => expect(dialog()).toBeNull());
        fireEvent.click(screen.getByRole("button", { name: "Change what you hold" }));
        fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
        await waitFor(() => expect(screen.queryByRole("button", { name: "Change what you hold" })).toBeNull());
        expect(dialog()).toBeNull();
      });

      it("leaves wearing out of the Equipment picker", async () => {
        await openSheet();
        fireEvent.click(await screen.findByRole("button", { name: "Change equipment" }));
        expect(picker().queryByRole("group", { name: "Main hand" })).toBeNull();
        expect(screen.queryByRole("region", { name: "What you're wearing and holding" })).toBeNull();
      });
    });
  });
});

describe("the redesigned sheet", () => {
  const COACH_KEY = "table-forge.builder.coach";
  const hideBtn = () => screen.getByRole("button", { name: /^(Hide|Show) coach$/ });
  const slot = (id: string) => document.querySelector(`[data-slot="${id}"]`) as HTMLElement;
  const coach = () => document.querySelector("aside.coach") as HTMLElement;
  const dimmed = (el: Element) => el.classList.contains("dim");
  const FINISHED = "/builder?class=zz_brawler&race=zz_rockfolk&subrace=zz_hillfolk&background=zz_wayfarer&abm=manual&abn=15,13,14,10,12,8";

  it("shows initiative as the Dexterity modifier, with where it comes from", async () => {
    renderAt(FINISHED);
    await screen.findByLabelText("Character name");
    expect(within(sheet().getByRole("region", { name: "Initiative" })).getByText("+1")).toBeTruthy();
    expect(partsOf("initiative")).toEqual(["+1 Dexterity"]);
  });

  it("writes the character as a sentence whose parts open their steps", async () => {
    renderAt("/builder?background=zz_outlier");
    await screen.findByLabelText("Character name");
    expect(document.querySelector(".sentence")!.textContent).toContain("Level 1 class (choose class), a race (choose race) who used to be a");
    fireEvent.click(slot("race"));
    expect(stepBtn("Race").getAttribute("aria-expanded")).toBe("true");
    expect(slot("race").getAttribute("aria-current")).toBe("step");
    expect(slot("class").hasAttribute("aria-current")).toBe(false);
    expect(slot("class").textContent).toContain("(choose class)");
    expect(document.querySelectorAll(".slot[aria-expanded]")).toHaveLength(0);
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Choose a race" }));
  });

  it("puts the class first, and takes a or an from the race on show, preview included", async () => {
    const species = [...OPTIONS.species, { summary: sp("zz_oakfolk", "Oakfolk"), facts: null }];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...OPTIONS, species }))));
    renderAt("/builder?class=zz_brawler&race=zz_skyfolk");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Oakfolk" });
    const sentence = () => document.querySelector(".sentence")!.textContent!.replace(/ \([^()]*(choose|change)[^()]*\)/g, "");
    expect([...document.querySelectorAll(".sentence .slot")].map((s) => s.getAttribute("data-slot"))).toEqual(["class", "race", "background"]);
    expect(sentence()).toContain("Level 1 Brawler, a Skyfolk who used to be");
    fireEvent.mouseEnter(radio("Oakfolk").closest(".b-card")!);
    expect(sentence()).toContain("Brawler, an Oakfolk who used to be");
    fireEvent.mouseLeave(radio("Oakfolk").closest(".b-card")!);
    expect(sentence()).toContain("Brawler, a Skyfolk who used to be");
  });

  it("fades values that did not come from the part of the sentence pointed at, but not during a preview", async () => {
    renderAt(FINISHED);
    await screen.findByLabelText("Character name");
    await openPick("Race");
    await change("race").catch(() => {});
    // Unfolding focuses the picked card, which previews it.
    fireEvent.blur((document.activeElement as HTMLElement).closest(".b-card")!);
    await screen.findByRole("radio", { name: "Skyfolk" });
    fireEvent.mouseEnter(slot("race"));
    expect(dimmed(box("CON"))).toBe(false);
    expect(dimmed(box("INT"))).toBe(true);
    fireEvent.mouseLeave(slot("race"));
    expect(document.querySelector(".dim")).toBeNull();
    fireEvent.focus(slot("class"));
    expect(dimmed(rowOf("Saves", "Strength"))).toBe(false);
    expect(dimmed(rowOf("Saves", "Charisma"))).toBe(true);
    fireEvent.mouseEnter(radio("Skyfolk").closest(".b-card")!);
    expect(document.querySelector(".dim")).toBeNull();
  });

  it("hides and shows the coach, remembering it apart from the character; only its button shows it", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    fireEvent.click(hideBtn());
    expect(hideBtn().getAttribute("aria-expanded")).toBe("false");
    expect(coach().hasAttribute("inert")).toBe(true);
    expect(localStorage.getItem(COACH_KEY)).toBe("hidden");
    expect(localStorage.getItem(DRAFT_KEY) ?? "").not.toContain("coach");
    cleanup();
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(hideBtn().textContent).toBe("Show coach");
    fireEvent.click(slot("class"));
    // The sheet's own buttons never show it.
    expect(hideBtn().textContent).toBe("Show coach");
    expect(screen.getByRole("region", { name: "Choose a class" })).toBeTruthy();
    fireEvent.click(hideBtn());
    expect(localStorage.getItem(COACH_KEY)).toBeNull();
  });

  it("offers the next unfinished step when no step is open", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    fireEvent.click(stepBtn("Class"));
    expect(screen.getByText("No step is open.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next: Class \u2192" }));
    expect(stepBtn("Class").getAttribute("aria-expanded")).toBe("true");
  });

  it("shows what is still to choose as buttons that open the right step", async () => {
    renderAt("/builder?class=zz_brawler&abm=manual");
    await screen.findByLabelText("Character name");
    for (const [name, step] of [
      ["Set your ability scores", "Ability scores"],
      ["Brawler: choose 2 skills", "Skills and languages"],
      ["Choose or buy a weapon", "Equipment"],
    ] as const) {
      fireEvent.click(sheet().getByRole("button", { name }));
      expect(stepBtn(step).getAttribute("aria-expanded")).toBe("true");
    }
    expect(sheet().getByRole("button", { name: "Brawler: choose 2 skills" })).toBeTruthy();
  });

  it("moves focus into the step from a phone's sheet view, even when that step is already the open one", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(stepBtn("Class").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    fireEvent.click(slot("class"));
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Choose a class" }));
  });

  it("keeps the 'proficiency not known' caveat with the sum, and drops it once the class says", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    const detail = openDetail("wisdom saving throw");
    expect(detail.querySelector(".chip")).not.toBeNull();
    expect(detail.textContent).toContain("Pick a class to see which saving throws you are proficient in.");
    expect(rowOf("Saves", "Wisdom").textContent).toContain("proficiency not known");
    cleanup();
    renderAt("/builder?class=zz_brawler");
    await screen.findByLabelText("Character name");
    expect(openDetail("wisdom saving throw").textContent).not.toContain("Pick a class");
    expect(rowOf("Saves", "Wisdom").textContent).toContain("not proficient");
  });

  it("explains a dashed dot before there is a class or any score, saying it once", async () => {
    renderAt("/builder?abm=manual");
    await screen.findByLabelText("Character name");
    const text = openDetail("wisdom saving throw").textContent!;
    expect(text.split("Pick a class to see which saving throws you are proficient in.")).toHaveLength(2);
  });

  it("marks only the part of the sentence a subclass preview renames, showing the new name there", async () => {
    renderAt("/builder?class=zz_zealot&race=zz_skyfolk&background=zz_hermit");
    await openPick("Class");
    const slot = (id: string) => document.querySelector(`[data-slot="${id}"]`) as HTMLElement;
    const card = (await screen.findByRole("radio", { name: "Flameheart" })).closest(".b-card")!;
    fireEvent.mouseEnter(card);
    expect(slot("class").textContent).toContain("Zealot (Flameheart)");
    expect(slot("class").classList.contains("is-preview")).toBe(true);
    expect(slot("race").classList.contains("is-preview")).toBe(false);
    expect(slot("background").classList.contains("is-preview")).toBe(false);
    expect(document.querySelector(".who")!.classList.contains("is-preview")).toBe(false);
    fireEvent.mouseLeave(card);
    expect(slot("class").textContent).not.toContain("Flameheart");
    expect(slot("class").classList.contains("is-preview")).toBe(false);
  });

  it("closes an open pop-up when the step changes", async () => {
    renderAt("/builder?class=zz_brawler");
    await openAbilities();
    fireEvent.click(screen.getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByRole("region", { name: /Why\? about ability bonuses/ })).toBeTruthy();
    fireEvent.click(stepBtn("Background"));
    expect(screen.queryByRole("region", { name: /Why\? about ability bonuses/ })).toBeNull();
    expect(document.querySelector(".ab-pop")).toBeNull();
  });

  it("starts each step at the top of the coach, but keeps the place within a step", async () => {
    renderAt("/builder");
    const radioEl = await screen.findByRole("radio", { name: "Mystic" });
    const body = document.querySelector(".coach-body") as HTMLElement;
    body.scrollTop = 120;
    fireEvent.click(radioEl);
    await waitFor(() => expect(stepBtn("Class").textContent).toContain("Mystic"));
    expect(body.scrollTop).toBe(120);
    fireEvent.click(stepBtn("Race"));
    expect(body.scrollTop).toBe(0);
  });

  it("calls a step expanded only while its panel is on screen", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(stepBtn("Class").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(hideBtn());
    const hidden = document.querySelector<HTMLElement>('.stepbar [aria-current="step"]')!;
    expect(hidden.getAttribute("aria-expanded")).toBe("false");
    expect(hidden.getAttribute("aria-controls")).toBeNull();
    cleanup();
    localStorage.clear();
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })),
    );
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Brawler" });
    fireEvent.click(screen.getByRole("button", { name: "Sheet" }));
    expect(stepBtn("Class").getAttribute("aria-expanded")).toBe("false");
  });

  it("marks trained saves and skills before the scores are set", async () => {
    renderAt("/builder?class=zz_brawler&background=zz_wayfarer&abm=manual");
    await screen.findByLabelText("Character name");
    for (const row of [rowOf("Saves", "Strength"), rowOf("Skills", "Insight")]) {
      expect(proficient(row)).toBe(true);
      expect(row.textContent).not.toContain("not proficient");
    }
    expect(openDetail("insight").textContent).not.toContain("not trained");
    expect(proficient(rowOf("Saves", "Charisma"))).toBe(false);
  });

});

describe("the bar at the foot of the coach, and the cards that fold", () => {
  const narrow = () => vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
  const bar = () => within(document.querySelector(".nextbar") as HTMLElement);
  const barText = () => bar().getByRole("status").textContent;
  const main = () => document.querySelector(".nextbar-main") as HTMLButtonElement;
  const shownRadios = (group: RegExp) => screen.queryAllByRole("radiogroup", { name: group }).flatMap((g) => within(g).queryAllByRole("radio"));

  it("says to choose when nothing is picked, with a quieter way on", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(main().textContent).toBe("Choose a class");
    expect(barText()).toBe("Choose a class");
    fireEvent.click(main());
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Classes" }));
    fireEvent.click(bar().getByRole("button", { name: "Skip to Race \u2192" }));
    expect(main().textContent).toBe("Choose a race");
  });

  it("names the outstanding choice, leads to it, and offers Next once it is made", async () => {
    renderAt("/builder?class=zz_zealot");
    await screen.findByLabelText("Character name");
    await openPick("Class");
    expect(main().textContent).toBe("Choose a calling");
    fireEvent.click(main());
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Calling" }));
    fireEvent.click(screen.getByRole("radio", { name: "Flameheart" }));
    await waitFor(() => expect(main().textContent).toBe("Next: Race \u2192"));
    fireEvent.click(main());
    expect(screen.getByRole("region", { name: "Choose a race" })).toBeTruthy();
  });

  it("the Ability scores step counts the points left", async () => {
    renderAt("/builder?abp=15,15,14,9,8,8");
    await openAbilities();
    expect(main().textContent).toBe("1 point left to spend");
    fireEvent.click(main());
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Scores" }));
  });

  it("a blocked step says so and leads to the step needed first", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Skills and languages"));
    expect(main().textContent).toBe("Choose your class first \u2192");
    fireEvent.click(main());
    expect(screen.getByRole("region", { name: "Choose a class" })).toBeTruthy();
  });

  it("does not change while a card is only pointed at", async () => {
    renderAt("/builder");
    fireEvent.mouseEnter((await screen.findByRole("radio", { name: "Brawler" })).closest(".b-card")!);
    expect(main().textContent).toBe("Choose a class");
  });

  it("folds the cards to the pick when another choice follows, and unfolds them on request", async () => {
    renderAt("/builder");
    fireEvent.click(await screen.findByRole("radio", { name: "Zealot" }));
    expect(shownRadios(/^Class/)).toEqual([radio("Zealot")]);
    const button = screen.getByRole("button", { name: "Change class" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(radio("Zealot"));
    expect(shownRadios(/^Class/).length).toBeGreaterThan(1);
    // Pressing the card already picked folds again.
    fireEvent.click(radio("Zealot"));
    expect(shownRadios(/^Class/)).toEqual([radio("Zealot")]);
  });

  it("opens a step already picked folded", async () => {
    renderAt("/builder?class=zz_zealot");
    await screen.findByLabelText("Character name");
    await openPick("Class");
    expect(shownRadios(/^Class/)).toEqual([radio("Zealot")]);
  });

  it("does not fold when nothing follows", async () => {
    renderAt("/builder?class=zz_mystic");
    await screen.findByLabelText("Character name");
    await openPick("Class");
    expect(screen.queryByRole("button", { name: "Change class" })).toBeNull();
    expect(shownRadios(/^Class/).length).toBeGreaterThan(1);
  });

  it("Escape from the bar closes the step", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    main().focus();
    fireEvent.keyDown(main(), { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Choose a class" })).toBeNull();
    expect(document.activeElement).toBe(stepBtn("Class"));
  });

  it("stays unfolded while the arrow keys move through the cards, and folds when focus leaves", async () => {
    renderAt("/builder");
    const first = await screen.findByRole("radio", { name: "Brawler" });
    first.focus();
    fireEvent.keyDown(first, { key: "ArrowDown" });
    fireEvent.click(radio("Zealot"));
    radio("Zealot").focus();
    expect(screen.getByRole("button", { name: "Change class" }).getAttribute("aria-expanded")).toBe("true");
    expect(shownRadios(/^Class/).length).toBeGreaterThan(1);
    act(() => screen.getByRole("radio", { name: "Flameheart" }).focus());
    expect(shownRadios(/^Class/)).toEqual([radio("Zealot")]);
  });

  describe("on a phone", () => {
    beforeEach(narrow);

    it("folds once the tray's choice is made, and goes to the choice that follows", async () => {
      renderAt("/builder");
      fireEvent.click(await screen.findByRole("radio", { name: "Zealot" }));
      expect(main().textContent).toBe("Choose a class");
      fireEvent.click(screen.getByRole("button", { name: "Choose Zealot" }));
      expect(shownRadios(/^Class/)).toEqual([radio("Zealot")]);
      expect(document.activeElement).toBe(screen.getByRole("group", { name: "Calling" }));
      expect(main().textContent).toBe("Choose a calling");
    });

    it("offers Done once equipment is chosen", async () => {
      renderAt(`/builder?class=zz_mystic&race=zz_skyfolk&background=zz_hermit`);
      await screen.findByText(/Step \d of 7/);
      fireEvent.click(stepBtn("Equipment"));
      fireEvent.click(screen.getByRole("button", { name: "Done \u2014 back to the sheet" }));
      expect(screen.queryByRole("region", { name: "Choose equipment" })).toBeNull();
    });
  });
});

describe("what the coach says a choice changed", () => {
  const foot = () => document.querySelector(".nextbar [aria-live]") as HTMLElement;
  const lines = () => [...(foot()?.querySelectorAll("li") ?? [])].map((li) => li.textContent!.trim());
  const scored = "abp=15,14,13,12,10,8";
  const BRAWLER = ["Hit points 11 before you fall", "Strength save +4 now trained", "Constitution save +3 now trained", "Hit dice 1d10"];
  const pickClass = async (name: string) => fireEvent.click(await screen.findByRole("radio", { name }));
  /** Picks the Brawler with scores set, and waits for what it changed. */
  const afterBrawler = async () => {
    renderAt(`/builder?${scored}`);
    await openPick("Class");
    await pickClass("Brawler");
    await waitFor(() => expect(lines()).toEqual(BRAWLER));
  };

  it("says nothing on load, then what a pick changed, replaced by the next one and left alone by a hover", async () => {
    renderAt(`/builder?${scored}`);
    await openPick("Class");
    expect(lines()).toEqual([]);
    await pickClass("Brawler");
    expect(lines()).toEqual(BRAWLER);
    expect(foot().textContent).toMatch(/^What that changed: /);
    await change("class").catch(() => {});
    fireEvent.mouseEnter(radio("Zealot").closest(".b-card")!);
    expect(lines()).toEqual(BRAWLER);
    fireEvent.mouseLeave(radio("Zealot").closest(".b-card")!);
    await pickClass("Mystic");
    expect(lines()).toEqual(["Hit points 7 before you fall", "Wisdom save +2 now trained", "Spells 3 cantrips to choose", "Hit dice 1d6"]);
  });

  it("forgets it when the step changes, and keeps it forgotten on the way back", async () => {
    await afterBrawler();
    fireEvent.click(stepBtn("Race"));
    expect(lines()).toEqual([]);
    fireEvent.click(stepBtn("Class"));
    expect(lines()).toEqual([]);
  });

  it("says nothing about clearing a choice or starting again", async () => {
    await afterBrawler();
    fireEvent.click(screen.getByRole("button", { name: "Clear class" }));
    expect(lines()).toEqual([]);
    await pickClass("Brawler");
    expect(lines().length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    expect(lines()).toEqual([]);
  });

  it("is not made or changed by rules data arriving", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (!String(url).startsWith("/api/rules/weapons")) return new Response(JSON.stringify(OPTIONS));
        await gate;
        return new Response(JSON.stringify({ items: [], page: 1, pageSize: 100, total: 0, totalPages: 1 }));
      }),
    );
    await afterBrawler();
    await act(async () => release());
    expect(lines()).toEqual(BRAWLER);
  });

  it("on a phone, names the chosen card above what it changed, within the two lines", async () => {
    asPhone();
    renderAt(`/builder?${scored}`);
    await pickClass("Zealot");
    fireEvent.click(screen.getByRole("button", { name: "Choose Zealot" }));
    // The step still has its subclass to choose, so the player stays in it.
    expect(lines()).toEqual(["Zealot chosen", expect.stringMatching(/^\d+ changes, marked on the sheet$/)]);
  });

  const asPhone = () => vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} })));
});

describe("previews leave the prompts alone", () => {
  it("keeps 'Still to choose' as it is picked while a card is only pointed at", async () => {
    renderAt("/builder?class=zz_mystic");
    await screen.findByLabelText("Character name");
    await openPick("Class");
    const notes = () => document.querySelector(".ab-notes")!;
    const before = notes().textContent;
    fireEvent.mouseEnter(radio("Brawler").closest(".b-card")!);
    expect(document.querySelector(".sentence .slot.is-preview")!.textContent).toContain("Brawler");
    expect(notes().textContent).toBe(before);
    expect(notes().querySelector(".is-preview")).toBeNull();
    // Picking it is what adds the prompt.
    fireEvent.click(radio("Brawler"));
    expect(notes().textContent).toContain("Brawler: choose 2 skills");
  });

  it("has six empty roll boxes before the dice are rolled", async () => {
    renderAt("/builder");
    await openAbilities();
    fireEvent.click(sheet().getByRole("button", { name: "Roll" }));
    const boxes = within(sheet().getByRole("list", { name: "Your rolls" })).getAllByRole("listitem");
    expect(boxes.map((b) => b.textContent)).toEqual(Array.from({ length: 6 }, (_, i) => `Roll ${i + 1} \u2014not rolled yet`));
  });
});

describe("Finish, once everything is chosen", () => {
  const DONE = `/builder?class=zz_mystic&race=zz_skyfolk&background=zz_hermit&abp=15,14,13,12,10,8&pk=${encodeURIComponent("zz_hermit#0=Elvish")}&sp=${encodeURIComponent("zz_mystic%23cantrips=zz_one,zz_two,zz_three")}`;
  const KEY = "table-forge.builder.coach";
  const main = () => document.querySelector(".nextbar-main") as HTMLButtonElement;
  const finishes = () => screen.queryAllByRole("button", { name: "Finish" });
  const coach = () => document.querySelector(".coach") as HTMLElement;
  const open = async (path: string, step: string) => {
    renderAt(path);
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn(step));
  };

  it("is the last step's main button, and only once every step is done", async () => {
    await open(DONE.replace("&abp=15,14,13,12,10,8", ""), "Equipment");
    expect(finishes()).toEqual([]);
    cleanup();
    localStorage.clear();
    await open(DONE, "Equipment");
    expect(finishes()).toEqual([main()]);
    expect(main().textContent).toBe("Finish");
    expect(document.querySelector(".nextbar [role=status]")!.textContent).toBe("Everything is chosen");
  });

  it("hides the coach, remembers it, focuses Show coach, and Show coach brings the step back", async () => {
    await open(DONE, "Equipment");
    fireEvent.click(main());
    const show = screen.getByRole("button", { name: "Show coach" });
    expect(document.activeElement).toBe(show);
    expect(coach().hasAttribute("inert")).toBe(true);
    expect(localStorage.getItem(KEY)).toBe("hidden");
    fireEvent.click(show);
    expect(coach().hasAttribute("inert")).toBe(false);
    expect(screen.getByRole("region", { name: "Choose equipment" })).toBeTruthy();
    expect(main().textContent).toBe("Finish");
  });

  it("is offered quietly on an earlier step, and goes away when something is un-chosen", async () => {
    await open(DONE, "Class");
    expect(main().textContent).toBe("Next: Race \u2192");
    expect(finishes()).toHaveLength(1);
    expect(finishes()[0]!.classList.contains("nextbar-skip")).toBe(true);
    // A class that still wants its subclass picked.
    fireEvent.click(radio("Zealot"));
    expect(finishes()).toEqual([]);
  });

  it("the quiet one hides the coach too", async () => {
    await open(DONE, "Race");
    fireEvent.click(finishes()[0]!);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Show coach" }));
  });

  it("is there when no step is open", async () => {
    renderAt(DONE);
    await screen.findByLabelText("Character name");
    fireEvent.click(finishes()[0]!);
    expect(coach().hasAttribute("inert")).toBe(true);
  });

  it("Start again afterwards leaves the coach hidden, to open at Class", async () => {
    await open(DONE, "Equipment");
    fireEvent.click(main());
    fireEvent.click(screen.getByRole("button", { name: "Start again" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
    expect(coach().hasAttribute("inert")).toBe(true);
    expect(localStorage.getItem(KEY)).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
    expect(screen.getByRole("region", { name: "Choose a class" })).toBeTruthy();
  });

  describe("on a phone", () => {
    beforeEach(() => void vi.stubGlobal("matchMedia", vi.fn((query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} }))));

    it.each(["Equipment", "Race"])("goes to the sheet from %s", async (step) => {
      renderAt(DONE);
      await screen.findByRole("navigation", { name: "Character steps" });
      await screen.findByRole("button", { name: "Finish" });
      fireEvent.click(stepBtn(step));
      expect(screen.queryByRole("button", { name: "Done \u2014 back to the sheet" })).toBeNull();
      fireEvent.click(finishes()[0]!);
      expect(document.querySelector(".nextbar")).toBeNull();
      expect(screen.getByLabelText("Character name")).toBeTruthy();
      expect(localStorage.getItem(KEY)).toBeNull();
    });
  });
});

describe("setting the scores on a wide screen", () => {
  const onSheet = () => document.querySelector(".cb-sheet") as HTMLElement;
  const rows = () => [...onSheet().querySelectorAll(".ab-set")];
  const use = () => screen.queryByRole("button", { name: "Not sure? Fill these in for me" });
  const scores = () => ["STR", "DEX", "CON", "INT", "WIS", "CHA"].map(score);
  const openStep = async (path: string) => {
    renderAt(path);
    await openAbilities();
  };
  const hidden = async (path: string) => {
    renderAt(path);
    await screen.findByLabelText("Character name");
    fireEvent.click(screen.getByRole("button", { name: "Hide coach" }));
  };
  const plus = (ability: string) => within(onSheet()).getByRole("button", { name: new RegExp(`^\\+1 ${ability} from Drifter`) });
  afterEach(() => vi.restoreAllMocks());

  it("has the controls in the coach's rows and none on the sheet while the coach shows", async () => {
    await openStep("/builder?race=zz_drifter");
    expect(rows()).toHaveLength(0);
    expect(onSheet().querySelector(".ab-bonus, .sheet-tools")).toBeNull();
    const panel = within(screen.getByRole("region", { name: "Ability scores" }));
    expect(panel.getByRole("group", { name: "Scores" }).querySelectorAll(".ab-row")).toHaveLength(6);
    fireEvent.click(panel.getByRole("button", { name: "Increase Strength" }));
    expect(score("STR")).toBe("9");
    fireEvent.click(document.querySelector(".nextbar-main") as HTMLElement);
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("scores");
  });

  it("has the controls and the race's +1 toggles on the sheet when the coach is hidden, with no step open", async () => {
    await hidden("/builder?race=zz_drifter&abp=15,14,13,12,10,8");
    expect(rows()).toHaveLength(6);
    expect(rows().every((r) => r.querySelector(".ab-ctl") !== null)).toBe(true);
    // Charisma is excluded by the choice.
    expect(within(onSheet()).queryByRole("button", { name: /^\+1 Charisma/ })).toBeNull();
    fireEvent.click(plus("Strength"));
    fireEvent.click(plus("Wisdom"));
    expect(plus("Strength").getAttribute("aria-pressed")).toBe("true");
    expect(score("STR")).toBe("16");
    expect((plus("Dexterity") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(plus("Strength"));
    expect(score("STR")).toBe("15");
    fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
    expect(score("WIS")).toBe("11");
  });

  it("stars the class's abilities on the +1 toggles", async () => {
    await hidden("/builder?class=zz_brawler&race=zz_drifter");
    expect(plus("Strength").getAttribute("aria-label")).toBe("+1 Strength from Drifter, suggested for your class");
    expect(plus("Strength").textContent).toContain("\u2605");
    expect(plus("Wisdom").textContent).toBe("+1");
  });

  it("'Still to choose' focuses the sheet's controls without opening the coach", async () => {
    await hidden("/builder?class=zz_brawler&race=zz_drifter&abm=array");
    fireEvent.click(within(onSheet()).getByRole("button", { name: "Set your ability scores" }));
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("scores");
    fireEvent.click(within(onSheet()).getByRole("button", { name: "Pick your race's ability bonus" }));
    expect((document.activeElement as HTMLElement).dataset.choice).toBe("0");
    expect(screen.getByRole("button", { name: "Show coach" })).toBeTruthy();
  });

  it("previews the suggestion and writes it when pressed, and says what the class leans on", async () => {
    await openStep("/builder?class=zz_brawler");
    expect(document.querySelector(".ab-suggestion p")!.textContent).toBe("A Brawler leans on Strength first, then Constitution.");
    fireEvent.mouseEnter(use()!);
    expect(score("STR")).toBe("15");
    expect(box("STR").textContent).toContain("was 8");
    fireEvent.mouseLeave(use()!);
    expect(score("STR")).toBe("8");
    fireEvent.click(use()!);
    expect(score("CON")).toBe("14");
    expect(screen.getByText("Points left:").textContent).toContain("0");
  });

  it("writes the suggestion for the standard array and for rolls, and offers none for manual", async () => {
    await openStep("/builder?class=zz_brawler&abm=array");
    fireEvent.click(use()!);
    expect(scores()).toContain("15");
    expect(screen.getByText("All assigned.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Roll" }));
    expect(use()).toBeNull();
    let i = 0;
    const faces = [6, 6, 6, 6];
    vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation(((arr: Uint32Array) => {
      arr[0] = (faces[i++] ?? 1) - 1;
      return arr;
    }) as never);
    fireEvent.click(screen.getByRole("button", { name: "Roll dice" }));
    fireEvent.click(use()!);
    expect(score("STR")).toBe("18");
    fireEvent.click(screen.getByRole("button", { name: "Manual" }));
    expect(use()).toBeNull();
  });

  it("rolls from the tools above the columns, which the coach-hidden link leads to", async () => {
    await hidden("/builder?abm=roll");
    fireEvent.click(within(onSheet()).getByRole("button", { name: "Set your ability scores" }));
    const roll = within(onSheet()).getByRole("button", { name: "Roll dice" });
    expect(document.activeElement).toBe(roll);
    fireEvent.click(roll);
    expect(within(onSheet()).getByRole("button", { name: "Roll again" })).toBeTruthy();
    expect(within(onSheet()).getByRole("list", { name: "Your rolls" }).textContent).toContain("=");
  });

  it("closes the open step on Escape from a control in the coach", async () => {
    await openStep("/builder?abm=array");
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Strength base score" }), { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Ability scores" })).toBeNull();
    expect(document.activeElement).toBe(stepBtn("Ability scores"));
  });
});

describe("choosing on a wide screen with the coach hidden", () => {
  /** The test classes and backgrounds, with a Fighting Style for the Brawler and a language and equipment to choose. */
  const gear = (name: string) => ({ kind: "item", ref: "items", itemId: null, name, quantity: 1 });
  const PICKS = {
    ...OPTIONS,
    classes: OPTIONS.classes.map((c) =>
      c.summary.id !== "zz_brawler"
        ? c
        : {
            ...c,
            facts: [
              ...c.facts!,
              { kind: "fightingStyle", options: [{ name: "Zz Guarding", effect: "defense" }], level: 1, source: src("Fighting Style") },
              { kind: "startingEquipment", options: [{ entries: [gear("Zz club")] }, { entries: [gear("Zz stick")] }], level: 1, source: src("Equipment") },
            ],
          },
    ),
  };
  beforeEach(() => void vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(PICKS)))));

  const onSheet = () => document.querySelector(".cb-sheet") as HTMLElement;
  const coachHidden = () => {
    expect(screen.getByRole("button", { name: "Show coach" })).toBeTruthy();
    expect(document.querySelector(".coach")!.hasAttribute("inert")).toBe(true);
  };
  /** The open picker (one that is closing is out of reach). */
  const dialog = () => document.querySelector(".pick-fold:not([inert]) .picker") as HTMLElement | null;
  const gone = () => waitFor(() => expect(dialog()).toBeNull());
  const title = () => dialog()?.querySelector("h2")!.textContent ?? null;
  const slot = (id: string) => document.querySelector(`[data-slot="${id}"]`) as HTMLButtonElement;
  /** Presses a button and checks the coach stayed away. */
  const press = (el: HTMLElement) => {
    fireEvent.click(el);
    coachHidden();
  };
  const sheetBtn = (name: string | RegExp) => within(onSheet()).getByRole("button", { name });
  const option = (name: string) => within(dialog()!).getByRole("button", { name });
  const hidden = async (path = "/builder") => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    renderAt(path);
    await screen.findByLabelText("Character name");
    coachHidden();
  };

  it("opens the right picker from each of the sheet's buttons, never the coach", async () => {
    await hidden();
    for (const [id, name] of [["class", "Class"], ["race", "Race"], ["background", "Background"]] as const) {
      expect(slot(id).getAttribute("aria-expanded")).toBe("false");
      press(slot(id));
      expect(title()).toBe(name);
      // Under the sentence, as a part of the sheet.
      expect(slot(id).closest(".who")!.nextElementSibling!.contains(dialog())).toBe(true);
      expect(slot(id).getAttribute("aria-expanded")).toBe("true");
      expect(document.querySelectorAll(".picker")).toHaveLength(1);
      // One line for each name: no question, no cards.
      expect(within(dialog()!).queryByRole("radio")).toBeNull();
    }
    for (const [name, picker] of [["Change equipment", "Equipment"], ["Change languages", "Languages"], ["Choose or buy a weapon", "Equipment"]] as const) {
      press(sheetBtn(name));
      expect(title()).toBe(picker);
    }
  });

  it("opens the follow-up asked for, in view and focused", async () => {
    await hidden("/builder?class=zz_brawler&race=zz_rockfolk&background=zz_wayfarer");
    press(sheetBtn(/^Choose a subrace/));
    expect(title()).toBe("Race");
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("subrace");
    press(sheetBtn(/^Not picked yet\. Pick one in the Class step/));
    expect(title()).toBe("Class");
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("style");
    press(sheetBtn(/^Brawler: .*club/i));
    expect(title()).toBe("Equipment");
  });

  it("keeps the coach away for scores, skills and the Manual method", async () => {
    await hidden("/builder?class=zz_brawler&race=zz_drifter");
    press(sheetBtn("Manual"));
    expect(dialog()).toBeNull();
    press(sheetBtn("Set your ability scores"));
    fireEvent.change(within(onSheet()).getAllByRole("spinbutton")[0]!, { target: { value: "15" } });
    coachHidden();
    for (const name of ["Set your ability scores", "Pick your race's ability bonus", "Brawler: choose 2 skills"]) press(sheetBtn(name));
    expect(dialog()).toBeNull();
  });

  it("builds a character from blank, closing a picker once its step has nothing left", async () => {
    await hidden();
    press(slot("class"));
    press(option("Brawler"));
    // A Fighting Style is still to pick: it stays, and says so.
    expect(dialog()!.textContent).toContain("Still to choose: a Fighting Style");
    press(option("Zz Guarding"));
    // The pick shows for a moment first.
    expect(title()).toBe("Class");
    await gone();
    expect(document.activeElement).toBe(slot("class"));
    press(slot("race"));
    press(option("Drifter"));
    await gone();
    press(slot("background"));
    press(option("Hermit"));
    await gone();
    press(sheetBtn("Change languages"));
    press(within(dialog()!).getByRole("button", { name: /^Elvish/ }));
    // More than one pick in a picker never closes it.
    expect(title()).toBe("Languages");
    press(option("Close"));
    expect(document.activeElement).toBe(sheetBtn("Change languages"));
    press(sheetBtn("Change equipment"));
    press(within(dialog()!).getByRole("button", { name: /Zz club/ }));
    expect(title()).toBe("Equipment");
    press(option("Close"));
    press(sheetBtn("Standard array"));
    press(sheetBtn("Manual"));
    within(onSheet())
      .getAllByRole("spinbutton")
      .forEach((input, i) => fireEvent.change(input, { target: { value: String(15 - i) } }));
    press(sheetBtn(/^\+1 Strength from Drifter/));
    press(sheetBtn(/^\+1 Dexterity from Drifter/));
    for (const skill of ["Athletics", "History"]) press(rowOf("Skills", skill).querySelector("button")!);
    expect([...onSheet().querySelectorAll(".todo")].filter((el) => (el as HTMLElement).style.visibility !== "hidden").map((el) => el.textContent)).toEqual(["Choose or buy a weapon"]); // none in this gear
    for (const part of ["class=zz_brawler", "race=zz_drifter", "background=zz_hermit", "Elvish", "fs="]) expect(decodeURIComponent(draftUrl())).toContain(part);
  });

  it("lists \"Just <race>\" ahead of the subraces", async () => {
    await hidden("/builder?race=zz_rockfolk");
    press(slot("race"));
    const names = [...dialog()!.querySelectorAll('[data-todo="subrace"] .b-name')].map((b) => b.textContent!);
    expect(names[0]).toBe("Just Rockfolk");
    expect(names.slice(1)).toEqual([...names.slice(1)].sort((a, b) => a.localeCompare(b)));
    expect(names.length).toBeGreaterThan(1);
  });

  it("lists the names in a picker alphabetically", async () => {
    await hidden("/builder?class=zz_brawler");
    for (const id of ["class", "race", "background"]) {
      press(slot(id));
      const names = [...dialog()!.querySelectorAll('[data-todo="cards"] .b-name')].map((b) => b.textContent!);
      expect(names.length).toBeGreaterThan(1);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
  });

  it("still brings what is left into view after the picker has moved to another part of the sheet", async () => {
    await hidden();
    press(sheetBtn("Change equipment"));
    press(slot("class"));
    const seen: (string | undefined)[] = [];
    Element.prototype.scrollIntoView = function (this: HTMLElement) {
      seen.push(this.dataset.todo);
    };
    press(option("Zealot"));
    delete (Element.prototype as Partial<Element>).scrollIntoView;
    expect(seen).toContain("subclass");
  });

  it("picks a subclass in the class's picker", async () => {
    await hidden();
    press(slot("class"));
    press(option("Zealot"));
    expect(dialog()!.textContent).toContain("Still to choose: a calling");
    press(option("Flameheart"));
    await gone();
    // A finished one can be changed.
    press(slot("class"));
    expect(option("Flameheart").getAttribute("aria-pressed")).toBe("true");
  });

  it("closes by Escape, Close or its button again, putting focus back; a press elsewhere leaves it", async () => {
    await hidden("/builder?class=zz_mystic");
    for (const close of [() => fireEvent.keyDown(document.activeElement!, { key: "Escape" }), () => press(option("Close")), () => press(slot("class"))]) {
      press(slot("class"));
      expect(document.activeElement).toBe(option("Mystic"));
      close();
      expect(dialog()).toBeNull();
      expect(document.activeElement).toBe(slot("class"));
    }
    press(slot("class"));
    fireEvent.pointerDown(screen.getByLabelText("Character name"));
    expect(title()).toBe("Class");
    press(slot("race"));
    expect(title()).toBe("Race");
    expect(document.querySelectorAll(".picker")).toHaveLength(1);
    expect(draftUrl()).toContain("class=zz_mystic");
  });

  it("closes when the coach is shown, losing nothing", async () => {
    await hidden("/builder?class=zz_mystic&race=zz_skyfolk");
    const before = draftUrl();
    press(slot("race"));
    fireEvent.click(screen.getByRole("button", { name: "Show coach" }));
    expect(dialog()).toBeNull();
    expect(draftUrl()).toBe(before);
    // The sheet's buttons are the coach's again.
    expect(slot("race").hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Hide coach" }));
    expect(dialog()).toBeNull();
  });
});

describe("features and traits", () => {
  const feature = (name: string, use: string, more: object = {}) => ({ kind: "feature", use, summary: `${name} in short.`, source: { featureId: `zz_${name}`, name }, ...more });
  const trait = (name: string, use: string) => ({ kind: "feature", use, summary: `${name} in short.`, source: src(name) });
  const style = { kind: "fightingStyle", options: [{ name: "Zz Guarding", effect: "defense" }], level: 1, source: { featureId: "zz_Style", name: "Style" } };
  const summary = cls("zz_fighter", "Zorper");
  const DATA = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      { summary, savingThrows: [], primaryAbilities: [], primaryAbilitiesJoin: null, facts: [feature("Surge", "turn", { level: 1 }), feature("Parry", "trigger", { level: 1 }), feature("Style", "always", { level: 1 }), style] },
    ],
    species: [...OPTIONS.species, { summary: sp("zz_compassfolk", "Compassfolk"), facts: [trait("Compass", "always")] }],
  };
  const document_ = { key: "phb-2014", name: "Zz", displayName: "Zz", publisher: "Zz", author: null, gameSystem: "5e-2014", licenses: [], attribution: "Zz", copyrightNotice: null, url: null, publicationDate: null, visibility: "private", origin: "private" };
  const detail = {
    data: {
      ...summary,
      description: "",
      hitPoints: null,
      savingThrows: [],
      primaryAbilities: [],
      proficiencies: null,
      startingEquipment: null,
      table: [],
      features: [
        { id: "zz_Surge", name: "Surge", description: "The full zz surge text.\n\n| Zz | Roll |\n|---|---|\n| a | 1 |", levels: [1] },
        { id: "zz_Style", name: "Style", description: "The full zz style text.", levels: [1] },
      ],
    },
    document: document_,
    subclasses: [],
  };
  let fails = false;
  let asked: string[] = [];
  beforeEach(() => {
    fails = false;
    asked = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const u = String(url);
        if (u.startsWith("/api/rules/classes/")) {
          asked.push(u);
          return fails ? new Response("{}", { status: 500 }) : new Response(JSON.stringify(detail));
        }
        return new Response(JSON.stringify(DATA));
      }),
    );
  });
  const section = async () => within(await screen.findByRole("region", { name: "Features and traits" }));
  const group = (name: string) => screen.getByRole("group", { name });
  const line = (name: string) => document.querySelector(`[data-explain="${name}"]`) as HTMLButtonElement;

  it("asks for a pick, then says why a picked record has no lines", async () => {
    renderAt("/builder");
    expect((await section()).getByText("Pick a class, race or background to see what it gives you.")).toBeTruthy();
    cleanup();
    localStorage.clear();
    renderAt("/builder?class=zz_brawler");
    expect((await section()).getByText("What Brawler gives you is already in the numbers and lists above.")).toBeTruthy();
    expect(screen.queryByText(/not recorded yet for/)).toBeNull();
    expect(screen.queryByRole("group", { name: "On your turn" })).toBeNull();
  });

  it("tells records with no recorded facts from those with nothing to list, one or several", async () => {
    renderAt("/builder?class=zz_wanderer");
    expect((await section()).getByText("Features are not recorded yet for Wanderer.")).toBeTruthy();
    expect(screen.queryByText(/already in the numbers/)).toBeNull();
    cleanup();
    localStorage.clear();
    renderAt("/builder?class=zz_wanderer&race=zz_mossling&background=zz_hermit");
    expect((await section()).getByText("Features are not recorded yet for Wanderer and Mossling.")).toBeTruthy();
    expect(screen.getByText("What Hermit gives you is already in the numbers and lists above.")).toBeTruthy();
    cleanup();
    localStorage.clear();
    renderAt("/builder?class=zz_brawler&race=zz_skyfolk");
    expect((await section()).getByText("What Brawler and Skyfolk give you is already in the numbers and lists above.")).toBeTruthy();
  });

  it("groups the lines by when they matter, without fetching, and leaves out an empty group", async () => {
    renderAt("/builder?class=zz_fighter&race=zz_compassfolk");
    await section();
    expect(group("On your turn").textContent).toContain("Surge in short.");
    expect(group("When something happens").textContent).toContain("Parry in short.");
    expect(group("Always on").textContent).toContain("Compass in short.");
    expect(line("Style")).toBeNull();
    expect(asked).toEqual([]);
    cleanup();
    localStorage.clear();
    renderAt("/builder?race=zz_compassfolk");
    await section();
    expect(screen.queryByRole("group", { name: "On your turn" })).toBeNull();
    expect(group("Always on")).toBeTruthy();
  });

  it("opens one line at a time to its rules text, and Escape closes it", async () => {
    renderAt("/builder?class=zz_fighter");
    await section();
    fireEvent.click(line("Surge"));
    const open = screen.getByRole("region", { name: "Where Surge comes from" });
    expect(open.textContent).toContain("From your class, Zorper.");
    expect(await within(open).findByText("The full zz surge text.")).toBeTruthy();
    expect(within(open).getByRole("table")).toBeTruthy();
    expect(within(open).getByRole("link", { name: /rules page/ }).getAttribute("href")).toBe("/classes/zz_fighter");
    expect(line("Surge").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(line("Parry"));
    expect(screen.queryByRole("region", { name: "Where Surge comes from" })).toBeNull();
    // The record has no feature of that id.
    expect(await screen.findByText("The rules text for this was not found.")).toBeTruthy();
    fireEvent.keyDown(line("Parry"), { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Where Parry comes from" })).toBeNull();
  });

  it("says when the text cannot be loaded, with a link to the rules page", async () => {
    fails = true;
    renderAt("/builder?class=zz_fighter");
    await section();
    fireEvent.click(line("Surge"));
    const open = screen.getByRole("region", { name: "Where Surge comes from" });
    expect((await within(open).findByRole("alert")).textContent).toBe("The rules text could not be loaded.");
    expect(within(open).getByRole("link", { name: /rules page/ })).toBeTruthy();
  });

  it("has the Fighting Style under Always on, with its rules text when opened", async () => {
    renderAt("/builder?class=zz_fighter");
    await section();
    const box = within(group("Always on")).getByRole("region", { name: "Fighting Style" });
    expect(box.textContent).toContain("Not picked yet");
    expect(within(screen.getByRole("region", { name: "About this character" })).queryByRole("region", { name: "Fighting Style" })).toBeNull();
    expect(await within(openDetail("fighting style")).findByText("The full zz style text.")).toBeTruthy();
  });

  it("previews added and removed lines on hover, and puts them back", async () => {
    renderAt("/builder?class=zz_fighter");
    await openPick("Class");
    await section();
    await change("class").catch(() => {});
    const card = radio("Brawler").closest(".b-card")!;
    fireEvent.mouseEnter(card);
    const gone = document.querySelector('[data-key="feature.zz_fighter.zz_Surge"]')!;
    expect(gone.className).toContain("is-removed");
    expect(gone.textContent).toMatch(/^removed: Surge/);
    // What is picked has not changed, so neither has the note.
    expect(screen.queryByText(/What Brawler gives you/)).toBeNull();
    fireEvent.mouseLeave(card);
    expect(line("Surge")).toBeTruthy();
    cleanup();
    localStorage.clear();
    renderAt("/builder");
    await openPick("Class");
    fireEvent.mouseEnter(radio("Zorper").closest(".b-card")!);
    const added = document.querySelector('[data-key="feature.zz_fighter.zz_Surge"]')!;
    expect(added.className).toContain("is-added");
    expect(added.textContent).toMatch(/^new: Surge/);
  });
});

describe("feature choices", () => {
  const source = { featureId: "zz_quarry", name: "Zorp Quarry" };
  const trait = src("Zorp Ancestry");
  const enemy = { kind: "featureChoice", choice: "favoredEnemy", options: [{ name: "Zz Beasts" }, { name: "Two Folk", asksNames: 2 }], level: 1, source };
  const ancestry = {
    kind: "featureChoice",
    choice: "dragonAncestor",
    options: [{ name: "Zz Ember", damageType: "fire", breath: { shape: "cone", lengthFeet: 15, save: "dexterity" } }, { name: "Zz Brine", damageType: "acid" }],
    source: trait,
  };
  const line_ = { kind: "feature", use: "always", summary: "You hunt.", level: 1, source };
  const DATA = {
    ...OPTIONS,
    classes: [
      ...OPTIONS.classes,
      {
        summary: cls("zz_tracker", "Tracker"),
        savingThrows: [],
        primaryAbilities: [],
        primaryAbilitiesJoin: null,
        facts: [line_, enemy, { kind: "languageChoice", count: 1, mayHaveNone: true, level: 1, source }],
      },
    ],
    species: [...OPTIONS.species, { summary: sp("zz_wyrmfolk", "Wyrmfolk"), facts: [{ kind: "feature", use: "turn", summary: "You breathe.", source: trait }, ancestry] }],
  };
  beforeEach(() => void vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(DATA)))));

  const picks = () => new URLSearchParams(draftUrl().split("?")[1] ?? "").get("pk") ?? "";
  const line = (name: string) => document.querySelector(`[data-explain="${name}"]`) as HTMLElement;
  const todoBtn = (name: string) => screen.queryByRole("button", { name: `Still to choose: ${name}` });
  const nameBox = (n: number) => screen.getByRole("textbox", { name: `${n === 1 ? "First" : "Second"} kind` }) as HTMLInputElement;
  const type = (n: number, value: string) => fireEvent.change(nameBox(n), { target: { value } });

  it("asks a race's ancestry in its step, with a line from the recorded fields, and shows the pick on the trait", async () => {
    renderAt("/builder?class=zz_wanderer&race=zz_wyrmfolk");
    await openPick("Race");
    expect(screen.getByRole("heading", { name: "Which dragon is in your family?" })).toBeTruthy();
    expect(cards("Zorp Ancestry").join("|")).toContain("Fire damage · 15-foot cone");
    expect(screen.getByText("This is called Zorp Ancestry. Pick one to finish this step.")).toBeTruthy();
    expect(todoBtn("Zorp Ancestry")).toBeTruthy();
    expect(line("Zorp Ancestry").contains(todoBtn("Zorp Ancestry"))).toBe(false);
    fireEvent.click(radio("Zz Ember"));
    expect(line("Zorp Ancestry").textContent).toContain("Zorp Ancestry: Zz Ember");
    expect(todoBtn("Zorp Ancestry")).toBeNull();
    expect(screen.getByText("What that changed:", { exact: false }).parentElement!.textContent).toContain("Zorp Ancestry: Zz Ember");
    expect(picks()).toContain("Zz%20Ember");
  });

  it("takes typed names once they are finished, not at each key", async () => {
    renderAt("/builder?class=zz_tracker&race=zz_rockfolk");
    await openPick("Class");
    expect(cards("Zorp Quarry").join("|")).toContain("You choose two kinds");
    fireEvent.click(radio("Two Folk"));
    expect(screen.getByRole("group", { name: "Which two kinds? For example, gnolls and orcs." })).toBeTruthy();
    expect(line("Zorp Quarry").textContent).toContain("Zorp Quarry: Two Folk");
    type(1, "gnolls");
    expect(picks()).not.toContain("gnolls");
    expect(line("Zorp Quarry").textContent).not.toContain("gnolls");
    fireEvent.blur(nameBox(1));
    expect(line("Zorp Quarry").textContent).toContain("Zorp Quarry: gnolls");
    expect(todoBtn("Zorp Quarry")).toBeTruthy();
    type(2, "GNOLLS");
    fireEvent.blur(nameBox(2));
    expect(screen.getByRole("alert").textContent).toBe("Choose two different kinds.");
    type(2, "<b>orcs</b>");
    fireEvent.keyDown(nameBox(2), { key: "Enter" });
    // Only ever text.
    expect(line("Zorp Quarry").textContent).toContain("Zorp Quarry: gnolls and <b>orcs</b>");
    expect(todoBtn("Zorp Quarry")).toBeNull();
    // Picking the same option again keeps them; another drops them.
    fireEvent.click(radio("Two Folk"));
    expect(nameBox(1).value).toBe("gnolls");
    await change("Zorp Quarry").catch(() => {});
    fireEvent.click(radio("Zz Beasts"));
    expect(screen.queryByRole("textbox", { name: "First kind" })).toBeNull();
    expect(picks()).not.toContain("gnolls");
  });

  it("leads from the feature's line to the choice", async () => {
    renderAt("/builder?class=zz_tracker&race=zz_rockfolk");
    await openPick("Race");
    fireEvent.click(todoBtn("Zorp Quarry")!);
    expect(screen.getByRole("group", { name: "Zorp Quarry" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What do you hunt best?" })).toBeTruthy();
  });

  it("chooses on the sheet with the coach hidden, names and all", async () => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    renderAt("/builder?class=zz_tracker&race=zz_rockfolk");
    await screen.findByLabelText("Character name");
    fireEvent.click(todoBtn("Zorp Quarry")!);
    const dialog = () => document.querySelector(".pick-fold:not([inert]) .picker") as HTMLElement;
    expect((document.activeElement as HTMLElement).dataset.todo).toBe("feature:zz_tracker#1");
    expect(dialog().textContent).toContain("Still to choose: a favoured enemy");
    fireEvent.click(within(dialog()).getByRole("button", { name: "Two Folk" }));
    expect(dialog().textContent).toContain("Still to choose: 2 kinds");
    type(1, "gnolls");
    type(2, "orcs");
    // Closed while the last name is still being typed: it is kept.
    fireEvent.click(within(dialog()).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(line("Zorp Quarry").textContent).toContain("gnolls and orcs"));
    expect(document.querySelector(".coach")!.hasAttribute("inert")).toBe(true);
  });

  it("shows a dragon's damage type after its name in the sheet's picker", async () => {
    localStorage.setItem("table-forge.builder.coach", "hidden");
    renderAt("/builder?class=zz_wanderer&race=zz_wyrmfolk");
    await screen.findByLabelText("Character name");
    fireEvent.click(todoBtn("Zorp Ancestry")!);
    const option = screen.getByRole("button", { name: "Zz Ember, fire damage" });
    expect(option.querySelector('[aria-hidden="true"]')!.textContent).toBe(" · fire");
  });

  it("lets the player say there is no language to learn", async () => {
    renderAt("/builder?class=zz_tracker&race=zz_rockfolk&background=zz_tagonly");
    await screen.findByLabelText("Character name");
    fireEvent.click(stepBtn("Skills and languages"));
    const group = screen.getByRole("group", { name: "Tracker: choose 1 language for Zorp Quarry" });
    expect(group.textContent).toContain("Choose one that those creatures speak.");
    const none = within(group).getByRole("button", { name: "They don't have a language" });
    fireEvent.click(within(group).getByRole("button", { name: /^Elvish/ }));
    fireEvent.click(none);
    expect(none.getAttribute("aria-pressed")).toBe("true");
    expect(group.textContent).toContain("None to learn");
    expect(within(group).getByRole("button", { name: /^Elvish/ }).getAttribute("aria-pressed")).toBe("false");
    expect(picks()).toContain("noLanguage");
    expect(sheet().queryByText("noLanguage")).toBeNull();
  });

  it("on a phone, picks through the tray, then asks for the names on the Choose view", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("max-width"), media: query, addEventListener: () => {}, removeEventListener: () => {} }));
    renderAt("/builder?class=zz_tracker&race=zz_rockfolk");
    await openPick("Class");
    fireEvent.click(radio("Two Folk"));
    const tray = within(screen.getByRole("region", { name: "If you choose Two Folk" }));
    expect(tray.getByText("Zorp Quarry: Two Folk")).toBeTruthy();
    fireEvent.click(tray.getByRole("button", { name: "Choose Two Folk" }));
    await waitFor(() => expect((document.activeElement as HTMLElement).dataset.todo).toBe("feature:zz_tracker#1"));
    expect(nameBox(1)).toBeTruthy();
    expect(nameBox(2)).toBeTruthy();
  });
});
