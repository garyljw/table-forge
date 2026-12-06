import { useId, useState, type ReactNode } from "react";

/** A small "Why?" disclosure: the detail opens in place. `about` names what it explains, for screen readers. */
export function Why({ about, children }: { about: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="b-why">
      <button type="button" className="b-why-btn" aria-label={`Why? ${about}`} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        Why?
      </button>
      {open && (
        <div id={id} className="b-why-panel">
          {children}
        </div>
      )}
    </div>
  );
}
