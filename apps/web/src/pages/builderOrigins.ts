import type { EquipmentRole, StartingEquipment } from "@table-forge/core";
import type { StepId } from "./builderSteps.js";

/** Where an item was got. A free item belongs to no step. */
const ORIGIN_STEP: Record<EquipmentRole | "gold" | "free", StepId | null> = { class: "class", background: "background", gold: "equipment", free: null };

/** The steps that gave this item, from the origin recorded on each entry of it (once each). None for an id that is not owned. */
export function originStepsOf(items: StartingEquipment["items"], ref: "weapons" | "armor", itemId: string): StepId[] {
  const steps = items.flatMap((i) => {
    const step = i.ref === ref && i.itemId === itemId ? ORIGIN_STEP[i.origin.role] : null;
    return step ? [step] : [];
  });
  return [...new Set(steps)];
}
