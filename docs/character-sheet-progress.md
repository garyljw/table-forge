# Character sheet progress

Progress note for [`character-sheet-plan.md`](character-sheet-plan.md). Not a core document: editing it needs no review. Update it in the same commit as the work it records. No book content here (this repo is public).

Branch: `character-sheet` (local; nothing pushed until the owner says).

## Done
- 2026-12-05: plan agreed. Abilities only for now (passives later); subraces and subclasses included; levels 1–3; PHB only; class ability priorities from analysis of recorded facts, checked against the PHB's Quick Build and Primary Ability.
- 2026-12-05: step 0 done. Removed the old character model and sheet maths (packages/shared and packages/core `character/` directories and their exports).
- 2026-12-05: step 1, piece 1, public-repo side done: fact schemas (`packages/shared/src/rules/facts.ts`), the ability analysis (`packages/core/src/builder/`), and facts shown on the class and race pages. The PHB facts still have to be recorded in `table-forge-data`.
- 2026-12-05: facts moved out of the rules records into their own data: `RecordFacts` (one facts file / one row), D1 table `facts` (migration 0009), and `GET /api/builder/options`. The rules records, rules browser pages and their schemas are back to exactly as on `main`.
- 2026-12-05: step 1, piece 2 done: the Character builder page (`/builder`): name, race and subrace, class and subclass, with ranked recommendations from the facts and a live sheet that explains each entry. Not saved yet.

## Next
- [x] Step 0: remove the old character code.
- [x] Piece 1: facts and analysis (public + private).
- [x] Piece 2: builder and sheet.
- [ ] Piece 3: storage.
- [ ] Weight fixes A (spellcasting by caster progression) and B (Fighting Style fact), shown to the owner before committing.

## Decisions along the way
- Facts are separate data (own files and D1 table), never a field on the rules records; the rules browser is unchanged (owner, 2026-12-05).
- The builder lists records without facts (third-party Open5e, DMG subclasses and races, SRD) at the bottom with "No facts recorded yet". Only PHB facts for now; the rest come in a future phase (owner, 2026-12-05).
