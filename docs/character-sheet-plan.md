# Character sheet plan

**Status: committed plan, built one small step at a time.** Progress is in [`character-sheet-progress.md`](character-sheet-progress.md). Nothing here overrides `CLAUDE.md`.

The character sheet is how the rules data gets built up. Each step adds one small piece to the sheet, and that piece decides which facts the data needs next. The owner sees every step working on the laptop before the next one is agreed.

---

## Principles

1. **Start from scratch.** The earlier character model and maths (PR #6) are removed in step 0. Nothing is carried over from them.
2. **No guessing at runtime.** The app never reads rules prose to work out what a class or race gives. The sheet uses only **facts**: small, structured statements recorded once in the data, checked against the book text, and each linked to the feature or trait it came from. Anything not yet recorded as a fact is shown as text or typed in by the player.
3. **Judgements come from analysis, not copied tables.** Things such as "which abilities this class relies on" are computed in `packages/core` from the recorded facts, with a reason for every part of the result. Book tables that already state the answer (the PHB's Quick Build advice, and the Primary Ability column) are **the check, not the source**: a test compares the analysis against them, and any disagreement goes to the owner. **The analysis is allowed to differ from the book** (owner, 2026-12-05): the check shows where and why; it isn't a target to hit.
4. **Weights are per kind of fact, never per class.** For example, "spellcasting ability" carries the same weight for every class. Weights are never tuned class by class to match the book, because that would be copying the table in disguise.
5. **The sheet explains itself.** A builder on the left walks through the choices. The sheet on the right fills in as they are made, and every entry shows where it came from and what it means.
6. **Books only for now.** Facts are recorded for the PHB records (in `table-forge-data`). SRD records don't have them yet, so a viewer who sees SRD races and classes gets the plain lists, with no recommendations. The SRD comes later.
7. **Slow and small.** One feature per step. Passives (darkvision, speed, resistances and so on) are a later step, and so are levels above 3.

---

## Step 0: remove the old character code

- Delete `packages/shared/src/character/` and `packages/core/src/character/`, and their exports from each package's `index.ts`.
- Nothing else uses them. The header's "Characters" menu stays, because it only links to the rules pages (Classes, Races and so on).
- **Try it:** the app behaves exactly as before. Typecheck, lint, tests and the canary check all pass.

## Step 1: name, race and class, with recommendations

### What the owner sees (laptop first)
- A **My characters** page: a list of your characters, with buttons to create, open and delete them.
- A character page with the **builder** on the left and the **sheet** on the right.
- The builder steps are: **name**; **race**, then subrace if the race has any; **class**, then subclass. Race and class can be picked in either order.
- **Recommendations.** Whichever is picked second is sorted best fit first:
  - With a class (and subclass, if chosen) picked, races are ranked by how well their ability score increases match the abilities the class relies on.
  - With a race (and subrace) picked, classes are ranked the same way, the other way round.
  - Each good fit shows a one-line reason, such as "+2 Strength: Fighters rely on Strength (heavy armour, martial weapons)".
  - Races that let the player choose some increases (Half-Elf, Variant Human) show as **flexible**: their fixed increases count, and the free choice comes later with ability scores.
  - Everything else is listed below. The player can always ignore the recommendations.
- **The sheet** shows only what those choices fill in, each with its source and a short explanation:
  - From the race and subrace: ability score increases.
  - From the class: hit die, saving throw proficiencies, and **the abilities this class relies on**, ranked, with the reasons from the analysis.
  - From the subclass: the level it's chosen at, and any change it makes to the abilities relied on (for example, an Eldritch Knight also relies on Intelligence).
- Only **levels 1–3** count in this step. Every PHB subclass is chosen by level 3, so all of them are in.

### Facts to record (PHB only, in `table-forge-data`)
Each fact names the record and the feature or trait it came from. The schema for each kind of fact lives in `packages/shared`.

**Facts are new data, separate from the rules records (owner's rule).** The existing class, race and other records are reference only and are never modified. Facts live in their own files (`table-forge-data/data/phb/facts/<record-id>.json`) and their own D1 table, and point at a record by id. The rules browser pages stay exactly as they were; facts are seen in the builder.

| Fact | Recorded on | Example |
|---|---|---|
| Ability score increases: fixed, plus any free choices (how many, how much) | Race and subrace | Mountain Dwarf: +2 Strength (the parent Dwarf: +2 Constitution) |
| Spellcasting ability | Class or subclass | Wizard: Intelligence. Eldritch Knight: Intelligence. |
| Armour training | Class (levels 1–3, including subclass grants) | Fighter: light, medium, heavy, shields |
| Weapon training | Class (levels 1–3) | Fighter: simple, martial |
| Features that tie a number to an ability | Class or subclass feature, levels 1–3 | Unarmored Defense (Barbarian): AC uses Dexterity + Constitution. Martial Arts: attacks can use Dexterity. Sneak Attack: needs a finesse or ranged weapon. Rage: extra damage on Strength attacks. Ki save DC: Wisdom. |
| Level the subclass is chosen at | Class | Fighter: 3. Cleric: 1. |

Saving throws and the hit die are already structured fields on each class.

Facts are recorded by a subagent reading each record's text. Every fact is then reviewed against that text before it's committed, like transcription. `pnpm validate` checks them against the schema.

### The analysis (`packages/core`, pure and tested)
- **Input:** a class's facts, plus the chosen subclass's facts if there is one.
- Each kind of fact adds a fixed weight to one or more abilities, with a reason. The weight table is a single, visible list in the code.
- **Output:** the six abilities ranked by weight, each with its list of reasons.
- **Race fit:** the race's fixed increases, plus the subrace's, scored against that ranking. Free-choice increases mark the race as flexible.
- **The check:** a script in `table-forge-data` runs the analysis on the 12 PHB classes. It compares the top abilities with the Quick Build advice and the Primary Ability column, which are kept there as expected values (an answer key only). It prints matches and mismatches, and each mismatch goes to the owner to decide whether to change a weight or accept the difference.
- Unit tests in the public repo use invented fixtures only.

### Storage (high-security: auth and identity)
- A D1 migration adds a `characters` table: id, owner (the Access identity), the character data as JSON, and created and updated times.
- `/api/characters` lets you list, create, read, update and delete characters. **Every query is scoped to the signed-in owner.** Another user's character returns 404, so the response doesn't reveal that it exists. Every request body is validated against the `shared` schema.
- The character stores only **record ids** and the player's own entries (the name). It never stores book text.
- If a stored id can't be shown to the viewer (for example, they no longer own the book), the sheet says it's unavailable instead of failing.
- Per-user limits: the number of characters and the size of each one.
- Needs Sonnet, `/code-review`, and `/security-review`, with integration tests showing that a second user can't list, read, change or delete the first user's characters.

### How step 1 is delivered
Three pieces, each shown to the owner before the next one starts:
1. **Facts and analysis.** The PHB facts (as separate data), the analysis and the Quick Build check.
2. **Builder and sheet.** The builder page described above, reading the facts through a new route that applies the same book-ownership rules as the rules pages. No saving yet.
3. **Storage.** The characters table, the API and the ownership tests, so the builder can save.

---

## Later steps (candidates, not commitments)
Agreed one at a time, after the previous step has been seen working.
- **Passives:** darkvision, speed, size, resistances, and proficiencies from race, each recorded as a fact. They then join the fit analysis.
- **Ability scores:** standard array, point buy or rolled, then the race increases (including the free choices), then modifiers.
- **Levels above 3**, and level-up.
- **SRD facts**, so players who don't own the books get the same help.
- **Customisable weights** (owner, 2026-12-05): an area where the weights can be changed by hand, for when testers use the app. The analysis already reads every weight from one table (`packages/core/src/builder/weights.ts`), so this means storing an override of that table and using it in place of the defaults. It must be designed before it's built (who can change weights, and whether a change affects everyone or one user).
