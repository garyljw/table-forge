import type { Ref } from "react";

/** A question asked over the button that raised it: yes, or Cancel (Escape cancels too). */
export function Confirm({ label, question, yes, yesRef, onYes, onCancel, passEscape = false }: { label: string; question: string; yes: string; yesRef: Ref<HTMLButtonElement>; onYes: () => void; onCancel: () => void; passEscape?: boolean }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="b-reset-confirm"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        if (!passEscape) e.stopPropagation();
        onCancel();
      }}
    >
      <span>{question}</span>
      <button type="button" ref={yesRef} className="b-btn b-danger" onClick={onYes}>
        {yes}
      </button>
      <button type="button" className="b-btn" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
