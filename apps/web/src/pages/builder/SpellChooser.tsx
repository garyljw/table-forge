import { useContext, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { choiceHint, choiceMeaning, choiceName, countOf, goodPicks, otherNumbersFor, spellMatches, spellOptions, SPELL_KEY_PREFIX, type SpellModel, type SpellOption } from "../builderSpells.js";
import { SpellColumns, SpellRow } from "./SpellRows.js";
import { SheetViewContext } from "./sheetView.js";

export interface SpellChooserProps {
  model: SpellModel;
  /** The choice on show (its id); null until one has been settled on. */
  tab: string | null;
  onTab: (choiceId: string) => void;
  onPick: (choiceId: string, spellId: string) => void;
  /** The level of the group headings, one below the section's own. */
  level: "h3" | "h4";
}

/** Loading and failure, in words. Stored picks are never touched by either. */
export function SpellsLoad({ model }: { model: SpellModel }) {
  if (model.state.failed)
    return (
      <p className="sheet-caveat" role="alert">
        The spells could not be loaded. Reload the page to try again. Your picks are kept.
      </p>
    );
  if (!model.state.spells)
    return (
      <p className="b-quiet" role="status">
        Loading the spells…
      </p>
    );
  return null;
}

/** A tab for each thing to choose, then that choice's spells with a + to pick each. */
export function SpellChooser({ model, tab, onTab, onPick, level }: SpellChooserProps) {
  const { choices } = model;
  const id = useId();
  const row = useRef<HTMLDivElement>(null);
  const settled = choices.find((c) => c.id === tab);
  const current = settled ?? choices.find((c) => model.checked[c.id]?.complete !== true) ?? choices[0];
  const currentId = current?.id;
  // Settled once shown: finishing a choice must not move the list on from under the pointer.
  useEffect(() => {
    if (currentId !== undefined && currentId !== tab) onTab(currentId);
  }, [currentId, tab, onTab]);
  // On a phone the tabs swipe sideways: the selected one is brought into view, moving the row only.
  useEffect(() => {
    const el = row.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !on) return;
    const start = on.offsetLeft;
    const end = start + on.offsetWidth;
    if (start < el.scrollLeft) el.scrollTo?.({ left: start });
    else if (end > el.scrollLeft + el.clientWidth) el.scrollTo?.({ left: end - el.clientWidth });
  }, [currentId]);
  if (!current) return null;
  const keys = (e: KeyboardEvent) => {
    const at = choices.indexOf(current);
    const to = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? choices.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = choices[(to + choices.length) % choices.length]!;
    onTab(next.id);
    [...(row.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])].find((x) => x.id === `${id}-${next.id}`)?.focus();
  };
  return (
    <div className="spell-chooser">
      <div ref={row} className="spell-tabs" role="tablist" aria-label="What to choose" onKeyDown={keys}>
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            id={`${id}-${c.id}`}
            data-todo={`spells:${c.id}`}
            aria-selected={c === current}
            aria-controls={`${id}-panel`}
            tabIndex={c === current ? 0 : -1}
            className="spell-tab"
            onClick={() => onTab(c.id)}
          >
            {choiceName(c)} <small>{countOf(model, c)}</small>
            {model.checked[c.id]?.complete && (
              <>
                <span aria-hidden="true"> ✓</span>
                <span className="sr-only">, done</span>
              </>
            )}
          </button>
        ))}
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${current.id}`}>
        <p className="spell-about">{choiceMeaning(current, model.casting, model.subclassWord)}</p>
        <p className="spell-hint" id={`${id}-hint`} aria-live="polite">
          {choiceHint(model, current)}
        </p>
        <SpellsLoad model={model} />
        <Options key={current.id} model={model} current={current.id} hint={`${id}-hint`} onPick={onPick} level={level} />
      </div>
    </div>
  );
}

function Options({ model, current, hint, onPick, level }: { model: SpellModel; current: string; hint: string; onPick: SpellChooserProps["onPick"]; level: "h3" | "h4" }) {
  const { glow } = useContext(SheetViewContext);
  const choice = model.choices.find((c) => c.id === current)!;
  // Searching and "Only my picks" last until the tab changes (which remounts this).
  const [query, setQuery] = useState("");
  /** While "Only my picks" is on: what it showed at the last press or search, so that a spell taken out stays under the pointer. */
  const [held, setHeld] = useState<ReadonlySet<string> | null>(null);
  /** The list's height before it was filtered, held so that the page does not jump. */
  const [floor, setFloor] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const all = spellOptions(model, choice);
  const good = new Set(goodPicks(model, choice));
  const mine = all.filter((o) => o.picked || o.free || held?.has(o.id));
  const words = query.trim();
  const shown = (held ? mine : all).filter((o) => !words || spellMatches(o, words));
  const filtering = held !== null || words !== "";
  const ownNow = () => new Set(all.filter((o) => o.picked || o.free).map((o) => o.id));
  const keepRoom = () => {
    if (!filtering) setFloor(list.current!.offsetHeight);
  };
  const find = (text: string) => {
    keepRoom();
    setQuery(text);
    if (held) setHeld(ownNow());
  };
  const full = choice.count === null || (model.checked[current]?.valid.length ?? 0) >= choice.count;
  const row = (o: SpellOption) => {
    const on = o.picked || o.free;
    // A wasted pick can always be taken out; a free spell cannot, unless it is also stored as a pick.
    const off = !o.picked && (o.free || o.note !== null || full);
    // The ability it would be cast with: a free spell's own, else this choice's, else the class's.
    const from = o.free ? model.casting.free.find((f) => f.spellId === o.id) : model.casting.choices.find((x) => x.id === current);
    const numbers = otherNumbersFor(model, { spell: o.spell, ability: from?.ability ?? model.casting.ability });
    const g = glow.get(`${SPELL_KEY_PREFIX}${o.id}`);
    return (
      <SpellRow
        key={o.id}
        good={good.has(o.id)}
        id={o.id}
        list={current}
        spell={o.spell}
        name={o.name}
        className={[on ? "is-on" : "", o.wasted ? "is-bad" : "", off && !o.free ? "is-off" : "", g && on ? `glow-${g}` : ""].filter(Boolean).join(" ")}
        note={
          (o.note || numbers) && (
            <>
              {o.note && (
                <p className="spell-note" id={`${hint}-${o.id}`}>
                  {o.note}
                </p>
              )}
              {numbers && <p className="spell-note">{numbers}</p>}
            </>
          )
        }
        action={
          <button
            type="button"
            className="spell-pick"
            aria-pressed={on}
            aria-label={o.picked ? `Remove ${o.name}` : o.free ? `${o.name}, already yours` : `Choose ${o.name}`}
            aria-disabled={off || undefined}
            aria-describedby={o.note ? `${hint}-${o.id}` : off ? hint : undefined}
            onClick={() => !off && onPick(current, o.id)}
          >
            <span aria-hidden="true">{on ? "✓" : "+"}</span>
          </button>
        }
      />
    );
  };
  if (all.length === 0) return null;
  return (
    <>
      <div className="spell-find">
        {all.length >= 8 && (
          <>
            <label htmlFor={searchId} className="sr-only">
              Find a spell
            </label>
            <input ref={search} id={searchId} type="search" className="spell-search" placeholder="Find a spell" autoComplete="off" value={query} onChange={(e) => find(e.target.value)} />
          </>
        )}
        <button
          type="button"
          className="spell-only"
          aria-pressed={held !== null}
          onClick={() => {
            keepRoom();
            setHeld(held ? null : ownNow());
          }}
        >
          Only my picks
        </button>
      </div>
      <p className="sr-only" role="status">
        {filtering ? `${shown.length} ${shown.length === 1 ? "spell" : "spells"}` : ""}
      </p>
      <div ref={list} style={filtering ? { minHeight: floor } : undefined}>
        {shown.length > 0 ? (
          <SpellColumns items={shown} level={level} row={row} />
        ) : held && mine.length === 0 ? (
          <p className="spell-none">Nothing picked yet.</p>
        ) : (
          <p className="spell-none">
            No spell matches “{words}”.{" "}
            <button
              type="button"
              className="spell-only"
              onClick={() => {
                find("");
                search.current?.focus();
              }}
            >
              Clear
            </button>
          </p>
        )}
      </div>
    </>
  );
}
