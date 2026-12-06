import { describe, expect, it } from "vitest";
import { deriveFromUrl, displayTrail, MAX_TRAIL, setLastTitle, updateTrail, type Crumb } from "./trail.js";

const sections = { "/classes": "Classes", "/equipment": "Equipment", "/spells": "Spells", "/admin/books": "Book owners" };
const c = (url: string, title?: string): Crumb => (title ? { url, title } : { url });

describe("updateTrail", () => {
  it("appends a new path", () => {
    expect(updateTrail([c("/classes")], "/classes/fighter")).toEqual([c("/classes"), c("/classes/fighter")]);
  });
  it("only updates the url when the path is the last one", () => {
    expect(updateTrail([c("/builder?a=1", "Builder")], "/builder?a=2")).toEqual([c("/builder?a=2", "Builder")]);
  });
  it("truncates back to an earlier path and keeps its new url", () => {
    const t = [c("/builder?a=1"), c("/classes/fighter"), c("/spells/x")];
    expect(updateTrail(t, "/builder?a=1")).toEqual([c("/builder?a=1")]);
    expect(updateTrail(t, "/classes/fighter?x=1")).toEqual([c("/builder?a=1"), c("/classes/fighter?x=1")]);
  });
  it("starts fresh from Home for a root link", () => {
    expect(updateTrail([c("/a"), c("/b")], "/spells", { root: true })).toEqual([c("/"), c("/spells")]);
    expect(updateTrail([c("/a"), c("/b")], "/", { root: true })).toEqual([c("/")]);
  });
  it("rebuilds from the URL when Back/Forward lands on an unknown path", () => {
    expect(updateTrail([c("/"), c("/a")], "/classes/fighter", { popped: true, sections }).map((x) => x.title)).toEqual(["Home", "Classes", "\u2026"]);
    expect(updateTrail([c("/"), c("/a")], "/", { popped: true, sections })).toEqual([c("/")]);
  });
  it("going back to Home after a root click leaves only Home", () => {
    expect(updateTrail([c("/"), c("/spells")], "/", { popped: true, sections })).toEqual([c("/")]);
  });
  it("gives the same crumbs for a deep link and a click-through", () => {
    const deep = deriveFromUrl("/spells/fireball", { "/spells": "Spells" }).map((x) => x.url);
    let t = updateTrail([], "/spells", { root: true });
    t = updateTrail(t, "/spells/fireball");
    expect(t.map((x) => x.url)).toEqual(deep);
  });
  it("caps the length", () => {
    let t: Crumb[] = [];
    for (let i = 0; i < MAX_TRAIL + 3; i++) t = updateTrail(t, `/p/${i}`);
    expect(t).toHaveLength(MAX_TRAIL);
    expect(t[t.length - 1]!.url).toBe(`/p/${MAX_TRAIL + 2}`);
  });
});

describe("setLastTitle", () => {
  it("sets the title only for the matching path", () => {
    const t = [c("/classes/fighter")];
    expect(setLastTitle(t, "/classes/fighter", "Fighter")).toEqual([c("/classes/fighter", "Fighter")]);
    expect(setLastTitle(t, "/other", "X")).toBe(t);
  });
});

describe("deriveFromUrl", () => {
  it("builds Home > section > page", () => {
    expect(deriveFromUrl("/classes/fighter", sections).map((x) => x.title)).toEqual(["Home", "Classes", "\u2026"]);
  });
  it("skips middle segments that are not sections", () => {
    expect(deriveFromUrl("/equipment/weapons/long-sword", sections).map((x) => x.title)).toEqual(["Home", "Equipment", "\u2026"]);
  });
  it("uses the de-slugged segment when there is no section label at all", () => {
    expect(deriveFromUrl("/x/long-sword", {}).at(-1)!.title).toBe("Long sword");
  });
  it("handles top-level and nested sections", () => {
    expect(deriveFromUrl("/spells", sections).map((x) => x.title)).toEqual(["Home", "Spells"]);
    expect(deriveFromUrl("/admin/books", sections).map((x) => x.title)).toEqual(["Home", "Book owners"]);
    expect(deriveFromUrl("/", sections).map((x) => x.title)).toEqual(["Home"]);
  });
});

describe("displayTrail", () => {
  it("uses derived crumbs for a single-entry trail, with the known title", () => {
    const d = displayTrail([c("/classes/fighter", "Fighter")], "/classes/fighter", sections);
    expect(d.map((x) => x.title)).toEqual(["Home", "Classes", "Fighter"]);
  });
  it("uses the real trail otherwise, with fallback titles", () => {
    const d = displayTrail([c("/classes"), c("/classes/fighter", "Fighter")], "/classes/fighter", sections);
    expect(d.map((x) => x.title)).toEqual(["Classes", "Fighter"]);
  });
});

describe("trail cap and revisits", () => {
  it("keeps the root when trimming", () => {
    let t: Crumb[] = [];
    for (let i = 0; i < MAX_TRAIL + 3; i++) t = updateTrail(t, `/p/${i}`);
    expect(t).toHaveLength(MAX_TRAIL);
    expect(t[0]!.url).toBe("/");
    expect(t[1]!.url).toBe("/p/4");
  });
  it("A > B > A returns to A (mirrors going back)", () => {
    expect(updateTrail([c("/a"), c("/b")], "/a")).toEqual([c("/a")]);
  });
  it("de-slugs plain slugs", () => {
    expect(deriveFromUrl("/x/long-sword", {}).at(-1)!.title).toBe("Long sword");
  });
});
