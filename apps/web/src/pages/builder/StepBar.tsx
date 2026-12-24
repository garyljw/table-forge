import type { Ref } from "react";
import { stepList, type StepId } from "../builderSteps.js";

export const STEP_CLASS: Record<StepId, string> = { class: "st-class", race: "st-race", abilities: "st-abil", background: "st-bg", skills: "st-skills", spells: "st-spells", equipment: "st-equipment" };

/** What shows on screen where the full label is too long for the slim row. Screen readers get the full label. */
const SHORT: Partial<Record<StepId, string>> = { abilities: "Scores", skills: "Skills" };

/**
 * The slim row of the steps: Class, Race, Ability scores, Background, Skills and languages, Spells (only with spells to choose), Equipment. Every step is a real button and any can be opened at any time.
 */
export function StepBar({
  open,
  done,
  summaries,
  next,
  controls,
  onSelect,
  buttonRef,
  spells = false,
}: {
  open: StepId | null;
  done: Record<StepId, boolean>;
  summaries: Record<StepId, string>;
  next: StepId | null;
  /** The id of the open step's panel, or undefined when no panel is on screen. */
  controls?: string;
  onSelect: (id: StepId) => void;
  buttonRef: (id: StepId) => Ref<HTMLButtonElement>;
  /** True when there is a Spells step. */
  spells?: boolean;
}) {
  const steps = stepList(spells);
  const openIndex = steps.findIndex((s) => s.id === open);
  return (
    <nav className="stepbar-wrap" aria-label="Character steps">
      <ol className={`stepbar${spells ? " has-spells" : ""}`}>
        {steps.map((s, i) => (
          <li key={s.id} className={`step-item ${STEP_CLASS[s.id]}`}>
            <button
              type="button"
              ref={buttonRef(s.id)}
              className={`step${open === s.id ? " is-current" : ""}${done[s.id] ? " is-done" : ""}`}
              aria-current={open === s.id ? "step" : undefined}
              aria-expanded={open === s.id && controls !== undefined}
              aria-controls={open === s.id ? controls : undefined}
              onClick={() => onSelect(s.id)}
            >
              {SHORT[s.id] ? (
                <>
                  <span className="sr-only">{s.label}</span>
                  <span aria-hidden="true">{SHORT[s.id]}</span>
                </>
              ) : (
                <span>{s.label}</span>
              )}
              <span className="step-num" aria-hidden="true">
                {done[s.id] ? "✓" : i + 1}
              </span>
              <span className="step-sum sr-only">{summaries[s.id]}</span>
              {next === s.id && open !== s.id && <span className="step-next">Next</span>}
              {done[s.id] && <span className="sr-only"> (done)</span>}
            </button>
          </li>
        ))}
      </ol>
      {openIndex >= 0 && (
        <p className="step-count">
          Step {openIndex + 1} of {steps.length}: {steps[openIndex]!.label}
        </p>
      )}
    </nav>
  );
}
