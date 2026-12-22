import { useId } from "react";
import type { BuilderChoice } from "@table-forge/core";
import { choiceTitles, pickOptions, problemText, skillStepChoices, type PickInput, type PickOption } from "../builderPicks.js";
import { STEP_OF_ROLE } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import { SKILL_HINTS } from "./skillHints.js";
import { useHint } from "./Hint.js";

/**
 * The Skills and languages step: one group of buttons per choice (skills, expertise, languages), each headed with a tag naming where
 * the choice comes from, in that record's step colour. Click to pick, click again to put back; with a single pick, clicking another
 * swaps. What the character already has is shown as taken. Invalid picks stay on screen, pressed, with a message, and are never removed.
 */
export function SkillPicks({ input, onChange, onPreview }: { input: PickInput; onChange: (choiceId: string, picks: string[]) => void; onPreview?: (choiceId: string, picks: string[] | null) => void }) {
  const titles = choiceTitles(input);
  return (
    <>
      {skillStepChoices(input.choices).map((c) => (
        <PickGroup key={c.id} title={titles.get(c.id)!} input={input} choice={c} onChange={(p) => onChange(c.id, p)} onPreview={onPreview ? (p) => onPreview(c.id, p) : undefined} />
      ))}
    </>
  );
}

function PickGroup({ title, input, choice: c, onChange, onPreview }: { title: string; input: PickInput; choice: BuilderChoice; onChange: (picks: string[]) => void; onPreview?: (picks: string[] | null) => void }) {
  const headId = useId();
  const checked = input.checked[c.id];
  const picks = checked?.picks ?? [];
  const problems = checked?.problems ?? [];
  const bad = new Set(problems.map((p) => p.value));
  const full = picks.length >= c.count;
  /** The picks a click on this value would leave, or null when the click does nothing. */
  const after = (v: string, taken: boolean): string[] | null => {
    if (picks.includes(v)) return picks.filter((x) => x !== v);
    if (taken) return null;
    if (!full) return [...picks, v];
    return c.count === 1 ? [v] : null;
  };
  const options = pickOptions(input, c);
  const standard = options.filter((o) => !o.exotic);
  const exotic = options.filter((o) => o.exotic);
  const button = (o: PickOption) => (
    <PickButton
      key={o.value}
      o={o}
      c={c}
      picks={picks}
      full={full}
      bad={bad.has(o.value)}
      next={after(o.value, o.takenBy !== undefined)}
      onChange={onChange}
      onPreview={onPreview}
    />
  );
  return (
    <div className={`skill-pick ${STEP_CLASS[STEP_OF_ROLE[c.ownerRole]]}`} role="group" aria-labelledby={headId} data-todo={`pick:${c.id}`} tabIndex={-1}>
      <div className="pick-head">
        <h3 id={headId} className="b-step-title">
          <span className="tag pick-tag">{title}</span>
        </h3>
        <span className="pick-count">
          {picks.length} of {c.count} picked{checked?.complete ? " ✓" : ""}
        </span>
      </div>
      <div className="pick-options">{standard.map(button)}</div>
      {exotic.length > 0 && (
        <>
          <h4 className="pick-exotic">Exotic {"—"} ask your DM</h4>
          <div className="pick-options">{exotic.map(button)}</div>
        </>
      )}
      {problems.length > 0 && (
        <ul className="tool-problems" role="alert">
          {problems.map((p, i) => (
            <li key={i}>{problemText(input, c, p)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One option button. Skills also show a beginner hint on hover or focus; the sheet preview still follows hover and focus. */
function PickButton({
  o,
  c,
  picks,
  full,
  bad,
  next,
  onChange,
  onPreview,
}: {
  o: PickOption;
  c: BuilderChoice;
  picks: string[];
  full: boolean;
  bad: boolean;
  next: string[] | null;
  onChange: (picks: string[]) => void;
  onPreview?: (picks: string[] | null) => void;
}) {
  const on = picks.includes(o.value);
  const taken = o.takenBy !== undefined;
  const disabled = !on && (taken || (full && c.count > 1));
  // A disabled option never previews: only its hint shows.
  const preview = disabled ? null : next;
  const isSkill = c.kind !== "language" && Object.hasOwn(SKILL_HINTS, o.value);
  const hint = useHint(o.label, isSkill ? SKILL_HINTS[o.value as keyof typeof SKILL_HINTS] : undefined);
  return (
    <>
      <button
        ref={hint.ref}
        type="button"
        className={`b-btn tool-btn pick-btn${bad ? " is-bad" : ""}${taken ? " is-taken" : ""}`}
        aria-pressed={on}
        aria-describedby={hint.props["aria-describedby"]}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (disabled) return;
          if (next) onChange(next);
          onPreview?.(null);
        }}
        onPointerEnter={hint.props.onPointerEnter}
        onPointerLeave={hint.props.onPointerLeave}
        onPointerDown={hint.props.onPointerDown}
        onMouseEnter={() => preview && onPreview?.(preview)}
        onMouseLeave={() => onPreview?.(null)}
        onFocus={(ev) => {
          hint.props.onFocus?.(ev);
          if (preview) onPreview?.(preview);
        }}
        onBlur={() => {
          hint.props.onBlur?.();
          onPreview?.(null);
        }}
      >
        <span className="pick-line">
          <span className="pick-name">{o.label}</span>
          {o.total && <span className="pick-total">{o.total}</span>}
        </span>
        <span className="pick-sub">
          {taken ? (
            <>
              Have {"·"} {o.takenBy}
              {o.sub && <span className="sr-only">, {o.sub}</span>}
            </>
          ) : (
            (o.sub ?? (o.exotic ? "Exotic" : "Standard"))
          )}
        </span>
      </button>
      {hint.tip}
    </>
  );
}
