import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MainNav } from "../components/MainNav.js";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";

const src = (name: string) => ({ featureId: null, name });
const cls = (id: string, name: string, extra: object = {}) => ({ id, documentKey: "phb-2014", name, parentClass: null, hitDice: "D10", casterType: null, ...extra });
const sp = (id: string, name: string, parent: string | null = null, documentKey = "phb-2014") => ({
  id,
  documentKey,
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
        { kind: "tagline", text: "A zz bruiser who hits first." },
      ],
    },
    {
      summary: cls("zz_stonefist", "Stonefist", { parentClass: { id: "zz_brawler", name: "Brawler" }, hitDice: null }),
      savingThrows: [],
      facts: [{ kind: "abilityUse", abilities: ["dexterity"], mode: "all", use: "armorClass", level: 3, source: src("Stone Skin") }, { kind: "tagline", text: "A zz skin of stone." }],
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
    { summary: cls("zz_outsider", "Outsider", { documentKey: "zz-other" }), savingThrows: [], facts: null },
  ],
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
const cards = (group: string) => within(screen.getByRole("radiogroup", { name: group })).getAllByRole("radio").map((r) => r.closest(".b-card-item")!.textContent ?? "");
const sheet = () => within(screen.getByLabelText("Character sheet"));
const heading = (text: RegExp) => screen.getByRole("heading", { level: 2, name: text });

describe("character builder", () => {
  it("starts on the name step, then Skip opens the class step first", async () => {
    renderAt("/builder");
    await screen.findByLabelText("What is your character called?");
    expect(screen.queryByRole("radio")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.queryByRole("radio", { name: "Stonefist" })).toBeNull();
    expect(screen.getByText(/Not saved yet: saving comes next\./)).toBeTruthy();
  });

  it("picking a class folds it to a summary, opens Race ranked for it, and Change reopens", async () => {
    renderAt("/builder?name=Ada");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(heading(/Class: Mystic/)).toBeTruthy());
    expect(screen.queryByRole("radio", { name: "Mystic" })).toBeNull();
    // Race is now the open step, and is ordered for the class.
    await screen.findByRole("radio", { name: "Skyfolk" });
    expect(cards("Race: recommended")[0]).toContain("Skyfolk");
    fireEvent.click(screen.getByRole("button", { name: "Change class" }));
    await screen.findByRole("radio", { name: "Mystic" });
    expect(heading(/Class: Mystic/)).toBeTruthy();
  });

  it("works race first too, ranking classes for the race", async () => {
    renderAt("/builder?name=Ada");
    fireEvent.click(await screen.findByRole("button", { name: "Open race" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    await waitFor(() => expect(heading(/Race: Skyfolk/)).toBeTruthy());
    await screen.findByRole("radio", { name: "Mystic" });
    const rec = cards("Class: recommended");
    expect(rec[0]).toContain("Mystic");
    expect(rec[0]).toContain("★ Great match");
    const others = cards("Class: other options");
    expect(others[others.length - 1]).toContain("Wanderer");
    expect(others[others.length - 1]).toContain("Details not recorded yet");
    expect(sheet().getByRole("link", { name: "Skyfolk" }).getAttribute("href")).toBe("/races/zz_skyfolk");
  });

  it("shows fact chips on cards and keeps weights and reasons behind Why?", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await screen.findByRole("radio", { name: "Stonefist" });
    fireEvent.click(screen.getByRole("button", { name: /Skip subclass/ }));
    await screen.findByRole("radio", { name: "Rockfolk" });
    const rec = cards("Race: recommended");
    expect(rec[0]).toContain("Rockfolk");
    expect(rec[0]).toContain("★ Great match");
    expect(rec[0]).toContain("+2 Con");
    expect(cards("Race: recommended").some((t) => t.includes("Drifter") && t.includes("Flexible: +1 ×2"))).toBe(true);
    // Reasons are hidden until Why? is opened.
    expect(screen.queryByText(/Strength is this class's top ability/)).toBeNull();
    const why = screen.getAllByRole("button", { name: /Why\? for Rockfolk/ })[0]!;
    expect(why.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(why);
    expect(why.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Strength is this class's top ability/)).toBeTruthy();
    expect(screen.getByText(/Best with Hillfolk/)).toBeTruthy();
    // Cards with no facts say so, and come last.
    const others = cards("Race: other options");
    expect(others[others.length - 1]).toContain("Mossling");
    expect(others[others.length - 1]).toContain("Details not recorded yet");
  });

  it("offers subrace cards, with the race on its own, and folds once one is picked", async () => {
    renderAt("/builder?name=Ada&race=zz_rockfolk");
    fireEvent.click(await screen.findByRole("button", { name: "Open race" }));
    await screen.findByRole("radio", { name: "Hillfolk" });
    expect(radio("Just Rockfolk")).toBeTruthy();
    fireEvent.click(radio("Hillfolk"));
    await waitFor(() => expect(heading(/Race: Rockfolk — Hillfolk/)).toBeTruthy());
    expect(sheet().getByRole("link", { name: "Hillfolk" }).getAttribute("href")).toBe("/races/zz_hillfolk");
    expect(sheet().getByText("+2 Con")).toBeTruthy();
    expect(sheet().getByText("+1 Str")).toBeTruthy();
    expect(sheet().queryByText(/Hillfolk: Hill Ability Score Increase/)).toBeNull();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(sheet().getByText(/Rockfolk: Ability Score Increase/)).toBeTruthy();
    expect(sheet().getByText(/Hillfolk: Hill Ability Score Increase/)).toBeTruthy();
  });

  it("describes a free choice of increases as chosen later, behind Why?", async () => {
    renderAt("/builder?name=Ada&race=zz_drifter");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(sheet().getByText("Flexible: +1 ×2")).toBeTruthy();
    expect(sheet().queryByText(/You choose these later/)).toBeNull();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(sheet().getByText(/of your choice \(not Charisma\)/)).toBeTruthy();
    expect(sheet().getByText(/You choose these later/)).toBeTruthy();
  });

  it("subclass step explains the level, and picking one changes the sheet", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await screen.findByRole("radio", { name: "Stonefist" });
    expect(screen.getByText(/You choose this at level 3 — you can pick now to preview it, or skip\./)).toBeTruthy();
    fireEvent.click(radio("Stonefist"));
    await waitFor(() => expect(heading(/Class: Brawler — Stonefist/)).toBeTruthy());
    expect(sheet().getByRole("link", { name: "Stonefist" }).getAttribute("href")).toBe("/classes/zz_stonefist");
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about subclass/ }));
    expect(sheet().getByText(/Armour class uses Dexterity/)).toBeTruthy();
  });

  it("keeps the sheet short, with weights and reasons behind Why?", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(sheet().getByRole("heading", { level: 2, name: "Ada" })).toBeTruthy();
    expect(sheet().getAllByText("Strength, Constitution").length).toBe(2);
    expect(sheet().getByText("melee weapons")).toBeTruthy();
    expect(sheet().queryByText(/weight/)).toBeNull();
    expect(sheet().queryByText(/The die you roll for hit points/)).toBeNull();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about hit die/ }));
    expect(sheet().getByText(/The die you roll for hit points when you gain a level/)).toBeTruthy();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about best abilities/ }));
    expect(sheet().getAllByText(/weight/).length).toBe(6);
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about fights with/ }));
    expect(sheet().getByText("Spellcasting: none")).toBeTruthy();
    expect(sheet().getAllByText(/Built around melee weapon attacks/).length).toBeGreaterThan(0);
  });

  it("shows spellcasting numbers for a caster, behind Why?", async () => {
    renderAt("/builder?name=Ada&class=zz_mystic");
    await screen.findByRole("heading", { level: 2, name: /Class: Mystic/ });
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about fights with/ }));
    expect(sheet().getByText("Spellcasting: main — 5 slots, 3 cantrips at level 3")).toBeTruthy();
    expect(sheet().getByText("d6")).toBeTruthy();
  });

  it("lets a pick be cleared", async () => {
    renderAt("/builder?name=Ada&class=zz_mystic");
    fireEvent.click(await screen.findByRole("button", { name: "Change class" }));
    fireEvent.click(await screen.findByRole("button", { name: "Clear class" }));
    await waitFor(() => expect(screen.getByText("No class yet")).toBeTruthy());
  });

  it("only offers Player's Handbook records, and ignores a URL naming anything else", async () => {
    renderAt("/builder?name=Ada&class=zz_outsider&race=zz_stranger");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.queryByRole("radio", { name: "Outsider" })).toBeNull();
    expect(sheet().getByText("No class yet")).toBeTruthy();
    expect(sheet().getByText("No race yet")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open race" }));
    await screen.findByRole("radio", { name: "Rockfolk" });
    expect(screen.queryByRole("radio", { name: "Stranger" })).toBeNull();
  });

  it("explains when no allowed records are available", async () => {
    const other = OPTIONS.classes.filter((c) => c.summary.documentKey !== "phb-2014");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ classes: other, species: [] }))));
    renderAt("/builder");
    await screen.findByText(/Character building currently uses the Player's Handbook, which isn't available to you yet/);
  });
});

describe("character builder review fixes", () => {
  it("does not show a partial ability total when the chosen subrace has no facts", async () => {
    renderAt("/builder?name=Ada&race=zz_rockfolk&subrace=zz_dustfolk");
    await screen.findByRole("heading", { level: 2, name: /Race: Rockfolk — Dustfolk/ });
    expect(sheet().getByText("Not recorded yet for this race.")).toBeTruthy();
    expect(sheet().queryByText("+2 Con")).toBeNull();
  });

  it("gives a base race with no facts no badge, even if a subrace has facts", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_skyfolk");
    fireEvent.click(await screen.findByRole("button", { name: "Change race" }));
    await screen.findByRole("radio", { name: "Hollow" });
    const hollow = cards("Race: other options").find((t) => t.includes("Hollow"))!;
    expect(hollow).toContain("Details not recorded yet");
    expect(hollow).not.toContain("match");
    expect(cards("Race: recommended").some((t) => t.includes("Hollow"))).toBe(false);
  });

  it("keeps 'just the race' and 'skip subclass' in the URL, and Clear resets them", async () => {
    renderAt("/builder?name=Ada&race=zz_rockfolk&subrace=none&class=zz_brawler&subclass=none");
    await screen.findByRole("heading", { level: 2, name: /Race: Rockfolk$/ });
    expect(screen.getByRole("heading", { level: 2, name: /Class: Brawler$/ })).toBeTruthy();
    cleanup();
    // "none" is ignored when there is nothing to skip.
    renderAt("/builder?name=Ada&race=zz_skyfolk&subrace=none");
    await screen.findByRole("heading", { level: 2, name: /Race: Skyfolk$/ });
    cleanup();
    const loc = renderAt("/builder?name=Ada&race=zz_rockfolk");
    fireEvent.click(await screen.findByRole("button", { name: "Open race" }));
    fireEvent.click(await screen.findByRole("radio", { name: "Just Rockfolk" }));
    await screen.findByRole("heading", { level: 2, name: /Race: Rockfolk$/ });
    expect(loc.history!.at(-1)).toContain("subrace=none");
    fireEvent.click(screen.getByRole("button", { name: "Change race" }));
    fireEvent.click(await screen.findByRole("button", { name: "Clear race" }));
    await waitFor(() => expect(loc.history!.at(-1)).not.toContain("subrace"));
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
      renderAt("/builder?name=Ada&class=zz_brawler&race=zz_rockfolk");
      await screen.findByRole("radio", { name: "Stonefist" });
      expect(cards("Subclass")[0]).toContain("A zz skin of stone.");
      await screen.findByRole("radio", { name: "Brawler" });
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Brawler"))).toContain("A zz bruiser who hits first.");
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Mystic"))).not.toContain("zz");
      expect(document.querySelectorAll(".b-card-item .b-tagline").length).toBeGreaterThan(0);
    });
    it("shows race and subrace taglines", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_rockfolk");
      await screen.findByRole("radio", { name: "Hillfolk" });
      expect(cards("Subrace: recommended").concat(cards("Subrace: other options")).find((t) => t.includes("Hillfolk"))).toContain("A zz hill dweller.");
      expect(cards("Subrace: recommended").concat(cards("Subrace: other options")).find((t) => t.includes("Just Rockfolk"))).toContain("A zz hardy mountain people.");
      await screen.findByRole("radio", { name: "Skyfolk" });
      expect(cards("Race: recommended").concat(cards("Race: other options")).find((t) => t.includes("Rockfolk"))).toContain("A zz hardy mountain people.");
      expect(cards("Race: recommended").concat(cards("Race: other options")).find((t) => t.includes("Skyfolk"))).not.toContain("zz");
    });
    it("never lists a tagline as a rules fact on the sheet", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&subclass=zz_stonefist");
      await waitFor(() => expect(sheet().getByText("A zz skin of stone.")).toBeTruthy());
      fireEvent.click(sheet().getByRole("button", { name: "Why? about subclass" }));
      expect(sheet().getAllByRole("listitem").length).toBeGreaterThan(0);
      expect(sheet().getAllByRole("listitem").some((li) => li.textContent?.includes("A zz skin of stone"))).toBe(false);
    });
  });

  describe("Start again", () => {
    it("is not shown when nothing is picked", async () => {
      renderAt("/builder");
      await screen.findByLabelText("What is your character called?");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
    it("asks first, Cancel keeps everything", async () => {
      const loc = renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_skyfolk");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      expect(screen.getByText("Clear all choices?")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("Clear all choices?")).toBeNull();
      expect(loc.history?.at(-1) ?? "").toContain("class=zz_brawler");
      expect(sheet().getByRole("heading", { name: "Ada" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Start again" })).toBeTruthy();
    });
    it("does not write the name back after the debounce", async () => {
      const loc = renderAt("/builder?name=Ada&class=zz_brawler");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      vi.useFakeTimers();
      try {
        fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
        await vi.advanceTimersByTimeAsync(1000);
      } finally {
        vi.useRealTimers();
      }
      expect(loc.history?.at(-1)).toBe("/builder");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
    it("shows the most specific tagline on the sheet", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&subclass=zz_stonefist&race=zz_rockfolk&subrace=zz_hillfolk");
      await screen.findByText("A zz skin of stone.");
      expect(sheet().getByText("A zz hill dweller.")).toBeTruthy();
      expect(sheet().queryByText("A zz hardy mountain people.")).toBeNull();
      expect(sheet().queryByText("A zz bruiser who hits first.")).toBeNull();
    });
    it("reads name, badge, then tagline on a card", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&subclass=none");
      await screen.findByRole("radio", { name: "Rockfolk" });
      const info = document.getElementById(radio("Rockfolk").getAttribute("aria-describedby")!)!;
      const kids = [...info.children].map((c) => c.className);
      expect(kids.findIndex((c) => c.includes("b-badge"))).toBeLessThan(kids.findIndex((c) => c.includes("b-tagline")));
    });
    it("Yes clears the URL and returns to the Name step", async () => {
      const loc = renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_rockfolk&subrace=none");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      const input = (await screen.findByLabelText("What is your character called?")) as HTMLInputElement;
      expect(input.value).toBe("");
      await waitFor(() => expect(loc.history?.at(-1)).toBe("/builder"));
      expect(screen.queryByRole("radio")).toBeNull();
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
  });
});
