import { useId } from "react";
import { ABILITY_ORDER, abilityName } from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { abilityAbbr, formatModifier } from "../builderLogic.js";
import { abilityKey, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { useEntryView } from "./sheetView.js";

/**
 * The slim row of six ability scores at the top of the sheet (wide screens), which stays in view while the page scrolls.
 * It shows `shown` (the committed sheet, or a preview): a changed chip gets the dashed outline and "was X", a just-changed one pulses,
 * and clicking one puts its breakdown in the "Where it comes from" line.
 */
export function AbilityStrip({ shown }: { shown: SheetModel }) {
  const hintId = useId();
  return (
    <div className="ab-strip" role="group" aria-label="Ability scores">
      <span id={hintId} className="b-sr">
        Shows where this score comes from
      </span>
      {ABILITY_ORDER.map((a) => (
        <Chip key={a} ability={a} entry={shown[abilityKey(a)]} hintId={hintId} />
      ))}
    </div>
  );
}

function Chip({ ability, entry, hintId }: { ability: AbilityKey; entry: SheetEntry | undefined; hintId: string }) {
  const view = useEntryView(entry);
  const none = entry === undefined || entry.modifier === null || entry.modifier === undefined;
  return (
    <button type="button" className={`ab-chip${view.className ? ` ${view.className}` : ""}`} aria-pressed={view.explained} aria-describedby={hintId} onClick={view.explain}>
      <span className="ab-chip-abbr" aria-hidden="true">
        {abilityAbbr(ability).toUpperCase()}
      </span>
      <span className="b-sr">{abilityName(ability)}</span>
      <span className="ab-chip-row">
        <span className="ab-chip-score">{entry?.text ?? "—"}</span>
        <span className="ab-chip-mod">{none ? "—" : formatModifier(entry.modifier!)}</span>
      </span>
      {view.was !== null && <span className="was ab-chip-was">was {view.was}</span>}
    </button>
  );
}
