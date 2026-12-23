import type { ChangeLine } from "./whatChanged.js";

/** The last change, and which change it was (each new one plays the entrance again). */
export interface Said {
  id: number;
  /** The step (and reset) it was said in. */
  hold: string;
  lines: ChangeLine[];
}

/**
 * What the last choice changed. Always there, so that a screen reader hears each new one. With `wait`, the lines' space is held from the
 * start by a line saying what will show there (not read out: nothing has changed).
 */
export function ChangedNote({ said, narrow, wait = false }: { said: Said | null; narrow: boolean; wait?: boolean }) {
  const lines = said?.lines ?? [];
  const max = narrow ? 2 : 4;
  // A single line left over is shown rather than counted.
  const shown = lines.length > max + 1 ? lines.slice(0, max) : lines;
  const rest = lines.length - shown.length;
  return (
    <div className="did" aria-live="polite" aria-atomic="true">
      {wait && lines.length === 0 && (
        <div className="did-in did-wait" aria-hidden="true">
          What each change does to your sheet shows here.
        </div>
      )}
      {lines.length > 0 && (
        <div key={said!.id} className="did-in">
          <span className="sr-only">What that changed: </span>
          <ul>
            {shown.map((l) => (
              <li key={l.key}>
                <b>{l.bold}</b> {l.note}
              </li>
            ))}
            {rest > 0 && <li>and {rest} more, marked on the sheet</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
