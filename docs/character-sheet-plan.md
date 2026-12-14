# Character sheet plan

**Status: committed plan, built one small step at a time.** Progress is in [`character-sheet-progress.md`](character-sheet-progress.md). Nothing here overrides `CLAUDE.md`.

The character sheet is how the rules data gets built up. Each step adds one small piece to the sheet, and that piece decides which facts the data needs next. The owner sees every step working on the laptop before the next one is agreed.

---

## Principles

1. **Start from scratch.** The earlier character model and maths (PR #6) are removed in step 0. Nothing is carried over from them.
2. **No guessing at runtime.** The app never reads rules prose to work out what a class or race gives. The sheet uses only **facts**: small, structured statements recorded once in the data, checked against the book text, and each linked to the feature or trait it came from. Anything not yet recorded as a fact is shown as text or typed in by the player.
3. **Judgements come from analysis, not copied tables.** Things such as "which abilities this class relies on" are computed in `packages/core` from the recorded facts, with a reason for every part of the result. Book tables that already state the answer (the PHB's Quick Build advice, and the Primary Ability column) are **the check, not the source**: a test compares the analysis against them, and any disagreement goes to the owner. **The analysis is allowed to differ from the book** (owner, 2026-12-05): the check shows where and why; it isn't a target to hit.
4. **Weights are per kind of fact, never per class.** For example, "spellcasting ability" carries the same weight for every class. Weights are never tuned class by class to match the book, because that would be copying the table in disguise.
5. **The sheet explains itself.** The choices are made inside the sheet, which fills in as they are made, and every entry shows where it came from and what it means. See "Guided layout" below.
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
**Postponed (owner, 2026-12-06).** Saving comes after the complete sheet, levelling up and user accounts. See "Order of work" below. The design here still stands for when it is built.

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
3. **Storage.** The characters table, the API and the ownership tests, so the builder can save. *(Postponed: see "Order of work".)*

---

## Guided layout (owner, 2026-12-13)

Other character builders hide the sheet until the end and then show a page of unexplained numbers. Ours shows every choice landing on the sheet as it is made. Agreed from a clickable mockup (laptop and phone screens).

**Revised 2026-12-13 (owner), after trying the first build on a laptop:** there was not enough room to see the ability scores beside the choices, so the separate progression bar is dropped.

**Ability strip.** The top of the sheet is one slim row of the six ability scores (name, score, modifier; about 70px tall) that **stays in view while the page scrolls**.
- Anything that would change a score shows there on hover ("was 8"); anything that does change a score makes it pulse.
- Clicking a score opens a small pop-up under it with its breakdown ("Base 8, +7 points, +2 Hill Dwarf") and a plain-English explanation; it moves with the strip, so it is always readable (owner, 2026-12-13). The "Where it comes from" line stays for the other sheet boxes.
- The full-size ability boxes are gone; they took too much room on a laptop.

**The sheet's boxes are the steps.** Under the strip: the Name box, then four numbered boxes, **Class → Race → Ability scores → Background**, the suggested order for a beginner.
- Each box has its step colour, its number (a ✓ once done) and its current value or "Choose…" (Ability scores shows "12 points left" until done).
- The first unfinished step that is not open carries a "Next" badge.
- Any box can be opened at any time, so the order is a guide, never forced. The name is not a step.

**Laptop: the choices open inside the sheet,** directly under the step boxes, framed in the open step's colour, with a "Next" button.
- Class, Race and Background: their cards (with recommendations, subclass and subrace).
- Ability scores: the method controls and the free-choice bonuses; the strip above shows the results as they change.

**Phone. Provisional: the phone layout is redesigned only AFTER the laptop layout is finalised (owner, 2026-12-13).** Until then the phone keeps the first build: limited space, so the sheet and the choices take turns.
- A row of four numbered step dots; a "Choose | Sheet" switch flips between the cards and the sheet.
- Tapping a card opens a tray listing exactly what would change ("CON 8 → 10", "Hit points 9 → 10", "Athletics: trained"), with Choose and Back.

**Seeing where everything comes from.** This applies to every later step (skills, HP, AC, spells and so on), not only the first four.
- **Preview before choosing:** hovering a card, the + on a score or a free-choice ability button shows the result on the sheet first. Changed values get a dashed outline and a "was 8" note; new source tags are dashed. On the phone the tray does this job.
- **Glow on change:** when a choice is made, everything it changed flashes briefly (a steady outline instead when the device asks for reduced motion).
- **Source tags:** every part of a number carries a tag in the colour of the step it came from, such as "Base 8 · +7 points · +2 Hill Dwarf", or "Soldier" on a skill it trains.
- **Click to explain:** clicking or tapping any number shows a plain-English line on the sheet, for example "Athletics +4: your Strength modifier +2, plus your proficiency bonus +2, because your Soldier background trained you in it."
- Explanations are built from the facts and the rules maths, never from rules prose (principle 2).

---

## Order of work (owner, 2026-12-06)
1. **A complete character sheet**, levels 1–3 first. These are separate steps, in this order, and each is shown working before the next:
   1. **Background**: pick one, and its skills, tools and languages fill in.
   2. **Proficiency bonus, saving throws and skills**: modifiers and proficiency ticks, plus the builder's new **Skills and languages** step (see "Builder flow" below).
   3. **Hit points, hit dice, speed, size and senses**: these come from the race and class.
   4. **Proficiencies and languages**: armour, weapons, tools and languages on the sheet, with the tool picks inside the step that gives them (see "Builder flow" below).
   5. **Starting equipment**: the class and background packages, or gold instead.
   6. **Armour Class and attacks**: these come from the equipment.
   7. **Features and traits**: class and race features listed with their descriptions.
   8. **Spellcasting**: spell slots, spell save DC, attack bonus, and choosing cantrips and spells.
   9. **Feats**: for Variant Human now, and for ability score increases later.
   10. **Personality and description**: traits, ideals, bonds, flaws, appearance and backstory. The last step of the builder (see "Builder flow" below).
2. **Levelling up**: levels 1–20, hit points by roll or average, ability score increase or feat, subclass, new features and spells.
   - **Multiclassing**: the ability score requirements, the reduced proficiencies a new class gives, and the combined spell slot table.
3. **User accounts**: what this means is designed when we get there. Sign-in itself is already handled by Cloudflare Access.
4. **Saving**: the storage design above.

**Until saving exists, the character lives in the browser** (owner, 2026-12-06): it is kept on that device and survives a refresh, but it does not move to another device. The page address can no longer hold a full sheet.


## Builder flow (owner, 2026-12-14)
The builder moves from the big decisions to the detail. Each step only asks what it can answer well with what is already chosen.

1. **Class**: subclass too, but only for classes that choose one at level 1 (PHB: Cleric, Sorcerer, Warlock).
2. **Race**: subrace too.
3. **Ability scores**.
4. **Background**.
5. **Skills and languages (new step)**: every skill and language pick, from any source, in one place.
6. Later steps follow the "Order of work" above: hit points, equipment, Armour Class, features, spellcasting, feats.
7. **Personality and description**: always last.

**Where each kind of choice is made:**
- **Tool picks stay inside the step that gives them.** They can't clash with anything, and they belong to what was just picked. Examples:
  - background: Soldier or Noble (gaming set), Entertainer or Outlander (musical instrument), Guild Artisan or Folk Hero (artisan's tools)
  - race: the Dwarf's tool set
  - class: the Bard's instruments and the Monk's tool or instrument

  Picking Soldier then choosing a gaming set right there finishes the Background step.
- **Skill and language picks go in step 5.** These can overlap between race, class and background, so they are chosen together once all three are known. Examples:
  - the class's skill choices (for example Fighter: choose 2)
  - Half-Elf: two skills and a language
  - Human and High Elf: an extra language
  - Acolyte and Sage: two languages
- **Why skills come after the background:** backgrounds give fixed skills, and classes give a choice from a list. Picking after means the builder can mark what is already known as taken, so there are no duplicates for a new player to untangle. It can also rank the remaining skills by the character's ability scores, which are set by then.
- **How step 5 looks:**
  - each pick shows the colour tag of where it comes from (for example "Soldier: choose a gaming set" in the background colour, "Fighter: choose 2 skills" in the class colour)
  - skills and languages the character already has are shown as taken
  - a pick made invalid by a later change (for example a new background now giving that skill) is marked for the player to fix, never silently dropped
- **What stays out of step 5:**
  - subclass and subrace stay in their own steps
  - fighting styles, cantrips and spells are separate decisions, made in Features and traits and in Spellcasting
- **Personality comes last.** Each background's personality tables (two traits, an ideal, a bond, a flaw) are in step 10, with a "roll for me" button and the option to write your own. They change no numbers, a new player can skip them, and they are easier to choose once the character is built. They come from the chosen background.
- **Proficiency bonus, saving throws and skill totals** are built with step 5 (Order of work, item 2) and appear on the sheet as ordinary sheet entries, with preview, glow, tags and "Where from?".

---

## Later steps (candidates, not commitments)
Agreed one at a time, after the previous step has been seen working.
- **Passives:** darkvision, speed, size, resistances, and proficiencies from race, each recorded as a fact. They then join the fit analysis.
- **Ability scores:** standard array, point buy or rolled, then the race increases (including the free choices), then modifiers.
- **Levels above 3**, and level-up.
- **SRD facts**, so players who don't own the books get the same help.
- **Customisable weights** (owner, 2026-12-05): an area where the weights can be changed by hand, for when testers use the app. The analysis already reads every weight from one table (`packages/core/src/builder/weights.ts`), so this means storing an override of that table and using it in place of the defaults. It must be designed before it's built (who can change weights, and whether a change affects everyone or one user).
