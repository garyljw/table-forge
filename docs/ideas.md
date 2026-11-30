# Ideas to explore

These are **directions to explore, not a committed feature set.** Expect mockups, experiments and changes of mind before any of this becomes a phase in `CLAUDE.md`. Nothing here overrides the working rules, security areas or phase order there.

---

## The end goal: turn-based tactical combat

Over time, live session combat should become a **turn-based multiplayer game** played at the table.

- **Look:** a pseudo-top-down map with characters and monsters drawn as side-view figures, in the spirit of the classic late-80s and 90s computer RPGs, but with a modern, clean UI. The art and UI are our own; we are not recreating any specific game.
- **On a player's turn,** on their phone or laptop:
  - **Move:** the map highlights where the character can reach with the movement they have left. It marks squares that would provoke **opportunity attacks**, and difficult terrain.
  - **Status popup:** HP, temporary HP, conditions, the concentration spell and remaining spell slots, all at a glance.
  - **Action choices:** the character's attacks (weapon, to-hit, damage), spells they can cast now (slots, range, targets), bonus actions and reactions, each built from the character's actual features.
  - **Targeting:** choose a target or area on the map, with range and area templates shown before committing.
- **The DM** runs monsters the same way, and can override, undo and adjudicate anything.
- **The server stays authoritative.** The browser previews (reach, ranges, to-hit), and the Durable Object computes the real result, as with the ruler now. Visibility filtering still applies to everything shown.

This builds on the existing phases: map and ruler (2), live sync and undo (3), fog (4), character sheets (5), players (6), combat and initiative (7), and line of sight (8).

## The foundation: making the book data composable

The current work, getting all the 2014 rules data into the database, is the foundation for the above. To drive a turn-based UI, the data needs to work as **parts that the app assembles**, not as book pages turned into HTML.

Ideas to explore:

1. **Small pieces.** Give every separate rules item its own record and a fixed ID: class and subclass features, racial traits, conditions, actions (Dash, Help, Opportunity Attack), each rules section and each table. Spells, items, feats and backgrounds already work like this, and the rules chapters are already split into sections. Classes and races still hold their features inside one large record.
2. **Cross-references.** Store links as data: "mentions spell *fireball*", "applies condition *poisoned*", "see the Help action". Most can be found by a script from the books' consistent formatting, with unclear matches flagged for the owner to check, like book validation now.
3. **Pages built from pieces.** A character sheet, popup or action menu is put together from the pieces when it is opened. For example: *your* features at *your* level, each tappable; a spell name anywhere opens its spell card; a condition on a token opens its rules.
4. **Link by name, not by book.** A reference means "the spell Fireball", not "the PHB record for Fireball". The server fills it in for each viewer, so the whole-book rule keeps working (book owners see the book, everyone else the SRD).
5. **Text and maths are different jobs.** Splitting a feature into its own text record is cheap. Making it *structured* enough for the app to use is expensive. Examples: "+1 AC while wearing armour", "darkvision 60 ft", "Extra Attack", "bonus action: Cunning Action". Add structure only as each feature of the sheet or combat UI needs it, not for the whole book at once.
6. **Search and browsing.** D1 full-text search (FTS5) across every piece, plus tags such as action, bonus action, reaction, movement or combat.
7. **Copyright still applies.** A page built from book pieces is still book content. It stays behind Access and the book-ownership checks. Character snapshots store references and the character's own choices, not copies of book text.

## Things to mock up first

- A rules popup built from pieces, such as a spell card or a condition with its linked rules.
- A character sheet section built from class and race features at a given level.
- A turn UI on a phone: the action, bonus action and move buttons, with reach and opportunity-attack highlighting on the map.
- The map's visual style: pseudo-top-down terrain with side-view figures, at TV and phone sizes.
