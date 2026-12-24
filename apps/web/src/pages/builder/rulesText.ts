import { useEffect, useState } from "react";
import { ApiRequestError } from "../../api/client.js";
import type { ApiState } from "../../hooks/useApi.js";

/**
 * The rules texts the sheet opens. One is kept once it has arrived, so that opening it again shows it at once, and the texts of the
 * lines on the sheet are fetched ahead. It is private book text: held in memory for this visit only, never stored.
 */

/** A record holding rules text: what names it, and how to fetch it. */
export interface TextSource<T> {
  key: string;
  load: () => Promise<T>;
}

/** How long the sheet is left to settle before fetching ahead, and the most requests under way at once when doing so. */
const SETTLE_MS = 600;
const AT_ONCE = 3;

const known = new Map<string, unknown>();
const asked = new Map<string, Promise<unknown>>();
const waiting = new Map<string, { load: () => Promise<unknown>; wanted: number }>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** For tests, which each stand for a new visit. */
export function forgetRulesTexts(): void {
  clearTimeout(timer);
  known.clear();
  asked.clear();
  waiting.clear();
}

/** The record, asking for it only if it is neither here nor on its way. A failure is not remembered. */
function fetchText<T>({ key, load }: TextSource<T>): Promise<T> {
  if (known.has(key)) return Promise.resolve(known.get(key) as T);
  const under = asked.get(key);
  if (under) return under as Promise<T>;
  const request: Promise<T> = load().then(
    (data) => {
      // Not if it was forgotten meanwhile.
      if (asked.get(key) === request) {
        known.set(key, data);
        asked.delete(key);
        fetchNext();
      }
      return data;
    },
    (err: unknown) => {
      if (asked.get(key) === request) {
        asked.delete(key);
        fetchNext();
      }
      throw err;
    },
  );
  asked.set(key, request);
  return request;
}

const quietly = <T>(source: TextSource<T>) => void fetchText(source).catch(() => {});

function fetchNext(): void {
  for (const [key, { load }] of waiting) {
    if (asked.size >= AT_ONCE) return;
    waiting.delete(key);
    quietly({ key, load });
  }
}

/** Puts a text in line to be fetched ahead. The returned function takes it out again, if nothing else wants it and it has not begun. */
function want<T>({ key, load }: TextSource<T>): () => void {
  if (known.has(key)) return () => {};
  const entry = waiting.get(key) ?? { load, wanted: 0 };
  entry.wanted++;
  waiting.set(key, entry);
  clearTimeout(timer);
  timer = setTimeout(fetchNext, SETTLE_MS);
  return () => {
    if (--entry.wanted === 0 && waiting.get(key) === entry) waiting.delete(key);
  };
}

/** For a line that opens to a text: fetches it ahead while `listed`, and the returned handlers fetch it as soon as it is reached for. */
export function useFetchAhead<T>(source: TextSource<T> | null, listed: boolean) {
  const key = source?.key;
  useEffect(() => (source && listed ? want(source) : undefined), [key, listed]);
  const now = () => void (source && quietly(source));
  return { onPointerEnter: now, onFocus: now, onPointerDown: now };
}

/** As `useApi`, but a record already here is there on the first render. */
export function useRulesText<T>(source: TextSource<T>): ApiState<T> {
  const { key } = source;
  const [stored, setStored] = useState<{ key: string; state: ApiState<T> } | null>(null);
  useEffect(() => {
    if (known.has(key)) return;
    let live = true;
    fetchText(source).then(
      (data) => live && setStored({ key, state: { status: "ok", data } }),
      (err: unknown) => live && setStored({ key, state: { status: "error", notFound: err instanceof ApiRequestError && err.status === 404, message: err instanceof Error ? err.message : String(err) } }),
    );
    return () => {
      live = false;
    };
    // `key` stands in for everything `load` closes over.
  }, [key]);
  if (known.has(key)) return { status: "ok", data: known.get(key) as T };
  return stored !== null && stored.key === key ? stored.state : { status: "loading" };
}
