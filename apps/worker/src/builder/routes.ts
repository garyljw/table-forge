import { AbilityKey, BackgroundFact, BUILDER_DOCUMENTS, BuilderOptionsResponse, BuilderSpellsResponse, ClassFact, PackFact, RecordFacts, SpeciesFact, SpellFact } from "@table-forge/shared";
import { Hono } from "hono";
import { documentScopeFor } from "../auth/permissions.js";
import type { AppEnv } from "../env.js";
import { maskingClause, visibilityClause, type DocumentScope } from "../rules/db.js";
import { CLASS_COLUMNS, classSummaries, SPECIES_COLUMNS, speciesSummaries, type ClassRow, type SpeciesRow } from "../rules/routes.js";

/** `/api/builder/*`: data for the character builder. Mounted under `/api`, behind the same auth as everything else. */
export const builderRoutes = new Hono<AppEnv>();

// Depends on who is asking (private books), so nothing may cache it.
builderRoutes.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
});

type Table = "classes" | "species" | "backgrounds" | "item_sets" | "spells";

/**
 * Every record of `table` the caller can see (visibility AND whole-book masking, the same rule as the rules lists), by name,
 * each with its stored facts row (or null). Facts are joined only onto these visible rows, and only when the facts row
 * names the same document and table as the record, so facts can never be served for a record the caller cannot see.
 * `documents` narrows the records to those documents; it is ANDed on, so it can never widen what the caller sees.
 */
async function selectVisible<Row>(db: D1Database, scope: DocumentScope, table: Table, columns: string, extra: string, documents?: readonly string[]): Promise<(Row & { facts_data: string | null })[]> {
  const vis = visibilityClause(scope);
  const mask = maskingClause(scope, table);
  const { results } = await db
    .prepare(
      `SELECT ${columns}, ${extra} f.data AS facts_data FROM ${table} t JOIN documents d ON d.key = t.document_key ` +
        `LEFT JOIN facts f ON f.record_id = t.id AND f.document_key = t.document_key AND f.record_table = ? ` +
        `WHERE ${vis.sql}${mask ? ` AND ${mask.sql}` : ""}${documents ? ` AND t.document_key IN (${documents.map(() => "?").join(", ")})` : ""} ORDER BY t.name COLLATE NOCASE, t.id`,
    )
    .bind(table, ...vis.params, ...(mask?.params ?? []), ...(documents ?? []))
    .all<Row & { facts_data: string | null }>();
  return results;
}

/** The stored facts for a record, or null when absent or malformed (never an error). Must be for `table` and `recordId`. */
function parseFacts<F extends ClassFact | SpeciesFact | BackgroundFact | PackFact | SpellFact>(raw: string | null, table: Table, recordId: string): F[] | null {
  if (raw === null) return null;
  try {
    const parsed = RecordFacts.safeParse(JSON.parse(raw));
    return parsed.success && parsed.data.table === table && parsed.data.recordId === recordId ? (parsed.data.facts as F[]) : null;
  } catch {
    return null;
  }
}

builderRoutes.get("/options", async (c) => {
  const scope = documentScopeFor(c.get("identity"));
  const classRows = await selectVisible<ClassRow & { data_saving_throws: string | null; data_primary_abilities: string | null; data_primary_abilities_join: string | null }>(c.env.DB, scope, "classes", CLASS_COLUMNS, "json_extract(t.data, '$.savingThrows') AS data_saving_throws, json_extract(t.data, '$.primaryAbilities') AS data_primary_abilities, json_extract(t.data, '$.primaryAbilitiesJoin') AS data_primary_abilities_join,");
  const speciesRows = await selectVisible<SpeciesRow>(c.env.DB, scope, "species", SPECIES_COLUMNS, "");
  const backgroundRows = await selectVisible<{ id: string; document_key: string; name: string }>(c.env.DB, scope, "backgrounds", "t.id, t.document_key, t.name", "");
  const packRows = await selectVisible<{ id: string; document_key: string; name: string; item_count: number }>(c.env.DB, scope, "item_sets", "t.id, t.document_key, t.name, t.item_count", "");
  const classSummaryList = await classSummaries(c.env.DB, scope, classRows);
  const speciesSummaryList = await speciesSummaries(c.env.DB, scope, speciesRows);
  const body = {
    classes: classRows.map((r, i) => ({
      summary: classSummaryList[i],
      savingThrows: parseStringArray(r.data_saving_throws),
      primaryAbilities: parseStringArray(r.data_primary_abilities),
      primaryAbilitiesJoin: r.data_primary_abilities_join === "and" || r.data_primary_abilities_join === "or" ? r.data_primary_abilities_join : null,
      facts: parseFacts<ClassFact>(r.facts_data, "classes", r.id),
    })),
    species: speciesRows.map((r, i) => ({ summary: speciesSummaryList[i], facts: parseFacts<SpeciesFact>(r.facts_data, "species", r.id) })),
    backgrounds: backgroundRows.map((r) => ({
      summary: { id: r.id, documentKey: r.document_key, name: r.name },
      facts: parseFacts<BackgroundFact>(r.facts_data, "backgrounds", r.id),
    })),
    packs: packRows.map((r) => ({
      summary: { id: r.id, documentKey: r.document_key, name: r.name, itemCount: r.item_count },
      facts: parseFacts<PackFact>(r.facts_data, "item_sets", r.id),
    })),
  };
  return c.json(BuilderOptionsResponse.parse(body));
});

interface BuilderSpellRow {
  id: string;
  document_key: string;
  name: string;
  level: number;
  school: string;
  classes: string;
  concentration: number;
  ritual: number;
  casting_time: string;
  range_text: string;
  attack_roll: number | null;
  saving_throw: string | null;
  damage_roll: string | null;
  damage_types: string | null;
  material_cost_gp: unknown;
  material_consumed: number | null;
}

builderRoutes.get("/spells", async (c) => {
  const scope = documentScopeFor(c.get("identity"));
  const rows = await selectVisible<BuilderSpellRow>(
    c.env.DB,
    scope,
    "spells",
    "t.id, t.document_key, t.name, t.level, t.school, t.classes, t.concentration, t.ritual, t.casting_time, t.range_text",
    "json_extract(t.data, '$.attackRoll') AS attack_roll, json_extract(t.data, '$.savingThrow') AS saving_throw, json_extract(t.data, '$.damageRoll') AS damage_roll, json_extract(t.data, '$.damageTypes') AS damage_types, json_extract(t.data, '$.components.materialCostGp') AS material_cost_gp, json_extract(t.data, '$.components.materialConsumed') AS material_consumed,",
    BUILDER_DOCUMENTS,
  );
  const spells = rows.map((r) => ({
    id: r.id,
    documentKey: r.document_key,
    name: r.name,
    level: r.level,
    school: r.school,
    classes: r.classes.split(",").filter((s) => s !== ""),
    concentration: r.concentration === 1,
    ritual: r.ritual === 1,
    castingTime: r.casting_time,
    range: r.range_text,
    attackRoll: r.attack_roll === 1,
    savingThrow: AbilityKey.safeParse(r.saving_throw).data ?? null,
    damageRoll: r.damage_roll,
    damageTypes: parseStringArray(r.damage_types),
    materialCostGp: typeof r.material_cost_gp === "number" ? r.material_cost_gp : null,
    materialConsumed: r.material_consumed === 1,
    facts: parseFacts<SpellFact>(r.facts_data, "spells", r.id),
  }));
  return c.json(BuilderSpellsResponse.parse({ spells }));
});

/** A class record's string-array field such as `savingThrows` or `primaryAbilities` (a JSON array of strings, as json_extract returns it), or [] when absent or not an array of strings. */
function parseStringArray(raw: string | null): string[] {
  if (raw === null) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) && v.every((s) => typeof s === "string") ? (v as string[]) : [];
  } catch {
    return [];
  }
}
