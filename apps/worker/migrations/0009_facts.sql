-- Character facts: structured statements about what a class or species gives, used by the character builder.
--
-- Facts are SEPARATE from the rules records: a row points at a record in `classes` or `species` by id, and the rules
-- tables and the rules browser are unchanged. `data` is the `RecordFacts` JSON (packages/shared/src/builder/facts.ts).
-- Written only by the private book importer (and later SRD/Open5e work). Served only by GET /api/builder/options,
-- and only alongside a record the caller can see (the join runs over the visible, unmasked rows), never on its own.
-- Additive only: nothing existing is altered. No foreign keys, as with the other tables (the record may come from any document).

CREATE TABLE facts (
  record_id    TEXT PRIMARY KEY,
  record_table TEXT NOT NULL CHECK (record_table IN ('classes', 'species')),
  document_key TEXT NOT NULL,
  data         TEXT NOT NULL
);
CREATE INDEX facts_table ON facts (record_table);
