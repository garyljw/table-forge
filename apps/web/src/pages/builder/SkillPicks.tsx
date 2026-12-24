import { useId } from "react";
import { NO_LANGUAGE, type BuilderChoice } from "@table-forge/core";
import { afterPress, bestPicks, choiceTitles, expertiseRoom, pickOptions, problemText, sheetChoices, skillStepChoices, type PickInput, type PickOption } from "../builderPicks.js";
import { STEP_OF_ROLE } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import { SKILL_HINTS } from "./skillHints.js";
import { useHint } from "./Hint.js";

/**
 * The Skills and languages step: one group of buttons per choice (skills, expertise, languages), each headed with a tag naming where
 * the choice comes from, in that record's step colour. Click to pick, click again to put back; with a single pick, clicking another
 * swaps. What the character already has is shown as taken. Invalid picks stay on screen, pressed, with a message, and are never removed.
 */
export function SkillPicks({ input, onChange, onPreview, reserve = false }: { input: PickInput; onChange: (choiceId: string, picks: string[]) => void; onPreview?: (choiceId: string, picks: string[] | null) => void; /** A wide screen keeps room for what Expertise may come to offer, so that picking moves nothing below. */ reserve?: boolean }) {
  const titles = choiceTitles(input);
  return (
    <>
      {sheetChoices(input.choices).length > 0 && <p className="b-hint star-key">{input.mods === null ? "Set your ability scores to see a \u2605 beside the ones you would be best at." : "\u2605 = you would be best at these."}</p>}
      {skillStepChoices(input.choices).map((c) => (
        <PickGroup key={c.id} title={titles.get(c.id)!} input={input} choice={c} reserve={reserve} onChange={(p) => onChange(c.id, p)} onPreview={onPreview ? (p) => onPreview(c.id, p) : undefined} />
      ))}
    </>
  );
}

function PickGroup({ title, input, choice: c, reserve, onChange, onPreview }: { title: string; input: PickInput; choice: BuilderChoice; reserve: boolean; onChange: (picks: string[]) => void; onPreview?: (picks: string[] | null) => void }) {
  const headId = useId();
  const checked = input.checked[c.id];
  const picks = checked?.picks ?? [];
  const problems = checked?.problems ?? [];
  const bad = new Set(problems.map((p) => p.value));
  const options = pickOptions(input, c);
  const standard = options.filter((o) => !o.exotic);
  const exotic = options.filter((o) => o.exotic);
  const best = new Set(c.kind === "language" ? [] : bestPicks(input, c).map((o) => o.value));
  const gaps = reserve && c.kind === "expertise" ? Math.max(0, expertiseRoom(input, c) - options.length) : 0;
  const none = picks.includes(NO_LANGUAGE);
  const noneNext = afterPress(c, checked, NO_LANGUAGE, false);
  const button = (o: PickOption) => (
    <PickButton
      key={o.value}
      o={o}
      c={c}
      picks={picks}
      bad={bad.has(o.value)}
      star={best.has(o.value)}
      next={afterPress(c, checked, o.value, o.takenBy !== undefined)}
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
          {none && checked?.complete ? "None to learn" : `${checked?.valid.length ?? 0} of ${c.count} picked`}
          {checked?.complete ? " ✓" : ""}
        </span>
      </div>
      {c.mayHaveNone && <p className="b-hint">Choose one that those creatures speak.</p>}
      <div className="pick-options">
        {standard.map(button)}
        {Array.from({ length: gaps }, (_, i) => (
          <button key={`gap-${i}`} type="button" className="b-btn tool-btn pick-btn" style={{ visibility: "hidden" }} disabled aria-hidden="true">
            <span className="pick-line">{"\u00a0"}</span>
            <span className="pick-sub">{"\u00a0"}</span>
          </button>
        ))}
      </div>
      {exotic.length > 0 && (
        <>
          <h4 className="pick-exotic">Exotic {"—"} ask your DM</h4>
          <div className="pick-options">{exotic.map(button)}</div>
        </>
      )}
      {c.mayHaveNone && (
        <div className="pick-options pick-none">
          <button
            type="button"
            className="b-btn tool-btn pick-btn"
            aria-pressed={none}
            onClick={() => {
              if (noneNext) onChange(noneNext);
              onPreview?.(null);
            }}
            onMouseEnter={() => noneNext && onPreview?.(noneNext)}
            onMouseLeave={() => onPreview?.(null)}
            onFocus={() => noneNext && onPreview?.(noneNext)}
            onBlur={() => onPreview?.(null)}
          >
            They don&apos;t have a language
          </button>
        </div>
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
  bad,
  star,
  next,
  onChange,
  onPreview,
}: {
  o: PickOption;
  c: BuilderChoice;
  picks: string[];
  bad: boolean;
  star: boolean;
  next: string[] | null;
  onChange: (picks: string[]) => void;
  onPreview?: (picks: string[] | null) => void;
}) {
  const on = picks.includes(o.value);
  const taken = o.takenBy !== undefined;
  // Nothing a press would do: taken, or full.
  const disabled = !on && next === null;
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
          <span className="pick-name">
            {o.label}
            {star && (
              <>
                <span aria-hidden="true"> {"\u2605"}</span>
                <span className="sr-only">, you would be best at this</span>
              </>
            )}
          </span>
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
