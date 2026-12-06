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
}: {
  label: string;
  value: string | null;
  open: boolean;
  controls: string;
  onToggle: () => void;
  buttonRef: Ref<HTMLButtonElement>;
  extra?: ReactNode;
}) {
  return (
    <div className={`sheet-field sheet-pick-field${open ? " is-open" : ""}`}>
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
