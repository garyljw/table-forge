import { BOOK_ID_PREFIX, SRD_ID_PREFIX } from "./common.js";

/**
 * The fixed id rule that links an SRD class or species to the owned book's version of it: `srd_<slug>` and
 * `<bookPrefix>_<slug>` are the same thing (`srd_fighter` and `phb_fighter`). It is an id rule only, never name matching.
 * Pure functions; whether the book record actually exists and is visible to the caller is for the worker to check.
 */

/** The book record id that replaces the SRD record `srdId`, or null when `srdId` is not an SRD id or `bookKey` has no id prefix. */
export function replacementIdFor(srdId: string, bookKey: string): string | null {
  return swapPrefix(srdId, SRD_ID_PREFIX, BOOK_ID_PREFIX[bookKey]);
}

/** The inverse: the SRD record id that the book record `bookRecordId` replaces, or null when it is not an id of that book. */
export function replacedSrdIdFor(bookRecordId: string, bookKey: string): string | null {
  const prefix = BOOK_ID_PREFIX[bookKey];
  return prefix === undefined ? null : swapPrefix(bookRecordId, prefix, SRD_ID_PREFIX);
}

function swapPrefix(id: string, from: string, to: string | undefined): string | null {
  if (to === undefined || !id.startsWith(`${from}_`) || id.length === from.length + 1) return null;
  return `${to}_${id.slice(from.length + 1)}`;
}
