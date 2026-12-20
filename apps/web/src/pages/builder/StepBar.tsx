import type { Ref } from "react";
import { STEPS, type StepId } from "../builderSteps.js";

export const STEP_CLASS: Record<StepId, string> = { class: "st-class", race: "st-race", abilities: "st-abil", background: "st-bg", skills: "st-skills", equipment: "st-equipment" };

/**
 * The guided bar: Class, Race, Ability scores, Background, Skills and languages, Equipment. Every step is a real button and any can be opened at any time.
 * On a narrow screen CSS shrinks it to numbered dots (the labels stay for screen readers).
 */
export function StepBar({
  open,
  done,
  summaries,
  next,
  controls,
  onSelect,
  abilitiesRef,
}: {
  open: StepId | null;
  done: Record<StepId, boolean>;
  summaries: Record<StepId, string>;
  next: StepId | null;
  /** The id of the open step's panel, or undefined when no panel is on screen. */
  controls?: string;
  onSelect: (id: StepId) => void;
  abilitiesRef: Ref<HTMLButtonElement>;
}) {
  const openIndex = STEPS.findIndex((s) => s.id === open);
  return (
    <nav className="stepbar-wrap" aria-label="Character steps">
      <ol className="stepbar">
        {STEPS.map((s, i) => (
          <li key={s.id} className={`step-item ${STEP_CLASS[s.id]}`}>
            <button
              type="button"
              ref={s.id === "abilities" ? abilitiesRef : undefined}
              className={`step${open === s.id ? " is-current" : ""}${done[s.id] ? " is-done" : ""}`}
              aria-current={open === s.id ? "step" : undefined}
              aria-controls={open === s.id ? controls : undefined}
              onClick={() => onSelect(s.id)}
            >
              <span className="step-num" aria-hidden="true">
                {done[s.id] ? "✓" : i + 1}
              </span>
              <span className="step-text">
                <span className="step-name">{s.label}</span>
                <span className="step-sum">{summaries[s.id]}</span>
              </span>
              {next === s.id && <span className="step-next">Next</span>}
              {done[s.id] && <span className="b-sr"> (done)</span>}
            </button>
          </li>
        ))}
      </ol>
      {openIndex >= 0 && (
        <p className="step-count">
          Step {openIndex + 1} of {STEPS.length}: {STEPS[openIndex]!.label}
        </p>
      )}
    </nav>
  );
}
