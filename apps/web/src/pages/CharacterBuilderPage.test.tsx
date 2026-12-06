import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MainNav } from "../components/MainNav.js";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";
import { AbilityScores } from "./builder/AbilityScores.js";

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
const sheet = () => within(screen.getByRole("region", { name: "Character sheet" }));
/** The Class / Race header button. Its text is the current pick followed by the label. */
const pickBtn = (label: "Class" | "Race") => screen.getByRole("button", { name: new RegExp(`${label}$`) });
const openPick = async (label: "Class" | "Race") => {
  const btn = await screen.findByRole("button", { name: new RegExp(`${label}$`) });
  fireEvent.click(btn);
  return btn;
};
const box = (abbr: string) => [...document.querySelectorAll(".ab-box")].find((li) => li.querySelector(".ab-abbr")?.textContent === abbr) as HTMLElement;
const mod = (abbr: string) => box(abbr).querySelector(".ab-mod")!.textContent;
const score = (abbr: string) => box(abbr).querySelector(".ab-score")!.textContent;

describe("character builder", () => {
  it("is one sheet: the name, class and race boxes, with nothing open at first", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    expect(pickBtn("Class").getAttribute("aria-expanded")).toBe("false");
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByText("Click Class or Race to choose.")).toBeTruthy();
    expect(screen.getByText(/Not saved yet: saving comes next\./)).toBeTruthy();
    expect(sheet().getByText("Comes with the class.")).toBeTruthy();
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

  it("moves focus to the box's button when a pick closes the panel", async () => {
    renderAt("/builder");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Skyfolk" }));
    await waitFor(() => expect(screen.queryByRole("radio")).toBeNull());
    expect(document.activeElement).toBe(pickBtn("Race"));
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

  it("picking a class closes the selector and fills the Class box and the sheet", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Mystic" }));
    await waitFor(() => expect(screen.queryByRole("radio", { name: "Mystic" })).toBeNull());
    expect(pickBtn("Class").textContent).toContain("Mystic");
    expect(sheet().getByText("d6")).toBeTruthy();
    expect(within(sheet().getByRole("region", { name: "Saving throws" })).getByText("Wisdom")).toBeTruthy();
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
    await waitFor(() => expect(screen.queryByRole("radio", { name: "Skyfolk" })).toBeNull());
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

  it("shows fact chips on cards and keeps weights and reasons behind Why?", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Stonefist" });
    fireEvent.click(screen.getByRole("button", { name: /Skip subclass/ }));
    await openPick("Race");
    await screen.findByRole("radio", { name: "Rockfolk" });
    const rec = cards("Race: recommended");
    expect(rec[0]).toContain("Rockfolk");
    expect(rec[0]).toContain("★ Great match");
    expect(rec[0]).toContain("+2 Con");
    expect(cards("Race: recommended").some((t) => t.includes("Drifter") && t.includes("Flexible: +1 ×2"))).toBe(true);
    expect(screen.queryByText(/Strength is this class's top ability/)).toBeNull();
    const why = screen.getAllByRole("button", { name: /Why\? for Rockfolk/ })[0]!;
    expect(why.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(why);
    expect(why.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText(/Strength is this class's top ability/)).toBeTruthy();
    expect(screen.getByText(/Best with Hillfolk/)).toBeTruthy();
    const others = cards("Race: other options");
    expect(others[others.length - 1]).toContain("Mossling");
    expect(others[others.length - 1]).toContain("Details not recorded yet");
  });

  it("offers subrace cards with the race on its own, stays open for them, then closes", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Rockfolk" }));
    // Stays open: the subrace step remains.
    await screen.findByRole("radio", { name: "Hillfolk" });
    expect(radio("Just Rockfolk")).toBeTruthy();
    expect(pickBtn("Race").getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(radio("Hillfolk"));
    await waitFor(() => expect(screen.queryByRole("radio", { name: "Hillfolk" })).toBeNull());
    expect(pickBtn("Race").textContent).toContain("Rockfolk — Hillfolk");
    expect(sheet().getByRole("link", { name: "Hillfolk" }).getAttribute("href")).toBe("/races/zz_hillfolk");
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(sheet().getByText(/Rockfolk: Ability Score Increase/)).toBeTruthy();
    expect(sheet().getByText(/Hillfolk: Hill Ability Score Increase/)).toBeTruthy();
  });

  it("subclass step explains the level, stays open, and picking one changes the sheet", async () => {
    renderAt("/builder?name=Ada");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("radio", { name: "Brawler" }));
    await screen.findByRole("radio", { name: "Stonefist" });
    expect(screen.getByText(/You choose this at level 3 — you can pick now to preview it, or skip\./)).toBeTruthy();
    fireEvent.click(radio("Stonefist"));
    await waitFor(() => expect(screen.queryByRole("radio", { name: "Stonefist" })).toBeNull());
    expect(pickBtn("Class").textContent).toContain("Brawler — Stonefist");
    expect(sheet().getByRole("link", { name: "Stonefist" }).getAttribute("href")).toBe("/classes/zz_stonefist");
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about subclass/ }));
    expect(sheet().getByText(/Armour class uses Dexterity/)).toBeTruthy();
  });

  it("keeps the sheet short, with weights and reasons behind Why?", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler");
    await screen.findByRole("button", { name: /Brawler.*Class$/ });
    expect((screen.getByLabelText("Character name") as HTMLInputElement).value).toBe("Ada");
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
    await screen.findByRole("button", { name: /Mystic.*Class$/ });
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about fights with/ }));
    expect(sheet().getByText("Spellcasting: main — 5 slots, 3 cantrips at level 3")).toBeTruthy();
    expect(sheet().getByText("d6")).toBeTruthy();
  });

  it("lets a pick be cleared", async () => {
    renderAt("/builder?name=Ada&class=zz_mystic");
    await openPick("Class");
    fireEvent.click(await screen.findByRole("button", { name: "Clear class" }));
    await waitFor(() => expect(pickBtn("Class").textContent).toContain("Choose a class"));
  });

  it("only offers Player's Handbook records, and ignores a URL naming anything else", async () => {
    renderAt("/builder?name=Ada&class=zz_outsider&race=zz_stranger");
    await openPick("Class");
    await screen.findByRole("radio", { name: "Brawler" });
    expect(screen.queryByRole("radio", { name: "Outsider" })).toBeNull();
    expect(pickBtn("Class").textContent).toContain("Choose a class");
    expect(pickBtn("Race").textContent).toContain("Choose a race");
    await openPick("Race");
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

describe("ability scores on the sheet", () => {
  it("shows all six at 8 with a -1 modifier when nothing is picked", async () => {
    renderAt("/builder");
    await screen.findByLabelText("Character name");
    const abbrs = [...document.querySelectorAll(".ab-abbr")].map((e) => e.textContent);
    expect(abbrs).toEqual(["STR", "DEX", "CON", "INT", "WIS", "CHA"]);
    for (const a of abbrs) {
      expect(score(a!)).toBe("8");
      expect(mod(a!)).toBe("\u22121");
    }
    expect(sheet().getByText("Strength", { selector: ".b-sr" })).toBeTruthy();
    expect(sheet().getByText("Pick a race to add its bonuses.")).toBeTruthy();
    expect(document.querySelector(".ab-note")).toBeNull();
  });

  it("adds a race's fixed increases to the score, recomputes the modifier and notes where it came from", async () => {
    renderAt("/builder?race=zz_skyfolk");
    await screen.findByLabelText("Character name");
    expect(score("WIS")).toBe("10");
    expect(mod("WIS")).toBe("+0");
    expect(box("WIS").textContent).toContain("8 + 2 Skyfolk");
    expect(score("STR")).toBe("8");
    expect(mod("STR")).toBe("\u22121");
    expect(box("STR").querySelector(".ab-note")).toBeNull();
  });

  it("says subrace bonuses are not included until a subrace or 'none' is chosen", async () => {
    renderAt("/builder?race=zz_rockfolk");
    await screen.findByLabelText("Character name");
    expect(sheet().getByText("Subrace bonuses not included yet.")).toBeTruthy();
    cleanup();
    renderAt("/builder?race=zz_rockfolk&subrace=none");
    await screen.findByLabelText("Character name");
    expect(sheet().queryByText("Subrace bonuses not included yet.")).toBeNull();
    cleanup();
    renderAt("/builder?race=zz_skyfolk");
    await screen.findByLabelText("Character name");
    expect(sheet().queryByText("Subrace bonuses not included yet.")).toBeNull();
  });

  it("adds race and subrace increases together", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_hillfolk");
    await screen.findByLabelText("Character name");
    expect(score("CON")).toBe("10");
    expect(score("STR")).toBe("9");
    expect(mod("STR")).toBe("\u22121");
    expect(box("STR").textContent).toContain("8 + 1 Hillfolk");
    expect(box("CON").textContent).toContain("8 + 2 Rockfolk");
    expect(sheet().queryByText("Subrace bonuses not included yet.")).toBeNull();
  });

  it("does not apply free-choice increases, but mentions them", async () => {
    renderAt("/builder?race=zz_drifter");
    await screen.findByLabelText("Character name");
    for (const a of ["STR", "DEX", "CON", "INT", "WIS", "CHA"]) expect(score(a)).toBe("8");
    expect(sheet().getByText("+1 to 2 abilities of your choice: chosen later")).toBeTruthy();
    fireEvent.click(sheet().getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(sheet().getByText(/of your choice \(not Charisma\)/)).toBeTruthy();
    expect(sheet().getByText(/You choose these later/)).toBeTruthy();
  });

  it("shows a negative fixed increase with proper signs (rendered directly: the data schema only allows +1 and +2 today)", () => {
    const race = { summary: sp("zz_grump", "Grump"), facts: [{ kind: "abilityScoreIncrease", ability: "charisma", amount: -2, source: src("Surly") }] } as never;
    const inc = { fixed: [{ ability: "charisma", amount: -2, sources: [src("Surly")] }], choices: [] } as never;
    render(<AbilityScores race={race} subrace={null} increases={inc} />);
    expect(score("CHA")).toBe("6");
    expect(mod("CHA")).toBe("\u22122");
    expect(box("CHA").textContent).toContain("8 \u2212 2 Grump");
    fireEvent.click(screen.getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText("\u22122 Charisma")).toBeTruthy();
    expect(screen.getByText(/Grump: Surly/)).toBeTruthy();
    expect(screen.queryByText(/\+-/)).toBeNull();
  });

  it("attributes each increase to its own record even when race and subrace share a source name", async () => {
    const facts = (amount: number) => [{ kind: "abilityScoreIncrease", ability: "strength", amount, source: src("Ability Score Increase") }];
    const r = { summary: sp("zz_a", "Alpha"), facts: facts(2) } as never;
    const s = { summary: sp("zz_b", "Beta", "zz_a"), facts: facts(1) } as never;
    const inc = { fixed: [{ ability: "strength", amount: 3, sources: [src("Ability Score Increase"), src("Ability Score Increase")] }], choices: [] } as never;
    render(<AbilityScores race={r} subrace={s} increases={inc} />);
    expect(box("STR").textContent).toContain("8 + 2 Alpha + 1 Beta");
    fireEvent.click(screen.getByRole("button", { name: /Why\? about ability bonuses/ }));
    expect(screen.getByText(/from Alpha: Ability Score Increase/)).toBeTruthy();
    expect(screen.getByText(/from Beta: Ability Score Increase/)).toBeTruthy();
  });

  it("applies nothing when the chosen subrace has no recorded facts", async () => {
    renderAt("/builder?race=zz_rockfolk&subrace=zz_dustfolk");
    await screen.findByLabelText("Character name");
    expect(score("CON")).toBe("8");
    expect(sheet().getByText("Race bonuses are not recorded yet for this race.")).toBeTruthy();
  });
});

describe("character builder review fixes", () => {
  it("gives a base race with no facts no badge, even if a subrace has facts", async () => {
    renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_skyfolk");
    await openPick("Race");
    await screen.findByRole("radio", { name: "Hollow" });
    const hollow = cards("Race: other options").find((t) => t.includes("Hollow"))!;
    expect(hollow).toContain("Details not recorded yet");
    expect(hollow).not.toContain("match");
    expect(cards("Race: recommended").some((t) => t.includes("Hollow"))).toBe(false);
  });

  it("keeps 'just the race' and 'skip subclass' in the URL, and Clear resets them", async () => {
    renderAt("/builder?name=Ada&race=zz_rockfolk&subrace=none&class=zz_brawler&subclass=none");
    await screen.findByRole("button", { name: /Rockfolk.*Race$/ });
    expect(pickBtn("Race").textContent).not.toContain("—");
    expect(pickBtn("Class").textContent).toContain("Brawler");
    cleanup();
    // "none" is ignored when there is nothing to skip.
    renderAt("/builder?name=Ada&race=zz_skyfolk&subrace=none");
    await screen.findByRole("button", { name: /Skyfolk.*Race$/ });
    cleanup();
    const loc = renderAt("/builder?name=Ada&race=zz_rockfolk");
    await openPick("Race");
    fireEvent.click(await screen.findByRole("radio", { name: "Just Rockfolk" }));
    await waitFor(() => expect(loc.history!.at(-1)).toContain("subrace=none"));
    await openPick("Race");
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
      await openPick("Class");
      await screen.findByRole("radio", { name: "Stonefist" });
      expect(cards("Subclass")[0]).toContain("A zz skin of stone.");
      await screen.findByRole("radio", { name: "Brawler" });
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Brawler"))).toContain("A zz bruiser who hits first.");
      expect(cards("Class: recommended").concat(cards("Class: other options")).find((t) => t.includes("Mystic"))).not.toContain("zz");
      expect(document.querySelectorAll(".b-card-item .b-tagline").length).toBeGreaterThan(0);
    });
    it("shows race and subrace taglines", async () => {
      renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_rockfolk");
      await openPick("Race");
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
      await screen.findByLabelText("Character name");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
    it("asks first, Cancel keeps everything", async () => {
      const loc = renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_skyfolk");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      expect(screen.getByText("Clear all choices?")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByText("Clear all choices?")).toBeNull();
      expect(loc.history?.at(-1) ?? "").toContain("class=zz_brawler");
      expect((screen.getByLabelText("Character name") as HTMLInputElement).value).toBe("Ada");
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
      await openPick("Race");
      await screen.findByRole("radio", { name: "Rockfolk" });
      const info = document.getElementById(radio("Rockfolk").getAttribute("aria-describedby")!)!;
      const kids = [...info.children].map((c) => c.className);
      expect(kids.findIndex((c) => c.includes("b-badge"))).toBeLessThan(kids.findIndex((c) => c.includes("b-tagline")));
    });
    it("Yes clears the URL and the sheet", async () => {
      const loc = renderAt("/builder?name=Ada&class=zz_brawler&subclass=none&race=zz_rockfolk&subrace=none");
      fireEvent.click(await screen.findByRole("button", { name: "Start again" }));
      fireEvent.click(screen.getByRole("button", { name: "Yes, start again" }));
      const input = (await screen.findByLabelText("Character name")) as HTMLInputElement;
      expect(input.value).toBe("");
      await waitFor(() => expect(loc.history?.at(-1)).toBe("/builder"));
      expect(pickBtn("Class").textContent).toContain("Choose a class");
      expect(screen.queryByRole("button", { name: "Start again" })).toBeNull();
    });
  });
});
