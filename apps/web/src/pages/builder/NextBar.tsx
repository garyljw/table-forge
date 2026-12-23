import { useEffect, useLayoutEffect, useRef } from "react";
import { STEPS, todoMessage, type StepId, type Todo } from "../builderSteps.js";
import { reveal } from "./reveal.js";
import { ChangedNote, type Said } from "./ChangedNote.js";

const label = (id: StepId) => STEPS.find((s) => s.id === id)!.label;

/**
 * Holds the foot at the tallest it has been (until `hold` changes), so that what is above never slides back under the pointer. When it
 * grows, the control just used is brought back into view if the foot now covers it.
 */
function useKeptHeight(hold: string) {
  const ref = useRef<HTMLDivElement>(null);
  const kept = useRef({ hold, height: 0 });
  // The control last pressed or typed at. Not the focused one: Safari does not focus a button that is clicked.
  const used = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const note = (e: Event) => (used.current = e.target instanceof Element ? e.target.closest<HTMLElement>("button, input, select") : null);
    document.addEventListener("pointerdown", note, true);
    document.addEventListener("keydown", note, true);
    return () => {
      document.removeEventListener("pointerdown", note, true);
      document.removeEventListener("keydown", note, true);
    };
  }, []);
  useLayoutEffect(() => {
    const el = ref.current!;
    if (kept.current.hold !== hold) {
      kept.current = { hold, height: 0 };
      el.style.minHeight = "";
    }
    const height = el.offsetHeight;
    if (height <= kept.current.height) return;
    const grew = kept.current.height > 0;
    kept.current.height = height;
    el.style.minHeight = `${height}px`;
    const last = used.current;
    if (grew && last?.isConnected && last.closest(".coach-body")) reveal(last, last);
  });
  return ref;
}

/**
 * The bar at the foot of the coach: what the last choice changed, then the way on. While the open step has something left, its main button says what and leads to it, with a quieter
 * way to go on anyway; once the step is done it leads to the next one.
 */
export function NextBar({
  items,
  next,
  narrow,
  onShow,
  onGo,
  onSheet,
  said,
  hold,
  wait,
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
  said: Said | null;
  /** Changes when the foot may shrink again: another step, or a reset. */
  hold: string;
  /** Holds the lines' space before there is anything to say, for a step whose controls must not move on the first press. */
  wait?: boolean;
}) {
  const ref = useKeptHeight(hold);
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
    <div ref={ref} className={`nextbar${narrow ? " is-narrow" : ""}`}>
      {/* Not what was said for another step, which is still here for one render: it must not be measured. */}
      <ChangedNote said={said?.hold === hold ? said : null} narrow={narrow} wait={wait} />
      <p className="sr-only" role="status">
        {message || (next || onSheet ? "This step is done" : "Everything is chosen")}
      </p>
      {buttons}
    </div>
  );
}
