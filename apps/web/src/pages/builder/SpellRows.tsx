import type { ReactNode } from "react";
import { Link } from "wouter";
import { getSpell } from "../../api/rules.js";
import { Markdown } from "../../components/Markdown.js";
import { componentsText } from "../../components/SpellCard.js";
import { capitalise, castingTimeLabel } from "../../format.js";
import { useApi } from "../../hooks/useApi.js";
import { byGroup, spellSummary, spellTags, type BuilderSpell } from "../builderSpells.js";
import { keepInPlace } from "./reveal.js";
import { useOpen } from "./sheetUi.js";

/** The spell's own text and facts. Only rendered while opened, so nothing is fetched before. */
function SpellText({ id }: { id: string }) {
  const state = useApi((s) => getSpell(id, s), id);
  if (state.status === "loading")
    return (
      <p className="b-quiet" role="status">
        Loading the rules text…
      </p>
    );
  if (state.status === "error")
    return (
      <p className="sheet-caveat" role="alert">
        The rules text could not be loaded.
      </p>
    );
  const s = state.data.data;
  const facts = [
    ["Casting time", s.castingTime === "reaction" && s.reactionCondition ? `1 reaction, ${s.reactionCondition}` : castingTimeLabel(s.castingTime)],
    ["Range", s.range],
    ["Duration", `${s.concentration ? "Concentration, " : ""}${capitalise(s.duration)}`],
    ["Components", `${componentsText(s.components)}${s.components.materialCostGp !== null ? ` — ${s.components.materialCostGp} gp` : ""}${s.components.materialConsumed ? " (used up)" : ""}`],
  ];
  return (
    <>
      <dl className="spell-facts">
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <Markdown headingStart={5}>{s.description}</Markdown>
      {s.higherLevel && <Markdown headingStart={5}>{`**At higher levels.** ${s.higherLevel}`}</Markdown>}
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
}

/** One spell: its name (which opens the full text in place), one line, its marks, and a button while choosing. */
export function SpellRow({ id, list, spell, name, note, className = "", action, dataKey }: SpellRowProps) {
  const at = useOpen(`spelltext.${list}.${id}`, name);
  const summary = spellSummary(spell);
  const tags = spellTags(spell);
  return (
    <li className={`spell ${className}`} data-key={dataKey} data-spell={id}>
      <div className="spell-row">
        <button
          {...at.buttonProps}
          className="spell-name"
          onClick={(e) => {
            // Another spell closing above must not take this one away from the pointer.
            keepInPlace(e.currentTarget);
            at.buttonProps.onClick();
          }}
        >
          <b>{name}</b>
          {summary && <span className="spell-line">{summary}</span>}
          {tags.length > 0 && (
            <span className="spell-tags">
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
      <div className={`fold${at.open ? " o" : ""}`}>
        <div>
          {at.open && (
            <div id={at.id} role="region" aria-label={`About ${name}`} className="why spell-text">
              <SpellText id={id} />
            </div>
          )}
        </div>
      </div>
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
