import { choiceMeaning, choiceName, countOf, spellsLeft, type SpellModel } from "../builderSpells.js";

/** What the coach says about spells on a wide screen: what is being chosen and why, and what is left. The list is on the sheet. */
export function SpellStep({ model, tab, onShow }: { model: SpellModel; tab: string | null; onShow: (choiceId: string) => void }) {
  const left = spellsLeft(model).length;
  return (
    <>
      <ul className="spell-steps">
        {model.choices.map((c) => (
          <li key={c.id}>
            <button type="button" className="b-btn spell-step" data-todo={`spells:${c.id}`} aria-current={tab === c.id ? "true" : undefined} onClick={() => onShow(c.id)}>
              <b>
                {choiceName(c)} <span className="spell-count">{countOf(model, c)}</span>
              </b>
              <span>{choiceMeaning(c, model.casting)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="b-hint">{left === 0 ? "All chosen. You can still swap any of them." : "Press one to see its spells."}</p>
    </>
  );
}
