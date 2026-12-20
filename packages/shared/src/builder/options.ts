import { z } from "zod";
import { ClassSummary } from "../rules/class.js";
import { BackgroundSummary } from "../rules/background.js";
import { SpeciesSummary } from "../rules/species.js";
import { ItemSetSummary } from "../rules/item.js";
import { BackgroundFact, ClassFact, PackFact, SpeciesFact } from "./facts.js";

/**
 * Response of `GET /api/builder/options`: everything the character builder needs, for the signed-in caller.
 * The classes (base classes and subclasses) and species (races and subraces) and backgrounds are exactly those the caller sees in the
 * rules browser lists, with the same whole-book masking, ordered by name. `facts` is null when no facts are recorded
 * for the record (or the stored row is malformed); it is never present for a record the caller cannot see.
 */
export const BuilderOptionsResponse = z.object({
  classes: z.array(z.object({ summary: ClassSummary, savingThrows: z.array(z.string()), primaryAbilities: z.array(z.string()), primaryAbilitiesJoin: z.enum(["and", "or"]).nullable(), facts: z.array(ClassFact).nullable() })),
  species: z.array(z.object({ summary: SpeciesSummary, facts: z.array(SpeciesFact).nullable() })),
  backgrounds: z.array(z.object({ summary: BackgroundSummary, facts: z.array(BackgroundFact).nullable() })),
  /** The item sets (equipment packs and groups) the caller sees, with the pack facts recorded for them (null for most, which are not packs). */
  packs: z.array(z.object({ summary: ItemSetSummary, facts: z.array(PackFact).nullable() })),
});
export type BuilderOptionsResponse = z.infer<typeof BuilderOptionsResponse>;
