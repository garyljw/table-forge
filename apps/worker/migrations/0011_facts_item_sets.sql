-- Character facts for item sets (equipment packs): the `facts` table (0009, 0010) may now also point at records in `item_sets`.
--
-- SQLite cannot alter a CHECK constraint, so the table is rebuilt with the wider list and the rows copied across.
-- Same columns, same primary key and index as before. Additive in effect: no existing row changes, and the rules tables
-- and the rules browser are unchanged. Served only by GET /api/builder/options, alongside a record the caller can see.

CREATE TABLE facts_new (
  record_id    TEXT PRIMARY KEY,
  record_table TEXT NOT NULL CHECK (record_table IN ('classes', 'species', 'backgrounds', 'item_sets')),
  document_key TEXT NOT NULL,
  data         TEXT NOT NULL
);
INSERT INTO facts_new (record_id, record_table, document_key, data) SELECT record_id, record_table, document_key, data FROM facts;
DROP TABLE facts;
ALTER TABLE facts_new RENAME TO facts;
CREATE INDEX facts_table ON facts (record_table);
