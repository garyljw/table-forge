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
export function ChangedNote({ said, narrow, chosen }: { said: Said | null; narrow: boolean; chosen?: string }) {
  const lines = said?.lines ?? [];
  // The rows there is room for. The last one counts what does not fit.
  // A line naming the card just chosen takes the first.
  const rows = (narrow ? 2 : 4) - (chosen ? 1 : 0);
  const shown = lines.length > rows ? lines.slice(0, rows - 1) : lines;
  const rest = lines.length - shown.length;
  return (
    <div className="did" aria-live="polite" aria-atomic="true">
      {lines.length === 0 && !chosen ? (
        <div className="did-wait" aria-hidden="true">
          What each change does to your sheet shows here.
        </div>
      ) : (
        <div key={said?.id ?? chosen} className="did-in">
          {lines.length > 0 && <span className="sr-only">What that changed: </span>}
          <ul>
            {chosen && (
              <li>
                <b>{chosen} chosen</b>
              </li>
            )}
            {shown.map((l) => (
              <li key={l.key}>
                <b>{l.bold}</b> {l.note}
              </li>
            ))}
            {rest > 0 && <li>{shown.length > 0 ? `and ${rest} more` : `${rest} changes`}, marked on the sheet</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
