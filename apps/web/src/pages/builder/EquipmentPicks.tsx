import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { describeEntry, itemDetailLine, optionPick, parseTypedRoll, rollOnDice, rowText, dieRange, type RollTableData, type CheckedGroup, type CheckedSlot, type EquipmentData, type EquipmentPick, type StartingEquipment } from "@table-forge/core";
import type { BackgroundEquipmentEntry } from "@table-forge/shared";
import { groupTitles, problemTexts } from "../builderEquipment.js";
import { STEP_OF_ROLE } from "../builderSheet.js";
import { STEP_CLASS } from "./StepBar.js";
import { rollDie } from "./AbilityInputs.js";

/** The sub-picks of a group as stored, read back from its checked slots (so what the player sees is what is kept). */
const subsOf = (c: CheckedGroup): EquipmentPick["subs"] => c.slots.flatMap((s) => s.picks.map((p) => ({ slot: s.index, value: p.value, at: p.at })));

/** The words for an option's entries, each followed by its stat line (a weapon's damage, armour's AC) when its record is loaded. */
function EntryList({ entries, data }: { entries: readonly BackgroundEquipmentEntry[]; data: EquipmentData }) {
  return (
    <>
      {entries.map((e, k) => {
        const stats = e.kind === "item" ? itemDetailLine(e.ref, e.itemId, data) : null;
        return (
          <span key={k}>
            {k > 0 && ", "}
            {describeEntry(e, data)}
            {stats && <span className="eq-stat"> — {stats}</span>}
          </span>
        );
      })}
    </>
  );
}

/**
 * The Equipment step: one section per starting-equipment group, headed with a tag naming where it comes from, in that record's step colour.
 * A group with one option is just listed ("You get"); with several, the options are buttons (click to choose, click again to put back).
 * An option that needs training the character lacks is unavailable, with the reason. A chosen option that needs picks (a weapon, an instrument,
 * one of a group of focuses) shows them right under it. Invalid picks stay on screen with a message and are never removed.
 */
export function EquipmentPicks({
  equipment,
  data,
  onChange,
  onPreview,
}: {
  equipment: StartingEquipment;
  data: EquipmentData;
  onChange: (groupId: string, pick: EquipmentPick) => void;
  onPreview?: (groupId: string, pick: EquipmentPick | null) => void;
}) {
  const titles = groupTitles(equipment.groups, data);
  return (
    <>
      {equipment.groups.map((c) => (
        <Group key={c.group.id} title={titles.get(c.group.id)!} c={c} data={data} onChange={(p) => onChange(c.group.id, p)} onPreview={onPreview ? (p) => onPreview(c.group.id, p) : undefined} />
      ))}
      {equipment.gold.length > 0 && (
        <p className="eq-gold">
          You also get: {equipment.gold.map((g) => `${g.gp} gp (${g.origin.owner})`).join(", ")}.
        </p>
      )}
    </>
  );
}

function Group({ title, c, data, onChange, onPreview }: { title: string; c: CheckedGroup; data: EquipmentData; onChange: (p: EquipmentPick) => void; onPreview?: (p: EquipmentPick | null) => void }) {
  const headId = useId();
  const { group } = c;
  const single = group.options.length === 1;
  const problems = problemTexts(c);
  const text = (i: number) => <EntryList entries={group.options[i]!.entries} data={data} />;
  const subs = (i: number) =>
    c.option === i && c.slots.some((s) => s.slot.type === "pick" || s.slot.type === "tool" || s.slot.type === "roll") ? (
      <div className="eq-subs">
        {c.slots.map((s) => (
          <SubPicks
            key={s.index}
            s={s}
            onSet={(n, value) => {
              // Each pick is kept at the position of the select it was made in.
              const mine = s.picks.filter((p) => p.at !== n).map((p) => ({ slot: s.index, value: p.value, at: p.at }));
              if (value !== "") mine.push({ slot: s.index, value, at: n });
              onChange({ option: i, subs: [...subsOf(c).filter((x) => x.slot !== s.index), ...mine.sort((a, b) => a.at - b.at), ...c.kept] });
            }}
          />
        ))}
      </div>
    ) : null;
  return (
    <div className={`skill-pick ${STEP_CLASS[STEP_OF_ROLE[group.role]]}`} role="group" aria-labelledby={headId} data-todo={`group:${group.id}`} tabIndex={-1}>
      <div className="pick-head">
        <h3 id={headId} className="b-step-title">
          <span className="tag pick-tag">{title}</span>
        </h3>
        <span className="pick-count">{c.complete ? "Chosen ✓" : single ? "Needs your picks" : "Not chosen yet"}</span>
      </div>
      {single ? (
        <>
          <p className="eq-fixed">You get: {text(0)}</p>
          {subs(0)}
        </>
      ) : (
        <>
          <div className="pick-options">
            {group.options.map((_, i) => {
              const on = c.option === i;
              const a = c.availability[i]!;
              const disabled = !on && !a.available;
              const next = optionPick(c, on ? null : i, data);
              const bad = on && !a.available;
              return (
                <button
                  key={i}
                  type="button"
                  className={`b-btn tool-btn pick-btn${bad ? " is-bad" : ""}${disabled ? " is-taken" : ""}`}
                  aria-pressed={on}
                  aria-disabled={disabled || undefined}
                  onClick={() => {
                    if (disabled) return;
                    onChange(next);
                    onPreview?.(null);
                  }}
                  onMouseEnter={() => !disabled && onPreview?.(next)}
                  onMouseLeave={() => onPreview?.(null)}
                  onFocus={() => !disabled && onPreview?.(next)}
                  onBlur={() => onPreview?.(null)}
                >
                  <span className="pick-line">
                    <span className="pick-name">{text(i)}</span>
                  </span>
                  <span className="pick-sub">{!a.available ? `Needs training in ${a.missing.join(" or ")}` : on ? "Chosen" : `Option ${i + 1}`}</span>
                </button>
              );
            })}
          </div>
          {c.option !== null && c.option < group.options.length && subs(c.option)}
        </>
      )}
      {problems.length > 0 && (
        <ul className="tool-problems" role="alert">
          {problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The selects for one entry of the chosen option: weapons, instruments, a focus, or the tool that follows the Background pick (optional change). */
function SubPicks({ s, onSet }: { s: CheckedSlot; onSet: (n: number, value: string) => void }) {
  const id = useId();
  const slot = s.slot;
  if (slot.type === "roll") return <TableRoll table={slot.table} failed={slot.failed} label={slot.label} value={s.picks[0]?.value ?? null} valid={s.picks[0]?.valid ?? false} onSet={(value) => onSet(0, value)} />;
  if (slot.type === "pick") {
    if (slot.options === null && slot.failed) {
      return (
        <p className="b-quiet" role="alert">
          {slot.of === "weapon" ? "The weapons list could not be loaded." : `The list for ${slot.label} could not be loaded.`} Reload the page to try again.
        </p>
      );
    }
    if (slot.options === null) return <p className="b-quiet">Loading the list of {slot.label}{"…"}</p>;
    if (slot.options.length === 0) return <p className="b-quiet">There is nothing to choose from for {slot.label} (the list could not be loaded).</p>;
    const options = slot.options;
    return (
      <>
        {Array.from({ length: slot.count }, (_, n) => {
          const picked = s.picks.find((p) => p.at === n);
          const label = slot.of === "group" ? `${slot.label}: choose one` : slot.count === 1 ? `Choose ${slot.label}` : `${slot.label}: ${n + 1} of ${slot.count}`;
          return (
            <div key={n} className="eq-sub">
              <label htmlFor={`${id}-${n}`}>{label}</label>
              <select id={`${id}-${n}`} value={picked?.value ?? ""} aria-invalid={picked && !picked.valid ? true : undefined} onChange={(e) => onSet(n, e.target.value)}>
                <option value="">Choose{"…"}</option>
                {picked && !picked.valid && <option value={picked.value}>{picked.label} (not available any more)</option>}
                {options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.stats ? `${o.label} — ${o.stats}` : o.label}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </>
    );
  }
  if (slot.type === "tool") {
    const picked = s.picks.find((p) => p.at === 0);
    if (slot.options.length === 0 && !picked) {
      return <p className="b-quiet">{slot.background ? `${slot.background} comes from your Background pick.` : "This item is the tool you pick in the Background step."}</p>;
    }
    return (
      <div className="eq-sub">
        <label htmlFor={id}>{slot.background ? `${slot.background} comes from your Background pick. Use another tool?` : "Not picked in the Background step yet. Pick the tool here instead?"}</label>
        <select id={id} value={picked?.value ?? ""} aria-invalid={picked && !picked.valid ? true : undefined} onChange={(e) => onSet(0, e.target.value)}>
          <option value="">{slot.background ? `${slot.background} (your Background pick)` : "Use the Background step's pick"}</option>
          {picked && !picked.valid && <option value={picked.value}>{picked.label} (not available any more)</option>}
          {slot.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  return null;
}

/**
 * A roll on a table: roll it here or type in a real roll. The number is what is kept (`value`, null for none yet; `valid` when the table's die
 * can give it); the words come from the table. With `onClear`, a button (`clearLabel`) takes the roll away again.
 */
export function TableRoll({
  table,
  failed,
  label,
  emptyRow = label,
  value,
  valid,
  onSet,
  onClear,
  clearLabel,
}: {
  table: RollTableData | null;
  failed: boolean;
  label: string;
  /** What a row with no words is called. */
  emptyRow?: string;
  value: string | null;
  valid: boolean;
  onSet: (value: string) => void;
  onClear?: () => void;
  clearLabel?: string;
}) {
  const typedId = useId();
  const errId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const rollRef = useRef<HTMLButtonElement>(null);
  const failedRef = useRef<HTMLParagraphElement>(null);
  const cleared = useRef(false);
  // The clear button goes away with the roll, so focus moves to the button that rolls (or, when the table failed to load, to that message).
  useEffect(() => {
    if (!cleared.current || value !== null) return;
    cleared.current = false;
    (rollRef.current ?? failedRef.current)?.focus();
  }, [value]);
  useEffect(() => {
    if (confirming) yesRef.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      againRef.current?.focus();
    }
  }, [confirming]);
  const clearButton = onClear && value !== null && (
    <button
      type="button"
      className="b-btn"
      onClick={() => {
        cleared.current = true;
        setConfirming(false);
        setError(null);
        onClear();
      }}
    >
      {clearLabel}
    </button>
  );
  if (table === null) {
    return failed ? (
      <div className="table-roll">
        <p ref={failedRef} tabIndex={-1} className="b-quiet" role="alert">
          The list for {label} could not be loaded. Reload the page to try again.
        </p>
        {clearButton && <div className="ab-toolbar">{clearButton}</div>}
      </div>
    ) : (
      <p className="b-quiet">Loading the list of {label}{"\u2026"}</p>
    );
  }
  const { min, max } = dieRange(table.dice);
  const die = table.dice;
  const roll = () => {
    refocus.current = confirming;
    setConfirming(false);
    setError(null);
    onSet(String(rollOnDice(die, rollDie)));
  };
  const close = () => {
    refocus.current = true;
    setConfirming(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = parseTypedRoll(die, text);
    if (n === null) {
      setError(`Type a whole number from ${min} to ${max}.`);
      return;
    }
    setError(null);
    setText("");
    if (confirming) close();
    onSet(String(n));
  };
  // A row with no text still counts: it shows under the entry's own label.
  const got = value !== null && valid ? (rowText(table, Number(value)) ?? emptyRow) : null;
  return (
    <div className="table-roll">
      <div className="ab-toolbar">
        {value === null ? (
          <button type="button" ref={rollRef} className="b-btn ab-action" onClick={roll}>
            Roll {die}
          </button>
        ) : confirming ? (
          <div
            role="group"
            aria-label="Confirm roll again"
            className="b-reset-confirm ab-action"
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              close();
            }}
          >
            <span>Throw away this result?</span>
            <button type="button" ref={yesRef} className="b-btn b-danger" onClick={roll}>
              Yes, roll again
            </button>
            <button type="button" className="b-btn" onClick={close}>
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" ref={againRef} className="b-btn ab-action" onClick={() => setConfirming(true)}>
            Roll again
          </button>
        )}
        <form className="gold-typed" onSubmit={submit} noValidate>
          <label htmlFor={typedId}>
            Or type in your own roll ({min} to {max})
          </label>{" "}
          <input id={typedId} type="text" inputMode="numeric" autoComplete="off" value={text} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => setText(e.target.value)} />{" "}
          <button type="submit" className="b-btn">
            Use this roll
          </button>
        </form>
        {clearButton}
      </div>
      {error && (
        <p id={errId} className="ab-error" role="alert">
          {error}
        </p>
      )}
      {/* Always there, so that the first result is announced. */}
      <p className="roll-result" aria-live="polite">
        {got !== null && (
          <>
            You rolled {value}: <strong>{got}</strong>
          </>
        )}
      </p>
    </div>
  );
}
