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
