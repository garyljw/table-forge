import { useEffect, useId, useState } from "react";
import {
  POINT_BUY_BUDGET,
  assignWithSwap,
  canLowerPointBuy,
  canRaisePointBuy,
  dieRollerFromUint32,
  isValidManualScore,
  pointBuyLeft,
  rollAbilitySets,
  unassignedRollIndexes,
  unassignedStandardValues,
  STANDARD_ARRAY,
  ABILITY_ORDER,
  abilityName,
  type AbilityRoll,
} from "@table-forge/core";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import {
  manualPatch,
  methodPatch,
  pointBuyPatch,
  rollAssignPatch,
  rollsPatch,
  standardArrayPatch,
  type AbilityMethod,
  type AbilityState,
} from "../abilityScoreState.js";
import { methodRemaining } from "../builderSteps.js";
import { RollAgain, useAskAgain } from "./Confirm.js";

type OnChange = (patch: ParamPatch) => void;

export const METHODS: { id: AbilityMethod; label: string; hint: string }[] = [
  {
    id: "pointBuy",
    label: "Point buy",
    hint: "Spend 27 points to raise scores from 8. Higher scores cost more.",
  },
  {
    id: "standardArray",
    label: "Standard array",
    hint: "Fixed scores of 15, 14, 13, 12, 10 and 8. Give each one to an ability.",
  },
  {
    id: "roll",
    label: "Roll",
    hint: "Roll four dice six times and keep the best three each time, then give each result to an ability.",
  },
  {
    id: "manual",
    label: "Manual",
    hint: "Type in any score from 1 to 20 yourself.",
  },
];

/** A fair d6 source from the browser's secure random numbers. */
export const rollDie = dieRollerFromUint32(() => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0]!;
});

/** The method chooser, then a text area and an action row that are the same size for every method, so the ability rows never move. */
export function AbilityMethodPanel({
  state,
  onChange,
}: {
  state: AbilityState;
  onChange: OnChange;
}) {
  const hintId = useId();
  const method = METHODS.find((m) => m.id === state.method)!;
  const rolling = state.method === "roll";
  const { asked, doRoll } = useRoller(onChange, rolling);
  return (
    <div className="ab-method">
      <div
        role="group"
        aria-label="How to set base scores"
        aria-describedby={hintId}
        className="ab-methods"
      >
        {METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            className="b-btn ab-method-btn"
            aria-pressed={state.method === m.id}
            onClick={() => onChange(methodPatch(m.id))}
          >
            {m.label}
          </button>
        ))}
      </div>
      <div className={`ab-text${rolling ? (state.rolls ? " has-rolls" : " no-rolls") : ""}`}>
        <p id={hintId} className="b-hint">
          {method.hint}
        </p>
        {rolling && <RollBoxes state={state} />}
      </div>
      <div className="ab-actrow">
        <MethodStatus state={state} />
        {rolling &&
          (state.rolls ? (
            <RollAgain asked={asked} question="Clear rolls?" onYes={doRoll} />
          ) : (
            <button type="button" className="b-btn ab-action" onClick={doRoll}>
              Roll dice
            </button>
          ))}
      </div>
    </div>
  );
}

/** What is left to spend or give out. One live region for every method, so that a change is read once. */
export function MethodStatus({ state }: { state: AbilityState }) {
  return (
    <p className="ab-status" aria-live="polite">
      {statusOf(state)}
    </p>
  );
}

function statusOf(state: AbilityState) {
  if (state.method === "pointBuy") {
    return (
      <>
        Points left: <strong>{pointBuyLeft(state.pointBuy) ?? 0}</strong> <span className="b-quiet">of {POINT_BUY_BUDGET}</span>
      </>
    );
  }
  if (state.method === "manual") {
    const n = methodRemaining(state);
    return n === 0 ? "All scores set." : `${n} score${n === 1 ? "" : "s"} still to set.`;
  }
  if (state.method === "roll" && !state.rolls) return "Roll the dice first.";
  const items =
    state.method === "standardArray"
      ? unassignedStandardValues(state.standardArray)
      : unassignedRollIndexes(state.rollAssign, state.rolls!.length).map((i) => state.rolls![i]!.total);
  return items.length === 0 ? "All assigned." : `Not assigned yet: ${items.join(", ")}`;
}

/** Rolling the dice, and the "roll again" question that guards rolls already made. */
export function useRoller(onChange: OnChange, active: boolean) {
  const asked = useAskAgain();
  const { drop } = asked;
  // The panel stays mounted across method switches, so drop an open question when the roll method is left.
  useEffect(() => {
    if (!active) drop();
  }, [active]);
  const doRoll = () => {
    asked.answer();
    onChange(rollsPatch(rollAbilitySets(rollDie)));
  };
  return { asked, doRoll };
}

/** The six rolls, as empty boxes until the dice are rolled. */
export function RollBoxes({ state }: { state: AbilityState }) {
  const rolls = state.rolls;
  return (
    <ol className="ab-rolls" aria-label="Your rolls">
      {Array.from({ length: ABILITY_ORDER.length }, (_, i) => {
        const r = rolls?.[i];
        return (
          <li key={i} className="ab-roll">
            <span className="b-sr">Roll {i + 1}</span>{" "}
            {r ? (
              <>
                <Dice roll={r} /> <span className="ab-roll-total">= {r.total}</span>
              </>
            ) : (
              <>
                <span aria-hidden="true">{"\u2014"}</span>
                <span className="b-sr">not rolled yet</span>
              </>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function Dice({ roll }: { roll: AbilityRoll }) {
  return (
    <span className="ab-dice">
      {roll.dice.map((d, i) => (
        <span
          key={i}
          className={i === roll.droppedIndex ? "ab-die ab-dropped" : "ab-die"}
        >
          {d}
          {i === roll.droppedIndex && <span className="b-sr"> (dropped)</span>}
        </span>
      ))}
    </span>
  );
}

/** The control for one ability (in its column on the sheet, or its row in the coach), for the chosen method. */
export function AbilityControl({
  state,
  index,
  onChange,
  onPreview,
}: {
  state: AbilityState;
  index: number;
  onChange: OnChange;
  /** Called with what the hovered or focused "+" would change, or null when it is left. */
  onPreview?: (patch: ParamPatch | null) => void;
}) {
  const name = abilityName(ABILITY_ORDER[index]!);
  switch (state.method) {
    case "pointBuy": {
      const patchFor = (delta: number) => pointBuyPatch(state.pointBuy.map((v, i) => (i === index ? v + delta : v)));
      const set = (delta: number) => onChange(patchFor(delta));
      return (
        <span className="ab-ctl ab-steps" role="group" aria-label={name}>
          <button
            type="button"
            className="b-btn ab-step"
            aria-label={`Decrease ${name}`}
            disabled={!canLowerPointBuy(state.pointBuy, index)}
            onClick={() => set(-1)}
          >
            {"−"}
          </button>
          <span className="ab-base">
            <span className="sr-only">base </span>
            {state.pointBuy[index]}
          </span>
          <button
            type="button"
            className="b-btn ab-step"
            aria-label={`Increase ${name}`}
            disabled={!canRaisePointBuy(state.pointBuy, index)}
            onClick={() => set(1)}
            onMouseEnter={() => onPreview?.(patchFor(1))}
            onMouseLeave={() => onPreview?.(null)}
            onFocus={() => onPreview?.(patchFor(1))}
            onBlur={() => onPreview?.(null)}
          >
            +
          </button>
        </span>
      );
    }
    case "standardArray":
      return (
        <select
          className="ab-ctl ab-select"
          aria-label={`${name} base score`}
          value={state.standardArray[index] ?? ""}
          onChange={(e) =>
            onChange(
              standardArrayPatch(
                assignWithSwap(
                  state.standardArray,
                  index,
                  e.target.value === "" ? null : Number(e.target.value),
                ),
              ),
            )
          }
        >
          <option value="">{"—"}</option>
          {STANDARD_ARRAY.map((v) =>
            // Offer only values not taken by another ability (the values are all distinct).
            state.standardArray.some((a, j) => j !== index && a === v) ? null : (
              <option key={v} value={v}>
                {v}
              </option>
            ),
          )}
        </select>
      );
    case "roll": {
      const rolls = state.rolls;
      if (!rolls) return <span className="b-quiet ab-ctl ab-wait">Roll first</span>;
      return (
        <select
          className="ab-ctl ab-select"
          aria-label={`${name} base score`}
          value={state.rollAssign[index] ?? ""}
          onChange={(e) =>
            onChange(
              rollAssignPatch(
                assignWithSwap(
                  state.rollAssign,
                  index,
                  e.target.value === "" ? null : Number(e.target.value),
                ),
              ),
            )
          }
        >
          <option value="">{"—"}</option>
          {rolls.map((r, i) =>
            // Offer only rolls not taken by another ability (by roll index: two rolls can share a total).
            state.rollAssign.some((a, j) => j !== index && a === i) ? null : (
              <option key={i} value={i}>
                {`${r.total} (roll ${i + 1})`}
              </option>
            ),
          )}
        </select>
      );
    }
    case "manual":
      return (
        <ManualInput
          name={name}
          value={state.manual[index] ?? null}
          onCommit={(v) =>
            onChange(
              manualPatch(state.manual.map((x, i) => (i === index ? v : x))),
            )
          }
        />
      );
  }
}

/** Keeps what is typed, but only a valid whole number 1 to 20 is saved (anything else clears that ability). */
function ManualInput({
  name,
  value,
  onCommit,
}: {
  name: string;
  value: number | null;
  onCommit: (v: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? "" : String(value));
  useEffect(() => {
    // Follow the draft when it changes from outside (Start again, another tab) but not while the typed text already means the same.
    setText((t) => {
      const typed =
        t.trim() !== "" &&
        /^\d+$/.test(t.trim()) &&
        isValidManualScore(Number(t))
          ? Number(t)
          : null;
      return typed === value ? t : value === null ? "" : String(value);
    });
  }, [value]);
  const invalid =
    text.trim() !== "" &&
    !(/^\d+$/.test(text.trim()) && isValidManualScore(Number(text)));
  const errId = useId();
  return (
    <>
      <input
        className="ab-ctl ab-input"
        aria-invalid={invalid}
        aria-describedby={invalid ? errId : undefined}
        type="number"
        inputMode="numeric"
        min={1}
        max={20}
        step={1}
        aria-label={`${name} base score, 1 to 20`}
        value={text}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          onCommit(
            /^\d+$/.test(t.trim()) && isValidManualScore(Number(t))
              ? Number(t)
              : null,
          );
        }}
      />
      {invalid && (
        <span id={errId} className="ab-error" role="status">
          Whole number 1{"\u2013"}20
        </span>
      )}
    </>
  );
}
