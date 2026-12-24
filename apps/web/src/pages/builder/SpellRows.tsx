import type { ReactNode } from "react";
import { Link } from "wouter";
import { getSpell } from "../../api/rules.js";
import { byGroup, spellSummary, spellTags, type BuilderSpell } from "../builderSpells.js";
import { keepInPlace } from "./reveal.js";
import { useFetchAhead, useRulesText } from "./rulesText.js";
import { Fold, useOpen } from "./sheetUi.js";
import { SpellDetails } from "./SpellText.js";

const record = (id: string) => ({ key: `spells/${id}`, load: () => getSpell(id) });

/** The spell's own text and facts: fetched when reached for, or ahead for a spell on the sheet. */
function SpellText({ id }: { id: string }) {
  const state = useRulesText(record(id));
  if (state.status === "loading")
    return (
      <p className="b-quiet" role="status" data-loading>
        Loading the rules text…
      </p>
    );
  if (state.status === "error")
    return (
      <p className="sheet-caveat" role="alert">
        The rules text could not be loaded.
      </p>
    );
  return (
    <>
      <SpellDetails spell={state.data.data} headingStart={5} />
      <p>
        <Link href={`/spells/${id}`}>Read this on the rules page</Link>
      </p>
    </>
  );
}

export interface SpellRowProps {
  id: string;
  /** Tells apart the same spell shown in two lists. */
  list: string;
  spell: BuilderSpell | null;
  name: string;
  /** Extra lines under the summary: where a free spell comes from, why it cannot be picked. */
  note?: ReactNode;
  className?: string;
  /** The + button, when choosing. */
  action?: ReactNode;
  dataKey?: string;
  /** Tagged as a good pick, while choosing. */
  good?: boolean;
  /** Fetch its text ahead: for a spell on the sheet, not a list to choose from. */
  ahead?: boolean;
}

/** One spell: its name (which opens the full text in place), one line, its marks, and a button while choosing. */
export function SpellRow({ id, list, spell, name, note, className = "", action, dataKey, good = false, ahead = false }: SpellRowProps) {
  const at = useOpen(`spelltext.${list}.${id}`, name);
  const reach = useFetchAhead(record(id), ahead);
  const summary = spellSummary(spell);
  const tags = spellTags(spell);
  return (
    <li className={`spell ${className}`} data-key={dataKey} data-spell={id}>
      <div className="spell-row">
        <button
          {...at.buttonProps}
          {...reach}
          className="spell-name"
          onClick={(e) => {
            // Another spell closing above must not take this one away from the pointer.
            keepInPlace(e.currentTarget);
            at.buttonProps.onClick(e);
          }}
        >
          <b>{name}</b>
          {summary && <span className="spell-line">{summary}</span>}
          {(good || tags.length > 0) && (
            <span className="spell-tags">
              {good && <span className="spell-tag is-good">Good pick</span>}
              {tags.map((t) => (
                <span key={t} className="spell-tag">
                  {t}
                </span>
              ))}
            </span>
          )}
        </button>
        {action}
      </div>
      {note}
      <Fold at={at} label={`About ${name}`} className="why spell-text">
        <SpellText id={id} />
      </Fold>
    </li>
  );
}

/** Spells under what they are for, in fixed columns where there is room. */
export function SpellColumns<T extends { id: string; spell: BuilderSpell | null }>({ items, level: H, row }: { items: readonly T[]; level: "h3" | "h4"; row: (item: T) => ReactNode }) {
  return (
    <div className="spell-cols">
      {byGroup(items).map((column) => (
        <div key={column[0]!.group}>
          {column.map((g) => (
            <div key={g.group} className="spell-group" role="group" aria-label={g.title}>
              <H>{g.title}</H>
              <ul>{g.items.map(row)}</ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
