import { createContext, useContext } from "react";
import { Link } from "wouter";
import { NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { otherNumbersFor, reading, slotsWords, SPELL_KEY_PREFIX, stillToChoose, type OwnSpell, type ReadingBook, type ReadingGroup, type SpellModel } from "../builderSpells.js";
import { SpellChooser, SpellsLoad, type SpellChooserProps } from "./SpellChooser.js";
import { FillRest, type Fill } from "./FillRest.js";
import { useOpener } from "./Picker.js";
import { SpellRow } from "./SpellRows.js";
import { entryView, SheetViewContext, SourceNames, Tallest, useEntryView } from "./sheetView.js";
import { EntryDetail, Fold, stepsOf, useDim, useOpen, useValue } from "./sheetUi.js";

/** The save DC or the spell attack bonus: pressing it shows the sum, as the vital numbers do. */
function Stat({ entry, words }: { entry: SheetEntry; words: string }) {
  const v = useValue(entry);
  const at = useOpen(entry.key, entry.label.toLowerCase());
  return (
    <div className={`spell-stat ${v.className}`} data-key={entry.key} data-opened={at.open || undefined}>
      <button {...at.buttonProps} className="spell-stat-btn">
        <span className="vit-lab">{entry.label}</span>
        <b className="spell-num">{entry.text === NONE ? "?" : entry.text}</b>
        <span className="spell-stat-words">{entry.gap === "scores" ? "Set your ability scores" : words}</span>
        {v.was !== null && <span className="was">was {v.was}</span>}
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={at}>
        <EntryDetail entry={entry} />
      </Fold>
    </div>
  );
}

/** The sheet as shown, so that an own spell can find its entry. */
const SheetEntries = createContext<SheetModel>({});

/** One spell the character has, with no button: the sheet as it is read. */
function Own({ model, own, list }: { model: SpellModel; own: OwnSpell; list: string }) {
  const { glow, committed, previewing } = useContext(SheetViewContext);
  const key = `${SPELL_KEY_PREFIX}${own.id}`;
  const entry = useContext(SheetEntries)[key];
  const view = useEntryView(entry);
  const dim = useDim(stepsOf(entry));
  const numbers = otherNumbersFor(model, own);
  const g = glow.get(key);
  return (
    <SpellRow
      id={own.id}
      list={list}
      spell={own.spell}
      name={own.spell?.name ?? "A spell that is not offered"}
      dataKey={key}
      // Not for a spell only a preview shows.
      ahead={!(previewing && committed !== null && !committed[key])}
      className={[view.className.includes("is-preview") ? "is-preview" : "", g ? `glow-${g}` : "", dim ? "dim" : ""].filter(Boolean).join(" ")}
      note={
        <>
          {own.free && <p className="spell-note">Free from {own.ownerName}.</p>}
          {numbers && <p className="spell-note">{numbers}</p>}
          <SourceNames tags={entry?.tags} />
        </>
      }
    />
  );
}

/** The links to what is still to choose: the choosing opens on that tab. */
function Todo({ model, choices, label, onChoose }: { model: SpellModel; choices: ReadingGroup["todo"]; label: string; onChoose: (choiceId: string) => void }) {
  if (choices.length === 0) return null;
  return (
    <ul className="spell-todo" aria-label={`Still to choose: ${label}`}>
      {choices.map((c) => (
        <li key={c.id}>
          <button type="button" className="todo" onClick={() => onChoose(c.id)}>
            {stillToChoose(model, c)}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** A small label, then its spells left to right. */
function Group({ model, group, onChoose }: { model: SpellModel; group: ReadingGroup; onChoose: (choiceId: string) => void }) {
  return (
    <div className="spell-group-read">
      <div className="spell-label">
        <h3>{group.label}</h3>
        {group.count && <span className="spell-count">{group.count}</span>}
        <Todo model={model} choices={group.todo} label={group.label} onChoose={onChoose} />
      </div>
      {model.state.spells && group.spells.length > 0 && (
        <ul className="spell-grid">
          {group.spells.map((own) => (
            <Own key={own.id} model={model} own={own} list={group.kind} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** The spellbook in one line. A change to a spell that is only in the book shows on this line, having no row of its own. */
function BookLine({ model, book, onChoose }: { model: SpellModel; book: ReadingBook; onChoose: (choiceId: string) => void }) {
  const view = useContext(SheetViewContext);
  const sheet = useContext(SheetEntries);
  const entries = book.unprepared.flatMap((id) => sheet[`${SPELL_KEY_PREFIX}${id}`] ?? []);
  const marks = new Set(entries.flatMap((e) => entryView(view, e).className.split(" ")).filter(Boolean));
  const dim = useDim(entries.flatMap(stepsOf));
  const open = book.todo.length > 0;
  const words = open
    ? `${book.picked} of ${book.total} chosen`
    : `${book.picked} ${book.picked === 1 ? "spell" : "spells"}, ${book.prepared === 0 ? "none" : book.prepared} prepared`;
  return (
    <div className={["spell-book", ...marks, dim && entries.length > 0 ? "dim" : ""].filter(Boolean).join(" ")}>
      <p>Spellbook: {words}</p>
      {open && <Todo model={model} choices={book.todo} label="Spellbook" onChoose={onChoose} />}
      <Link href="/builder/spells" className="spell-book-open">
        See your spellbook
      </Link>
    </div>
  );
}

/** A subclass not yet picked that would bring spells, and the way to pick it. */
export interface SpellsMissing {
  lead: string;
  action: string;
  onChoose: () => void;
}

export function MissingLine({ missing }: { missing: SpellsMissing | null }) {
  const opener = useOpener();
  if (!missing) return null;
  return (
    <p className="spell-missing">
      {missing.lead}{" "}
      <button type="button" className="todo" onClick={missing.onChoose} {...opener("spells:subclass")}>
        {missing.action}
      </button>
    </p>
  );
}

export interface SpellSectionProps extends Omit<SpellChooserProps, "model" | "level"> {
  /** The committed character's magic: what is chosen from. */
  model: SpellModel;
  /** The magic to read: a preview's while one shows, otherwise `model`. */
  shown: SpellModel;
  display: SheetModel;
  choosing: boolean;
  /** Given while the coach is on the Spells step: the section is lit. Each new number replays the pulse. */
  lit?: number | null;
  /** "Still to choose" and "Change": `choiceId` says which choice. */
  onChoose: (choiceId?: string) => void;
  /** Given while the sheet itself holds the choosing open (the coach hidden). */
  onDone?: () => void;
  onClear?: () => void;
  /** "Choose the rest for me", given while the coach is hidden (otherwise the coach has it). */
  fill?: Fill;
  missing?: SpellsMissing | null;
  /** Changes with the step (and a reset): the section may get shorter again. */
  hold: string;
}

/** The Spells section of the sheet: the numbers, then either the choosing or the character's own spells. */
export function SpellSection({ model, shown, display, choosing, lit = null, tab, onTab, onPick, onChoose, onDone, onClear, fill, missing = null, hold }: SpellSectionProps) {
  const glow = useContext(SheetViewContext).glow.get("spells");
  const dc = display["spells.dc"];
  const attack = display["spells.attack"];
  const slots = shown.casting.slots;
  const { groups, book } = reading(shown);
  return (
    <section className={`sheet-spells${lit !== null ? " is-lit" : ""}${glow ? ` glow-${glow}` : ""}`} aria-labelledby="sheet-spells-title" data-key="spells">
      {lit !== null && (
        <>
          <span key={lit} className="spell-frame" aria-hidden="true" />
          <p className="spell-here">Choose your spells here</p>
        </>
      )}
      <Tallest hold={hold}>
      <div className="spell-head">
        <h2 id="sheet-spells-title">Spells</h2>
        {dc && <Stat entry={dc} words="what enemies need to resist" />}
        {attack && <Stat entry={attack} words="to hit with a spell" />}
        {slots && <p className="spell-slots">{slotsWords(slots)}</p>}
        {/* One button for both, so that focus stays on it after "Done". */}
        {(choosing ? onDone : model.choices.length > 0) && (
          <button type="button" className="quiet-btn head-pick" aria-label={choosing ? undefined : "Change spells"} onClick={() => (choosing ? onDone!() : onChoose())}>
            {choosing ? "Done" : "Change"}
          </button>
        )}
      </div>
      <MissingLine missing={missing} />
      {!shown.magic && !choosing ? (
        <p className="b-quiet">This choice has no spells.</p>
      ) : choosing ? (
        <div className="spell-body">
          <SpellChooser model={model} tab={tab} onTab={onTab} onPick={onPick} level="h3" />
          {(fill || onClear) && (
            <div className="spell-foot">
              {fill && <FillRest fill={fill} />}
              {onClear && (
                <button type="button" className="b-btn b-clear spell-clear" onClick={onClear}>
                  Clear spells
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <SheetEntries.Provider value={display}>
          <div className="spell-body">
            <SpellsLoad model={shown} />
            {groups.map((g) => (
              <Group key={g.kind} model={shown} group={g} onChoose={onChoose} />
            ))}
            {book ? (
              <BookLine model={shown} book={book} onChoose={onChoose} />
            ) : (
              shown.lists.length > 0 && (
                <div className="spell-book">
                  <Link href="/builder/spells" className="spell-book-open">
                    Your spells in full
                  </Link>
                </div>
              )
            )}
          </div>
        </SheetEntries.Provider>
      )}
      </Tallest>
    </section>
  );
}
