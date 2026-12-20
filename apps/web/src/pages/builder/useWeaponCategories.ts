import { useMemo } from "react";
import type { WeaponCategory } from "@table-forge/shared";
import { listWeapons } from "../../api/rules.js";
import { useApi } from "../../hooks/useApi.js";
import { BUILDER_DOCUMENTS } from "../builderLogic.js";
import type { WeaponCategories } from "../builderSheet.js";

const PAGE_SIZE = 100;

/** Every weapon of the builder's documents, as id -> category. Pages are fetched until all are read. */
async function loadWeaponCategories(signal: AbortSignal): Promise<WeaponCategories> {
  const out = new Map<string, WeaponCategory>();
  for (const document of BUILDER_DOCUMENTS) {
    for (let page = 1; ; page++) {
      const r = await listWeapons({ document, page, pageSize: PAGE_SIZE }, signal);
      for (const w of r.items) out.set(w.id, w.category);
      if (page >= r.totalPages) break;
    }
  }
  return out;
}

const NO_WEAPONS: WeaponCategories = new Map();

/** The weapons' categories for the sheet's "already have" marks. While loading, or if loading fails, it is empty and the sheet simply shows no marks. */
export function useWeaponCategories(): WeaponCategories {
  const state = useApi(loadWeaponCategories, "builder-weapon-categories");
  return useMemo(() => (state.status === "ok" ? state.data : NO_WEAPONS), [state]);
}
