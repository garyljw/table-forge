import { describe, expect, it } from "vitest";
import { replacedSrdIdFor, replacementIdFor } from "./book-ids.js";

describe("book id rule", () => {
  it("maps srd_<slug> to the book's prefix and back", () => {
    expect(replacementIdFor("srd_fighter", "phb-2014")).toBe("phb_fighter");
    expect(replacementIdFor("srd_half-elf", "phb-2014")).toBe("phb_half-elf");
    expect(replacedSrdIdFor("phb_fighter", "phb-2014")).toBe("srd_fighter");
  });

  it("returns null for ids that do not carry the expected prefix", () => {
    expect(replacementIdFor("tob_fighter", "phb-2014")).toBeNull();
    expect(replacementIdFor("srd-2014_fighter", "phb-2014")).toBeNull();
    expect(replacementIdFor("srd_", "phb-2014")).toBeNull();
    expect(replacementIdFor("fighter", "phb-2014")).toBeNull();
    expect(replacedSrdIdFor("srd_fighter", "phb-2014")).toBeNull();
    expect(replacedSrdIdFor("phb_", "phb-2014")).toBeNull();
  });

  it("returns null for a book with no id prefix", () => {
    expect(replacementIdFor("srd_goblin", "tob")).toBeNull();
    expect(replacedSrdIdFor("tob_goblin", "tob")).toBeNull();
    expect(replacementIdFor("srd_fighter", "unknown-book")).toBeNull();
  });

  it("has a prefix for each private core book", () => {
    expect(replacementIdFor("srd_goblin", "mm-2014")).toBe("mm_goblin");
    expect(replacementIdFor("srd_goblin", "dmg-2014")).toBe("dmg_goblin");
  });
});
