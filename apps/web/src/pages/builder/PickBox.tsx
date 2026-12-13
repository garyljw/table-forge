import type { ReactNode, Ref } from "react";

/** A header box that opens a selector. The value is the current pick; the label sits underneath like a paper sheet. Links go in `extra`, outside the button. */
export function PickBox({
  label,
  value,
  open,
  controls,
  onToggle,
  buttonRef,
  extra,
  stepClass,
}: {
  label: string;
  value: string | null;
  open: boolean;
  /** The id of the panel this opens, or undefined while that panel is not on screen. */
  controls?: string;
  onToggle: () => void;
  buttonRef: Ref<HTMLButtonElement>;
  extra?: ReactNode;
  /** The step's colour class (st-class, st-race, st-bg). */
  stepClass: string;
}) {
  return (
    <div className={`sheet-field sheet-pick-field ${stepClass}${open ? " is-open" : ""}`}>
      <button type="button" ref={buttonRef} className="sheet-pick" aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onToggle}>
        <span className="sheet-pick-value">{value ?? <span className="b-quiet">Choose a {label.toLowerCase()}</span>}</span>
        <span className="sheet-label">{label}</span>
        <span className="sheet-chevron" aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {extra}
    </div>
  );
}

/**
 * A wide-screen step box: the step's number (a tick once done), its label, and its current value, with a "Next" badge when it is the next step to do.
 * The label comes last in the button's text, like PickBox. Links go in `extra`, outside the button.
 */
export function StepBox({
  label,
  num,
  done,
  value,
  isNext,
  open,
  controls,
  onToggle,
  buttonRef,
  extra,
  stepClass,
}: {
  label: string;
  num: number;
  done: boolean;
  /** What to show under the label, or null for "Choose…". */
  value: string | null;
  isNext: boolean;
  open: boolean;
  controls?: string;
  onToggle: () => void;
  buttonRef: Ref<HTMLButtonElement>;
  extra?: ReactNode;
  stepClass: string;
}) {
  return (
    <div className={`sheet-field sheet-pick-field sheet-step ${stepClass}${open ? " is-open" : ""}${done ? " is-done" : ""}`}>
      <button type="button" ref={buttonRef} className="sheet-pick sheet-step-btn" aria-expanded={open} aria-controls={open ? controls : undefined} onClick={onToggle}>
        <span className="step-num" aria-hidden="true">
          {done ? "✓" : num}
        </span>
        <span className="sheet-pick-value">
          {done && <span className="b-sr">Done: </span>}
          {value ?? <span className="b-quiet">Choose{"…"}</span>}
        </span>
        <span className="sheet-label">{label}</span>
        <span className="sheet-chevron" aria-hidden="true">
          {open ? "▴" : "▾"}
        </span>
      </button>
      {isNext && <span className="step-next">Next</span>}
      {extra}
    </div>
  );
}
