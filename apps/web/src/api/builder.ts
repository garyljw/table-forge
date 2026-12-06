import { BuilderOptionsResponse } from "@table-forge/shared";
import { apiGet } from "./client.js";

/** Everything the character builder needs: classes, subclasses, races and subraces, each with its recorded facts (or null). */
export const getBuilderOptions = (s?: AbortSignal) => apiGet("/api/builder/options", BuilderOptionsResponse, {}, s);
