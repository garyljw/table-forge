import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import { choiceDone, choiceName, choiceShort, countOf, goodPicks, nextPicks, spellsLeft, spellSummary, type SpellModel } from "../builderSpells.js";
import { FillRest, type Fill } from "./FillRest.js";

/** What the coach says about spells on a wide screen: the way to the Spells section, what there is to choose and a few good picks. The list is on the sheet. */
export function SpellStep({ model, tab, onShow, onPick, fill }: { model: SpellModel; tab: string | null; onShow: (choiceId?: string) => void; onPick: (choiceId: string, spellId: string) => void; fill: Fill }) {
  const id = useId();
  const steps = useRef<HTMLUListElement>(null);
  const left = spellsLeft(model).length;
  const current = model.choices.find((c) => c.id === tab) ?? model.choices.find((c) => !choiceDone(model, c)) ?? model.choices[0];
  const picks = current ? nextPicks(model, current) : [];
  const suggests = model.choices.some((c) => goodPicks(model, c).length > 0);
  // Many choices would push the rest of the coach out of view, so they then stand two to a row, without their second line.
  const compact = model.choices.length > 3;
  const add = (pressed: HTMLElement, spellId: string) => {
    flushSync(() => onPick(current!.id, spellId));
    // The last one takes the buttons away: focus goes to the choice they were for.
    if (!pressed.isConnected) steps.current?.querySelector<HTMLElement>('[aria-current="true"], button')?.focus();
  };
  return (
    <>
      <button type="button" className="b-btn spell-show" onClick={() => onShow()}>
        <span aria-hidden="true">←</span> Show me the Spells section
      </button>
      <ul className={`spell-steps${compact ? " is-compact" : ""}`} ref={steps}>
        {model.choices.map((c) => (
          <li key={c.id}>
            <button type="button" className="b-btn spell-step" data-todo={`spells:${c.id}`} aria-current={tab === c.id ? "true" : undefined} onClick={() => onShow(c.id)}>
              <b>
                {choiceName(c)} <span className="spell-count">{countOf(model, c)}</span>
              </b>
              {!compact && <span>{choiceShort(c, model.subclassWord)}</span>}
            </button>
          </li>
        ))}
      </ul>
      <p className="b-hint">{left === 0 ? "All chosen. You can still swap any of them." : "Press one to go to it on the sheet."}</p>
      <FillRest fill={fill} />
      {suggests && (
        <div className="spell-picks">
          {picks.length > 0 && (
            <>
              <h3 id={id}>Good picks: {choiceName(current!)}</h3>
              <ul aria-labelledby={id}>
                {/* By place, not by spell: the button under the pointer and focus stays, and shows the next one. */}
                {picks.map((s, n) => (
                  <li key={n}>
                    <button type="button" className="b-btn spell-quick" aria-label={`Add ${s.name}`} aria-describedby={`${id}-${n}`} onClick={(e) => add(e.currentTarget, s.id)}>
                      <span className="spell-quick-plus" aria-hidden="true">+</span>
                      <b>{s.name}</b>
                      <span id={`${id}-${n}`} className="spell-quick-line">{spellSummary(s)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </>
  );
}
