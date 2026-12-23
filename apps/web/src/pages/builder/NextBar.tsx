import { STEPS, todoMessage, type StepId, type Todo } from "../builderSteps.js";
import { ChangedNote, type Said } from "./ChangedNote.js";

const label = (id: StepId) => STEPS.find((s) => s.id === id)!.label;

/**
 * The bar at the foot of the coach, always the same height: what the last choice changed, then the way on. While the open step has something left, its main button says what and leads to it, with a quieter
 * way to go on anyway; once the step is done it leads to the next one.
 */
export function NextBar({
  items,
  next,
  narrow,
  onShow,
  onGo,
  onSheet,
  onTrinket,
  said,
  hold,
}: {
  /** What the open step still needs (empty when it is done). */
  items: readonly Todo[];
  /** Where to go on to: the following step, or after the last one the first unfinished one (null when there is none). */
  next: StepId | null;
  /** True on a phone, where the last step leads back to the sheet. */
  narrow: boolean;
  onShow: (target: string) => void;
  onGo: (step: StepId) => void;
  /** Given on the last step on a phone. */
  onSheet?: () => void;
  /** Given while the open step offers a free trinket not yet taken. It is optional: offered only once nothing else is left. */
  onTrinket?: () => void;
  said: Said | null;
  /** The open step (and reset): what was said for another is not shown. */
  hold: string;
}) {
  // What did not load is what the message is about, so it is where the button leads.
  const first = items.find((t) => t.reload) ?? items[0];
  const message = todoMessage(items);
  const main = (text: string, press: () => void, arrow: boolean) => (
    <button type="button" className="b-btn b-next nextbar-main" onClick={press}>
      <span>
        {text}
        {arrow && " \u2192"}
      </span>
    </button>
  );
  const quiet = (text: string, press: () => void) => (
    <button type="button" className="b-btn nextbar-skip" onClick={press}>
      {text}
    </button>
  );
  let buttons;
  if (first) {
    const blockedBy = first.blockedBy;
    buttons = (
      <>
        {blockedBy ? main(message, () => onGo(blockedBy), true) : main(message, () => onShow(first.target), false)}
        {onSheet ? quiet("Back to the sheet", onSheet) : next && next !== blockedBy && quiet(`Skip to ${label(next)} \u2192`, () => onGo(next))}
      </>
    );
  } else if (onSheet) buttons = main("Done \u2014 back to the sheet", onSheet, false);
  else if (next) buttons = main(`Next: ${label(next)}`, () => onGo(next), true);
  else buttons = <p className="nextbar-note">Everything is chosen</p>;
  return (
    <div className={`nextbar${narrow ? " is-narrow" : ""}`}>
      <ChangedNote said={said?.hold === hold ? said : null} narrow={narrow} />
      <p className="sr-only" role="status">
        {message || (next || onSheet ? "This step is done" : "Everything is chosen")}
      </p>
      {buttons}
      {!first && onTrinket && quiet("Add a free trinket (optional)", onTrinket)}
    </div>
  );
}
