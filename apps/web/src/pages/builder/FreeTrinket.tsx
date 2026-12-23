import { useState } from "react";
import { FREE_TRINKET, type TrinketTable } from "@table-forge/core";
import { TableRoll } from "./EquipmentPicks.js";

/** The optional free trinket: a quiet line at the end of the Equipment step, whether the player takes the equipment or the gold. Nothing shows when there is no trinket table, or when it is not known that there is one and nothing is stored. */
export function FreeTrinket({ source, stored, valid, onSet }: { source: TrinketTable; stored: string | null; valid: boolean; onSet: (value: string | undefined) => void }) {
  // Once shown for a stored roll the line stays, so removing the roll does not take the focus away with it.
  const [hadRoll, setHadRoll] = useState(false);
  if (stored !== null && !hadRoll) setHadRoll(true);
  if (source.status !== "loaded" && source.status !== "failed") return null;
  if (source.status === "failed" && source.list && stored === null && !hadRoll) return null;
  const table = source.status === "loaded" ? source.table : null;
  return (
    <section className="st-equipment free-trinket" aria-label={`${FREE_TRINKET} (optional)`} data-todo="trinket" tabIndex={-1}>
      <TableRoll table={table} failed={source.status === "failed"} label="trinkets" emptyRow="Trinket" offer="You can also have a free trinket (optional)" say={(t) => `Your trinket: ${t}`} value={stored} valid={valid} onSet={onSet} onClear={() => onSet(undefined)} clearLabel="No trinket" />
      {table && stored !== null && !valid && (
        <p className="b-quiet">
          Your saved roll of {stored} does not fit {table.dice}. Roll or type it in again.
        </p>
      )}
    </section>
  );
}
