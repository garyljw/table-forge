/**
 * The free trinket: any character may have one roll on a trinket table at no cost, whether they take the equipment or the gold. It is
 * optional, so it never counts towards the Equipment step being done and never touches the gold. Pure; the table is found by the caller.
 */
import type { EquipmentItem, StartingEquipment } from "./equipment.js";
import { rollFits, rowText, type RollTableData } from "./tableRoll.js";

/** The words naming where a free trinket comes from. */
export const FREE_TRINKET = "Free trinket";

/** The trinket table as far as it is known: `none` when the viewer can see no such table. `list` when it failed before it was known that there is one. */
export type TrinketTable = { status: "loading" } | { status: "none" } | { status: "failed"; list?: boolean } | { status: "loaded"; table: RollTableData };

/**
 * `equipment` with the free trinket added. `stored` is the number rolled (null for none). Nothing is added without a number, when there is
 * no table, or when the number does not fit the table. Until the table is there the item is just "Trinket (rolled N)".
 */
export function withFreeTrinket(equipment: StartingEquipment, stored: string | null, source: TrinketTable): StartingEquipment {
  if (stored === null || source.status === "none") return equipment;
  const table = source.status === "loaded" ? source.table : null;
  if (!rollFits(stored, table)) return equipment;
  const number = Number(stored);
  const item: EquipmentItem = {
    name: (table ? rowText(table, number) : null) ?? `Trinket (rolled ${number})`,
    quantity: 1,
    ref: null,
    itemId: null,
    origin: { role: "free", owner: FREE_TRINKET, feature: FREE_TRINKET },
    pack: false,
    contents: null,
    pending: false,
    rolled: { number, table: table?.name ?? null, failed: source.status === "failed" },
  };
  return { ...equipment, items: [...equipment.items, item] };
}
