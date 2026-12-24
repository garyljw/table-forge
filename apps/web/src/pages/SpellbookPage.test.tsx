import { act, cleanup, configure, fireEvent, getConfig, render, screen, within } from "@testing-library/react";
import { Route, Router, Switch } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageTitleProvider } from "../hooks/usePageTitle.js";
import { CharacterBuilderPage } from "./CharacterBuilderPage.js";
import { closeAllPopups } from "./builder/Popup.js";
import { SpellbookPage } from "./SpellbookPage.js";

// All classes, races, spells and texts are invented.
const source = { featureId: null, name: "Zz Magic" };
const cls = (id: string, name: string, facts: unknown[], parent: string | null = null) => ({
  summary: { id, documentKey: "phb-2014", name, parentClass: parent ? { id: parent, name: parent } : null, hitDice: parent ? null : "D8", casterType: null },
  savingThrows: [],
  primaryAbilities: [],
  primaryAbilitiesJoin: null,
  facts,
});
const ability = (a: string) => ({ kind: "spellcastingAbility", ability: a, level: 1, source });
const cantrips = { kind: "cantripsKnown", count: 1, level: 1, source };
const slots = { kind: "spellSlots", slots: 2, recovery: "longRest", level: 1, source };
const prepared = (a: string) => ({ kind: "spellsPrepared", ability: a, levels: "full", level: 1, source });

const OPTIONS = {
  classes: [
    cls("zz_brawler", "Zz Brawler", []),
    cls("zz_priest", "Zz Priest", [ability("wisdom"), cantrips, slots, prepared("wisdom"), { kind: "subclassChoice", level: 1, source }]),
    cls("zz_order", "Zz Order", [{ kind: "spellGrant", spellIds: ["zz_ward"], prepared: "always", level: 1, source }], "zz_priest"),
    cls("zz_scholar", "Zz Scholar", [ability("intelligence"), cantrips, slots, { kind: "spellbook", count: 3, level: 1, source }, prepared("intelligence")]),
    cls("zz_singer", "Zz Singer", [ability("charisma"), cantrips, slots, { kind: "spellsKnown", count: 2, level: 1, source }]),
  ],
  packs: [],
  species: [],
  backgrounds: [],
};

const ALL = ["zz-scholar", "zz-singer", "zz-priest"];
const spell = (id: string, name: string, level: number, extra: unknown[] = []) => ({
  id, documentKey: "phb-2014", name, level, school: "evocation", classes: ALL, concentration: false, ritual: false, castingTime: "action", range: "60 feet",
  attackRoll: false, savingThrow: null, damageRoll: null, damageTypes: [] as string[], materialCostGp: null, materialConsumed: false,
  facts: [{ kind: "spellLine", group: "hurt", summary: `${name} in a line.` }, ...extra],
});
const SPELLS = [
  spell("zz_chill", "Zz Chill", 0),
  spell("zz_bolt", "Zz Bolt", 1, [{ kind: "spellCondition", condition: "prone", effect: "causes", note: "Only one zorp." }]),
  spell("zz_calm", "Zz Calm", 1, [{ kind: "spellCondition", condition: "frightened", effect: "protects" }]),
  spell("zz_dig", "Zz Dig", 1),
  spell("zz_mend", "Zz Mend", 1),
  spell("zz_ward", "Zz Ward", 1),
];

const document_ = { key: "phb-2014", name: "Zz Book", displayName: "Zz Book", publisher: "Zz", author: null, gameSystem: "5e-2014", licenses: [], attribution: "Zz", copyrightNotice: null, url: "https://example.com/zz", publicationDate: null, origin: "private", visibility: "private" };
const detail = (id: string) => ({
  document: document_,
  data: {
    ...SPELLS.find((s) => s.id === id)!,
    facts: undefined,
    dmOnly: false, description: `The full words of ${id}.`, higherLevel: "More zorp higher up.", duration: "instantaneous", reactionCondition: null,
    components: { verbal: true, somatic: false, material: false, materialDescription: null, materialCostGp: null, materialConsumed: false },
    area: null, targetType: null, targetCount: null,
  },
});
const CONDITIONS = [
  { id: "zz_prone", documentKey: "phb-2014", name: "Prone" },
  { id: "zz_frightened", documentKey: "phb-2014", name: "Frightened" },
];

let conditionsDown = false;
let brokenSpell = "";
const fetchStub = vi.fn(async (input: RequestInfo | URL) => {
  const url = new URL(String(input), "http://zz.test");
  const path = url.pathname;
  if (path === "/api/builder/options") return new Response(JSON.stringify(OPTIONS));
  if (path === "/api/builder/spells") return new Response(JSON.stringify({ spells: SPELLS }));
  if (path.startsWith("/api/rules/spells/")) {
    const id = path.split("/").at(-1)!;
    return id === brokenSpell ? new Response("{}", { status: 500 }) : new Response(JSON.stringify(detail(id)));
  }
  if (path.startsWith("/api/rules/conditions")) {
    if (conditionsDown) return new Response("{}", { status: 500 });
    const id = path.split("/")[4];
    if (!id) {
      const items = CONDITIONS.filter((c) => c.name.toLowerCase() === url.searchParams.get("q"));
      return new Response(JSON.stringify({ items, total: items.length, page: 1, pageSize: 50, totalPages: 1 }));
    }
    const c = CONDITIONS.find((x) => x.id === id)!;
    return new Response(JSON.stringify({ document: document_, data: { ...c, dmOnly: false, description: `What ${c.name} does to a zorp.` } }));
  }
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

const wrapper = getConfig().asyncWrapper;
configure({
  asyncWrapper: async (cb) => {
    const result = await wrapper(cb);
    await act(async () => {});
    return result;
  },
});

beforeEach(() => {
  conditionsDown = false;
  brokenSpell = "";
  fetchStub.mockClear();
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("fetch", fetchStub);
});
afterEach(() => {
  cleanup();
  closeAllPopups();
  vi.unstubAllGlobals();
});

const KEY = "table-forge.builder.draft.v1";
/** The stored spell picks, as `choice=a,b;choice2=c`. */
const sp = () => decodeURIComponent((JSON.parse(localStorage.getItem(KEY) ?? '{"values":{}}') as { values: Record<string, string> }).values.sp ?? "");
const SCORES = { abp: "15,14,13,12,10,8" };
const picks = (p: Record<string, string>) => Object.entries(p).map(([k, v]) => `${k.replace("#", "%23")}=${v}`).join(";");

let loc: ReturnType<typeof memoryLocation<true>>;
const go = (to: string) => act(async () => loc.navigate(to));
async function open(values: Record<string, string> | null, path = "/builder/spells") {
  if (values) localStorage.setItem(KEY, JSON.stringify({ v: 1, values }));
  loc = memoryLocation({ path, record: true });
  render(
    <PageTitleProvider>
      <Router hook={loc.hook} searchHook={loc.searchHook}>
        <Switch>
          <Route path="/builder/spells" component={SpellbookPage} />
          <Route path="/builder" component={CharacterBuilderPage} />
        </Switch>
      </Router>
    </PageTitleProvider>,
  );
  await screen.findByRole("heading", { level: 1 });
  await act(async () => {});
}
const press = (el: HTMLElement) => fireEvent.click(el);
const entry = (name: string) => screen.findByRole("article", { name });
const names = () => screen.queryAllByRole("article").map((a) => within(a).getByRole("heading", { level: 3 }).textContent);
const prepare = (name: string) => screen.getByRole("button", { name: `Prepare ${name}` });
const unprepare = (name: string) => screen.getByRole("button", { name: `Prepared: ${name}` });

const SCHOLAR = { class: "zz_scholar", ...SCORES, sp: picks({ "zz_scholar#cantrips": "zz_chill", "zz_scholar#spellbook": "zz_bolt,zz_calm,zz_dig" }) };
const PRIEST = { class: "zz_priest", subclass: "zz_order", ...SCORES };

describe("a spellbook", () => {
  it("shows every spell in full, and prepares up to the limit without moving anything", async () => {
    await open(SCHOLAR);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Spellbook");
    expect(screen.getByText("Level 1 Zz Scholar")).toBeTruthy();
    expect(screen.getByText("Spell save DC 11")).toBeTruthy();
    expect(screen.getByText("Spell attack +3")).toBeTruthy();
    const bolt = within(await entry("Zz Bolt"));
    expect(await bolt.findByText("The full words of zz_bolt.")).toBeTruthy();
    expect(bolt.getByText("1st-level evocation")).toBeTruthy();
    expect(bolt.getByText("Casting time")).toBeTruthy();
    expect(bolt.getByRole("link", { name: "Rules page" }).getAttribute("href")).toBe("/spells/zz_bolt");
    expect(names()).toEqual(["Zz Chill", "Zz Bolt", "Zz Calm", "Zz Dig"]);
    expect(screen.getByText("0 of 2 prepared")).toBeTruthy();
    press(prepare("Zz Calm"));
    press(prepare("Zz Bolt"));
    expect(screen.getByText("2 of 2 prepared")).toBeTruthy();
    expect(unprepare("Zz Calm").getAttribute("aria-pressed")).toBe("true");
    expect(prepare("Zz Dig").getAttribute("aria-disabled")).toBe("true");
    expect(document.getElementById(prepare("Zz Dig").getAttribute("aria-describedby")!)!.textContent).toBe("You have prepared 2. Unprepare one first.");
    press(prepare("Zz Dig"));
    expect(sp()).toContain("zz_scholar#ready=zz_calm,zz_bolt");
    expect(sp()).not.toContain("ready=zz_calm,zz_bolt,zz_dig");
    expect(names()).toEqual(["Zz Chill", "Zz Bolt", "Zz Calm", "Zz Dig"]);
  });

  it("keeps the change on the way back to the builder, and shows the builder's on the way here", async () => {
    await open(SCHOLAR);
    await entry("Zz Bolt");
    press(prepare("Zz Bolt"));
    await go("/builder");
    const section = () => within(document.querySelector(".sheet-spells") as HTMLElement);
    expect(await section().findByRole("button", { name: /Zz Bolt in a line/ })).toBeTruthy();
    press(section().getByRole("link", { name: "See your spellbook" }));
    expect(loc.history.at(-1)).toBe("/builder/spells");
    await entry("Zz Bolt");
    expect(unprepare("Zz Bolt")).toBeTruthy();
  });

  it("links what is still to choose to the builder's Spells step at that tab", async () => {
    await open({ class: "zz_scholar", ...SCORES });
    const link = await screen.findByRole("link", { name: "Choose 3 spells for your spellbook" });
    expect(screen.getByText("No spells in your book yet.")).toBeTruthy();
    press(link);
    expect((await screen.findByRole("tab", { name: /^Spellbook/ })).getAttribute("aria-selected")).toBe("true");
    expect(loc.history.at(-1)).toBe("/builder");
  });
});

describe("a class that prepares from its whole list", () => {
  it("lists them all, with the always prepared spell marked and no button", async () => {
    await open(PRIEST);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your spells");
    const ward = within(await entry("Zz Ward"));
    expect(ward.getByText("Always prepared")).toBeTruthy();
    expect(ward.getByText("From Zz Order.")).toBeTruthy();
    expect(ward.queryByRole("button")).toBeNull();
    expect(names()).toEqual(["Zz Bolt", "Zz Calm", "Zz Dig", "Zz Mend", "Zz Ward"]);
    expect(screen.getByRole("button", { name: "All you can prepare" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("leaves an unprepared spell in place until the view is switched", async () => {
    await open({ ...PRIEST, sp: picks({ "zz_priest#ready": "zz_mend" }) });
    await entry("Zz Mend");
    expect(screen.getByRole("button", { name: "Prepared" }).getAttribute("aria-pressed")).toBe("true");
    expect(names()).toEqual(["Zz Mend", "Zz Ward"]);
    press(unprepare("Zz Mend"));
    expect(names()).toEqual(["Zz Mend", "Zz Ward"]);
    expect(screen.getByText("0 of 1 prepared")).toBeTruthy();
    press(screen.getByRole("button", { name: "All you can prepare" }));
    press(screen.getByRole("button", { name: "Prepared" }));
    expect(names()).toEqual(["Zz Ward"]);
  });
});

describe("a class that knows its spells", () => {
  it("has its spells only, with no buttons", async () => {
    await open({ class: "zz_singer", ...SCORES, sp: picks({ "zz_singer#known": "zz_mend" }) });
    await entry("Zz Mend");
    expect(names()).toEqual(["Zz Mend"]);
    expect(screen.queryByRole("button", { name: /Prepare/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Choose a cantrip" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Choose a spell" })).toBeTruthy();
  });
});

describe("status effects", () => {
  it("explains what a spell causes and protects against", async () => {
    await open(SCHOLAR);
    const bolt = within(await entry("Zz Bolt"));
    expect(bolt.getByRole("heading", { name: "What prone means" })).toBeTruthy();
    expect(bolt.getByText("Only one zorp.")).toBeTruthy();
    expect(await bolt.findByText("What Prone does to a zorp.")).toBeTruthy();
    const calm = within(await entry("Zz Calm"));
    expect(calm.getByRole("heading", { name: "Protects against: frightened" })).toBeTruthy();
    expect(await calm.findByText("What Frightened does to a zorp.")).toBeTruthy();
    expect(within(await entry("Zz Dig")).queryByRole("heading", { level: 4 })).toBeNull();
  });

  it("has the name and the link when the conditions cannot be loaded", async () => {
    conditionsDown = true;
    await open(SCHOLAR);
    const bolt = within(await entry("Zz Bolt"));
    expect(await bolt.findByText("The full words of zz_bolt.")).toBeTruthy();
    expect(bolt.getByRole("heading", { name: "What prone means" })).toBeTruthy();
    expect(bolt.getByRole("link", { name: "Prone on the conditions page" }).getAttribute("href")).toBe("/conditions?q=Prone");
    expect(bolt.queryByText("What Prone does to a zorp.")).toBeNull();
    expect((await bolt.findByRole("alert")).textContent).toBe("What it does could not be loaded.");
  });

  it("asks again for a condition that failed, the next time it is shown", async () => {
    conditionsDown = true;
    await open(PRIEST);
    await within(await entry("Zz Bolt")).findByRole("alert");
    conditionsDown = false;
    // Switching the view takes the spell away and shows it again.
    press(screen.getByRole("button", { name: "Prepared" }));
    press(screen.getByRole("button", { name: "All you can prepare" }));
    expect(await within(await entry("Zz Bolt")).findByText("What Prone does to a zorp.")).toBeTruthy();
  });
});

describe("when something is missing", () => {
  it("one spell's text failing leaves the others", async () => {
    brokenSpell = "zz_calm";
    await open(SCHOLAR);
    expect((await within(await entry("Zz Calm")).findByRole("alert")).textContent).toBe("The rules text could not be loaded.");
    expect(await within(await entry("Zz Bolt")).findByText("The full words of zz_bolt.")).toBeTruthy();
  });

  it.each([
    ["no draft", null],
    ["a class with no magic", { class: "zz_brawler" }],
  ])("says so kindly with %s", async (_name, values) => {
    await open(values);
    expect(screen.getByText(/has no spells yet/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Back to your sheet/ }).getAttribute("href")).toBe("/builder");
    expect(screen.queryByRole("article")).toBeNull();
  });
});
