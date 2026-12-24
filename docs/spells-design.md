# Choosing and using spells: the agreed design

**Decided by the owner, 2026-12-22**, from a clickable mockup: [`mockups/spells-2026.html`](mockups/spells-2026.html) (open it in a browser, and keep it on "On the sheet"). The mockup also shows the two layouts that were turned down: spells on their own page (hides the sheet) and spells in a wider coach (squeezes the sheet).

This is a design, not a progress note. Status is in [`character-sheet-progress.md`](character-sheet-progress.md). Building it is step 8; the coach redesign (piece 2) is planned around it first.

## The decision
1. **Spells live on the sheet**, in a full-width section between the abilities and the attacks. They are chosen and later cast in the same place.
2. **Spells are grouped by what they do**, not alphabetically or by school: Hurt enemies, Heal and protect, Trick and hinder, Find things out, Handy magic.

So the coach never holds the spell list, and **can stay narrow**.

**Because this step works differently from every other, the coach must say so outright** (owner, 2026-12-24): its heading sends the player to the sheet, a button takes them there, and the Spells section is lit and labelled while the step is open.

## Choosing
- Tabs for each thing to choose, with a count: Cantrips, Spellbook (Wizard only), and Prepared spells or Spells you know. ("Ready today" was dropped on 2026-12-24: it means nothing to a newcomer. Each tab says in plain words what its spells are.) Plus "Only my picks".
- Each spell shows its name, a one-line summary in plain English and a + button. Pressing the name opens the full text in place.
- The coach says what is being chosen and why, offers a few good picks, counts what is left, and has "Choose the rest for me" and Next.
- Skills fold away while spells are being chosen, and come back afterwards.
- Spells that come free (a Cleric's domain) are shown as already chosen and don't use up a pick.
- A class with no spells has no Spells section, and the coach skips the step.

## Many spells (tested with a level 5 Wizard: 86 free spells to choose from, 14 in the book, 9 ready)
- **One spell level at a time.** When levelling up, open on the highest level just reached.
- **"All" starts folded**: the five groups with counts, opened one by one.
- **Search** over names and summaries.
- **Starting above level 1**, the coach splits the choosing into steps (8 from 1st level, then 4 from 2nd, then 2 from 3rd) and keeps to what could have been learned level by level.

## Playing
- One column for cantrips and one for each spell level, with that level's slots at the top.
- Only spells that are ready are shown. The rest of the book is behind a button.
- Cast uses the lowest slot that works. Opening a spell offers bigger slots, with what they add.
- A rest button brings slots back (long rest, or short rest for a Warlock).
- Attack cantrips also appear under Attacks.

## Phone
- One column. The coach folds down to a bar with the count, Next and "Help me choose".
- Tabs and level buttons are rows that swipe sideways. **The selected button must scroll into view** (the mockup doesn't do this).

## Needed before or while building
- **Facts to record** (private data, checked against the book): how many spells each class knows or can prepare, the Wizard's spellbook, and spells that come from a subclass or race.
- **A group and a one-line summary for every spell**, in our own words, recorded as data and never worked out from the text at runtime. The book has 361 spells; do cantrips and 1st level first. The mockup has them for 120 free spells, as a starting point. Good picks need recording too.
- Features and traits (step 7) come before spells, because some features grant spells.

## Not settled
- Playing at high levels: up to nine spell levels won't fit in one row of columns.
- Rituals, concentration, and a Wizard copying found spells into the book.
- Some free spells have stray characters in their text ("10---foot"). Clean them up in the Open5e import.
