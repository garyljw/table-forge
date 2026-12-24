import { createContext, useContext } from "react";
import { NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { otherNumbersFor, readingLists, slotsWords, SPELL_KEY_PREFIX, stillToChoose, type OwnSpell, type ReadingList, type SpellModel } from "../builderSpells.js";
import { SpellChooser, SpellsLoad, type SpellChooserProps } from "./SpellChooser.js";
import { SpellRow } from "./SpellRows.js";
import { SheetViewContext, SourceNames, Tallest, useEntryView } from "./sheetView.js";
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
  const { glow } = useContext(SheetViewContext);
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

/** One of the character's lists: a row naming it, with what is still to choose for it, then its spells in a grid. */
function List({ model, list, onChoose }: { model: SpellModel; list: ReadingList; onChoose: (choiceId: string) => void }) {
  return (
    <div className="spell-list">
      <div className="spell-list-head">
        <h3>
          {list.title}
          {list.count && <span className="spell-count"> {list.count}</span>}
        </h3>
        {list.note && <p className="spell-list-note">{list.note}</p>}
        {list.todo.length > 0 && (
          <ul className="spell-todo" aria-label={`Still to choose: ${list.title}`}>
            {list.todo.map((c) => (
              <li key={c.id}>
                <button type="button" className="todo" onClick={() => onChoose(c.id)}>
                  {stillToChoose(model, c)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {model.state.spells && list.spells.length > 0 && (
        <ul className="spell-grid">
          {list.spells.map((own) => (
            <Own key={own.id} model={model} own={own} list={list.kind} />
          ))}
        </ul>
      )}
    </div>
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
  /** Changes with the step (and a reset): the section may get shorter again. */
  hold: string;
}

/** The Spells section of the sheet: the numbers, then either the choosing or the character's own spells. */
export function SpellSection({ model, shown, display, choosing, lit = null, tab, onTab, onPick, onChoose, onDone, onClear, hold }: SpellSectionProps) {
  const glow = useContext(SheetViewContext).glow.get("spells");
  const dc = display["spells.dc"];
  const attack = display["spells.attack"];
  const slots = shown.casting.slots;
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
        <span className="cb-space" />
        {/* One button for both, so that focus stays on it after "Done". */}
        {(choosing ? onDone : model.choices.length > 0) && (
          <button type="button" className="quiet-btn head-pick" aria-label={choosing ? undefined : "Change spells"} onClick={() => (choosing ? onDone!() : onChoose())}>
            {choosing ? "Done" : "Change"}
          </button>
        )}
      </div>
      {!shown.magic && !choosing ? (
        <p className="b-quiet">This choice has no spells.</p>
      ) : choosing ? (
        <div className="spell-body">
          <SpellChooser model={model} tab={tab} onTab={onTab} onPick={onPick} level="h3" />
          {onClear && (
            <button type="button" className="b-btn b-clear spell-clear" onClick={onClear}>
              Clear spells
            </button>
          )}
        </div>
      ) : (
        <SheetEntries.Provider value={display}>
          <div className="spell-body">
            <SpellsLoad model={shown} />
            {readingLists(shown).map((l) => (
              <List key={l.kind} model={shown} list={l} onChoose={onChoose} />
            ))}
          </div>
        </SheetEntries.Provider>
      )}
      </Tallest>
    </section>
  );
}
