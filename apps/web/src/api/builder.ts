import { BuilderOptionsResponse, BuilderSpellsResponse } from "@table-forge/shared";
import { apiGet } from "./client.js";

/** Everything the character builder needs: classes, subclasses, races and subraces, each with its recorded facts (or null). */
export const getBuilderOptions = (s?: AbortSignal) => apiGet("/api/builder/options", BuilderOptionsResponse, {}, s);

/** The spells a builder character may choose from, without their rules text. */
export const getBuilderSpells = (s?: AbortSignal) => apiGet("/api/builder/spells", BuilderSpellsResponse, {}, s);
