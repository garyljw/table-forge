import { useEffect, useRef, useState, type Ref } from "react";
import { reveal } from "./reveal.js";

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

/** The state behind a "Roll again" that asks first: focus goes to Yes, and back to the button once the question is answered. */
export function useAskAgain() {
  const [confirming, setConfirming] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  /** The button is hidden while asking, so focus goes back to it once it shows again. */
  const refocus = useRef(false);
  useEffect(() => {
    const yes = yesRef.current;
    if (confirming && yes) {
      yes.focus({ preventScroll: true });
      // Clear of the coach's edges, and of its foot on a phone.
      reveal(yes.parentElement!, yes.parentElement!);
    } else if (refocus.current) {
      refocus.current = false;
      againRef.current?.focus();
    }
  }, [confirming]);
  return {
    confirming,
    yesRef,
    againRef,
    ask: () => setConfirming(true),
    /** Closes an open question and returns to the button. */
    answer: () => {
      if (!confirming) return;
      refocus.current = true;
      setConfirming(false);
    },
    /** Closes without moving focus. */
    drop: () => setConfirming(false),
  };
}

/** "Roll again", which asks over itself. The button keeps its room, hidden, so that nothing moves. */
export function RollAgain({ asked, question, onYes }: { asked: ReturnType<typeof useAskAgain>; question: string; onYes: () => void }) {
  const { confirming, yesRef, againRef, ask, answer } = asked;
  return (
    <span className="ab-action b-again">
      <button type="button" ref={againRef} className="b-btn" style={confirming ? { visibility: "hidden" } : undefined} onClick={ask}>
        Roll again
      </button>
      {confirming && <Confirm label="Confirm roll again" question={question} yes="Yes, roll again" yesRef={yesRef} onYes={onYes} onCancel={answer} />}
    </span>
  );
}
