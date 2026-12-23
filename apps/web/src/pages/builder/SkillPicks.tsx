import { useId, type ReactNode } from "react";
import type { BuilderChoice } from "@table-forge/core";
import { afterPress, bestPicks, choiceTitles, pickOptions, problemText, sheetChoices, skillStepChoices, type PickInput, type PickOption } from "../builderPicks.js";
import { STEP_OF_ROLE } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import { SKILL_HINTS } from "./skillHints.js";
import { useHint } from "./Hint.js";

/**
 * The Skills and languages step: one group of buttons per choice (skills, expertise, languages), each headed with a tag naming where
 * the choice comes from, in that record's step colour. Click to pick, click again to put back; with a single pick, clicking another
 * swaps. What the character already has is shown as taken. Invalid picks stay on screen, pressed, with a message, and are never removed.
 */
export function SkillPicks({ input, onChange, onPreview, languagesOnly = false }: { input: PickInput; onChange: (choiceId: string, picks: string[]) => void; onPreview?: (choiceId: string, picks: string[] | null) => void; /** A wide screen picks the rest on the sheet. */ languagesOnly?: boolean }) {
  const titles = choiceTitles(input);
  return (
    <>
      {skillStepChoices(input.choices).filter((c) => !languagesOnly || c.kind === "language").map((c) => (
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
      next={afterPress(c, picks, o.value, o.takenBy !== undefined)}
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

/** What the "about this skill" place says: the skill pointed at, or how to pick. */
export interface About {
  label: string;
  hint: string;
  takenBy?: string;
}

/**
 * A wide screen's skills and expertise: one choice at a time is picked on the sheet's skill rows. Here are the choices to switch
 * between, a place that says what the pointed-at skill is for, and for the active choice the skills the character would be best at,
 * with anything that is not a row on the sheet. Every choice's list takes the same place, so switching moves nothing.
 */
export function SkillCoach({
  input,
  active,
  about,
  aboutId,
  onActivate,
  onPick,
  onPoint,
}: {
  input: PickInput;
  active: string;
  about: About | null;
  aboutId: string;
  onActivate: (choiceId: string) => void;
  onPick: (c: BuilderChoice, picks: string[]) => void;
  /** A row here is hovered or focused (`picks` is what a press would leave), or left (null). */
  onPoint: (c: BuilderChoice, picks: string[] | null) => void;
}) {
  const titles = choiceTitles(input);
  const list = sheetChoices(input.choices);
  const count = (c: BuilderChoice) => {
    const x = input.checked[c.id];
    return `${x?.picks.length ?? 0} of ${c.count} picked${x?.complete ? " \u2713" : (x?.problems.length ?? 0) > 0 ? " \u00b7 needs a fix" : ""}`;
  };
  const head = (c: BuilderChoice): ReactNode => (
    <>
      <span className={`tag pick-tag ${STEP_CLASS[STEP_OF_ROLE[c.ownerRole]]}`}>{titles.get(c.id)}</span>
      <span className="pick-count">{count(c)}</span>
    </>
  );
  return (
    <div className="sk-coach">
      {list.length > 1 ? (
        <div className="sk-choices" role="group" aria-label="Which choice you are picking">
          {list.map((c) => (
            <button key={c.id} type="button" className="b-btn sk-choice" aria-pressed={c.id === active} onClick={() => onActivate(c.id)}>
              {head(c)}
            </button>
          ))}
        </div>
      ) : (
        list.map((c) => (
          <h3 key={c.id} className="b-step-title sk-single">
            {head(c)}
          </h3>
        ))
      )}
      <p className="sk-about" id={aboutId}>
        {about ? (
          <>
            <b>{about.label}.</b> {about.takenBy ? `You already have it from ${about.takenBy}. ` : ""}
            {about.hint}
          </>
        ) : (
          "Press an outlined skill on the sheet to pick it. Point at one to see what it is for."
        )}
      </p>
      <div className="sk-stack">
        {list.map((c) => (
          <ChoiceArea key={c.id} title={titles.get(c.id)!} input={input} choice={c} active={c.id === active} onPick={onPick} onPoint={onPoint} />
        ))}
      </div>
    </div>
  );
}

function ChoiceArea({ title, input, choice: c, active, onPick, onPoint }: { title: string; input: PickInput; choice: BuilderChoice; active: boolean; onPick: (c: BuilderChoice, picks: string[]) => void; onPoint: (c: BuilderChoice, picks: string[] | null) => void }) {
  const checked = input.checked[c.id];
  const picks = checked?.picks ?? [];
  const problems = checked?.problems ?? [];
  const best = bestPicks(input, c);
  const thieves = pickOptions(input, c).find((o) => o.value === "thievesTools");
  // Room for as many as there could be: what expertise offers grows as skills are picked, and that must move nothing below.
  const room = Math.min(5, c.options.filter((v) => Object.hasOwn(SKILL_HINTS, v)).length);
  const row = (o: PickOption) => {
    const on = picks.includes(o.value);
    const next = afterPress(c, picks, o.value, o.takenBy !== undefined);
    const hint = Object.hasOwn(SKILL_HINTS, o.value) ? SKILL_HINTS[o.value as keyof typeof SKILL_HINTS] : undefined;
    return (
      <button
        key={o.value}
        type="button"
        className="b-btn tool-btn pick-btn sk-row"
        aria-pressed={on}
        aria-disabled={!next || undefined}
        onClick={() => next && onPick(c, next)}
        onMouseEnter={() => next && onPoint(c, next)}
        onMouseLeave={() => onPoint(c, null)}
        onFocus={() => next && onPoint(c, next)}
        onBlur={() => onPoint(c, null)}
      >
        <span className="pick-line">
          <span className="pick-name">{o.label}</span>
          {o.total && <span className="pick-total">{o.total}</span>}
        </span>
        <span className="pick-sub">{o.takenBy ? `Have \u00b7 ${o.takenBy}` : (hint ?? "Not a skill, so it is not on the sheet.")}</span>
      </button>
    );
  };
  return (
    // All in one place: the others keep their room, out of sight and reach.
    <div role="group" aria-label={title} data-todo={`pick:${c.id}`} tabIndex={-1} style={active ? undefined : { visibility: "hidden" }} inert={!active}>
      {input.mods === null ? (
        <p className="b-hint">Set your ability scores first to see which skills you would be best at.</p>
      ) : (
        room > 0 && (
          <>
            <h4 className="sk-best">The ones you would be best at</h4>
            {best.map(row)}
            {Array.from({ length: Math.max(0, room - best.length) }, (_, i) => (
              <div key={i} className="sk-gap" aria-hidden="true" />
            ))}
          </>
        )
      )}
      {thieves && row(thieves)}
      {active && problems.length > 0 && (
        <ul className="tool-problems" role="alert">
          {problems.map((p, i) => {
            const label = pickOptions(input, c).find((o) => o.value === p.value)?.label ?? p.value;
            return (
              <li key={i}>
                {problemText(input, c, p)}{" "}
                <button type="button" className="b-btn sk-remove" aria-label={`Remove ${label}`} onClick={() => onPick(c, picks.filter((x) => x !== p.value))}>
                  Remove
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
