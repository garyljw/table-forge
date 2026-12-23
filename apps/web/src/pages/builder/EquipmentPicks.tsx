import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { describeEntry, itemDetailLine, itemStatLine, optionPick, parseTypedRoll, rollOnDice, rowText, dieRange, type RollTableData, type CheckedGroup, type CheckedSlot, type EquipmentData, type EquipmentPick, type StartingEquipment } from "@table-forge/core";
import type { BackgroundEquipmentEntry, EquipmentTable } from "@table-forge/shared";
import { alsoGet, groupTitles, isQuestion, namedQuestion, positionLabel, problemTexts, questionKind } from "../builderEquipment.js";
import { STEP_OF_ROLE } from "../builderSheet.js";
import { RollAgain, useAskAgain } from "./Confirm.js";
import { STEP_CLASS } from "./StepBar.js";
import { rollDie } from "./AbilityInputs.js";
import type { Figures } from "./figures.js";
import { GearButton, ItemText } from "./GearButton.js";
import { Unfold } from "./Picker.js";
import { equipmentQuestions } from "./questions.js";
import { keepInPlace } from "./reveal.js";

/** The sub-picks of a group as stored, read back from its checked slots (so what the player sees is what is kept). */
const subsOf = (c: CheckedGroup): EquipmentPick["subs"] => c.slots.flatMap((s) => s.picks.map((p) => ({ slot: s.index, value: p.value, at: p.at })));

/** The group's pick with the chosen option's `n`th pick of one entry set to `value` ("" puts it back). Each pick keeps the position it was made in. */
function withSub(c: CheckedGroup, s: CheckedSlot, n: number, value: string): EquipmentPick {
  const mine = s.picks.filter((p) => p.at !== n).map((p) => ({ slot: s.index, value: p.value, at: p.at }));
  if (value !== "") mine.push({ slot: s.index, value, at: n });
  return { option: c.option, subs: [...subsOf(c).filter((x) => x.slot !== s.index), ...mine.sort((a, b) => a.at - b.at), ...c.kept] };
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

interface Ctx {
  data: EquipmentData;
  compact: boolean;
  figures: Figures;
}

/**
 * One item as a row or button shows it: its name, then what this character would get from it (a weapon's attack, armour's Armour Class),
 * or its own stat line while that cannot be worked out. `pick` is the group's pick that would give the item; null when it cannot be picked.
 */
function ItemWords({ name, itemRef, itemId, groupId, pick, ctx }: { name: string; itemRef: EquipmentTable | null; itemId: string | null; groupId: string; pick: EquipmentPick | null; ctx: Ctx }) {
  const figure = pick ? ctx.figures.pick(groupId, pick, itemRef, itemId) : null;
  const weapon = itemRef === "weapons" ? ctx.data.weapons?.find((w) => w.id === itemId) : undefined;
  // A small button has room for the figures only.
  const stats = ctx.compact ? itemStatLine(itemRef, itemId, ctx.data) : itemDetailLine(itemRef, itemId, ctx.data);
  return <ItemText name={name} figure={figure} stats={stats} weapon={weapon} compact={ctx.compact} />;
}

/**
 * The Equipment step: one question per starting-equipment group that asks for something (with the coach hidden, one short line of buttons
 * each). Options are toggle buttons (press again to put back); one that needs training the character lacks is unavailable, with the reason.
 * A chosen option that needs picks (a weapon, an instrument, one of a group of focuses) lists them under the options. Invalid picks stay on
 * screen with a message and are never removed. What is given without any choosing is one line at the end.
 */
export function EquipmentPicks({
  equipment,
  data,
  compact,
  figures,
  onChange,
  onPreview,
}: {
  equipment: StartingEquipment;
  data: EquipmentData;
  /** For an experienced player, on the sheet: no questions, and everything stays open. */
  compact: boolean;
  figures: Figures;
  onChange: (groupId: string, pick: EquipmentPick) => void;
  onPreview?: (groupId: string, pick: EquipmentPick | null) => void;
}) {
  const titles = groupTitles(equipment.groups, data);
  const asked = equipment.groups.filter((c) => isQuestion(c, data));
  const questions = equipmentQuestions(asked.map((c) => ({ kind: questionKind(c, data), named: namedQuestion(c, data) })));
  const also = [...alsoGet(equipment.groups, data), ...equipment.gold.map((g) => `${g.gp} gp`)];
  return (
    <>
      {asked.map((c, i) => (
        <Group key={c.group.id} title={titles.get(c.group.id)!} question={questions[i]!} c={c} ctx={{ data, compact, figures }} onChange={(p) => onChange(c.group.id, p)} onPreview={onPreview ? (p) => onPreview(c.group.id, p) : undefined} />
      ))}
      {also.length > 0 && (
        <p className="eq-also">
          You {asked.length > 0 ? "also " : ""}get: {also.join(", ")}.
        </p>
      )}
    </>
  );
}

function Group({ title, question, c, ctx, onChange, onPreview }: { title: string; question: string; c: CheckedGroup; ctx: Ctx; onChange: (p: EquipmentPick) => void; onPreview?: (p: EquipmentPick | null) => void }) {
  const { data, compact } = ctx;
  const { group } = c;
  const single = group.options.length === 1;
  const problems = problemTexts(c);
  const asks = (s: CheckedSlot) => s.slot.type === "pick" || s.slot.type === "tool" || s.slot.type === "roll";
  const subs =
    c.option !== null && c.slots.some(asks) ? (
      <div className="eq-picks">
        {c.slots.filter(asks).map((s) => (
          <SubPicks key={`${c.option}:${s.index}`} c={c} s={s} ctx={ctx} onChange={onChange} onPreview={onPreview} />
        ))}
      </div>
    ) : null;
  /** The entries of one option, each with what it would give. */
  const words = (i: number, pick: EquipmentPick | null) =>
    group.options[i]!.entries.map((e: BackgroundEquipmentEntry, k) => {
      const item = e.kind === "item" ? e : null;
      return <ItemWords key={k} name={capital(describeEntry(e, data))} itemRef={item?.ref ?? null} itemId={item?.itemId ?? null} groupId={group.id} pick={pick} ctx={ctx} />;
    });
  return (
    <div className={`eq-q ${STEP_CLASS[STEP_OF_ROLE[group.role]]}`} role="group" aria-label={title} data-todo={`group:${group.id}`} tabIndex={-1}>
      {compact ? (
        <h3 className="eq-label">{title}</h3>
      ) : (
        <div className="eq-head">
          <h3 className="eq-ask">{question}</h3>
          <p className="eq-from">
            {group.ownerName}
            {/* Its room is always kept, so that answering rewraps nothing. */}
            <span className="eq-tick" style={c.complete ? undefined : { visibility: "hidden" }}>
              {" "}
              <span aria-hidden="true">✓</span>
              <span className="sr-only">chosen</span>
            </span>
          </p>
        </div>
      )}
      <div className="eq-body">
        {!single && (
          <div className={compact ? "b-names" : "eq-rows"}>
            {group.options.map((_, i) => {
              const on = c.option === i;
              const a = c.availability[i]!;
              const disabled = !on && !a.available;
              const next = optionPick(c, on ? null : i, data);
              const bad = on && !a.available;
              const gives = !a.available ? null : on ? { option: i, subs: [...subsOf(c), ...c.kept] } : next;
              return (
                <GearButton
                  key={i}
                  compact={compact}
                  pressed={on}
                  bad={bad}
                  disabled={disabled}
                  onPress={() => {
                    onChange(next);
                    onPreview?.(null);
                  }}
                  onPoint={(at) => onPreview?.(at ? next : null)}
                >
                  {words(i, gives)}
                  {!a.available && <span className="eq-why">Needs training in {a.missing.join(" or ")}</span>}
                </GearButton>
              );
            })}
          </div>
        )}
        {/* A group with nothing to choose between is here only for its picks, or because something is wrong with it. */}
        {single && !subs && <p className="eq-fixed">You get: {words(0, null)}</p>}
        <Unfold>{subs}</Unfold>
        {problems.length > 0 && (
          <ul className="tool-problems" role="alert">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** What one entry of the chosen option asks for: weapons, instruments, a focus, a roll, or the tool that follows the Background pick (optional change). */
function SubPicks({ c, s, ctx, onChange, onPreview }: { c: CheckedGroup; s: CheckedSlot; ctx: Ctx; onChange: (p: EquipmentPick) => void; onPreview?: (p: EquipmentPick | null) => void }) {
  const { data, compact } = ctx;
  const slot = s.slot;
  const set = (n: number, value: string) => {
    onChange(withSub(c, s, n, value));
    onPreview?.(null);
  };
  const preview = (n: number, value: string | null) => onPreview?.(value === null ? null : withSub(c, s, n, value));
  if (slot.type === "roll") return <TableRoll table={slot.table} failed={slot.failed} label={slot.label} value={s.picks[0]?.value ?? null} valid={s.picks[0]?.valid ?? false} onSet={(value) => set(0, value)} />;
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
    const kindOf = (value: string) => (slot.of === "weapon" ? data.weapons?.find((w) => w.id === value)?.kind : undefined);
    const split = options.some((o) => kindOf(o.value) === "melee") && options.some((o) => kindOf(o.value) === "ranged");
    const entry = c.group.options[c.option!]!.entries[s.index]!;
    return (
      <>
        {Array.from({ length: slot.count }, (_, n) => {
          const picked = s.picks.find((p) => p.at === n);
          const row = (o: { value: string; label: string }): Row => ({
            value: o.value,
            words: <ItemWords name={o.label} itemRef={slot.of === "weapon" ? "weapons" : null} itemId={o.value} groupId={c.group.id} pick={withSub(c, s, n, o.value)} ctx={ctx} />,
          });
          const sections: Section[] = split
            ? [
                { heading: "Melee", rows: options.filter((o) => kindOf(o.value) === "melee").map(row) },
                { heading: "Ranged", rows: options.filter((o) => kindOf(o.value) === "ranged").map(row) },
              ]
            : [{ rows: options.map(row) }];
          if (picked && !picked.valid) sections.unshift({ rows: [{ value: picked.value, words: <span className="eq-item">{picked.label} (not available any more)</span>, bad: true }] });
          return <PickList key={n} label={positionLabel(entry, slot, n)} sections={sections} picked={picked?.value ?? null} folds={!compact && (picked?.valid ?? false)} compact={compact} onSet={(value) => set(n, value)} onPreview={onPreview && ((value) => preview(n, value))} />;
        })}
      </>
    );
  }
  if (slot.type === "tool") {
    const picked = s.picks.find((p) => p.at === 0);
    if (slot.options.length === 0 && !picked) {
      return <p className="b-quiet">{slot.background ? `${slot.background} comes from your Background pick.` : "This item is the tool you pick in the Background step."}</p>;
    }
    const plain = (value: string, text: string, bad?: boolean): Row => ({ value, words: <span className="eq-item">{text}</span>, bad });
    const rows = [plain("", slot.background ? `${slot.background} (your Background pick)` : "Use the Background step's pick"), ...slot.options.map((o) => plain(o.value, o.label))];
    if (picked && !picked.valid) rows.unshift(plain(picked.value, `${picked.label} (not available any more)`, true));
    const label = slot.background ? `${slot.background} comes from your Background pick. Use another tool?` : "Not picked in the Background step yet. Pick the tool here instead?";
    return <PickList label={compact ? "Tool" : label} sections={[{ rows }]} picked={picked?.value ?? ""} fallback="" folds={!compact && (picked?.valid ?? true)} compact={compact} onSet={(value) => set(0, value)} onPreview={onPreview && ((value) => preview(0, value))} />;
  }
  return null;
}

interface Row {
  value: string;
  words: ReactNode;
  bad?: boolean;
}
interface Section {
  heading?: string;
  rows: Row[];
}

/**
 * A list to pick one thing from. The picked row is pressed, and pressing it again puts it back (to `fallback`, where there is one). With
 * `folds`, only the picked row shows, with a button to see the others again. The row or button pressed stays where it is on the screen.
 */
function PickList({ label, sections, picked, fallback, folds, compact, onSet, onPreview }: { label: string; sections: Section[]; picked: string | null; fallback?: string; folds: boolean; compact: boolean; onSet: (value: string) => void; onPreview?: (value: string | null) => void }) {
  const headId = useId();
  const [asked, setAsked] = useState(false);
  // A new pick folds the list again.
  const [last, setLast] = useState(picked);
  if (last !== picked) {
    setLast(picked);
    setAsked(false);
  }
  const folded = folds && !asked;
  /** The row just pressed, and where it was: the fold must not take it from under the pointer. */
  const held = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const at = held.current;
    held.current = null;
    if (at) keepInPlace(at.el, { top: at.top });
  });
  const button = (r: Row) => {
    const on = r.value === picked;
    return (
      <GearButton
        compact={compact}
        pressed={on}
        bad={r.bad}
        onPress={(e) => {
          if (on && r.value === fallback) return;
          held.current = { el: e.currentTarget, top: e.currentTarget.getBoundingClientRect().top };
          onSet(on ? (fallback ?? "") : r.value);
        }}
        onPoint={(at) => (at ? !on && onPreview?.(r.value) : onPreview?.(null))}
      >
        {r.words}
      </GearButton>
    );
  };
  return (
    <div className={`eq-list${folds ? " can-fold" : ""}`} role="group" aria-labelledby={headId}>
      <h4 id={headId} className="eq-list-head">
        {label}
      </h4>
      {sections.map((section, k) => {
        const heading = section.heading && (
          <Shown open={!folded}>
            <h5 className="eq-kind">{section.heading}</h5>
          </Shown>
        );
        if (compact) {
          return (
            <div key={k} className="b-names">
              {section.heading && <h5 className="eq-kind">{section.heading}</h5>}
              {section.rows.map((r) => (
                <span key={r.value} className="eq-one">
                  {button(r)}
                </span>
              ))}
            </div>
          );
        }
        return (
          <div key={k}>
            {heading}
            {section.rows.map((r) => (
              <Shown key={r.value} open={!folded || r.value === picked}>
                <div className="b-row">
                  {button(r)}
                  {folds && r.value === picked && (
                    <button
                      type="button"
                      className="b-more-btn eq-change"
                      aria-expanded={asked}
                      aria-label={`${asked ? "Hide the other choices for" : "Change"} ${label.toLowerCase()}`}
                      onClick={(e) => {
                        const b = e.currentTarget;
                        held.current = { el: b, top: b.getBoundingClientRect().top };
                        setAsked(!asked);
                        // The picked row is already showing, so it can take focus before the others come back.
                        if (!asked) b.parentElement?.querySelector<HTMLElement>("[aria-pressed]")?.focus({ preventScroll: true });
                      }}
                    >
                      {asked ? "Less" : "Change"}
                    </button>
                  )}
                </div>
              </Shown>
            ))}
          </div>
        );
      })}
    </div>
  );
}

/** Part of a list that folds away (out of reach while folded), and back, as one movement. */
function Shown({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className={`b-fold${open ? " is-open" : ""}`}>
      <div inert={!open}>{children}</div>
    </div>
  );
}

/**
 * A roll on a table, in one quiet block: roll it here, or unfold the field and type in a real roll. The number is what is kept (`value`, null
 * for none yet; `valid` when the table's die can give it); the words come from the table. `offer` is said while there is no roll, `say` words
 * the result. With `onClear`, a button (`clearLabel`) takes the roll away again.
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
  offer,
  say,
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
  offer?: string;
  say?: (text: string) => ReactNode;
}) {
  const typedId = useId();
  const errId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const asked = useAskAgain();
  const rowRef = useRef<HTMLDivElement>(null);
  const rollRef = useRef<HTMLButtonElement>(null);
  const typeRef = useRef<HTMLButtonElement>(null);
  const failedRef = useRef<HTMLParagraphElement>(null);
  const cleared = useRef(false);
  // The clear button goes away with the roll, so focus moves to the button that rolls (or, when the table failed to load, to that message).
  useEffect(() => {
    if (!cleared.current || value !== null) return;
    cleared.current = false;
    (rollRef.current ?? failedRef.current)?.focus();
  }, [value]);
  // The words above the buttons change with a roll: the buttons stay where they are.
  const stay = () => rowRef.current && keepInPlace(rowRef.current);
  const clearButton = onClear && value !== null && (
    <button
      type="button"
      className="b-btn roll-quiet"
      onClick={() => {
        stay();
        cleared.current = true;
        asked.drop();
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
        {clearButton && <div className="roll-row">{clearButton}</div>}
      </div>
    ) : (
      <p className="b-quiet">Loading the list of {label}{"\u2026"}</p>
    );
  }
  const { min, max } = dieRange(table.dice);
  const die = table.dice;
  const roll = () => {
    stay();
    asked.answer();
    setError(null);
    setTyping(false);
    onSet(String(rollOnDice(die, rollDie)));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = parseTypedRoll(die, text);
    if (n === null) {
      setError(`Type a whole number from ${min} to ${max}.`);
      return;
    }
    stay();
    setError(null);
    setText("");
    setTyping(false);
    // An open question is answered, which takes focus to "Roll again"; otherwise it goes back to the button that unfolded the field.
    if (asked.confirming) asked.answer();
    else typeRef.current?.focus({ preventScroll: true });
    onSet(String(n));
  };
  // A row with no text still counts: it shows under the entry's own label.
  const got = value !== null && valid ? (rowText(table, Number(value)) ?? emptyRow) : null;
  return (
    <div className="table-roll">
      {/* Always there, so that the first result is announced. */}
      <p className="roll-result" aria-live="polite">
        {got === null ? (
          offer
        ) : say ? (
          say(got)
        ) : (
          <>
            You rolled {value}: <strong>{got}</strong>
          </>
        )}
      </p>
      <div ref={rowRef} className="roll-row">
        {value === null ? (
          <button type="button" ref={rollRef} className="b-btn" onClick={roll}>
            Roll {die}
          </button>
        ) : (
          <RollAgain asked={asked} question="Clear roll?" onYes={roll} />
        )}
        <button type="button" ref={typeRef} className="b-btn roll-quiet" aria-expanded={typing} onClick={() => setTyping(!typing)}>
          Type a roll
        </button>
        {clearButton}
      </div>
      <Unfold>
        {typing ? (
          <form className="roll-typed" onSubmit={submit} noValidate>
            <label htmlFor={typedId}>
              Or type in your own roll ({min} to {max})
            </label>
            <input id={typedId} type="text" inputMode="numeric" autoComplete="off" value={text} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="b-btn">
              Use this roll
            </button>
            {error && (
              <p id={errId} className="ab-error" role="alert">
                {error}
              </p>
            )}
          </form>
        ) : null}
      </Unfold>
    </div>
  );
}
