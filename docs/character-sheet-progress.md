# Character sheet progress

Progress note for [`character-sheet-plan.md`](character-sheet-plan.md). Not a core document: editing it needs no review. Update it in the same commit as the work it records. No book content here (this repo is public).

Branch: `character-sheet`. Step 0 and pieces 1 and 2 merged to `main` on 2026-12-06 (owner's instruction); storage continues on a new branch.

## Done
- 2026-12-05: plan agreed. Abilities only for now (passives later); subraces and subclasses included; levels 1–3; PHB only; class ability priorities from analysis of recorded facts, checked against the PHB's Quick Build and Primary Ability.
- 2026-12-05: step 0 done. Removed the old character model and sheet maths (packages/shared and packages/core `character/` directories and their exports).
- 2026-12-05: step 1, piece 1, public-repo side done: fact schemas (`packages/shared/src/rules/facts.ts`), the ability analysis (`packages/core/src/builder/`), and facts shown on the class and race pages. The PHB facts still have to be recorded in `table-forge-data`.
- 2026-12-05: facts moved out of the rules records into their own data: `RecordFacts` (one facts file / one row), D1 table `facts` (migration 0009), and `GET /api/builder/options`. The rules records, rules browser pages and their schemas are back to exactly as on `main`.
- 2026-12-05: step 1, piece 2 done: the Character builder page (`/builder`): name, race and subrace, class and subclass, with ranked recommendations from the facts and a live sheet that explains each entry. Not saved yet.

- 2026-12-05: how the class fights. Spellcasting weighed by recorded spell slots and cantrips at levels 1–3 (formula 2: 0.5 × slots, short-rest slots ×2, + 0.25 × cantrips); attack-style facts; Fighting Style fact; "Main attack" and spellcasting role (main/support) on the sheet. Quick Build check: 10 match, 5 partial, 0 mismatch (the check's subclass loophole fixed).
- 2026-12-06: builder UX rework (branch `builder-ux`): one page of collapsible sections (Name, Class, Race), choices as cards with chips from facts and friendly match badges, a simple sheet, and all detail (weights, reasons, sources) behind "Why?" buttons. Builder limited to PHB records for now (`BUILDER_DOCUMENTS` in `apps/web/src/pages/builderLogic.ts`).

## Next
- [x] Step 0: remove the old character code.
- [x] Piece 1: facts and analysis (public + private).
- [x] Piece 2: builder and sheet.
- [x] Builder UX rework (cards, sections, Why?).
- [x] Taglines: `tagline` fact kind (`{ kind, text }`, 1–140 chars) on classes, subclasses, races and subraces; written for all 71 PHB facts files in our own words; shown on cards and the sheet (most specific one). Analysis ignores them.
- [x] "Start again" button with an inline confirm.
- [x] Builder as a character sheet (branch `builder-sheet`): header boxes for name, class and race; clicking Class or Race opens its picker below the header; six ability score boxes, base 8, with fixed race and subrace bonuses added and named by where they came from (free-choice bonuses noted, not applied).
- [x] Breadcrumbs across the whole app (same branch): one trail in the app shell built from the path actually taken (sessionStorage, per tab); detail pages publish their title with `usePageTitle`; hardcoded "All …" back links removed. Deep links derive crumbs from the URL and the nav's section labels.
- [x] Ability score methods (branch `ability-scores`): point buy (default, 27 points, 8–15), standard array, roll 4d6 drop lowest (dice shown, dropped die marked, assign totals), manual 1–20. Rules maths in `packages/core/src/builder/abilityScores.ts`; state in URL params `abm`, `abp`, `abs`, `abr`, `abra`, `abn`, each method keeping its own values.
- [x] Free-choice race bonuses (branch `race-ability-choices`): Half-Elf and Variant Human get a picker under the scores (one button per ability; excluded ones disabled; no more than `count`; a one-pick choice swaps on click). Picks are applied and named "(your choice)" in each box's breakdown; the class's top abilities are marked ★ as a suggestion, never auto-picked. Maths in `packages/core/src/builder/species.ts` (`validateChoicePicks`, `choiceBonuses`, `parseChoicePicks`, `encodeChoicePicks`); URL param `abc` (`dexterity,constitution`, `;` between groups), cleared on race/subrace change and Start again.
- [x] Rolled scores: each ability's dropdown lists only the rolls no other ability has taken (by roll index, so equal totals both stay on offer). The standard array dropdowns do the same, by value.
- [ ] Piece 3: storage. **Postponed** until after the complete sheet, levelling up and user accounts (owner, 2026-12-06).
- [x] Weight fixes: spellcasting by slots and cantrips (replaced the full/half/third label), Fighting Style fact, attack style.

### Complete sheet (order agreed by the owner, 2026-12-06; see the plan's "Order of work")
- [x] Keep the character in the browser (branch `builder-local-draft`): one localStorage key `table-forge.builder.draft.v1` (`{ v: 1, values }`, builder keys only, validated by hand); `useBuilderDraft` in `apps/web/src/hooks/` has the same `get`/`update` shape as the old URL params, so the page logic is unchanged. Old `/builder?…` links are imported only when no draft is stored, then the keys are stripped from the address. A notice shows if the browser refuses to store it.
- [x] 1. Background (branch `builder-background`). Public side done: `BackgroundFact` kinds `skillProficiency`, `toolProficiency` (name + optional items id), `toolChoice` (artisansTools / gamingSet / musicalInstrument), `languageChoice`, `tagline`; `SkillKey` (18 camelCase skills); migration 0010 lets `facts` hold `backgrounds`; `/api/builder/options` returns `backgrounds` under the same visibility and masking; Background box and picker on the sheet (no ranking); tool and language choices shown as "picked later" (step 4). The 13 PHB backgrounds' facts recorded in `table-forge-data` (base backgrounds only; variants such as Spy, Knight, Pirate, Guild Merchant not recorded yet), checked against each record's text. Vehicles are `toolProficiency` with `itemId: null` (no vehicles item record).
- [x] **1a. Guided layout (owner, 2026-12-13), built on branch `builder-guided-layout` (not pushed).** Phase 1: `StepBar` (Class, Race, Ability scores, Background; real buttons, `aria-current="step"`, a Next badge, colours via `.st-class/.st-race/.st-abil/.st-bg`); "done" rules are the pure `apps/web/src/pages/builderSteps.ts` (tested); the first unfinished step is open on load, one step open at a time, picking a card closes its panel unless a subclass/subrace step remains; each panel has a "Next: <step>" button; the ability controls (method panel, +/-, free-choice picker) show only while that step is open, inside the outlined ability area; phone (below 700px, `useMediaQuery`) has numbered dots, "Step N of 4" and a Choose/Sheet switch (a finished pick returns to the Sheet view). Start again re-opens Class. Build the plan's "Guided layout": step bar (Class → Race → Ability scores → Background), choices inside the sheet on the laptop, the phone's Choose/Sheet switch and tray, hover preview, glow on change, source tags and click-to-explain. Comes before 1b and step 2 so every later step uses the same pattern. The agreed mockup is a private design canvas, "Character builder mockup", on the owner's claude.ai account; it uses sample data only. Phase 2: the sheet is now data. `builderSheet.ts` builds a `SheetModel` (entries with a stable key, comparable `text`, source `tags` and an `explain` line) from a `Selection` (`deriveSelection` reads a draft; `withPatch` applies a patch to it); `diffSheets` compares two models generically. Hover or focus on a card, a point-buy + or a free-choice ability button sets a preview patch, so the sheet shows the model for draft+patch with a dashed outline and a "was X" note on changed entries (new tags dashed); `useGlow` flashes entries that changed after a commit (alternating `glow-a`/`glow-b`; steady outline under reduced motion); every ability part and class/background entry carries a step-coloured tag; clicking a box or its "Where from?" button fills the "Where it comes from" line (`role=status`). On phones a tap opens a bottom tray built from the same diff (Back / Choose) instead of committing. Convention: any new sheet value later (skills, HP, AC...) is added as one more `SheetEntry` in `buildSheetModel`, and gets preview, glow, tags and explanation for free. Step colours: class blue, race orange, abilities teal, background magenta (`.st-*` classes, lighter in dark mode).
  - 1a review fixes: re-choosing the already-picked class or race no longer clears its subclass / subrace / free-choice picks (hover preview and phone tray); the Ability scores summary reads "Check your point buy scores" when point buy is invalid; `aria-controls` is only set while its panel is rendered (the ability area now has an id); the phone tray closes when the screen becomes wide.
- [x] **1a-ii. Laptop layout revised (owner, 2026-12-13).** No progression bar: a slim ability strip that stays at the top of the sheet (hover preview, pulse on change, click for the breakdown in a pop-up under the chip), and the sheet's boxes as numbered steps with the choices opening under them. See the plan's revised "Guided layout". Built: `AbilityStrip` (sticky row of six chips, wide screens only), `StepBox` (numbered boxes with value, tick and Next badge), and an Ability scores panel (`AbilityScores layout="panel"`: method, one control row per ability, free-choice picker, Why). The step bar and full-size ability boxes now render on phones only.
  - Review fixes: the roll-again confirm resets when the method changes; the six ability controls wrap at 3 and 2 columns on narrow panels so nothing overflows; dice rows wrap; each control's accessible name carries the full ability name.
  - Ability panel made horizontal (owner, 2026-12-13): methods and the roll action share one row, the six rolls sit side by side, and the six ability controls are one row with the name above each (3+3 when narrow).
  - Pop-up fixes (2026-12-13): the ability pop-up closes when focus Tabs out of the strip and on `pointerdown` outside; Escape (captured at document level) closes it first without also closing the step panel; it re-places on strip resize (`ResizeObserver`) and when values change; chips never take `is-explained`.
  - Review fixes (2026-12-13): closed Ability scores step keeps a read-only summary (free-choice picks, notes, Why?); `aria-controls` follows the rendered panel; strip chips are disclosure buttons (`aria-expanded`, `aria-controls` while open) that open a pop-up under the chip, "was X" now in flow; `scroll-margin-top` clears the sticky strip; Class/Race/Background boxes come from one descriptor list.
- [ ] **Phone layout: only AFTER the laptop layout is finalised (owner, 2026-12-13).** The phone keeps the first build (dots, Choose/Sheet switch, tray) until then.
- [ ] **1b. After 1a (owner, 2026-12-06): flesh out backgrounds before step 2.**
  - **A) Fit with class and race:** rank or mark backgrounds by how they mesh with the chosen class and race. To design at the start of the session. Likely inputs, from facts only: each skill's ability (a fixed rules mapping in `core`), the class's ranked abilities from the existing analysis, and overlap with skills the class or race already gives or offers (a duplicate is wasted). Weights per kind of fact, never per background, with reasons behind "Why?", as for classes and races.
  - **B) Beginner tips:** a short, friendly "useful if you want to…" line or two per background (for example sneaking, talking your way out, knowing lore), in our own words. Recorded as data (a new fact kind, like `tagline`), never hard-coded in the UI; shown on the card and the sheet.
- [ ] 2. Proficiency bonus, saving throws and skills.
- [ ] 3. Hit points, hit dice, speed, size and senses.
- [ ] 4. Proficiencies and languages.
- [ ] 5. Starting equipment.
- [ ] 6. Armour Class and attacks.
- [ ] 7. Features and traits.
- [ ] 8. Spellcasting.
- [ ] 9. Feats.
- [ ] 10. Personality and description.
- [ ] Levelling up, levels 1–20, including multiclassing.
- [ ] User accounts (to be designed).
- [ ] Saving (piece 3).

## Decisions along the way
- Facts are separate data (own files and D1 table), never a field on the rules records; the rules browser is unchanged (owner, 2026-12-05).
- The builder lists records without facts (third-party Open5e, DMG subclasses and races, SRD) at the bottom with "No facts recorded yet". Only PHB facts for now; the rest come in a future phase (owner, 2026-12-05).
- The analysis may differ from the book; the Quick Build check shows where, it isn't a target (owner, 2026-12-05).
- Spellcasting weight formula 2 chosen (owner, 2026-12-05).
- Builder layout: one page with collapsible sections, not a wizard; Class before Race; simple by default with "Why?" for detail, no global Simple/Detailed switch (owner, 2026-12-06).
- A facts list holding only a tagline counts as "reviewed, no rule facts", the same as `[]`, not as unrecorded.
- Card taglines come from recorded data, never hard-coded in the UI (owner, 2026-12-06).
- Builder offers PHB records only for now; viewers without the PHB see a message. Widen when SRD facts exist (owner, 2026-12-06).
- Builder is the sheet itself, not a left-hand builder plus a right-hand summary; pickers open from the sheet's Class and Race boxes (owner, 2026-12-06).
- Ability scores start at 8 (point-buy base); fixed race bonuses are applied automatically (2026-12-06). Free-choice bonuses are picked by the player and applied (2026-12-06).
- Free-choice picks live in the URL by choice index; invalid ones (hand-edited or left over from a back/forward step) are silently dropped by validation, not reported. Accepted, like rolled dice in the URL (2026-12-06).
- No page has its own back link: breadcrumbs come from the trail, never per-page parents (owner, 2026-12-06). Revisiting a page cuts the trail back to it; a crumb click navigates rather than rewinding history; a deep-linked equipment page's crumb goes to the default tab (no per-route mappings).
- Rolled dice live in the URL and could be edited by hand; accepted. Players may roll real dice and type them in (Manual), and inflated scores are the DM's to handle in play (owner, 2026-12-06).
- Future: replace the in-builder Roll with a **global dice roller** mechanic shared across the app (owner, 2026-12-06). No server-recorded rolls until then.
- "Standard deviation" in the owner's request was taken as the standard array (2026-12-06).
- Priority changed: complete sheet, then levelling up (with multiclassing), then user accounts, then saving. Until saving, the character is kept in the browser (owner, 2026-12-06).
- Builder draft: last writer wins across tabs (no sync); one draft per browser, not per person, so a shared laptop shows the last player's draft until accounts exist (2026-12-06).
- Future: customisable weights for testers (see the plan's later steps).
- Guided layout (owner, 2026-12-13): a step bar suggests Class → Race → Ability scores → Background, but any step can be opened at any time. The name is not a step. On the laptop the choices open inside the sheet (no side panel); the phone switches between choices and sheet. Hover preview is in the first version, not later.
- Class cards show the class's main abilities (the PHB "Primary Ability" column), not its saves; saves stay in the sheet's Saving throws box. Class records carry `primaryAbilitiesJoin` ("and"/"or", as the book prints it: Fighter "or"; Monk, Paladin, Ranger "and"); when it isn't recorded the abilities are joined with a comma (owner, 2026-12-14).
- The builder shows full ability names (Strength, not STR) everywhere, for new players. Monster stat blocks in the rules browser keep STR/DEX by convention (owner, 2026-12-13).
