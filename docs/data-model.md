# Data model: from book pages to playable pieces

**Status: ideas, not a committed plan.** This expands "The foundation: making the book data composable" in [`ideas.md`](ideas.md). Nothing here overrides `CLAUDE.md`: its working rules, high-security areas, phase order, copyright rule and whole-book rule all still apply. Expect this to change as mockups show what the data really needs.

**The aim:** break the rules data into small, typed, linked pieces, then build every screen (character sheet, spell finder, DM view, map, homebrew editor) by assembling those pieces. The test for every decision here is: *does it help a player or DM find the right thing quickly, without a wall of text?*

---

## 1. Where the data is today

Everything is in D1 in **one table per record type**: `spells`, `monsters`, `classes`, `conditions`, `rules` and so on (17 tables). Each table has a few indexed columns used for filtering, and a `data` column that holds the whole record as JSON. Every record carries a `document_key` (SRD, PHB, MM, DMG, third party), and the whole-book rule picks which document a viewer sees.

| Source | What's transcribed |
|---|---|
| PHB | 361 spells, 52 classes/subclasses, 19 species, 13 backgrounds, 42 feats, 15 conditions, 289 gear records (weapons, armour, items, packs), 359 rule sections, 57 reference entries |
| MM | 446 monsters, 34 rule sections, 14 reference entries |
| DMG (complete) | 275 magic items, 177 roll tables, 785 rule sections, 13 chapters |
| Open5e | SRD 5.1 and third-party content, in the same tables |

**What's already well structured:** spell level, school, classes, components, concentration, ritual, save ability, damage dice and type, area; monster stats, senses and speeds; weapon and armour numbers; class table columns; reference vocabularies (abilities, skills, damage types, sizes, rarities and so on).

**What's still prose, and is the problem to solve:**

| Gap | Evidence | What it blocks |
|---|---|---|
| Spell effects are text | 106 of 361 PHB spells mention a condition, but only in their description. Target type is empty on all 361. | "Show me spells that heal", "single target vs area", showing the condition next to the spell |
| Conditions are a bullet list | *Paralyzed* is four bullet points in one string | Applying a condition to a token, explaining its effects in play |
| Class features live inside the class | The fighter's 7 features are an array inside one record | "Your features at your level", tapping a single feature, linking to one |
| Monster actions are name + prose | *Multiattack*, attack bonus, reach and damage are all inside `description` | A DM turn panel, rolling monster attacks |
| Rules are long sections | About 1,150 rule sections; median about 900 characters, largest 11,500 | Showing the one rule that matters right now |
| Links are implicit | "see the Help action", "the target is frightened" | Tappable names, related-info panels |

---

## 2. Principles

1. **Identity is separate from source.** *Fireball* is one **concept**. The PHB, the SRD and a homebrew variant are **records** of that concept. Links and character choices point at the concept, and the server resolves it to the right record for each viewer. That keeps the whole-book rule working everywhere.
2. **Three layers per record, added one at a time:**
   - **Text**: what the book says, kept exactly. It's the source of truth and is copyrighted.
   - **Facts**: structured, queryable fields such as range in feet, target count, area shape, damage, the condition applied. These drive search, filters and chips.
   - **Mechanics**: what the engine can *run*, such as "on a failed WIS save, apply Paralyzed until the save succeeds; concentration". These drive the combat UI.

   A record can be useful with only text and facts. Mechanics are added as each feature needs them.
3. **One shared vocabulary.** Conditions, damage types, action types, area shapes, durations, range kinds, terrain types and light levels are each a reference table. Every fact points into them, not at free text. That's what makes filters and links reliable.
4. **Relational for what you filter and join on; JSON for what you only display.** D1 is SQLite. Columns and join tables hold anything a search, filter, link or permission check uses. JSON holds display payloads. This is a deliberate hybrid, not a full normalisation of every sentence.
5. **Derive first, curate second, always flag.** Most facts and links can be extracted by a script, because the books are formatted consistently. Unclear matches are flagged for review, as book validation does now. Human (Claude) curation fills gaps. Every fact records whether it was *derived*, *curated* or *homebrew-entered*.
6. **Visibility is a property of the field, not the page.** Each field or block is marked player-safe or DM-only in the `shared` schemas, as an allow-list. Pages are filtered on the server before they are sent.
7. **Homebrew uses the same model.** If the editor is a form over the same tables, homebrew monsters and spells automatically work in search, on tokens and in combat.
8. **Assisted, not fully automated.** Every mechanic has an "assist level": automated, partly automated, or manual (the DM rules on it). The physical table can always override.

---

## 3. The big picture

Six groups of tables. Arrows mean "points at".

```
 VOCABULARY            CONTENT                 MECHANICS              PLAY
 ───────────           ───────                 ─────────              ────
 conditions     ◄───   concepts ◄── records ──► activities ──► outcomes   characters ─► choices / state
 damage types          (fireball)   (phb, srd,   (cast, attack,  (damage,    campaigns ─► adventures ─► scenes
 action types                        homebrew)    use feature)    heal, apply   maps ─► regions, lights, walls
 area shapes                │                         │           condition)   tokens ─► statuses
 terrain, light             ▼                         ▼                        event log
 tags / facets         text blocks              facets (derived)
                       links (graph)
                                                                   AUTHORING
                                                                   homebrew documents, drafts
```

---

## 4. Vocabulary: the shared language

These are small tables that everything else references. Most already exist in `reference_entries` or as enums.

| Vocabulary | Status | Needed for |
|---|---|---|
| Abilities, skills, damage types, sizes, creature types, alignments, languages, rarities, environments, weapon properties | Exist | Everything |
| **Conditions**, structured (see below) | Text only | Statuses on tokens, spell cards |
| **Action types**: action, bonus action, reaction, free, movement, minutes/hours, special | Exist only as spell casting-time keys | Turn UI, "what can I do now" |
| **Area shapes**: cone, cube, cylinder, line, sphere, emanation | Strings on spells | Area templates on the map |
| **Range kinds**: self, touch, feet, sight, unlimited, special | Text | Range bands, targeting |
| **Duration kinds**: instantaneous, rounds, minutes, hours, until dispelled, special, with a concentration flag | Text | Status tracking, timers |
| **Terrain types**: normal, difficult, water, hazard, obstacle, with cover levels (half, three-quarters, total) | Missing | Map movement costs |
| **Light levels**: bright, dim, dark, magical darkness | Missing | Lighting, vision |
| **Purpose tags** (see section 7) | Missing | Spell and ability finder |

**Conditions become structured records**, not bullet text. Each bullet becomes a typed rule:

| Paralyzed | Kind | Value |
|---|---|---|
| Includes | condition | Incapacitated |
| Movement | speed | 0 |
| Speech | can't speak | |
| Saves | auto-fail | STR, DEX |
| Attacks against | advantage | |
| Hits within 5 ft | auto-crit | |

The token shows a *Paralyzed* chip. Tapping it shows those six lines, plus the linked *Incapacitated*. Later, the combat engine reads the same rows to apply advantage and auto-fails. Fifteen conditions plus exhaustion levels is a small, high-value job, and a good place to start.

---

## 5. Content: concepts, records and small pieces

### Concepts
A `concepts` table, with one row per thing whatever its source: `spell:fireball`, `condition:paralyzed`, `feature:fighter/action-surge`, `monster:goblin`, `rule:combat/opportunity-attacks`. Records belong to a concept. Links, character choices and homebrew "based on" all point at concepts.

The existing per-source ids (`phb_fireball`, `srd_fireball`) stay as record ids. `supersedes_id` and the whole-book masking already do half of this job, and concepts make it explicit.

### Splitting the big records
| Today | Becomes |
|---|---|
| Class with a `features` array | Class record + one **feature** record per feature, with the levels it's gained at and its subclass parent |
| Species with traits in text | Species record + one **trait** record per racial trait |
| Monster with `actions` arrays | Monster record + one **monster action** record per trait/action/reaction/legendary action |
| Long rule section | Rule section + **text blocks** (section 6) |
| Magic item | Mostly fine as it is; give it activities (charges, spells it casts) later |

Each small piece gets a concept, so "Action Surge", "Pack Tactics" and "Breath Weapon" can be linked, searched and shown on their own.

---

## 6. Text: no walls

Book text is kept exactly, but stored as **typed blocks**, not one string:

| Block kind | Shown by default? | Example |
|---|---|---|
| `summary` | Yes, as one line | "Paralyse one humanoid; it saves again each turn." |
| `rule` | Yes | The mechanical sentences |
| `scaling` | On a "higher levels" chip | "+1 target per slot level above 2nd" |
| `table` | Yes, as a real table | Wild Magic Surge |
| `example` | Collapsed | Worked examples in the rules chapters |
| `flavour` | Collapsed | Lore and descriptive prose |
| `dm-advice` | DM only | DMG advice, monster tactics |
| `sidebar` | Collapsed | Variant rules, "Lair" boxes |

**Every screen shows three depths:**
1. **Glance**: name and chips (`1 action` `60 ft` `WIS save` `Conc. 1 min` `→ Paralyzed`).
2. **Card**: chips, the one-line summary, key numbers, linked conditions.
3. **Full text**: **hidden by default (owner's decision).** It appears only when someone deliberately opens it ("Show full text"). Book owners see the book's text. Everyone else sees the SRD (or Open5e) text, following the whole-book rule. It's still shown in blocks, with every name tappable.

**Summaries and cards are our own words, not the book's.** They're written by Claude during the structuring pass and reviewed the same way as transcription.
- A summary is a short, functional description of what the thing *does* ("Paralyse one humanoid; it saves again each turn"). It never paraphrases the book sentence by sentence.
- Cards are built from facts (numbers, chips and links), not from quoted prose.
- So everyday use of the app shows only our own words and the game's numbers. The book's text appears only when the user asks for it, and only for users who own the book. Building the cards from facts also means the structuring work doesn't need to reproduce book prose, apart from the transcription that already exists in `table-forge-data`.
- Summaries of private book content are still book-derived, so they live in `table-forge-data`, never the public repo. The public repo holds only SRD and Open5e summaries.

---

## 7. Mechanics: the **activity** is the key idea

Players and DMs mostly ask "what can I *do*?". So the universal building block is an **activity**: anything a creature can do that has a cost, a target and an outcome. A spell, a weapon attack, a monster action, a class feature such as Second Wind and a potion are all activities.

```
activity
├─ cost        action type (action / bonus / reaction + trigger / movement / minutes)
│              resource (spell slot L2, ki 1, uses 1/short rest, recharge 5–6, charges)
├─ targeting   range (self / touch / 60 ft), target (self / creature / object / point),
│              count (1 / up to 3 / all in area), area (cone 15 ft, sphere 20 ft), filters (humanoid)
├─ resolution  attack roll (melee/ranged, spell/weapon) | saving throw (ability, DC source) | automatic
├─ outcomes    damage (dice, type, half on save) | healing | temp HP | apply condition |
│              move/push | buff/debuff (+AC, advantage) | create zone (Fog Cloud area) | summon | other (text)
├─ duration    instantaneous | rounds/minutes/hours | concentration | repeat save (when, ability)
├─ scaling     per slot level, per character level (cantrips), per ki point
└─ assist      automated | partial | manual
```

**Worked examples** (from existing records plus their text):

| | Hold Person | Fireball | Second Wind | Goblin Scimitar |
|---|---|---|---|---|
| Cost | action, slot 2 | action, slot 3 | bonus, 1/short rest | action |
| Targeting | 60 ft, 1 humanoid | 150 ft, sphere 20 ft | self | melee 5 ft, 1 creature |
| Resolution | WIS save | DEX save | automatic | attack +4 |
| Outcome | apply *Paralyzed* | 8d6 fire, half on save | heal 1d10 + fighter level | 1d6+2 slashing |
| Duration | conc. 1 min, repeat save at end of turn | instant | instant | instant |
| Scaling | +1 target per slot | +1d6 per slot | — | — |

The existing spell fields (`savingThrow`, `damageRoll`, `area`, `concentration`, `castingTime`) already fill about half of this. Target count and conditions applied come from parsing the description, with flags for review. A handful of strange spells (*Wish*, *Polymorph*) stay mostly `manual` and that's fine.

### Facets: finding things without reading
**Facets** are derived from activities, and stored in one table so every filter is a simple join:

| Facet | Values | Derived from |
|---|---|---|
| Purpose | damage, healing, control, buff, debuff, defence, movement, summoning, information, social, utility | Outcomes (auto) + curated tags |
| Context | combat, social, exploration, downtime | Purpose + casting time + duration |
| Target profile | self, single, multi-target, area | Targeting |
| Economy | action, bonus, reaction, ritual, long cast | Cost |
| Range band | self, touch, melee, short (≤30), medium (≤120), long | Range |
| Resolution | attack, save (by ability), automatic | Resolution |
| Damage type, condition applied | from vocabulary | Outcomes |
| Concentration, ritual, components | flags | Existing fields |

That makes the requested searches straightforward. "Bonus-action heals I can cast now", "single-target control without concentration", "spells for a conversation" (`context = social`): each is a filter over facets plus the character's known spells and remaining slots.

Purpose is the one facet that needs judgement (*Hold Person* is control; *Hex* is damage *and* debuff). It's curated once per concept, derived where it's obvious, and flagged where it isn't.

---

## 8. Links: dynamic pages

One **links** table turns the data into a graph:

| from | kind | to | where |
|---|---|---|---|
| `spell:hold-person` | applies-condition | `condition:paralyzed` | text span 112–121 |
| `condition:paralyzed` | includes | `condition:incapacitated` | |
| `feature:fighter/extra-attack` | references | `rule:combat/attack-action` | |
| `monster:goblin` | has-action | `monster-action:goblin/nimble-escape` | |
| `feature:rogue/cunning-action` | references | `action:dash`, `action:disengage`, `action:hide` | |
| `item:potion-of-healing` | grants-activity | (its activity) | |

**Link kinds:** applies-condition, includes, references, requires (prerequisites), grants (feature → spell, feat → proficiency), has-action, scales-with, replaces (homebrew "based on"), part-of (a block within a section).

**A dynamic page is just a root plus its links, resolved for one viewer:**
- A spell card for *Hold Person* automatically shows a *Paralyzed* panel, which shows *Incapacitated* inside it.
- Every name in the text, recorded as a span, is tappable.
- A "Related" panel lists everything linked, in one hop.
- The server resolves each concept for the viewer (book or SRD) and drops DM-only links and blocks before sending.

**How links get made:** a script scans text for names in the vocabulary and concept tables ("frightened", "the Dash action", spell names in italics) and for patterns ("must succeed on a X saving throw or be Y"). Ambiguous matches are flagged. This is the same derive-then-review pattern as transcription.

---

## 9. Characters: choices plus state, never copies

A character is stored as **what the player chose** plus **what's happening now**. Everything else is computed by `packages/core`.

| Part | Holds | Example |
|---|---|---|
| Identity | name, owner, portrait | |
| Choices, per level | class level taken, subclass, HP roll, ASI or feat, spells learned, skill and tool picks, fighting style | "Level 4: fighter, ASI +2 STR" |
| Equipment | items owned, equipped, attuned; quantities, charges | "Longsword, equipped" |
| State | current HP, temp HP, hit dice left, slots used, feature uses used, conditions (with source and duration), concentration, death saves, exhaustion | "Concentrating on *Bless*, 7 rounds left" |
| Notes | free text, private to the player | |

The **derived sheet** is built from choices, the rules records they point at, and state. The current `Grant`/`Effect` model is the start of this and grows into activities.

**"What can I do right now?"** is the core query for the player screen: all activities from features, spells, items and actions, filtered by action type still available this turn, resources left and conditions (*Incapacitated* hides most of them), then grouped by purpose. That *is* the turn UI from `ideas.md`, and the same query works without a map at a physical table.

- **Snapshots** (end of adventure) store the choices and state, which are references and numbers, not book text, as `CLAUDE.md` requires.
- **Drafts** are a copy of the choices, edited, then thrown away or promoted.
- **Level-up** adds a new row of choices; the options come from the features gained at that level.

---

## 10. Maps and scenes: data the players can decide with

The map image is a background. Everything that matters for decisions is **data layered over it**:

| Layer | Holds | Player sees |
|---|---|---|
| Grid | size, offset, diagonal rule | Squares, distances |
| **Regions** | polygons or cell sets: terrain type, cover, elevation, hazard (with a linked rule or damage) | Difficult terrain shading, cover icons, hazard markers, if revealed |
| **Zones** | areas created by activities: *Fog Cloud*, *Spike Growth*, *Darkness*, with source, duration and effect | The area, its chip, tap for the spell card |
| Walls and doors | segments; open, closed, locked, secret | Blocking lines, doors (secret ones only once found) |
| Lights | as in `CLAUDE.md` | Lighting |
| Fog | revealed areas | Only revealed areas |
| Tokens | creature (character or monster record), position, size, **statuses** (conditions + duration + source), HP | Own and visible tokens; statuses as chips. **Enemy HP (owner's decision):** players see only a band (e.g. healthy / bloodied / near death); the DM sees exact numbers. The server sends players only the band, never the number. |

**Movement preview** = path cost from terrain and zones + walls + speed left, with opportunity-attack squares marked. All of this is computed in `core` from **player-visible data only** (see `ideas.md`, design note 5). Hidden regions and secret doors never reach the client, so they can't affect the preview. That makes this part of the visibility filter, a high-security area.

---

## 11. DM tools: only what's relevant

**Planning model:**
```
campaign ─► adventure ─► scenes (a location: map + regions + lights)
                      ─► encounters (monsters + placement + tactics + treasure)
                      ─► beats / notes (player-safe or DM-only, by field)
                      ─► handouts (player-safe by definition)
```

**"Relevant info only"** means the DM screen is a query, not a page: the scene's tokens → their monster records → their activities, conditions in play → their rules, initiative order → the current turn. During a goblin's turn the DM sees its three activities as buttons, its HP and the *Nimble Escape* reminder, not the whole stat block. The stat block is one tap away.

**Prep helpers that come straight from data we already have:**
- An encounter builder using the DMG XP thresholds and multipliers (chapter 3 tables), with monsters filtered by environment and CR (Appendix B).
- Treasure and random tables (the 177 DMG roll tables), rolled into the adventure as notes or items.
- "Monster statistics by CR" (DMG chapter 9) for homebrew validation.

---

## 12. Homebrew: the same forms, the same rules

- A user's homebrew lives in its own **homebrew document**. **It is personal to its creator by default and can be shared (owner's decision)**, with other users or into a campaign, using the same permission model as adventures.
- **Clone and edit** is the main way in: start from *Goblin* or *Fireball*, change the numbers, save as `homebrew:…` with a `replaces`/`based-on` link.
- The editor is a **form over the activity model**: pick a cost, targeting, resolution and outcomes. A free-text block is always allowed, with assist level `manual`.
- **Validation** reuses the book validators: HP dice average, ability modifiers, proficiency by CR, attack and save DCs, plus "expected CR" from the DMG table. Warnings, not blocks.
- Because homebrew records carry the same facets and links, they show up in search, on tokens and in the spell finder with no extra work.

---

## 13. Real table and digital table

The model is designed so any piece can be used on its own:

- **Phone only, no map:** character sheet, "what can I do", spell finder, condition reference.
- **DM laptop only:** encounter tracker, monster turn panel, random tables, notes.
- **TV only:** the map and fog, with real minis also on the table.
- **Everything:** live map, turn UI, automation.

Every automated step has a manual path: real dice are typed in, the DM can apply any outcome by hand, and any status can be added or removed. Cards (spell, condition, monster) use the same blocks as the app, so they could later be printed.

---

## 14. Schema sketch

This is how the tables could change. Today's per-type tables stay as they are, as the **catalogue**, and new tables are added around them. It's an evolution, not a rewrite.

```
-- Identity
concepts            (key PK, kind, name, name_search)
<type tables>       + concept_key          -- spells, monsters, classes ... (existing)
features            (id, document_key, concept_key, class_concept, subclass_concept, levels, data)
species_traits      (id, document_key, concept_key, species_concept, data)
monster_actions     (id, document_key, concept_key, monster_id, section, usage, data)

-- Text
text_blocks         (record_id, seq, kind, dm_only, body)
                    + FTS5 index over name + summary + body

-- Mechanics
activities          (id, owner_record_id, name, action_type, resource_kind, resource_amount,
                     range_kind, range_ft, target_kind, target_count, area_shape, area_ft,
                     resolution, save_ability, attack_kind, duration_kind, duration_value,
                     concentration, assist_level, data)
activity_outcomes   (activity_id, seq, kind, dice, damage_type, condition_key, on_save, data)
condition_rules     (condition_key, seq, kind, value)

-- Finding
facets              (record_id, facet, value, origin: derived|curated|homebrew, needs_review)
links               (from_concept, kind, to_concept, span_start, span_end, origin, needs_review)

-- Play (later phases; owner-scoped, high-security)
characters, character_choices, character_state, character_items, character_snapshots
campaigns, adventures, scenes, encounters, notes (with field-level player-safe flags)
maps, regions, zones, walls, lights, tokens, token_statuses, events
```

**Where each part's data lives:**
- Code for parsers, extractors and validators lives in the public repo.
- Facts, activities, links, facets and summaries **derived from private books** live in `table-forge-data` and go in through the private import path (high-security). SRD-derived ones can live in the public repo.
- Search queries must respect book ownership and masking. An FTS index must never return private text to someone who doesn't own the book.

---

## 15. Building it from the foundations

Each stage ends with something small you can *use*, so the data shape is tested by use, not guesswork.

| Stage | Work | You can try |
|---|---|---|
| **0. Vocabulary** | Fill in the missing vocabularies (action types, area shapes, range and duration kinds, terrain, light, purpose tags). Structure the 15 conditions and exhaustion. | A condition card with typed lines, not bullets |
| **1. Concepts and small pieces** | Add `concepts`. Split class features, racial traits and monster actions into their own records. Link by concept. | "Fighter, level 5": just the features at that level, each tappable |
| **2. Links** | Extract links from all text (conditions, actions, spells, rules) and review the flagged ones. | The *Hold Person* card with the *Paralyzed* panel; tappable names everywhere |
| **3. Spell activities and facets** | Parse all 361 PHB spells (plus SRD) into activities. Derive facets; curate purpose tags. | **Spell finder**: combat/social, heal/damage/control, single/area, bonus action |
| **4. Other activities** | Weapons, monster actions, class features, consumable items. | Monster turn panel; "what can I do" for a level-5 fighter and wizard |
| **5. Text blocks and summaries** | Break rules sections into blocks; write one-line summaries; FTS5 search. | Glance / card / full views; rule search that lands on the right paragraph |
| **6. Character model** | Choices, state, derived sheet, snapshots, drafts, on top of what Phase 5 has. | A sheet where every number explains itself and every feature is a card |
| **7. Scene data** | Regions, zones, statuses on the map model (with the visibility filter). | Difficult terrain and a *Fog Cloud* zone in the movement preview |
| **8. Campaign planning** | Adventures, scenes, encounters, notes, encounter builder. | Prep a one-shot, then run it from the DM view |
| **9. Homebrew editor** | Forms over activities, clone-and-edit, validation. | A homebrew monster on a token, in combat |

Stages 0–3 are pure data work on rules we already have, with no security risk. All three books are fully transcribed, so they're the natural next piece of work, and they line up with the "small working version" in `ideas.md` (a fighter and a wizard against goblins). Stages 6–9 slot into the existing phases (5, 7, 8) instead of adding new ones.

**Scale and effort:** about 2,500 records need concepts; about 800 need activities (spells, weapons, monster actions, class features); links will run to several thousand. Like DMG transcription, each stage is split into resumable chunks with a progress note, and each chunk goes to a Sonnet subagent.

---

## 16. Owner decisions

| # | Question | Decision |
|---|---|---|
| 1 | Summaries vs book text | Full text is **hidden unless the user opens it**: book text for owners, SRD text for everyone else. Cards and summaries are our own short words plus facts. See section 6. |
| 2 | Purpose tags | The list in section 7 is accepted as it stands. |
| 3 | Enemy HP | **Players see a band; the DM sees numbers.** The server enforces it (section 10). |
| 4 | Homebrew scope | **Personal by default, and can be shared** (section 12). |
| 5 | When to start stages 0–3 | Not competing with anything: the PHB, MM and DMG are all transcribed. Start when the owner chooses. |
