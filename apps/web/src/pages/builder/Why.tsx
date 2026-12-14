import type { ReactNode } from "react";
import { Popup, usePopup } from "./Popup.js";

/** A small "Why?" button: the detail opens in a pop-up under it. `about` names what it explains, for screen readers. */
export function Why({ about, children }: { about: string; children: ReactNode }) {
  const popup = usePopup<HTMLButtonElement>();
  const label = `Why? ${about}`;
  return (
    <div className="b-why">
      <button type="button" ref={popup.anchorRef} className="b-why-btn" aria-label={label} aria-expanded={popup.open} aria-controls={popup.open ? popup.id : undefined} onClick={(e) => popup.toggle(e.currentTarget)}>
        Why?
      </button>
      <Popup popup={popup} label={label} className="b-why-panel">
        {children}
      </Popup>
    </div>
  );
}
