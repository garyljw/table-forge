import type { AbilityState } from "../abilityScoreState.js";
import { STEPS, todoMessage, type StepId, type Todo } from "../builderSteps.js";
import { MethodStatus } from "./AbilityInputs.js";
import { ChangedNote, type Said } from "./ChangedNote.js";

const label = (id: StepId) => STEPS.find((s) => s.id === id)!.label;

/**
 * The bar at the foot of the coach, always the same height: what the last choice changed, then the way on. While the open step has something left, its main button says what and leads to it, with a quieter
 * way to go on anyway; once the step is done it leads to the next one. Once every step is done it offers Finish: as the main button on the last step, quietly before that.
 */
export function NextBar({
  items,
  next,
  narrow,
  onShow,
  onGo,
  onSheet,
  onTrinket,
  last,
  onFinish,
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
  /** True on the last step. */
  last: boolean;
  /** Given once every step is done. */
  onFinish?: () => void;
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
  } else if (onFinish && last) buttons = main("Finish", onFinish, false);
  else if (onSheet) buttons = main("Done \u2014 back to the sheet", onSheet, false);
  else if (next) {
    buttons = (
      <>
        {main(`Next: ${label(next)}`, () => onGo(next), true)}
        {/* There is one quiet place: a free trinket on offer has it first. */}
        {onFinish && !onTrinket && quiet("Finish", onFinish)}
      </>
    );
  }
  return (
    <div className={`nextbar${narrow ? " is-narrow" : ""}`}>
      <ChangedNote said={said?.hold === hold ? said : null} narrow={narrow} />
      <p className="sr-only" role="status">
        {message || (onFinish ? "Everything is chosen" : "This step is done")}
      </p>
      {buttons}
      {!first && onTrinket && quiet("Add a free trinket (optional)", onTrinket)}
    </div>
  );
}

/**
 * The phone's bar while the scores are set on the sheet: what is left, the way to the coach, and the way on. Its height and the places of
 * its buttons never change.
 */
export function ScoresBar({
  state,
  items,
  next,
  onHelp,
  onShow,
  onGo,
  onFinish,
}: {
  state: AbilityState;
  /** What the step still needs. */
  items: readonly Todo[];
  next: StepId | null;
  onHelp: () => void;
  /** Leads to something that is picked in the coach. */
  onShow: (target: string) => void;
  onGo: (step: StepId) => void;
  /** Given once every step is done. */
  onFinish?: () => void;
}) {
  const bonus = items.find((t) => t.target.startsWith("bonus:"));
  // What cannot be done on the sheet: rolling the dice, and then the race's bonus.
  const inCoach = state.method === "roll" && !state.rolls ? { text: "Roll the dice", target: "rolls" } : bonus && items.length === 1 ? { text: "Pick race bonus", target: bonus.target } : null;
  return (
    <div className="scorebar" role="region" aria-label="Ability scores progress">
      <div className="scorebar-text">
        <MethodStatus state={state} />
        {bonus && <p>Also: your race&apos;s ability bonus.</p>}
      </div>
      <button type="button" className="b-btn scorebar-finish" style={onFinish ? undefined : { visibility: "hidden" }} onClick={onFinish}>
        Finish
      </button>
      <button type="button" className={`b-btn scorebar-help${inCoach ? " b-next" : ""}`} onClick={inCoach ? () => onShow(inCoach.target) : onHelp}>
        {inCoach ? inCoach.text : "Help and other ways"}
      </button>
      {next && (
        <button type="button" className={`b-btn scorebar-next${items.length === 0 ? " b-next" : ""}`} onClick={() => onGo(next)}>
          {items.length === 0 ? "Next:" : "Skip to"} {label(next)} {"\u2192"}
        </button>
      )}
    </div>
  );
}
