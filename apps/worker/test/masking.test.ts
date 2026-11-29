import { DocumentListResponse } from "@table-forge/shared";
import { beforeEach, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { foldName } from "@table-forge/core";
import { getAs, OTHER_USER, SERVICE_TOKEN, USER, type TestCaller } from "./identities.js";
import { addBook, background, feat, klass, own, seedRules, setReplacesSrd, species, spell } from "./seed.js";
import { maskingClause } from "../src/rules/db.js";

// Whole-book rule: owning `mm-2014` hides every `srd-2014` monster; owning `phb-2014` hides every `srd-2014` spell. All rows are invented.
beforeEach(async () => {
  await seedRules();
  // What each book replaces is data on its document (`replaces_srd`), as the private importer writes it. dmg-2014 replaces nothing.
  await addBook("mm-2014", ["monsters"]);
  await addBook("phb-2014", ["spells", "feats", "backgrounds", "species", "classes"]);
  await addBook("dmg-2014");
  await addBookSpell("phb-2014");
  await addBookSpell("mm-2014");
  await addPhbRecords();
});

/**
 * Invented rows standing in for the transcribed Player's Handbook parts (ids `phb_<slug>`), a DMG subclass of the SRD
 * wizard, and a PHB subrace. Nothing here is book text.
 */
async function addPhbRecords(): Promise<void> {
  const j = JSON.stringify;
  const cls = (id: string, name: string, documentKey: string, parent: { id: string; name: string } | null) => {
    const k = klass(id, name, { documentKey, parentClass: parent });
    return env.DB.prepare("INSERT INTO classes (id, document_key, name, name_search, parent_id, parent_name, hit_dice, caster_type, data) VALUES (?, ?, ?, ?, ?, ?, 'D6', NULL, ?)").bind(
      id, documentKey, name, foldName(name), parent?.id ?? null, parent?.name ?? null, j(k),
    );
  };
  const sp = (id: string, name: string, documentKey: string, parent: { id: string; name: string } | null) => {
    const x = species(id, name, { documentKey, parentSpecies: parent });
    return env.DB.prepare("INSERT INTO species (id, document_key, name, name_search, parent_id, parent_name, data) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(
      id, documentKey, name, foldName(name), parent?.id ?? null, parent?.name ?? null, j(x),
    );
  };
  const f = feat("phb-2014_feat", "phb-2014 Feat", { documentKey: "phb-2014" });
  const b = background("phb-2014_background", "phb-2014 Background", { documentKey: "phb-2014" });
  await env.DB.batch([
    cls("phb_wizard", "PHB Wizard", "phb-2014", null),
    cls("phb_fighter", "PHB Fighter", "phb-2014", null),
    cls("phb_school-of-tests", "PHB School of Tests", "phb-2014", { id: "phb_wizard", name: "PHB Wizard" }),
    cls("dmg-2014_death", "DMG Death Domain", "dmg-2014", { id: "srd_wizard", name: "Wizard" }),
    cls("tob_fighter-path", "Path of Fighters", "tob", { id: "srd_fighter", name: "Fighter" }),
    sp("phb_elf", "PHB Elf", "phb-2014", null),
    sp("phb_dwarf", "PHB Dwarf", "phb-2014", null),
    sp("phb_hill-dwarf", "PHB Hill Dwarf", "phb-2014", { id: "phb_dwarf", name: "PHB Dwarf" }),
    sp("tob_stone-dwarf", "Stone Dwarf", "tob", { id: "srd_dwarf", name: "Dwarf" }),
    env.DB.prepare("INSERT INTO feats (id, document_key, name, name_search, prerequisite, data) VALUES (?, ?, ?, ?, NULL, ?)").bind(f.id, f.documentKey, f.name, foldName(f.name), j(f)),
    env.DB.prepare("INSERT INTO backgrounds (id, document_key, name, name_search, data) VALUES (?, ?, ?, ?, ?)").bind(b.id, b.documentKey, b.name, foldName(b.name), j(b)),
  ]);
}

interface ParentRef {
  id: string | null;
  name: string;
}
interface Summary {
  id: string;
  name: string;
  parentClass?: ParentRef | null;
  parentSpecies?: ParentRef | null;
}
const listFull = async (caller: TestCaller, path: string) => ((await (await getAs(caller, path)).json()) as { items: Summary[] }).items;
const byId = (items: Summary[], id: string) => items.find((i) => i.id === id);

/** One invented spell "<key> Spell" in a book, so spell masking can be told apart from the SRD's. */
async function addBookSpell(key: string): Promise<void> {
  const sp = spell(`${key}_spell`, `${key} Spell`, { documentKey: key });
  await env.DB.prepare("INSERT INTO spells (id, document_key, name, name_search, level, school, classes, concentration, ritual, casting_time, range_text, data) VALUES (?, ?, ?, ?, 1, 'evocation', '', 0, 0, 'action', '60 feet', ?)")
    .bind(sp.id, key, sp.name, foldName(sp.name), JSON.stringify(sp))
    .run();
}

async function list(caller: TestCaller, path: string): Promise<{ items: { id: string; name: string }[]; total: number }> {
  const res = await getAs(caller, path);
  expect(res.status).toBe(200);
  return (await res.json()) as { items: { id: string; name: string }[]; total: number };
}
const names = async (caller: TestCaller, path: string) => (await list(caller, path)).items.map((i) => i.name);
const counts = async (caller: TestCaller, key: string) =>
  DocumentListResponse.parse(await (await getAs(caller, "/documents")).json()).items.find((d) => d.key === key)?.counts;

describe("an owner of mm-2014", () => {
  beforeEach(async () => {
    await own(USER.email, "mm-2014");
  });

  it("sees no SRD monsters in lists, search or totals, but sees the book's", async () => {
    const all = await names(USER, "/monsters");
    expect(all).not.toContain("Goblin");
    expect(all).not.toContain("Owlbear");
    expect(all).toContain("mm-2014 Beast");
    expect(await names(USER, "/monsters?q=goblin")).toEqual([]);
    expect(await names(USER, "/monsters?document=srd-2014")).toEqual([]);
    // 3 SRD hidden; Fire Imp (tob) + the mm-2014 beast remain.
    expect((await list(USER, "/monsters")).total).toBe(2);
  });

  it("still sees third-party monsters", async () => {
    expect(await names(USER, "/monsters")).toContain("Fire Imp");
  });

  it("still sees SRD records in other tables", async () => {
    expect(await names(USER, "/spells")).toContain("Fireball");
    expect(await names(USER, "/classes")).toContain("Wizard");
    expect((await list(USER, "/spells")).total).toBe(7);
  });

  it("applies the masking to the per-document counts", async () => {
    expect((await counts(USER, "srd-2014"))?.monsters).toBe(0);
    expect((await counts(USER, "srd-2014"))?.spells).toBe(5);
    expect((await counts(USER, "mm-2014"))?.spells).toBe(1);
    expect((await counts(USER, "tob"))?.monsters).toBe(1);
    expect((await counts(USER, "mm-2014"))?.monsters).toBe(1);
  });

  it("still opens an SRD monster by id", async () => {
    const res = await getAs(USER, "/monsters/srd_goblin");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { name: string } };
    expect(body.data.name).toBe("Goblin");
    expect(JSON.stringify(body)).not.toContain("supersededBy");
  });
});

describe.each([
  ["a signed-in user who owns no book", OTHER_USER],
  ["a caller who is not a user", SERVICE_TOKEN],
] as [string, TestCaller][])("%s", (_label, caller) => {
  it("sees every SRD spell, and none of the private books'", async () => {
    const all = await names(caller, "/spells");
    expect(all).toEqual(expect.arrayContaining(["Fireball", "Fire Bolt", "Detect Magic", "Cure Wounds"]));
    expect(all).not.toContain("phb-2014 Spell");
    expect(all).not.toContain("mm-2014 Spell");
    expect((await list(caller, "/spells")).total).toBe(6);
    expect((await counts(caller, "srd-2014"))?.spells).toBe(5);
    expect((await getAs(caller, "/spells/phb-2014_spell")).status).toBe(404);
  });

  it("sees every SRD monster, and none of the private book's", async () => {
    const all = await names(caller, "/monsters");
    expect(all).toEqual(expect.arrayContaining(["Goblin", "Owlbear", "Adult Red Dragon"]));
    expect(all).not.toContain("mm-2014 Beast");
    expect((await list(caller, "/monsters")).total).toBe(4);
    expect((await counts(caller, "srd-2014"))?.monsters).toBe(3);
  });

  it("opens an SRD monster by id", async () => {
    expect((await getAs(caller, "/monsters/srd_goblin")).status).toBe(200);
  });
});

describe("an owner of phb-2014", () => {
  beforeEach(async () => {
    await own(USER.email, "phb-2014");
  });

  it("sees no SRD spells in lists, search or totals, but sees the book's", async () => {
    const all = await names(USER, "/spells");
    for (const n of ["Fireball", "Fire Bolt", "Detect Magic", "Cure Wounds", "100% Pure_Fire"]) expect(all).not.toContain(n);
    expect(all).toContain("phb-2014 Spell");
    expect(await names(USER, "/spells?q=fireball")).toEqual([]);
    expect(await names(USER, "/spells?document=srd-2014")).toEqual([]);
    expect(await names(USER, "/spells?q=phb-2014")).toEqual(["phb-2014 Spell"]);
    // 5 SRD hidden; the mm spell is not owned; Dark Flame (tob) and the phb spell remain.
    expect((await list(USER, "/spells")).total).toBe(2);
  });

  it("applies the masking to the per-document counts", async () => {
    expect((await counts(USER, "srd-2014"))?.spells).toBe(0);
    expect((await counts(USER, "tob"))?.spells).toBe(1);
    expect((await counts(USER, "phb-2014"))?.spells).toBe(1);
  });

  it("never hides third-party spells", async () => {
    expect(await names(USER, "/spells")).toContain("Dark Flame");
  });

  it("still sees SRD monsters and SRD records in other tables", async () => {
    expect(await names(USER, "/monsters")).toEqual(expect.arrayContaining(["Goblin", "Owlbear", "Adult Red Dragon"]));
    expect((await counts(USER, "srd-2014"))?.monsters).toBe(3);
    // Tables the book has not transcribed yet are not masked.
    expect((await list(USER, "/weapons")).total).toBeGreaterThan(0);
    expect((await list(USER, "/conditions")).total).toBeGreaterThan(0);
    expect((await list(USER, "/armor")).total).toBeGreaterThan(0);
    expect((await counts(USER, "srd-2014"))?.weapons).toBeGreaterThan(0);
    expect((await counts(USER, "srd-2014"))?.conditions).toBeGreaterThan(0);
  });

  it("still opens an SRD spell by id (character sheets and old links reference spells by id)", async () => {
    const res = await getAs(USER, "/spells/srd_fireball");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { name: string } };
    expect(body.data.name).toBe("Fireball");
    expect(JSON.stringify(body)).not.toContain("supersededBy");
  });

  it("still opens a masked SRD class and subclass by id", async () => {
    expect((await getAs(USER, "/classes/srd_wizard")).status).toBe(200);
    expect((await getAs(USER, "/classes/srd_school-of-evocation")).status).toBe(200);
  });
});

describe("an owner of phb-2014: feats, backgrounds, species and classes", () => {
  beforeEach(async () => {
    await own(USER.email, "phb-2014");
  });

  it("sees no SRD feats, backgrounds, species or classes, but sees the book's and third-party ones", async () => {
    const feats = await names(USER, "/feats");
    expect(feats).not.toContain("Grappler");
    expect(feats).toEqual(expect.arrayContaining(["phb-2014 Feat", "Lucky Streak"]));
    const backgrounds = await names(USER, "/backgrounds");
    expect(backgrounds).not.toContain("Acolyte");
    expect(backgrounds).toEqual(expect.arrayContaining(["phb-2014 Background", "Caravan Guard"]));
    const sp = await names(USER, "/species");
    for (const n of ["Elf", "Dwarf", "High Elf"]) expect(sp).not.toContain(n);
    expect(sp).toEqual(expect.arrayContaining(["PHB Elf", "PHB Hill Dwarf", "Wood Elf", "Stone Dwarf"]));
    const cl = await names(USER, "/classes");
    for (const n of ["Wizard", "Fighter", "School of Evocation"]) expect(cl).not.toContain(n);
    expect(cl).toEqual(expect.arrayContaining(["PHB Wizard", "PHB Fighter", "PHB School of Tests", "Path of Tomes"]));
    for (const t of ["feats", "backgrounds", "species", "classes"]) {
      expect(await names(USER, `/${t}?document=srd-2014`)).toEqual([]);
    }
    expect(await names(USER, "/classes?q=wizard")).not.toContain("Wizard");
    expect(await names(USER, "/feats?q=grappler")).toEqual([]);
  });

  it("applies the masking to totals and the per-document counts", async () => {
    const c = await counts(USER, "srd-2014");
    expect([c?.feats, c?.backgrounds, c?.species, c?.classes]).toEqual([0, 0, 0, 0]);
    const p = await counts(USER, "phb-2014");
    expect([p?.feats, p?.backgrounds, p?.species, p?.classes]).toEqual([1, 1, 3, 3]);
    // phb classes (3) + dmg (not owned, hidden) + tob (2: Path of Tomes, Path of Fighters).
    expect((await list(USER, "/classes")).total).toBe(5);
  });

  it("opens a masked SRD record by id", async () => {
    for (const path of ["/classes/srd_fighter", "/species/srd_elf", "/feats/srd_grappler", "/backgrounds/srd_acolyte"]) {
      expect((await getAs(USER, path)).status).toBe(200);
    }
  });

  it("lists third-party subclasses under the book class, with the parent link remapped", async () => {
    const detail = (await (await getAs(USER, "/classes/phb_fighter")).json()) as { subclasses: Summary[] };
    expect(detail.subclasses.map((s) => s.id)).toEqual(["tob_fighter-path"]);
    expect(detail.subclasses[0]?.parentClass).toEqual({ id: "phb_fighter", name: "PHB Fighter" });
    const wiz = (await (await getAs(USER, "/classes/phb_wizard")).json()) as { subclasses: Summary[] };
    // SRD subclass stays masked; the DMG one is not owned; the invented PHB and the tob ones show.
    expect(wiz.subclasses.map((s) => s.id).sort()).toEqual(["phb_school-of-tests", "tob_wizard-path"]);
    expect(byId(wiz.subclasses, "tob_wizard-path")?.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
    expect(byId(wiz.subclasses, "phb_school-of-tests")?.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
  });

  it("?parent=phb_<slug> also returns children of the masked SRD parent; ?parent=srd_<slug> returns the visible ones as before", async () => {
    const viaPhb = await listFull(USER, "/classes?parent=phb_fighter");
    expect(viaPhb.map((s) => s.id)).toEqual(["tob_fighter-path"]);
    expect(viaPhb[0]?.parentClass).toEqual({ id: "phb_fighter", name: "PHB Fighter" });
    const wizPhb = await listFull(USER, "/classes?parent=phb_wizard");
    expect(wizPhb.map((s) => s.id).sort()).toEqual(["phb_school-of-tests", "tob_wizard-path"]);
    // Asking by the SRD id: the SRD child is masked; the third-party child is still found, with its link remapped.
    const viaSrd = await listFull(USER, "/classes?parent=srd_wizard");
    expect(viaSrd.map((s) => s.id)).toEqual(["tob_wizard-path"]);
    expect(viaSrd[0]?.parentClass?.id).toBe("phb_wizard");
    // Species the same way.
    const dwarves = await listFull(USER, "/species?parent=phb_dwarf");
    expect(dwarves.map((s) => s.id).sort()).toEqual(["phb_hill-dwarf", "tob_stone-dwarf"]);
    expect(byId(dwarves, "tob_stone-dwarf")?.parentSpecies).toEqual({ id: "phb_dwarf", name: "PHB Dwarf" });
    const elves = (await (await getAs(USER, "/species/phb_elf")).json()) as { subspecies: Summary[] };
    expect(elves.subspecies.map((s) => s.id)).toEqual(["tob_wood-elf"]);
    expect(elves.subspecies[0]?.parentSpecies).toEqual({ id: "phb_elf", name: "PHB Elf" });
  });

  it("remaps the parent link in a subclass's own detail, and leaves others alone", async () => {
    const sub = (await (await getAs(USER, "/classes/tob_wizard-path")).json()) as { data: Summary };
    expect(sub.data.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
    const own = (await (await getAs(USER, "/classes/phb_school-of-tests")).json()) as { data: Summary };
    expect(own.data.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
    const sp = (await (await getAs(USER, "/species/tob_wood-elf")).json()) as { data: Summary };
    expect(sp.data.parentSpecies).toEqual({ id: "phb_elf", name: "PHB Elf" });
  });

  it("does not remap a parent whose replacement does not exist", async () => {
    await env.DB.prepare("DELETE FROM classes WHERE id = 'phb_fighter'").run();
    const items = await listFull(USER, "/classes?parent=srd_fighter");
    expect(items.map((s) => s.id)).toEqual(["tob_fighter-path"]);
    expect(items[0]?.parentClass).toEqual({ id: "srd_fighter", name: "Fighter" });
  });

  it("does not list a hidden private book's subclass under a class", async () => {
    const wiz = await listFull(USER, "/classes?parent=phb_wizard");
    expect(wiz.map((s) => s.id)).not.toContain("secret_hidden-subclass");
    expect(wiz.map((s) => s.id)).not.toContain("dmg-2014_death");
  });
});

describe("an owner of phb-2014 and dmg-2014", () => {
  it("sees the DMG subclass under the book class with a remapped parent link", async () => {
    await own(USER.email, "phb-2014", "dmg-2014");
    const wiz = await listFull(USER, "/classes?parent=phb_wizard");
    expect(wiz.map((s) => s.id).sort()).toEqual(["dmg-2014_death", "phb_school-of-tests", "tob_wizard-path"]);
    expect(byId(wiz, "dmg-2014_death")?.parentClass).toEqual({ id: "phb_wizard", name: "PHB Wizard" });
  });
});

describe.each([
  ["a signed-in user who owns no book", OTHER_USER],
  ["a caller who is not a user", SERVICE_TOKEN],
] as [string, TestCaller][])("%s: feats, backgrounds, species and classes", (_label, caller) => {
  it("sees exactly the SRD and third-party records, never a phb_ record", async () => {
    expect(await names(caller, "/classes")).toEqual(expect.arrayContaining(["Wizard", "Fighter", "School of Evocation", "Path of Tomes", "Path of Fighters"]));
    expect((await names(caller, "/classes")).filter((n) => n.startsWith("PHB") || n.startsWith("DMG"))).toEqual([]);
    expect(await names(caller, "/species")).toEqual(expect.arrayContaining(["Elf", "Dwarf", "High Elf", "Wood Elf", "Stone Dwarf"]));
    expect((await names(caller, "/species")).filter((n) => n.startsWith("PHB"))).toEqual([]);
    expect(await names(caller, "/feats")).toContain("Grappler");
    expect(await names(caller, "/feats")).not.toContain("phb-2014 Feat");
    expect(await names(caller, "/backgrounds")).toContain("Acolyte");
    expect(await names(caller, "/backgrounds")).not.toContain("phb-2014 Background");
    const c = await counts(caller, "srd-2014");
    expect(c?.feats).toBeGreaterThan(0);
    expect(c?.classes).toBeGreaterThan(0);
    expect((await counts(caller, "phb-2014"))).toBeUndefined();
  });

  it("gets unremapped parent links and no children under a phb_ id", async () => {
    const wiz = await listFull(caller, "/classes?parent=srd_wizard");
    expect(wiz.map((s) => s.id).sort()).toEqual(["srd_school-of-evocation", "tob_wizard-path"]);
    for (const s of wiz) expect(s.parentClass).toEqual({ id: "srd_wizard", name: "Wizard" });
    // The book class is invisible: asking for its children returns nothing, and so does its detail.
    expect(await listFull(caller, "/classes?parent=phb_wizard")).toEqual([]);
    expect(await listFull(caller, "/classes?parent=phb_fighter")).toEqual([]);
    expect(await listFull(caller, "/species?parent=phb_elf")).toEqual([]);
    expect((await getAs(caller, "/classes/phb_wizard")).status).toBe(404);
    const srdWiz = (await (await getAs(caller, "/classes/srd_wizard")).json()) as { subclasses: Summary[] };
    expect(srdWiz.subclasses.map((s) => s.id).sort()).toEqual(["srd_school-of-evocation", "tob_wizard-path"]);
    const elf = (await (await getAs(caller, "/species/srd_elf")).json()) as { subspecies: Summary[] };
    for (const s of elf.subspecies) expect(s.parentSpecies).toEqual({ id: "srd_elf", name: "Elf" });
    const text = JSON.stringify(wiz) + JSON.stringify(srdWiz) + JSON.stringify(elf);
    expect(text).not.toContain("phb_");
    expect(text).not.toContain("PHB");
  });
});

describe("an owner of mm-2014 and dmg-2014 only", () => {
  it("sees every SRD feat, background, species and class, with unremapped links", async () => {
    await own(USER.email, "mm-2014", "dmg-2014");
    expect(await names(USER, "/classes")).toEqual(expect.arrayContaining(["Wizard", "Fighter"]));
    expect(await names(USER, "/species")).toContain("Elf");
    expect(await names(USER, "/feats")).toContain("Grappler");
    expect(await names(USER, "/backgrounds")).toContain("Acolyte");
    expect(await listFull(USER, "/classes?parent=phb_wizard")).toEqual([]);
    const wiz = await listFull(USER, "/classes?parent=srd_wizard");
    for (const s of wiz) expect(s.parentClass?.id).toBe("srd_wizard");
  });
});

describe("an owner of mm-2014 only", () => {
  it("still sees every SRD spell", async () => {
    await own(USER.email, "mm-2014");
    expect(await names(USER, "/spells")).toEqual(expect.arrayContaining(["Fireball", "Fire Bolt", "Detect Magic", "Cure Wounds"]));
    expect((await counts(USER, "srd-2014"))?.spells).toBe(5);
  });
});

describe("an owner of both phb-2014 and mm-2014", () => {
  it("has SRD spells and SRD monsters both hidden", async () => {
    await own(USER.email, "phb-2014", "mm-2014");
    const spells = await names(USER, "/spells");
    expect(spells).not.toContain("Fireball");
    expect(spells).toEqual(expect.arrayContaining(["phb-2014 Spell", "mm-2014 Spell", "Dark Flame"]));
    const monsters = await names(USER, "/monsters");
    expect(monsters).not.toContain("Goblin");
    expect(monsters).toContain("mm-2014 Beast");
    expect((await counts(USER, "srd-2014"))?.spells).toBe(0);
    expect((await counts(USER, "srd-2014"))?.monsters).toBe(0);
  });
});

describe("owners of other books", () => {
  it("owning dmg-2014 hides nothing yet", async () => {
    await own(USER.email, "dmg-2014");
    expect(await names(USER, "/monsters")).toEqual(expect.arrayContaining(["Goblin", "Owlbear"]));
    expect(await names(USER, "/spells")).toContain("Fireball");
    expect((await counts(USER, "srd-2014"))?.monsters).toBe(3);
    expect((await counts(USER, "srd-2014"))?.spells).toBe(5);
  });

  it("a tick for a public document grants nothing and hides nothing", async () => {
    await own(USER.email, "srd-2014", "tob", "mm-2014-not-a-book");
    expect(await names(USER, "/monsters")).toContain("Goblin");
    expect(await names(USER, "/monsters")).not.toContain("mm-2014 Beast");
    expect(await names(USER, "/spells")).toContain("Fireball");
  });

  it("a tick for mm-2014 does not apply to another user", async () => {
    await own(USER.email, "mm-2014");
    expect(await names(OTHER_USER, "/monsters")).toContain("Goblin");
  });
});

describe("mm-2014 as a public document", () => {
  it("is not an owned book: nothing is hidden", async () => {
    const { env } = await import("cloudflare:workers");
    await env.DB.prepare("UPDATE documents SET visibility = 'public' WHERE key = 'mm-2014'").run();
    await own(USER.email, "mm-2014");
    expect(await names(USER, "/monsters")).toContain("Goblin");
  });
});

describe("phb-2014 as a public document", () => {
  it("is not an owned book: nothing is hidden", async () => {
    await env.DB.prepare("UPDATE documents SET visibility = 'public' WHERE key = 'phb-2014'").run();
    await own(USER.email, "phb-2014");
    expect(await names(USER, "/spells")).toContain("Fireball");
    expect(await names(USER, "/classes")).toContain("Fighter");
    expect(await names(USER, "/species")).toContain("Elf");
    expect(await names(USER, "/feats")).toContain("Grappler");
    expect(await names(USER, "/backgrounds")).toContain("Acolyte");
    // No remap and no extra children either: a public document grants nothing.
    expect(await listFull(USER, "/classes?parent=phb_fighter")).toEqual([]);
    const sub = await listFull(USER, "/classes?parent=srd_fighter");
    expect(sub.map((s) => s.parentClass?.id)).toEqual(["srd_fighter"]);
  });
});

describe("migration 0008 seeding", () => {
  it("its UPDATE statements set the lists for mm-2014 and phb-2014 (and only for private documents)", async () => {
    const migration = env.TEST_MIGRATIONS.find((m) => m.name.startsWith("0008_"));
    expect(migration).toBeDefined();
    // Split on ";" and drop comment lines, so this does not depend on how the migration reader groups statements.
    const updates = migration!.queries
      .flatMap((q) => q.split(";"))
      .map((q) => q.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").trim())
      .filter((q) => /^UPDATE documents SET replaces_srd/i.test(q));
    expect(updates).toHaveLength(2);
    await env.DB.prepare("UPDATE documents SET replaces_srd = '[]' WHERE key IN ('mm-2014', 'phb-2014', 'dmg-2014')").run();
    await env.DB.prepare("UPDATE documents SET visibility = 'public' WHERE key = 'dmg-2014'").run();
    await env.DB.batch(updates.map((q) => env.DB.prepare(q)));
    const get = async (key: string) => JSON.parse((await env.DB.prepare("SELECT replaces_srd AS r FROM documents WHERE key = ?").bind(key).first<{ r: string }>())!.r) as string[];
    expect(await get("mm-2014")).toEqual(["monsters"]);
    expect(await get("phb-2014")).toEqual(["spells", "feats", "backgrounds", "species", "classes"]);
    expect(await get("dmg-2014")).toEqual([]);
    // A public document with those keys is not touched.
    await env.DB.prepare("UPDATE documents SET replaces_srd = '[]', visibility = 'public' WHERE key = 'phb-2014'").run();
    await env.DB.batch(updates.map((q) => env.DB.prepare(q)));
    expect(await get("phb-2014")).toEqual([]);
  });
});

describe("replaces_srd as data", () => {
  it("a table not listed is not masked (phb listing only spells)", async () => {
    await setReplacesSrd("phb-2014", '["spells"]');
    await own(USER.email, "phb-2014");
    expect(await names(USER, "/spells")).not.toContain("Fireball");
    expect(await names(USER, "/classes")).toContain("Fighter");
    expect(await names(USER, "/feats")).toContain("Grappler");
    // No class replacement, so no remap and no SRD-parent children under the book class.
    expect((await listFull(USER, "/classes?parent=phb_wizard")).map((s) => s.id)).toEqual(["phb_school-of-tests"]);
    expect((await listFull(USER, "/classes?parent=srd_wizard")).every((s) => s.parentClass?.id === "srd_wizard")).toBe(true);
  });

  it("a listed table is masked only for owners", async () => {
    await setReplacesSrd("dmg-2014", '["weapons"]');
    expect(await names(USER, "/weapons")).toContain("Longsword");
    await own(USER.email, "dmg-2014");
    expect(await names(USER, "/weapons")).not.toContain("Longsword");
    expect(await names(OTHER_USER, "/weapons")).toContain("Longsword");
    expect(await names(SERVICE_TOKEN, "/weapons")).toContain("Longsword");
    expect((await counts(USER, "srd-2014"))?.weapons).toBe(0);
  });

  it("a public document with a listed table masks nothing", async () => {
    await env.DB.prepare("UPDATE documents SET visibility = 'public' WHERE key = 'mm-2014'").run();
    await own(USER.email, "mm-2014");
    expect(await names(USER, "/monsters")).toContain("Goblin");
  });

  it.each(["not json", "{", '{"a":"monsters"}', '"monsters"', "42", "null", "[1,2]", '["monsterz"]', "[]", ""])("malformed or empty value %j masks nothing and does not error", async (raw) => {
    await setReplacesSrd("mm-2014", raw);
    await own(USER.email, "mm-2014");
    const res = await getAs(USER, "/monsters");
    expect(res.status).toBe(200);
    expect(await names(USER, "/monsters")).toEqual(expect.arrayContaining(["Goblin", "Owlbear"]));
    expect((await counts(USER, "srd-2014"))?.monsters).toBe(3);
    expect((await getAs(USER, "/classes")).status).toBe(200);
  });

  it("one book's malformed value does not affect another's valid one", async () => {
    await setReplacesSrd("mm-2014", "{");
    await own(USER.email, "mm-2014", "phb-2014");
    expect(await names(USER, "/monsters")).toContain("Goblin");
    expect(await names(USER, "/spells")).not.toContain("Fireball");
  });

  it("an unknown table name is rejected before any SQL is built", () => {
    expect(() => maskingClause({ email: "a@example.com" }, "x; DROP TABLE spells" as never)).toThrow();
  });
});

describe("maskingClause", () => {
  it("emits no condition without an email", () => {
    expect(maskingClause({ email: null }, "monsters")).toBeNull();
    expect(maskingClause({ email: null }, "spells")).toBeNull();
  });

  it("binds the SRD key, the email and the table name", () => {
    const c = maskingClause({ email: "a@example.com" }, "monsters");
    expect(c?.params).toEqual(["srd-2014", "a@example.com", "monsters"]);
    expect(c?.sql).not.toContain("monsters");
    expect(c?.sql).not.toContain("a@example.com");
    expect(c?.sql).not.toContain("srd-2014");
  });
});
