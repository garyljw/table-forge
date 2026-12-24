import { useState } from "react";
import { getBuilderSpells } from "../../api/builder.js";
import { useApi } from "../../hooks/useApi.js";
import type { SpellsState } from "../builderSpells.js";

const WAITING: SpellsState = { spells: null, failed: false };
const FAILED: SpellsState = { spells: null, failed: true };

/**
 * The spells, fetched only once the character has any magic (`enabled`). The answer (a failure too) is kept, so that switching class never
 * looks like data arriving (which would stop the sheet glowing for that choice).
 */
export function useBuilderSpells(enabled: boolean): SpellsState {
  const state = useApi((s) => (enabled ? getBuilderSpells(s) : Promise.resolve(null)), `builder-spells-${enabled}`);
  const [kept, setKept] = useState<SpellsState>(WAITING);
  if (!kept.spells && state.status === "ok" && state.data !== null) setKept({ spells: state.data.spells, failed: false });
  if (!kept.spells && !kept.failed && enabled && state.status === "error") setKept(FAILED);
  return kept;
}
