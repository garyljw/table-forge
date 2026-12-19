import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { applyDraftPatch, browserStorage, readDraft, writeDraft, type DraftValues } from "./builderDraftStorage.js";
import type { ParamPatch } from "./useQueryParams.js";

/**
 * The character in progress, kept in this browser's localStorage (one key, this device only).
 * Same shape as useQueryParams: `params.get/has` and `update(patch)`, plus `saveFailed`, which is
 * true after a write the browser refused (the page still works in memory until it is left).
 *
 * Two tabs editing at once is not coordinated: the last writer wins, and a tab only reads the draft when it opens.
 *
 * Old links such as `/builder?class=x&name=Bob` are imported into the draft only when no draft is
 * stored yet (a stored draft is never overwritten). Either way the builder's keys are then removed from the address.
 */
export function useBuilderDraft(keys: readonly string[]) {
  const search = useSearch();
  const [location, navigate] = useLocation();
  const keysRef = useRef(keys);

  // Worked out once: the stored draft, or else the old link's values (which the mount effect then saves).
  const initial = useRef<{ values: DraftValues; toSave: DraftValues | null } | null>(null);
  if (initial.current === null) {
    const stored = readDraft(browserStorage(), keys);
    const fromUrl = Object.keys(stored).length === 0 ? importFromUrl(search, keys) : {};
    const hasImport = Object.keys(fromUrl).length > 0;
    initial.current = { values: hasImport ? fromUrl : stored, toSave: hasImport ? fromUrl : null };
  }

  const [values, setValues] = useState<DraftValues>(initial.current.values);
  const [saveFailed, setSaveFailed] = useState(false);
  // Updates build on the latest values, not the last render's, so two changes in a row both survive.
  const latest = useRef(values);
  latest.current = values;

  // Once, on mount: save an imported old link, then drop the builder's keys from the address (other params stay).
  useEffect(() => {
    const toSave = initial.current?.toSave;
    if (toSave && !writeDraft(browserStorage(), toSave, keysRef.current)) setSaveFailed(true);
    const sp = new URLSearchParams(search);
    if (!keysRef.current.some((k) => sp.has(k))) return;
    for (const k of keysRef.current) sp.delete(k);
    const qs = sp.toString();
    navigate(qs === "" ? location : `${location}?${qs}`, { replace: true });
  }, []);

  /** Applies a patch. A function is given the latest stored values and returns the patch, so a change never builds on a stale render. */
  const update = useCallback((patch: ParamPatch | ((current: DraftValues) => ParamPatch)) => {
    const next = applyDraftPatch(latest.current, typeof patch === "function" ? patch(latest.current) : patch, keysRef.current);
    latest.current = next;
    setSaveFailed(!writeDraft(browserStorage(), next, keysRef.current));
    setValues(next);
  }, []);

  const params = new URLSearchParams(Object.entries(values));
  return { params, update, saveFailed };
}

/** The builder's non-empty values from an old-style URL. */
function importFromUrl(search: string, keys: readonly string[]): DraftValues {
  const sp = new URLSearchParams(search);
  return applyDraftPatch({}, Object.fromEntries(keys.map((k) => [k, sp.get(k) ?? undefined])), keys);
}
