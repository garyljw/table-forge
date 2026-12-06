import type { ParamPatch } from "./useQueryParams.js";

/** The one localStorage key that holds the character builder's work in progress (this device only). */
export const BUILDER_DRAFT_KEY = "table-forge.builder.draft.v1";
const VERSION = 1;
/** No legitimate builder value is anywhere near this long; longer ones are dropped. */
const MAX_VALUE_LENGTH = 2000;

export type DraftValues = Record<string, string>;

/** The part of the Storage interface used here, so tests can pass a fake. */
export type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Parse stored text defensively. Anything wrong (bad JSON, wrong shape or version, odd values, unknown keys) is dropped; never throws. */
export function parseDraft(raw: string | null, keys: readonly string[]): DraftValues {
  if (raw === null) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  const obj = data as { v?: unknown; values?: unknown };
  if (obj.v !== VERSION) return {};
  if (typeof obj.values !== "object" || obj.values === null || Array.isArray(obj.values)) return {};
  const out: DraftValues = {};
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(obj.values, key)) continue;
    const v = (obj.values as Record<string, unknown>)[key];
    if (typeof v === "string" && v !== "" && v.length <= MAX_VALUE_LENGTH) out[key] = v;
  }
  return out;
}

/** Apply a patch with the URL hook's meaning: undefined or "" deletes a key. Keys outside the allow-list are ignored. */
export function applyDraftPatch(values: DraftValues, patch: ParamPatch, keys: readonly string[]): DraftValues {
  const next = { ...values };
  for (const [k, v] of Object.entries(patch)) {
    if (!keys.includes(k)) continue;
    if (v === undefined || v === "") delete next[k];
    else if (v.length <= MAX_VALUE_LENGTH) next[k] = v;
  }
  return next;
}

export function serializeDraft(values: DraftValues, keys: readonly string[]): string {
  const clean: DraftValues = {};
  for (const k of keys) if (k in values) clean[k] = values[k]!;
  return JSON.stringify({ v: VERSION, values: clean });
}

/** Read the draft; storage that is missing or throws counts as empty. */
export function readDraft(storage: DraftStorage | null, keys: readonly string[]): DraftValues {
  if (!storage) return {};
  try {
    return parseDraft(storage.getItem(BUILDER_DRAFT_KEY), keys);
  } catch {
    return {};
  }
}

/** Write the draft (an empty one removes the key). Returns false if storage is unavailable or full. */
export function writeDraft(storage: DraftStorage | null, values: DraftValues, keys: readonly string[]): boolean {
  if (!storage) return false;
  try {
    if (Object.keys(values).length === 0) storage.removeItem(BUILDER_DRAFT_KEY);
    else storage.setItem(BUILDER_DRAFT_KEY, serializeDraft(values, keys));
    return true;
  } catch {
    return false;
  }
}

/** The browser's localStorage, or null when it is blocked or missing. */
export function browserStorage(): DraftStorage | null {
  try {
    return typeof window !== "undefined" ? (window.localStorage ?? null) : null;
  } catch {
    return null;
  }
}
