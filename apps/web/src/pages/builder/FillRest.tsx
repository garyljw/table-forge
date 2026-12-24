import { useRef } from "react";

export interface Fill {
  /** There is something "Choose the rest for me" would add. */
  can: boolean;
  /** How many spells it just added, while that can still be undone. */
  done: number | null;
  onFill: () => void;
  onUndo: () => void;
}

/** "Choose the rest for me", then "Undo" on the same button, so that focus stays on it. Once shown, its room is kept. */
export function FillRest({ fill }: { fill: Fill }) {
  const shown = useRef(false);
  const done = fill.done !== null;
  const on = done || fill.can;
  if (on) shown.current = true;
  if (!shown.current) return null;
  return (
    <div className="spell-fill">
      {on && (
        // The second press of a double click must not take it straight back.
        <button type="button" className="b-btn spell-fill-btn" onClick={(e) => e.detail <= 1 && (done ? fill.onUndo : fill.onFill)()}>
          {done ? "Undo" : "Choose the rest for me"}
        </button>
      )}
      <p className="b-hint" role="status">
        {done ? `Done: ${fill.done} ${fill.done === 1 ? "spell" : "spells"} chosen for you.` : on ? "Picks a good all-round set. You can swap any of them." : ""}
      </p>
    </div>
  );
}
