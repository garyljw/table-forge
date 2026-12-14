import { ABILITY_ORDER, abilityName } from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { formatModifier } from "../builderLogic.js";
import { abilityKey, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { Popup, usePopup } from "./Popup.js";
import { Tags, useEntryView } from "./sheetView.js";

/**
 * The slim row of six ability scores at the top of the sheet (wide screens), which stays in view while the page scrolls.
 * It shows `shown` (the committed sheet, or a preview): a changed chip gets the dashed outline and "was X", a just-changed one pulses,
 * and clicking one opens the shared pop-up under it with the breakdown. The pop-up closes when the step changes (see `closeAllPopups`).
 */
export function AbilityStrip({ shown }: { shown: SheetModel }) {
  return (
    <div className="ab-strip" role="group" aria-label="Ability scores">
      {ABILITY_ORDER.map((a) => (
        <Chip key={a} ability={a} entry={shown[abilityKey(a)]} />
      ))}
    </div>
  );
}

function Chip({ ability, entry }: { ability: AbilityKey; entry: SheetEntry | undefined }) {
  const view = useEntryView(entry);
  const popup = usePopup<HTMLButtonElement>();
  const none = entry === undefined || entry.modifier === null || entry.modifier === undefined;
  const titleId = `${popup.id}-title`;
  const score = `${entry?.text ?? "—"} (${none ? "—" : formatModifier(entry.modifier!)})`;
  return (
    <>
      <button
        type="button"
        ref={popup.anchorRef}
        className={`ab-chip${view.className ? ` ${view.className}` : ""}`}
        aria-expanded={popup.open}
        aria-controls={popup.open ? popup.id : undefined}
        onClick={(e) => popup.toggle(e.currentTarget)}
      >
        <span className="ab-chip-name">{abilityName(ability)}</span>
        <span className="ab-chip-row">
          <span className="ab-chip-score">{entry?.text ?? "—"}</span>
          <span className="ab-chip-mod">{none ? "—" : formatModifier(entry.modifier!)}</span>
        </span>
        {view.was !== null && <span className="was ab-chip-was">was {view.was}</span>}
      </button>
      <Popup popup={popup} labelledBy={titleId}>
        <p className="ab-pop-head">
          <b id={titleId}>{abilityName(ability)}</b>
          <span className="ab-pop-score">{score}</span>
        </p>
        <Tags entry={entry} isNew={view.isNewTag} />
        {entry && <p className="ab-pop-text">{entry.explain}</p>}
      </Popup>
    </>
  );
}
