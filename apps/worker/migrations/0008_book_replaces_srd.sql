-- Which SRD tables a private book replaces, as data instead of code.
--
-- documents.replaces_srd: a JSON array of rule table names (spells, monsters, classes, species, backgrounds, feats, ...).
-- A verified user who owns a PRIVATE document (a book_owners row) no longer sees the SRD's records in the listed tables
-- in lists, search, children and counts. Written only by the private book importer; the public Open5e import never
-- writes it (it stays '[]'). Anything that is not a JSON array of table names masks nothing.

ALTER TABLE documents ADD COLUMN replaces_srd TEXT NOT NULL DEFAULT '[]';

-- Seeds the current lists: the Monster Manual replaces the SRD monsters, and the Player's Handbook replaces the SRD spells,
-- feats, backgrounds, species and classes (the feats, backgrounds, species and classes are new with this change). No-ops where those
-- documents do not exist.
UPDATE documents SET replaces_srd = '["monsters"]' WHERE key = 'mm-2014' AND visibility = 'private';
UPDATE documents SET replaces_srd = '["spells","feats","backgrounds","species","classes"]' WHERE key = 'phb-2014' AND visibility = 'private';
