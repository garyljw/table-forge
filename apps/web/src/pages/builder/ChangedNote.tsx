import type { ChangeLine } from "./whatChanged.js";

/** The last change, and which change it was (each new one plays the entrance again). */
export interface Said {
  id: number;
  /** The step (and reset) it was said in. */
  hold: string;
  lines: ChangeLine[];
}

/**
 * What the last choice changed. Always there, so that a screen reader hears each new one. Until there is something, a line says what will
 * show there (not read out: nothing has changed).
 */
export function ChangedNote({ said, narrow }: { said: Said | null; narrow: boolean }) {
  const lines = said?.lines ?? [];
  // The rows there is room for. The last one counts what does not fit.
  const rows = narrow ? 2 : 4;
  const shown = lines.length > rows ? lines.slice(0, rows - 1) : lines;
  const rest = lines.length - shown.length;
  return (
    <div className="did" aria-live="polite" aria-atomic="true">
      {lines.length === 0 ? (
        <div className="did-wait" aria-hidden="true">
          What each change does to your sheet shows here.
        </div>
      ) : (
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
