import { z } from "zod";

/**
 * Stable record ids and document keys: lowercase slugs that start with the source
 * prefix, e.g. `srd_fireball`, `tob_aboleth`, `srd-2014_blinded`.
 * Open5e keys are used as-is; private and homebrew data will use their own prefix.
 */
export const RecordId = z
  .string()
  .max(200)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, "must be a lowercase slug");
export type RecordId = z.infer<typeof RecordId>;

export const DocumentKey = RecordId;
export type DocumentKey = z.infer<typeof DocumentKey>;

export const AbilityKey = z.enum(["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]);
export type AbilityKey = z.infer<typeof AbilityKey>;

/** A key/name pair, for things like a spell's classes or a subclass's parent. */
export const NamedRef = z.object({ id: z.string().min(1), name: z.string().min(1) });
export type NamedRef = z.infer<typeof NamedRef>;

/**
 * Marks a record as for the DM's eyes only. DATA ONLY for now: nothing reads it, no API response is
 * filtered or changed by it, and there is no DM role behind it. Everything stays visible while the
 * app is tested; who counts as the DM will be decided per adventure, later. Records stored before the
 * field existed parse as `false`.
 */
export const DmOnly = z.boolean().default(false);

/** The record tables of the rules data. The one list every query and import statement works from. */
export const RULE_TABLES = ["spells", "monsters", "classes", "conditions", "species", "backgrounds", "feats", "weapons", "armor", "magic_items", "roll_tables", "rule_sections", "rule_chapters", "rules", "items", "item_sets", "reference_entries"] as const;
export type RuleTable = (typeof RULE_TABLES)[number];

/** The document key of the 2014 SRD 5.1 (Open5e's `srd-2014`): the only document an owned book ever hides. Third-party Open5e documents and `core` are never hidden. */
export const SRD_DOCUMENT_KEY = "srd-2014";

/**
 * The id prefix of a private book's records (`phb_fighter` for `phb-2014`). It is a property of the book, not of how much
 * of it has been transcribed. Used by the id rule in `book-ids.ts`, which links a book's class or species to the SRD one
 * (`srd_fighter`) it replaces as a parent.
 *
 * Which SRD tables a book replaces is NOT here: it is data, the `replaces_srd` column of the book's `documents` row
 * (a JSON array of `RuleTable` names), written by the private importer. The worker's masking clause
 * (apps/worker/src/rules/db.ts) is the only reader of it. Public (Open5e) imports never write it.
 */
export const BOOK_ID_PREFIX: Readonly<Record<string, string>> = {
  "phb-2014": "phb",
  "mm-2014": "mm",
  "dmg-2014": "dmg",
};

/** The id prefix of SRD records (`srd_fighter`). */
export const SRD_ID_PREFIX = "srd";
