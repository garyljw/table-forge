import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MainNav } from "../components/MainNav.js";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";

const src = (name: string) => ({ featureId: null, name });
const cls = (id: string, name: string, extra: object = {}) => ({ id, documentKey: "zz-test", name, parentClass: null, hitDice: "D10", casterType: null, ...extra });
const sp = (id: string, name: string, parent: string | null = null) => ({
  id,
  documentKey: "zz-test",
  name,
  parentSpecies: parent ? { id: parent, name: parent } : null,
});

const OPTIONS = {
  classes: [
    {
      summary: cls("zz_brawler", "Brawler"),
      savingThrows: ["Strength", "Constitution"],
      facts: [
        { kind: "abilityUse", abilities: ["strength"], mode: "all", use: "attack", level: 1, source: src("Heavy Fists") },
        { kind: "attackStyle", style: "meleeWeapon", level: 1, source: src("Heavy Fists") },
        { kind: "subclassChoice", level: 3, source: src("Path") },
      ],
    },
    {
      summary: cls("zz_stonefist", "Stonefist", { parentClass: { id: "zz_brawler", name: "Brawler" }, hitDice: null }),
      savingThrows: [],
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 3, source: src("Stone Skin") }],
    },
    {
      summary: cls("zz_mystic", "Mystic", { hitDice: "D6" }),
      savingThrows: ["Wisdom"],
      facts: [
        { kind: "spellcastingAbility", ability: "wisdom", level: 1, source: src("Spellcasting") },
        { kind: "spellSlots", slots: 5, recovery: "longRest", level: 3, source: src("Spellcasting") },
        { kind: "cantripsKnown", count: 3, level: 1, source: src("Spellcasting") },
      ],
    },
    { summary: cls("zz_wanderer", "Wanderer"), savingThrows: [], facts: null },
  ],
  species: [
    { summary: sp("zz_rockfolk", "Rockfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "constitution", amount: 2, source: src("Ability Score Increase") }] },
    { summary: sp("zz_hillfolk", "Hillfolk", "zz_rockfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "strength", amount: 1, source: src("Hill Ability Score Increase") }] },
    { summary: sp("zz_skyfolk", "Skyfolk"), facts: [{ kind: "abilityScoreIncrease", ability: "wisdom", amount: 2, source: src("Ability Score Increase") }] },
    { summary: sp("zz_drifter", "Drifter"), facts: [{ kind: "abilityScoreChoice", count: 2, amount: 1, excludes: ["charisma"], source: src("Ability Score Increase") }] },
    { summary: sp("zz_mossling", "Mossling"), facts: null },
  ],
};

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(OPTIONS))));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string) {
  const loc = memoryLocation({ path, record: true });
  render(
    <Router hook={loc.hook} searchHook={loc.searchHook}>
      <CharacterBuilderPage />
    </Router>,
  );
  return loc;
}

const radio = (name: string) => screen.getByRole("radio", { name });
const labels = (group: string) => within(screen.getByRole("group", { name: group })).getAllByRole("radio").map((r) => r.closest("li")!.textContent ?? "");
const sheet = () => within(screen.getByLabelText("Character sheet"));

describe("character builder", () => {
  it("lists base races and classes with an empty sheet and a not-saved note", async () => {
    renderAt("/builder");
    await screen.findByRole("radio", { name: "Rockfolk" });
    expect(screen.queryByRole("radio", { name: "Hillfolk" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Stonefist" })).toBeNull();
    expect(screen.getByText("Pick a race.")).toBeTruthy();
    expect(screen.getByText(/Not saved yet: saving comes next\./)).toBeTruthy();
  });

  it("picking a class ranks races and shows badges and reasons, with no-facts last", async () => {
    renderAt("/builder?class=zz_brawler");
    await screen.findByRole("radio", { name: "Rockfolk — Hillfolk" });
    const items = labels("Race");
    expect(items[0]).toContain("Rockfolk — Hillfolk");
    expect(items[0]).toContain("Strong fit");
    expect(items[0]).toContain("Strength is this class's top ability");
    expect(items.some((t) => t.includes("Drifter") && t.includes("Flexible"))).toBe(true);
    expect(items[items.length - 1]).toContain("Mossling");
    expect(items[items.length - 1]).toContain("No facts recorded yet");
    // The race on its own is still listed.
    expect(radio("Rockfolk")).toBeTruthy();
  });

  it("picking a race ranks classes, and the second pick fills the sheet", async () => {
    renderAt("/builder?race=zz_skyfolk");
    await screen.findByRole("radio", { name: "Mystic" });
    const items = labels("Class");
    expect(items[0]).toContain("Mystic");
    expect(items[0]).toContain("Strong fit");
    expect(items[items.length - 1]).toContain("Wanderer");
    expect(items[items.length - 1]).toContain("No facts recorded yet");
    fireEvent.click(radio("Mystic"));
    await waitFor(() => expect(sheet().getByRole("link", { name: "Mystic" })).toBeTruthy());
    expect(sheet().getByRole("link", { name: "Mystic" }).getAttribute("href")).toBe("/classes/zz_mystic");
    expect(sheet().getByText("d6")).toBeTruthy();
    expect(sheet().getAllByText("Wisdom").length).toBeGreaterThan(0);
  });

  it("shows the subrace picker and sums increases with their sources", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByRole("radio", { name: "Hillfolk" });
    expect(sheet().getByRole("link", { name: "Hillfolk" }).getAttribute("href")).toBe("/races/zz_hillfolk");
    expect(sheet().getByText("+2 Constitution")).toBeTruthy();
    expect(sheet().getByText(/Rockfolk: Ability Score Increase/)).toBeTruthy();
    expect(sheet().getByText("+1 Strength")).toBeTruthy();
    expect(sheet().getByText(/Hillfolk: Hill Ability Score Increase/)).toBeTruthy();
  });

  it("describes a free choice of increases as chosen later", async () => {
    renderAt("/builder?race=zz_drifter");
    await screen.findByText(/of your choice \(not Charisma\)/);
    expect(screen.getByText(/You choose these later/)).toBeTruthy();
  });

  it("a subclass changes the ranking and shows the choice level and its own facts", async () => {
    renderAt("/builder?class=zz_brawler");
    await screen.findByRole("radio", { name: "Stonefist" });
    expect(screen.getByText(/A subclass is chosen at level 3/)).toBeTruthy();
    expect(sheet().getByText("Chosen at level 3.")).toBeTruthy();
    const before = sheet().getAllByRole("listitem").map((l) => l.textContent).join("|");
    expect(before).not.toContain("Armour class uses Dexterity");
    fireEvent.click(radio("Stonefist"));
    await screen.findByText(/Armour class uses Dexterity \(Stone Skin\)/);
    expect(sheet().getByRole("link", { name: "Stonefist" }).getAttribute("href")).toBe("/classes/zz_stonefist");
    fireEvent.click(sheet().getByRole("button", { name: "Show all six" }));
    expect(sheet().getAllByText(/weight/).length).toBe(6);
  });

  it("shows how the class fights, with reasons", async () => {
    renderAt("/builder?class=zz_brawler");
    await screen.findByText("Main attack: melee weapons");
    expect(sheet().getAllByText(/Built around melee weapon attacks/).length).toBeGreaterThan(0);
    expect(sheet().getByText("Spellcasting: none")).toBeTruthy();
    cleanup();
    renderAt("/builder?class=zz_mystic");
    await screen.findByText("Main attack: spells");
    expect(sheet().getByText("Spellcasting: main — 5 slots, 3 cantrips at level 3")).toBeTruthy();
    expect(sheet().getAllByText(/3 cantrips known at level 3/).length).toBeGreaterThan(0);
  });

  it("explains each sheet entry and lets the picks be cleared", async () => {
    renderAt("/builder?class=zz_brawler&name=Ada");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(sheet().getByText("Ada")).toBeTruthy();
    expect(sheet().getByText(/The die you roll for hit points when you gain a level/)).toBeTruthy();
    expect(sheet().getByText(/add your proficiency bonus when you make these saving throws/)).toBeTruthy();
    expect(sheet().getByText("Strength, Constitution")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear class" }));
    await screen.findByText("Pick a class.");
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
});
