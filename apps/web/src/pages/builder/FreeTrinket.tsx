import { useId, useState } from "react";
import { FREE_TRINKET, type TrinketTable } from "@table-forge/core";
import { TableRoll } from "./EquipmentPicks.js";

/** The optional free trinket of the Equipment step, shown whether the player takes the equipment or the gold. Nothing shows when there is no trinket table, or when it is not known that there is one and nothing is stored. */
export function FreeTrinket({ source, stored, valid, onSet }: { source: TrinketTable; stored: string | null; valid: boolean; onSet: (value: string | undefined) => void }) {
  const headId = useId();
  // Once shown for a stored roll the section stays, so removing the roll does not take the focus away with it.
  const [hadRoll, setHadRoll] = useState(false);
  if (stored !== null && !hadRoll) setHadRoll(true);
  if (source.status !== "loaded" && source.status !== "failed") return null;
  if (source.status === "failed" && source.list && stored === null && !hadRoll) return null;
  const table = source.status === "loaded" ? source.table : null;
  return (
    <section className="skill-pick st-equipment free-trinket" aria-labelledby={headId} data-todo="trinket" tabIndex={-1}>
      <h3 id={headId} className="b-step-title">
        {FREE_TRINKET} (optional)
      </h3>
      <p className="b-hint">Any character can have one trinket at no cost.</p>
      <TableRoll table={table} failed={source.status === "failed"} label="trinkets" emptyRow="Trinket" value={stored} valid={valid} onSet={onSet} onClear={() => onSet(undefined)} clearLabel="No trinket" />
      {table && stored !== null && !valid && (
        <p className="b-quiet">
          Your saved roll of {stored} does not fit {table.dice}. Roll or type it in again.
        </p>
      )}
    </section>
  );
}
