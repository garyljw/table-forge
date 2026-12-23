# Character sheet redesign (the "living sheet")

**Approved by the owner 2026-12-22** from a clickable mockup: [`mockups/character-sheet-2026.html`](mockups/character-sheet-2026.html) (open it in a browser; its backgrounds are made up and its gear is simplified). This replaces the look and layout in the "Guided layout" section of [`character-sheet-plan.md`](character-sheet-plan.md). The rules maths, facts, draft storage and "no extrapolation" principles there still stand.

## What the owner asked for
- "Redesign the character sheet for the 2026 web world": slick and minimal, laptop first, still useful on a phone. Builder page only; other pages stay as they are.
- **The builder is the sheet.** Never a storyboard or wizard that hides the sheet and then overwhelms the player with it. Players spend over 90% of their time on this page.
- It coaches people who don't know the game, as they build and afterwards.
- Nothing important hidden. Explanations arrive when wanted, animated, and **boxes grow or move to make room**. No pop-ups that cover what they explain.
- Third-party libraries are fine, and the app's own licence may change if a better tool needs it.

## The design
- **One page, two planes.** The white sheet, and a deep red coach panel beside it (laptop) or below it (phone). The coach can be hidden, which leaves a clean sheet to play from.
- **The whole sheet is in view on a laptop** (about 1440 × 860) at every step, blank from the start and filling in as choices land.
- **Order on the sheet:** name; a sentence that holds the choices ("Level 1 Fighter, a Human who used to be a Soldier", each part a button; class first, as the owner asked 2026-12-23); vitals row (Armour Class, hit points, initiative, speed, proficiency, passive Perception); six ability columns; then attacks, equipment, training and languages, and about.
- **Skills and saves sit under the ability they use** (owner agreed). The large ability number is the modifier, the small one the score.
- **Press any number** and it opens in place: the parts of the sum, then when to roll it. Vitals widen sideways; rows unfold downwards.
- **Source highlighting:** pointing at a part of the sentence keeps what came from it bright and fades the rest. It replaces the coloured tags and the "Why?" / "Where from?" links.
- **Preview and change:** pointing at an option previews it on the sheet in the accent colour with "was X"; a choice lights up what it changed, and the coach says what that means.
- **Coach on is a novice, coach off is an experienced player (owner, 2026-12-23).** Being offered two ways to enter the same thing confuses beginners, so each choice is made in one place only:
  - **Coach on:** every choice is made in the coach. The sheet shows the result, and pressing a number explains it.
  - **Coach off:** every choice is made on the sheet itself, all live at once, in any order, with no coaching.
  - **Phone:** everything is on the Choose view. It is too small for two ways of working.
- **At the end,** "Show me how a turn works" walks through a turn using the character's own numbers.
- Type: Grenze for the name, headings and large numbers; Hanken Grotesk for the rest. Both self-hosted (OFL). Lining, tabular numerals. One accent colour. Works in light and dark.
- Everything the builder can do today stays: subclasses, Fighting Style, tools, languages, all four score methods, gold shop, packs, trinket, hands and armour, warnings and notes.

## Pieces (each shown working and approved before the next)
- [x] **1. The sheet.** New layout, look and in-place explanations. The current step panels move into the coach panel mostly as they are. Phone keeps its Choose / Sheet switch. **Built, approved by the owner and live, 2026-12-22.**
  - Code: `apps/web/src/pages/builder/` (`Who`, `Vitals`, `Abilities`, `Attacks`, `EquipmentBox`, `Training`, `About`, `Coach`, `Panel`, `sheetUi`, `builder.css`). Styles are scoped to the builder. Fonts load from the builder page only.
  - Every number's `parts` add up to its total and show as chips; `caveat` holds what is unknown and is always shown when the value is opened. One value open at a time; Escape or a second press closes it.
  - Source highlighting uses recorded origins only (`builderOrigins.ts` for items, the training record for proficiency). An item with no recorded origin gets no step.
  - List previews mark added items with "+" and strike removed ones; items already covered stay plain.
  - The coach's Hide setting is `table-forge.builder.coach` in localStorage; its button, Finish and Start again write it.
  - Ability columns: six from 845px of sheet width, three below that (container query), two on a phone. The top line shares the breadcrumb row only when both fit (`useCrumbsBeside.ts`).
  - Known limits: pointing at the race does not light numbers it feeds only through an ability score (same as the mockup); several "Still to choose" links share a label ("Fighter: choose one"), to be named better in piece 2; not tried in Safari or on a real phone.
- [ ] **2. The coach.** Questions in plain English, options as light rows, "what that changed", Next, hide and show.
  - [x] **2a. Questions and light rows.** Built 2026-12-23 on branch `builder-coach`; the owner tried it and said to go on to 2b.
    - The questions' wording is in `builder/questions.ts`. Each step and follow-up keeps its game term as the accessible name.
    - A row's details unfold in the picked row, or with "More" without picking. No pop-ups and no numeric scores on rows.
    - Also fixed (it was live): with the page scrolled down, a preview slid the coach under the pointer, so a click could pick the row above. The coach is now only as tall as the part of its column on screen (`useFillHeight` in `Coach.tsx`).
  - [x] **2b. "What that changed"** after each choice, and the foot bar around it. Built 2026-12-23; the owner tried it and asked for the no-movement rule below.
    - The wording and order are in `builder/whatChanged.ts` (from `diffSheets`); `ChangedNote.tsx` has four rows (two on a phone), the last being "and N more, marked on the sheet" when they do not all fit. Only things the sheet really marks are counted, and only gains or new values are said.
    - The lines are a snapshot of one choice. They go when the step changes, on Start again and on Clear. Rules data arriving never changes them.
    - **Nothing on screen moves to make room (owner, 2026-12-23).** Space is reserved up front: the foot is one height on every step; questions like "Clear all choices?" lie over the page; the four score methods share one layout; "Still to choose" ignores previews and changes only after a pick. New work on the builder follows this too.
    - **Relaxed (owner, 2026-12-23): "moving is fine if we introduce animation".** Things may move to make room when it is animated. Still true: only a press moves things, never hovering or a preview, and the button just pressed stays under the pointer. Reduced-motion settings are respected.
    - Still moves, by design: "More", a list folding to the pick, and a number opened on the sheet. About and the page end can move down when the lower sheet columns or About grow past their room; they stay down until the step changes.
  - [ ] **2c. The finished state**, then a pass on Safari and a real phone.
    - **Finish (owner, 2026-12-23), built.** Once every step is done, the last step's main button is "Finish" and earlier steps offer it quietly. It closes the coach (on a phone, it goes to the sheet); "Show coach" brings the same step back. It follows the list of steps, so when the spells step is added it goes before Finish and Finish waits for it.
    - The free trinket is announced at the top of Equipment and offered at the foot once the required items are done. It is never something left to do.
    - Every "Roll again" asks over its own button (`Confirm.tsx`).
    - Still to do: the owner tries it in Safari and on a real phone.
    - Small known leftovers: a blank gap can stay above About after a resize until the next click; on a phone, Finish leaves screen-reader focus at the page top; "Clear all choices?" stays open if the last choice is removed another way.
- [x] **3. Scores and skills on the sheet.** Built and reviewed 2026-12-23 (two `/code-review` rounds: four real bugs fixed, then none). Merged in #49 and live.
  - [x] **3a. Scores.** Built and approved by the owner 2026-12-23, on branch `builder-scores-on-sheet` (not pushed).
    - Each ability column has its control (`AbilityControl`) while the step is open. The coach keeps the method, the rolls, what is left, the race's bonus picks and Why.
    - Room for the control row is kept in every column while the coach is showing, so opening the step moves nothing. Hiding the coach drops it.
    - "Use the suggestion for a ..." gives the highest value to the ability the class relies on most (core `suggestAssignment`, from the class ability ranking). The top one or two are marked "key".
    - **Phone (owner, 2026-12-23): swapping between the coach and the sheet is confusing on a small screen.** So on a phone everything a step needs is on the Choose view, scores included (six rows with the same controls), and the app never changes view by itself: only a press that says so does. The phone's Sheet view is read-only. New steps follow this too.
    - **After "Choose X" a phone moves on (owner, 2026-12-23):** to what the step still needs, else to the next unfinished step, with "X chosen" in the foot (`afterPick` in `builderSteps.ts`). Things that commit on one tap (tools, skills, scores, equipment) never move the player on. A laptop stays put.
    - Known: on a phone, some Equipment picks shift the content below by up to about 24px when text above rewraps (that code was not changed here); to fix with piece 4.
    - Not yet tried: Safari on a Mac, a real phone.
  - [x] **3b. Skills and Expertise.** Built 2026-12-23 on the same branch (not pushed). The owner tried it, liked it, and then asked for 3c.
    - Laptop: one choice at a time (`activeChoice`, `activeAfterPick` in `builderPicks.ts`). The coach lists the choices; the skills the active one offers are outlined on the sheet, and its picks are filled. It moves on when a choice is complete. Which one is active is never stored.
    - Pointing at a skill says what it is for in the coach, which also lists up to five the character would be best at. Languages and thieves' tools stay in the coach.
    - Phone: all of it stays on the Choose view, as before.
    - Known: at 1180px wide, finishing a Rogue's Expertise shortens the "Still to choose" line and moves what is below it up 31px.
    - Not yet tried: Safari.
  - [x] **3c. Two ways of working, scores and skills.** Built 2026-12-23 on the same branch (not pushed); tried by the owner. It replaces the laptop part of 3a and 3b.
    - Coach on: scores and skills are in the coach (the phone's lists), with a star on the skills the character would be best at. The method, what is left, the suggestion and all six scores fit without scrolling at 1440 x 860.
    - Coach off: the controls are on the sheet (`Abilities.tsx`), each ability with its race "+1" when the race lets the player choose. A strip above the columns (`SheetTools.tsx`) holds the score method, the rolls, what is left and the skill choices. "Still to choose" goes to these without opening the coach.
    - Pressing a skill picked for another choice switches to that choice.
    - Known: at 800px wide with the coach off, unpicking a skill once all are chosen brings back the "Still to choose" line and moves what is below it down 31px. At 1180 x 800 with the coach on, Charisma is just under the foot.
    - Not yet tried: Safari, a real phone, a screen reader.
  - [x] **3d. The rest of the experienced mode.** Built 2026-12-23 on the same branch (not pushed), after the owner said the coach "keeps opening".
    - With the coach off, only "Show coach" opens it. Class, race and background (with their follow-ups) unfold as rows of names under the sentence; Equipment and Languages unfold in their own boxes, which gain a "Change" button. `builder/Picker.tsx`; the content and commits are the coach's own.
    - The class, race or background picker closes after a pick when nothing is left in it. Escape, Close or the same button also closes a picker; pressing elsewhere does not.
    - Picker names are listed A to Z; the coach keeps its recommended order. Tools still to pick have links in the Tools part.
    - Once every skill choice is made, pressing a skill explains it. To change one, press its choice in the strip first.
    - Between 700 and 1180px wide, Equipment comes first and full width in the lower sheet.
    - Known: Equipment is very long and narrow in its box (for piece 4). A subrace list sorts "Just <race>" in among the names. The Dwarf's tool link says only "choose 1 of these". With a picker open at 1180 x 800, the abilities are below the window.
    - Walked from blank to finished in Chromium, and once in WebKit (1440). Not yet tried: Safari itself, a tablet, a screen reader.
- [x] **4. Gear.** Built, approved by the owner and reviewed 2026-12-23 (two `/code-review` rounds: two real bugs fixed, then none). Not pushed. Equipment choices, gold shop and hands in the new style, in the coach or on the sheet as above. **Plan agreed 2026-12-23** (the owner said to start). The rules, draft keys and core logic do not change.
  - [x] **4a. Choosing equipment.** Built and approved by the owner 2026-12-23, on branch `builder-gear` (not pushed). `/code-review` comes once 4a to 4c are all built.
    - A row's figures are read from the sheet as it would be after the pick (`builder/figures.ts`), so the two always agree. Armour that would not be put on by itself says "if you wear it". Before the scores are set, a row shows the item's own stats.
    - The questions are in `equipmentQuestions` (`questions.ts`): weapon, armour and pack have their own words; a mixed choice is named from its options.
    - Coach off: a picker taller than the room above its button pushes the button down, so that its top (or the choice asked for) shows. The lower boxes keep 96px spare while it is open, so previews move nothing.
    - Known: two choices of the same item set are numbered ("(1 of 2)"). Not yet tried: Safari, a real phone.
    - Coach on: first "Take the equipment" or "Take gold", then one plain question per choice, with options as light rows like the classes. A weapon's row shows what this character would roll with it (from `attackLines`), and armour the Armour Class it would give. "Any martial weapon" is a list of rows, not a dropdown. What you get without choosing is one short line at the end.
    - Coach off: Equipment unfolds across the full width of the sheet, above the three lower boxes, one line of buttons per choice. A "Still to choose" link opens it at that choice.
    - Also: the Dwarf's tool link says what it is for; "Just Elf" comes first in its list; on a phone, picks no longer make the content below jump.
  - [x] **4b. Wearing and holding.** Built and approved by the owner 2026-12-23, on branch `builder-gear` (not pushed). Still filled in with the best choice until the player changes it.
    - Code: `builder/Wearing.tsx`; `GearButton.tsx` is the row or chip shared with 4a. `figures.ts` works out the figures for both. Pickers are described by one table, so they need not be steps.
    - Armour Class warnings on the sheet follow what is picked, not what is pointed at (the text appearing moved the page).
    - Known: pointing at the shield while a two-handed weapon is filled in reorders the Attacks list (about 30px, inside the box). A gap above the wearing line is the free trinket's kept room (for 4c).
    - Coach on: one summary line ("Chosen for you: chain mail, longsword and shield") with Change, which unfolds the choices.
    - Coach off: changed where the result shows. Armour under the Armour Class number; main hand and off hand (a weapon or the shield) in Attacks.
  - [x] **4c. Gold shop and trinket.** Built and approved by the owner 2026-12-23, on branch `builder-gear` (not pushed).
    - Known, from the reviews (minor, left): with the coach off the armour picker does not say why a shield was left off; a long shop list may be slow on a phone; + and − in the basket can nudge the page if a line wraps; clearing the shop search brings the groups back without a slide; closing a picker halfway through a slide can ignore presses for about 0.2 seconds.
    - Not yet tried: Safari, a real phone.
    - Figures for shop rows come from the same place as the rest (`figures.buy`). A purchase costs about 10 ms of sheet maths, with every group open too.
    - Searching looks in every group and overrides the folds; clearing it brings them back.
    - `TableRoll` is one component for the trinket and a background's rolls.
    - Coach on: roll or type the gold, then the shop opens on weapons and armour, with the other groups folded. What is left to spend stays in view.
    - Coach off: the shop is full width, items on one side and the basket on the other.
    - The free trinket is one quiet line at the end, in both.
- [ ] **5. Playing from it.** The turn walkthrough, the finished state and the phone's fold-away coach.

## Not in the redesign yet
Features, spells, feats and personality (steps 7 to 10) get their place on the sheet as they are built. Spells already have an agreed design: [`spells-design.md`](spells-design.md).
