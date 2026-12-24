import { BuilderOptionsResponse, BuilderSpellsResponse } from "@table-forge/shared";
import { exports, env } from "cloudflare:workers";
import { Hono } from "hono";
import { beforeEach, describe, expect, it } from "vitest";
import type { AppEnv } from "../src/env.js";
import { builderRoutes } from "../src/builder/routes.js";
import { OTHER_USER, SERVICE_TOKEN, USER, type TestCaller } from "./identities.js";
import { addBook, own, seedRules, setReplacesSrd } from "./seed.js";
import { foldName } from "@table-forge/core";
import { background, klass, species, spell } from "./seed.js";

// Facts are separate data: one `facts` row per record, served by GET /api/builder/options only with a visible record. All rows are invented.
const src = { featureId: null, name: "Proficiencies" };
const SECRET_FACT = "Glaive of Zorp";
const classFacts = (name: string) => [
  { kind: "weaponTrainingSpecific", weaponId: null, name, level: 1, source: src },
  { kind: "subclassChoice", level: 3, source: { featureId: null, name: "Archetype" } },
];
const speciesFacts = [{ kind: "abilityScoreIncrease", ability: "strength", amount: 2, source: { featureId: null, name: "Ability Score Increase" } }];

const bsrc = (name: string) => ({ featureId: null, name });
const backgroundFacts = (tool: string) => [
  { kind: "skillProficiency", skill: "insight", source: bsrc("Skill Proficiencies") },
  { kind: "toolProficiency", name: tool, itemId: null, source: bsrc("Tool Proficiencies") },
  { kind: "languageChoice", count: 2, source: bsrc("Languages") },
];
const SECRET_TOOL = "Zorp's Glowtools";

const j = JSON.stringify;
async function addFacts(table: "classes" | "species" | "backgrounds" | "item_sets" | "spells", recordId: string, documentKey: string, facts: unknown, raw?: string): Promise<void> {
  const data = raw ?? j({ table, recordId, documentKey, facts });
  await env.DB.prepare("INSERT INTO facts (record_id, record_table, document_key, data) VALUES (?, ?, ?, ?)").bind(recordId, table, documentKey, data).run();
}

// Pack facts: invented items only.
const packFacts = (item: string) => [
  { kind: "packContents", entries: [{ kind: "item", ref: "items", itemId: null, name: item, quantity: 3 }], source: { featureId: null, name: "Contents" } },
];
const SECRET_PACK_ITEM = "Zorp's Glowrope";

function getOptions(caller: TestCaller): Promise<Response> {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    if (caller) c.set("identity", caller);
    await next();
  });
  app.route("/api/builder", builderRoutes);
  return Promise.resolve(app.request("https://example.com/api/builder/options", {}, env));
}
const options = async (caller: TestCaller) => {
  const res = await getOptions(caller);
  expect(res.status).toBe(200);
  expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  return BuilderOptionsResponse.parse(await res.json());
};
const classIds = (o: BuilderOptionsResponse) => o.classes.map((c) => c.summary.id);
const speciesIds = (o: BuilderOptionsResponse) => o.species.map((s) => s.summary.id);
const backgroundIds = (o: BuilderOptionsResponse) => o.backgrounds.map((b) => b.summary.id);

beforeEach(async () => {
  await seedRules();
  await addBook("phb-2014", ["spells", "feats", "backgrounds", "species", "classes"]);
  const cls = (id: string, name: string, parent: { id: string; name: string } | null, savingThrows: string[], primaryAbilities: string[] = [], primaryAbilitiesJoin?: unknown) => {
    const k = klass(id, name, { documentKey: "phb-2014", parentClass: parent, savingThrows, primaryAbilities, ...(primaryAbilitiesJoin === undefined ? {} : { primaryAbilitiesJoin: primaryAbilitiesJoin as "and" }) });
    return env.DB.prepare("INSERT INTO classes (id, document_key, name, name_search, parent_id, parent_name, hit_dice, caster_type, data) VALUES (?, 'phb-2014', ?, ?, ?, ?, 'D6', NULL, ?)").bind(id, name, foldName(name), parent?.id ?? null, parent?.name ?? null, j(k));
  };
  const sp = (id: string, name: string) => {
    const x = species(id, name, { documentKey: "phb-2014" });
    return env.DB.prepare("INSERT INTO species (id, document_key, name, name_search, parent_id, parent_name, data) VALUES (?, 'phb-2014', ?, ?, NULL, NULL, ?)").bind(id, name, foldName(name), j(x));
  };
  await env.DB.batch([cls("phb_wizard", "PHB Wizard", null, ["Intelligence", "Wisdom"], ["Intelligence"]), cls("phb_fighter", "PHB Fighter", null, ["Strength"], ["Strength", "Dexterity"], "or"), cls("phb_mender", "PHB Mender", null, ["Wisdom"], ["Wisdom", "Charisma"], "and"), cls("phb_odd", "PHB Odd", null, ["Wisdom"], ["Wisdom", "Charisma"], "both"), sp("phb_elf", "PHB Elf")]);
  const bg = (id: string, name: string) => {
    const x = background(id, name, { documentKey: "phb-2014" });
    return env.DB.prepare("INSERT INTO backgrounds (id, document_key, name, name_search, data) VALUES (?, 'phb-2014', ?, ?, ?)").bind(id, name, foldName(name), j(x));
  };
  await env.DB.batch([bg("phb_drifter", "PHB Drifter"), bg("phb_hermit", "PHB Hermit")]);
  await env.DB.prepare("INSERT INTO item_sets (id, document_key, name, name_search, item_count, data) VALUES ('phb_zz-pack', 'phb-2014', 'PHB Zz Pack', 'phb zz pack', 1, '{}'), ('phb_zz-bare', 'phb-2014', 'PHB Zz Bare', 'phb zz bare', 0, '{}')").run();
  await addFacts("item_sets", "phb_zz-pack", "phb-2014", packFacts(SECRET_PACK_ITEM));
  await addFacts("item_sets", "test-pack", "srd-2014", packFacts("SRD Rope"));
  await addFacts("item_sets", "secret_hidden-pack", "secret-book", packFacts("Hidden Item"));
  await addFacts("backgrounds", "phb_drifter", "phb-2014", backgroundFacts(SECRET_TOOL));
  await addFacts("backgrounds", "srd_acolyte", "srd-2014", backgroundFacts("SRD Tool"));
  await addFacts("classes", "phb_wizard", "phb-2014", classFacts(SECRET_FACT));
  await addFacts("species", "phb_elf", "phb-2014", speciesFacts);
  await addFacts("classes", "srd_wizard", "srd-2014", classFacts("SRD Lance"));
});

describe("an owner of the book", () => {
  beforeEach(async () => {
    await own(USER.email, "phb-2014");
  });

  it("gets the book's classes and species with their facts, and not the SRD records the book replaces", async () => {
    const o = await options(USER);
    expect(classIds(o)).toContain("phb_wizard");
    expect(classIds(o)).not.toContain("srd_wizard");
    expect(classIds(o)).not.toContain("srd_fighter");
    expect(speciesIds(o)).toContain("phb_elf");
    expect(speciesIds(o)).not.toContain("srd_elf");
    const wizard = o.classes.find((c) => c.summary.id === "phb_wizard");
    expect(wizard?.facts).toEqual(classFacts(SECRET_FACT));
    expect(wizard?.savingThrows).toEqual(["Intelligence", "Wisdom"]);
    expect(wizard?.primaryAbilities).toEqual(["Intelligence"]);
    expect(o.classes.find((c) => c.summary.id === "phb_fighter")?.facts).toBeNull();
    const join = (id: string) => o.classes.find((c) => c.summary.id === id)?.primaryAbilitiesJoin;
    expect([join("phb_fighter"), join("phb_mender"), join("phb_odd"), join("phb_wizard")]).toEqual(["or", "and", null, null]);
    expect(o.species.find((s) => s.summary.id === "phb_elf")?.facts).toEqual(speciesFacts);
    expect(JSON.stringify(o)).not.toContain("SRD Lance");
  });

  it("gets the book's backgrounds with facts, and not the SRD backgrounds the book replaces", async () => {
    const o = await options(USER);
    expect(backgroundIds(o)).toContain("phb_drifter");
    expect(backgroundIds(o)).not.toContain("srd_acolyte");
    expect(o.backgrounds.find((b) => b.summary.id === "phb_drifter")?.facts).toEqual(backgroundFacts(SECRET_TOOL));
    expect(o.backgrounds.find((b) => b.summary.id === "phb_hermit")?.facts).toBeNull();
    expect(o.backgrounds.find((b) => b.summary.id === "phb_hermit")?.summary).toEqual({ id: "phb_hermit", documentKey: "phb-2014", name: "PHB Hermit" });
    expect(JSON.stringify(o)).not.toContain("SRD Tool");
  });

  it("returns null background facts for a malformed row, a wrong table, a wrong record or a wrong document", async () => {
    const facts = async () => (await options(USER)).backgrounds.find((b) => b.summary.id === "phb_drifter")?.facts;
    const set = (data: string, docKey = "phb-2014") => env.DB.prepare("UPDATE facts SET data = ?, document_key = ? WHERE record_id = 'phb_drifter'").bind(data, docKey).run();
    await set("{not json");
    expect(await facts()).toBeNull();
    await set(j({ table: "backgrounds", recordId: "phb_drifter", documentKey: "phb-2014", facts: [{ kind: "nope" }] }));
    expect(await facts()).toBeNull();
    await set(j({ table: "species", recordId: "phb_drifter", documentKey: "phb-2014", facts: speciesFacts }));
    expect(await facts()).toBeNull();
    await set(j({ table: "backgrounds", recordId: "phb_hermit", documentKey: "phb-2014", facts: backgroundFacts("Other") }));
    expect(await facts()).toBeNull();
    await set(j({ table: "backgrounds", recordId: "phb_drifter", documentKey: "srd-2014", facts: backgroundFacts("Other") }), "srd-2014");
    expect(await facts()).toBeNull();
    // A facts row filed under another table is not joined to a background at all.
    await env.DB.prepare("UPDATE facts SET record_table = 'species', document_key = 'phb-2014', data = ? WHERE record_id = 'phb_drifter'").bind(j({ table: "backgrounds", recordId: "phb_drifter", documentKey: "phb-2014", facts: backgroundFacts("Other") })).run();
    expect(await facts()).toBeNull();
  });

  it("is ordered by name", async () => {
    const names = (await options(USER)).classes.map((c) => c.summary.name.toLowerCase());
    expect(names).toEqual([...names].sort());
  });

  it("swaps the masked SRD parent of a subclass for the book's record, as the list route does", async () => {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO classes (id, document_key, name, name_search, parent_id, parent_name, data) VALUES ('tob_path', 'tob', 'Path of Tests', 'path of tests', 'srd_wizard', 'Wizard', ?)").bind(j(klass("tob_path", "Path of Tests", { documentKey: "tob", parentClass: { id: "srd_wizard", name: "Wizard" } }))),
    ]);
    // The SRD wizard has a book replacement here (phb_wizard), so the third-party subclass links to it.
    const sub = (await options(USER)).classes.find((c) => c.summary.id === "tob_path");
    expect(sub?.summary.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
  });

  it("returns null facts, not an error, for a malformed facts row", async () => {
    await env.DB.prepare("UPDATE facts SET data = ? WHERE record_id = 'phb_wizard'").bind("{not json").run();
    expect((await options(USER)).classes.find((c) => c.summary.id === "phb_wizard")?.facts).toBeNull();
    await env.DB.prepare("UPDATE facts SET data = ? WHERE record_id = 'phb_wizard'").bind(j({ table: "classes", recordId: "phb_wizard", documentKey: "phb-2014", facts: [{ kind: "nope" }] })).run();
    expect((await options(USER)).classes.find((c) => c.summary.id === "phb_wizard")?.facts).toBeNull();
  });

  it("ignores a facts row whose recordId or document does not match the record", async () => {
    await env.DB.prepare("UPDATE facts SET data = ? WHERE record_id = 'phb_wizard'").bind(j({ table: "classes", recordId: "phb_fighter", documentKey: "phb-2014", facts: classFacts("Other") })).run();
    expect((await options(USER)).classes.find((c) => c.summary.id === "phb_wizard")?.facts).toBeNull();
    await env.DB.prepare("UPDATE facts SET data = ?, document_key = 'srd-2014' WHERE record_id = 'phb_wizard'").bind(j({ table: "classes", recordId: "phb_wizard", documentKey: "srd-2014", facts: classFacts("Other") })).run();
    expect((await options(USER)).classes.find((c) => c.summary.id === "phb_wizard")?.facts).toBeNull();
  });
});

describe.each([
  ["a signed-in user who owns no book", OTHER_USER],
  ["a caller who is not a user", SERVICE_TOKEN],
] as [string, TestCaller][])("%s", (_label, caller) => {
  it("gets the SRD records with their facts and nothing of the book", async () => {
    const o = await options(caller);
    expect(classIds(o)).toContain("srd_wizard");
    expect(o.classes.find((c) => c.summary.id === "srd_wizard")?.facts).toEqual(classFacts("SRD Lance"));
    expect(speciesIds(o)).toContain("srd_elf");
    expect(backgroundIds(o)).toContain("srd_acolyte");
    expect(o.backgrounds.find((b) => b.summary.id === "srd_acolyte")?.facts).toEqual(backgroundFacts("SRD Tool"));
    const body = j(o);
    for (const needle of ["phb_drifter", "phb_hermit", "PHB Drifter", SECRET_TOOL, "phb_wizard", "phb_fighter", "phb_elf", "phb-2014", SECRET_FACT, "PHB Wizard", "Intelligence\",\"Wisdom"]) expect(body).not.toContain(needle);
  });
});

describe("packs", () => {
  const pack = (o: BuilderOptionsResponse, id: string) => o.packs.find((p) => p.summary.id === id);

  it("gives an owner of the book the book's packs with their facts, and the SRD packs the book does not replace", async () => {
    await own(USER.email, "phb-2014");
    const o = await options(USER);
    expect(pack(o, "phb_zz-pack")?.facts).toEqual(packFacts(SECRET_PACK_ITEM));
    expect(pack(o, "phb_zz-pack")?.summary).toEqual({ id: "phb_zz-pack", documentKey: "phb-2014", name: "PHB Zz Pack", itemCount: 1 });
    expect(pack(o, "phb_zz-bare")?.facts).toBeNull();
    // The book does not replace item_sets yet, so the SRD packs stay.
    expect(pack(o, "test-pack")?.facts).toEqual(packFacts("SRD Rope"));
  });

  it("masks the SRD packs, and their facts, once the book replaces item_sets", async () => {
    await own(USER.email, "phb-2014");
    await setReplacesSrd("phb-2014", j(["classes", "item_sets"]));
    const o = await options(USER);
    expect(o.packs.map((p) => p.summary.id).sort()).toEqual(["phb_zz-bare", "phb_zz-pack", "tob_test-set"]);
    expect(o.packs.some((p) => p.summary.documentKey === "srd-2014")).toBe(false);
    expect(j(o)).not.toContain("SRD Rope");
  });

  it.each([
    ["a signed-in user who owns no book", OTHER_USER],
    ["a caller who is not a user", SERVICE_TOKEN],
  ] as [string, TestCaller][])("gives %s only the SRD packs, never the book's or a private book's facts", async (_l, caller) => {
    const o = await options(caller);
    expect(pack(o, "test-pack")?.facts).toEqual(packFacts("SRD Rope"));
    const body = j(o);
    for (const needle of ["phb_zz-pack", "PHB Zz", SECRET_PACK_ITEM, "secret_hidden-pack", "Hidden Item"]) expect(body).not.toContain(needle);
  });

  it("never serves the facts of a private book's pack to someone who does not own that book", async () => {
    await own(USER.email, "phb-2014");
    const body = j(await options(USER));
    expect(body).not.toContain("secret_hidden-pack");
    expect(body).not.toContain("Hidden Item");
  });

  it("returns null pack facts for a malformed row, a wrong table, a wrong record or a wrong document", async () => {
    await own(USER.email, "phb-2014");
    const facts = async () => pack(await options(USER), "phb_zz-pack")?.facts;
    const set = (data: string, docKey = "phb-2014") => env.DB.prepare("UPDATE facts SET data = ?, document_key = ? WHERE record_id = 'phb_zz-pack'").bind(data, docKey).run();
    await set("{not json");
    expect(await facts()).toBeNull();
    await set(j({ table: "item_sets", recordId: "phb_zz-pack", documentKey: "phb-2014", facts: [{ kind: "nope" }] }));
    expect(await facts()).toBeNull();
    await set(j({ table: "item_sets", recordId: "phb_zz-pack", documentKey: "phb-2014", facts: [{ kind: "packContents", entries: [{ kind: "item", ref: "items", itemId: null, name: "x", quantity: 0 }], source: { featureId: null, name: "Contents" } }] }));
    expect(await facts()).toBeNull();
    await set(j({ table: "backgrounds", recordId: "phb_zz-pack", documentKey: "phb-2014", facts: backgroundFacts("Other") }));
    expect(await facts()).toBeNull();
    await set(j({ table: "item_sets", recordId: "phb_zz-bare", documentKey: "phb-2014", facts: packFacts("Other") }));
    expect(await facts()).toBeNull();
    await set(j({ table: "item_sets", recordId: "phb_zz-pack", documentKey: "srd-2014", facts: packFacts("Other") }), "srd-2014");
    expect(await facts()).toBeNull();
  });
});

describe("authentication", () => {
  it("rejects an unauthenticated request like the other /api routes", async () => {
    const res = await exports.default.fetch(new Request("https://example.com/api/builder/options"));
    const rules = await exports.default.fetch(new Request("https://example.com/api/rules/classes"));
    expect(res.status).toBe(rules.status);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(await rules.json());
  });
});

describe("builder spells", () => {
  const SECRET_LINE = "Zorp the nearest foe.";
  const lineFacts = (summary: string) => [{ kind: "spellLine", group: "hurt", summary }];

  beforeEach(async () => {
    const add = (id: string, name: string, documentKey: string, over: Parameters<typeof spell>[2] = {}) => {
      const x = spell(id, name, { documentKey, ...over });
      return env.DB.prepare("INSERT INTO spells (id, document_key, name, name_search, level, school, classes, concentration, ritual, casting_time, range_text, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(id, documentKey, name, foldName(name), x.level, x.school, `,${x.classes.join(",")},`, x.concentration ? 1 : 0, x.ritual ? 1 : 0, x.castingTime, x.range, j(x));
    };
    await env.DB.batch([
      add("phb_zz-flash", "PHB Zz Flash", "phb-2014", { level: 0, classes: ["wizard", "cleric"], attackRoll: true, damageRoll: "1d8", damageTypes: ["fire"], concentration: true, components: { verbal: true, somatic: false, material: true, materialDescription: "a zz bead worth 50 gp", materialCostGp: 50, materialConsumed: true } }),
      add("phb_zz-bare", "PHB Zz Bare", "phb-2014", { savingThrow: "wisdom", ritual: true, dmOnly: true }),
      add("srd_zz-old", "SRD Zz Old", "srd-2014"),
      add("secret_zz", "Hidden Zz", "secret-book"),
    ]);
    await addFacts("spells", "phb_zz-flash", "phb-2014", lineFacts(SECRET_LINE));
    await addFacts("spells", "srd_zz-old", "srd-2014", lineFacts("Old zorp."));
  });

  const get = async (caller: TestCaller) => {
    const app = new Hono<AppEnv>();
    app.use("*", async (c, next) => {
      if (caller) c.set("identity", caller);
      await next();
    });
    app.route("/api/builder", builderRoutes);
    const res = await app.request("https://example.com/api/builder/spells", {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    const text = await res.text();
    return { text, spells: BuilderSpellsResponse.parse(JSON.parse(text)).spells };
  };

  it("gives an owner of the book its spells with their sums and facts, and no description", async () => {
    await own(USER.email, "phb-2014");
    const { spells, text } = await get(USER);
    expect(spells.map((s) => s.id)).toEqual(["phb_zz-bare", "phb_zz-flash"]);
    expect(spells[1]).toEqual({
      id: "phb_zz-flash", documentKey: "phb-2014", name: "PHB Zz Flash", level: 0, school: "evocation", classes: ["wizard", "cleric"],
      concentration: true, ritual: false, castingTime: "action", range: "60 feet",
      attackRoll: true, savingThrow: null, damageRoll: "1d8", damageTypes: ["fire"], materialCostGp: 50, materialConsumed: true, facts: lineFacts(SECRET_LINE),
    });
    // dmOnly is not enforced, as for the options route.
    expect(spells[0]).toMatchObject({ savingThrow: "wisdom", ritual: true, attackRoll: false, damageRoll: null, damageTypes: [], materialCostGp: null, materialConsumed: false, facts: null });
    expect(text).not.toContain("description");
    expect(text).not.toContain("zz bead");
  });

  it("gives malformed or mismatched facts as null", async () => {
    await own(USER.email, "phb-2014");
    const facts = async () => (await get(USER)).spells.find((s) => s.id === "phb_zz-flash")?.facts;
    const set = (data: string) => env.DB.prepare("UPDATE facts SET data = ? WHERE record_id = 'phb_zz-flash'").bind(data).run();
    await set("{not json");
    expect(await facts()).toBeNull();
    await set(j({ table: "spells", recordId: "phb_zz-flash", documentKey: "phb-2014", facts: [{ kind: "nope" }] }));
    expect(await facts()).toBeNull();
    await set(j({ table: "spells", recordId: "phb_zz-bare", documentKey: "phb-2014", facts: lineFacts("Other.") }));
    expect(await facts()).toBeNull();
    await set(j({ table: "classes", recordId: "phb_zz-flash", documentKey: "phb-2014", facts: [] }));
    expect(await facts()).toBeNull();
  });

  it.each([
    ["a signed-in user who owns no book", OTHER_USER],
    ["a caller who is not a user", SERVICE_TOKEN],
  ] as [string, TestCaller][])("gives %s none of the book's spells or their facts", async (_l, caller) => {
    await own(USER.email, "phb-2014");
    const { spells, text } = await get(caller);
    expect(spells).toEqual([]);
    for (const needle of ["phb_zz", "PHB Zz", SECRET_LINE, "Hidden Zz", "Old zorp"]) expect(text).not.toContain(needle);
  });

  it("rejects an unauthenticated request like the other /api routes", async () => {
    const res = await exports.default.fetch(new Request("https://example.com/api/builder/spells"));
    expect(res.status).toBe(401);
  });
});
