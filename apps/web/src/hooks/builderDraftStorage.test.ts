import { describe, expect, it } from "vitest";
import {
  BUILDER_DRAFT_KEY,
  applyDraftPatch,
  parseDraft,
  readDraft,
  serializeDraft,
  writeDraft,
  type DraftStorage,
} from "./builderDraftStorage.js";

const KEYS = ["name", "class", "abc"] as const;
const raw = (o: unknown) => JSON.stringify(o);

function fake(initial: string | null = null, opts: { throwOnSet?: boolean; throwOnGet?: boolean } = {}) {
  let value = initial;
  const storage: DraftStorage & { value: () => string | null } = {
    getItem: () => {
      if (opts.throwOnGet) throw new Error("blocked");
      return value;
    },
    setItem: (_k, v) => {
      if (opts.throwOnSet) throw new Error("full");
      value = v;
    },
    removeItem: () => {
      value = null;
    },
    value: () => value,
  };
  return storage;
}

describe("parseDraft", () => {
  it("reads a good draft", () => {
    expect(parseDraft(raw({ v: 1, values: { name: "Bob", class: "x" } }), KEYS)).toEqual({ name: "Bob", class: "x" });
  });
  it.each([
    ["missing", null],
    ["invalid JSON", "{nope"],
    ["not an object", "[]"],
    ["null", "null"],
    ["wrong version", raw({ v: 2, values: { name: "Bob" } })],
    ["no version", raw({ values: { name: "Bob" } })],
    ["values not an object", raw({ v: 1, values: "x" })],
    ["values an array", raw({ v: 1, values: ["x"] })],
  ])("treats %s as empty", (_n, text) => {
    expect(parseDraft(text, KEYS)).toEqual({});
  });
  it("drops unknown keys, non-string, empty and oversized values", () => {
    const values = { name: "Bob", class: 5, abc: "x".repeat(2001), evil: "y", __proto__: "z" };
    expect(parseDraft(raw({ v: 1, values }), KEYS)).toEqual({ name: "Bob" });
    expect(parseDraft(raw({ v: 1, values: { name: "" } }), KEYS)).toEqual({});
  });
});

describe("applyDraftPatch", () => {
  it("sets, overwrites and deletes (undefined or empty)", () => {
    const a = applyDraftPatch({ name: "A" }, { class: "c", name: "B" }, KEYS);
    expect(a).toEqual({ name: "B", class: "c" });
    expect(applyDraftPatch(a, { name: undefined, class: "" }, KEYS)).toEqual({});
  });
  it("ignores keys outside the allow-list and does not touch a 'page' key", () => {
    expect(applyDraftPatch({ name: "A" }, { page: "2", evil: "x" }, KEYS)).toEqual({ name: "A" });
  });
  it("two patches in a row both survive", () => {
    const one = applyDraftPatch({}, { name: "A" }, KEYS);
    expect(applyDraftPatch(one, { class: "c" }, KEYS)).toEqual({ name: "A", class: "c" });
  });
});

describe("serialize, read and write", () => {
  it("round-trips and writes only allowed keys", () => {
    const s = fake();
    expect(writeDraft(s, { name: "A", evil: "x" }, KEYS)).toBe(true);
    expect(JSON.parse(s.value()!)).toEqual({ v: 1, values: { name: "A" } });
    expect(readDraft(s, KEYS)).toEqual({ name: "A" });
    expect(serializeDraft({ class: "c" }, KEYS)).toBe('{"v":1,"values":{"class":"c"}}');
  });
  it("removes the stored key when the draft is empty", () => {
    const s = fake(raw({ v: 1, values: { name: "A" } }));
    expect(writeDraft(s, {}, KEYS)).toBe(true);
    expect(s.value()).toBeNull();
  });
  it("tolerates storage that throws or is missing", () => {
    expect(writeDraft(fake(null, { throwOnSet: true }), { name: "A" }, KEYS)).toBe(false);
    expect(readDraft(fake(null, { throwOnGet: true }), KEYS)).toEqual({});
    expect(writeDraft(null, { name: "A" }, KEYS)).toBe(false);
    expect(readDraft(null, KEYS)).toEqual({});
  });
  it("uses the documented key", () => {
    expect(BUILDER_DRAFT_KEY).toBe("table-forge.builder.draft.v1");
  });
});
