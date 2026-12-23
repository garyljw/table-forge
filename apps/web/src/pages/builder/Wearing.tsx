import { useId, useRef, useState } from "react";
import { armorStatLine, isTwoHanded, weaponDetailLine, weaponStatLine, type ArmorStats, type Hands, type OwnedWeapon, type Wearables, type Wearing, type WearingChoice } from "@table-forge/core";
import type { SheetEntry } from "../builderSheet.js";
import type { Figures, Hand } from "./figures.js";
import { GearButton, ItemText } from "./GearButton.js";
import { Unfold } from "./Picker.js";
import { keepInPlace } from "./reveal.js";

/** Messages (warnings and notes) about what is worn, shown calmly: a warning has a ⚠ and a note is muted. */
export function AcMessages({ messages }: { messages: NonNullable<SheetEntry["messages"]> }) {
  if (messages.length === 0) return null;
  return (
    <ul className="ac-messages">
      {messages.map((m) => (
        <li key={`${m.code}:${m.text}`} className={m.kind === "warning" ? "ac-warn" : "ac-note"}>
          {m.kind === "warning" && <span aria-hidden="true">⚠ </span>}
          {m.kind === "warning" && <span className="sr-only">Warning: </span>}
          {m.text}
        </li>
      ))}
    </ul>
  );
}

/** The shield option's wording: "Shield · +2 AC" when the record is just called "Shield", otherwise "<name> — <stat line>". */
export function shieldLabel(shield: { name: string; stats?: ArmorStats | null }): string {
  if (!shield.stats) return shield.name;
  const line = armorStatLine(shield.stats);
  return shield.name.trim().toLowerCase() === "shield" ? line : `${shield.name} — ${line}`;
}

/** What the character owns that can be worn or held, what is in effect, and how to change it. */
export interface Gear {
  owned: Wearables;
  weapons: readonly OwnedWeapon[];
  wearing: Wearing;
  hands: Hands;
  weaponsFailed: boolean;
  figures: Figures;
  onChange: (patch: Partial<WearingChoice>) => void;
  onPreview?: (patch: Partial<WearingChoice> | null) => void;
}

/** The off-hand option for the shield (never a weapon record's id). */
const SHIELD_VALUE = "__shield";

interface Option {
  value: string;
  name: string;
  patch: Partial<WearingChoice>;
  /** The weapon whose attack is the option's figure. */
  weapon?: OwnedWeapon;
  hand?: Hand;
  /** The option is about Armour Class (armour or a shield, worn or given up). */
  ac?: boolean;
  /** What it says while there is no figure. */
  stats?: ArmorStats | null;
}

interface Choice {
  label: string;
  options: Option[];
  selected: string;
  disabled?: boolean;
  /** Why the choice stands as it does. */
  note?: string;
}

/** The choices of what to wear and hold, from what is owned: the armour, each hand, and the shield by itself. */
function choicesOf({ owned, weapons, wearing, hands }: Gear) {
  const shield = owned.shields[0] ?? null;
  // While the weapon list is not there, only the shield can be chosen.
  const listed = hands.resolved ? weapons : [];
  // Only a picked two-handed weapon locks the off hand. A filled-in one gives way to whatever is chosen there.
  const bothHands = isTwoHanded(hands.main?.record ?? null) ? hands.main : null;
  const locked = bothHands !== null && hands.mainChosen;
  const offWeapons = listed.filter((w) => !isTwoHanded(w.record) && w.quantity > (hands.main?.id === w.id ? 1 : 0));
  // A weapon or Empty is stored as the off-hand pick alone (it keeps the shield off by itself). While the hands are unresolved, Empty only
  // puts the shield down, so a stored off-hand weapon is not lost.
  const setOff = (value: string): Partial<WearingChoice> => (value === SHIELD_VALUE ? { shield: true, off: null } : hands.resolved ? { shield: null, off: value } : { shield: false });
  const held = (w: OwnedWeapon, hand: Hand): Option => ({ value: w.id, name: w.name, patch: hand === "main" ? { main: w.id } : setOff(w.id), weapon: w, hand });
  const holding = bothHands ? `Both hands are on the ${bothHands.name}.` : undefined;

  const armor: Choice | null =
    owned.armors.length > 0
      ? { label: "Armour", options: [{ value: "none", name: "None", patch: { armorId: "none" }, ac: true }, ...owned.armors.map((a) => ({ value: a.id, name: a.name, patch: { armorId: a.id }, ac: true, stats: a.stats }))], selected: wearing.armor?.id ?? "none" }
      : null;
  const main: Choice | null = listed.length > 0 ? { label: "Main hand", options: [{ value: "none", name: "Empty", patch: { main: "none" } }, ...listed.map((w) => held(w, "main"))], selected: hands.main?.id ?? "none" } : null;
  const off: Choice | null =
    shield || listed.length > 0
      ? {
          label: "Off hand",
          options: [{ value: "none", name: "Empty", patch: setOff("none"), ac: shield !== null }, ...offWeapons.map((w) => held(w, "off")), ...(shield ? [{ value: SHIELD_VALUE, name: shieldLabel(shield), patch: setOff(SHIELD_VALUE), ac: true }] : [])],
          selected: bothHands ? "none" : wearing.shield ? SHIELD_VALUE : (hands.off?.id ?? "none"),
          disabled: locked,
          note: holding && `${holding}${!locked && (shield || offWeapons.length > 0) ? " Choose something here to put it away." : ""}`,
        }
      : null;
  const carry: Choice | null = shield
    ? {
        label: "Shield",
        options: [
          { value: "yes", name: "Carried", patch: setOff(SHIELD_VALUE), ac: true },
          { value: "no", name: "Not carried", patch: setOff("none"), ac: true },
        ],
        selected: wearing.shield ? "yes" : "no",
        disabled: locked,
        note: locked ? holding : undefined,
      }
    : null;
  // The shield was left off only because no weapon leaves a hand free for it.
  const shieldLeftOff = shield !== null && !wearing.shield && listed.length > 0 && listed.every((w) => isTwoHanded(w.record));
  return { armor, main, off, carry, shieldLeftOff };
}

/**
 * One choice as a group of buttons. Pointing at one previews it (when there is a preview) unless it is already in effect; pressing it picks
 * it, and it stays where it is on the screen. The one in effect, and a disabled group, do neither (so a filled-in choice is not pinned).
 */
function ChoiceList({ choice, gear, compact }: { choice: Choice; gear: Gear; compact: boolean }) {
  const id = useId();
  const noteId = choice.note ? `${id}-note` : undefined;
  const buttons = choice.options.map((o) => {
    const on = o.value === choice.selected;
    // A locked choice would not come about, so it has no figure to promise.
    const figure = !choice.disabled && (o.weapon || o.ac) ? gear.figures.worn(o.patch, o.weapon && { id: o.weapon.id, hand: o.hand! }) : null;
    const record = o.weapon?.record;
    const stats = record ? (compact ? weaponStatLine(record) : weaponDetailLine(record)) : o.stats ? armorStatLine(o.stats) : null;
    return (
      <GearButton
        key={o.value}
        compact={compact}
        pressed={on}
        disabled={choice.disabled}
        describedBy={noteId}
        onPress={(e) => {
          if (!on) {
            keepInPlace(e.currentTarget);
            gear.onChange(o.patch);
          }
          gear.onPreview?.(null);
        }}
        onPoint={(at) => (at ? !on && gear.onPreview?.(o.patch) : gear.onPreview?.(null))}
      >
        <ItemText name={o.name} figure={figure} stats={stats} weapon={record} compact={compact} />
      </GearButton>
    );
  });
  return (
    <div className="eq-list" role="group" aria-labelledby={id} aria-describedby={noteId}>
      <h4 id={id} className="eq-list-head">
        {choice.label}
      </h4>
      <div className={compact ? "b-names" : "eq-rows"}>{buttons}</div>
      {choice.note && (
        <p id={noteId} className="b-quiet eq-note">
          {choice.note}
        </p>
      )}
    </div>
  );
}

function WeaponsMissing({ gear }: { gear: Gear }) {
  if (gear.hands.resolved || gear.weapons.length === 0) return null;
  return <p className="b-quiet eq-note">{gear.weaponsFailed ? "Your weapons could not be loaded. Reload the page to try again." : "Your weapons are still loading."}</p>;
}

function Unwearable({ gear }: { gear: Gear }) {
  if (gear.owned.unknown.length === 0) return null;
  return <p className="b-quiet eq-note">{gear.owned.unknown.join(", ")} cannot be worn yet: its details are not loaded.</p>;
}

export const hasGear = ({ owned, weapons }: Pick<Gear, "owned" | "weapons">) => owned.armors.length + owned.shields.length + owned.unknown.length + weapons.length > 0;

const joinAnd = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** What is in effect, in one sentence: the armour, the main hand, then the off hand. */
function summaryOf({ wearing, hands }: Gear): string {
  const chosen = wearing.armorChosen || wearing.shieldChosen || hands.mainChosen || hands.offChosen;
  const both = isTwoHanded(hands.main?.record ?? null);
  const main = hands.main?.name;
  const off = both ? undefined : (wearing.shield?.name ?? hands.off?.name);
  const held = hands.main && hands.off && !wearing.shield && hands.main.id === hands.off.id ? [`2 × ${main}`] : [main, off];
  const all = [wearing.armor?.name, ...held].filter((x): x is string => x !== undefined);
  return `${chosen ? "Your choice" : "Chosen for you"}: ${all.length > 0 ? joinAnd(all) : "nothing worn or held"}.`;
}

/** Room kept below open choices at the end of the step: a pick can reword what is above them, and the page needs somewhere to scroll to keep the row in place. */
const SPARE = 48;

/**
 * "What you're wearing and holding", in the coach and on a phone: one sentence, and a button that unfolds the choices. Nothing here blocks
 * anything; it does not affect whether the Equipment step is done. Until the player picks, the choice is filled in for them.
 */
export function WearingLine({ gear, ac, showAc, last }: { gear: Gear; ac: SheetEntry | undefined; /** On a phone the sheet is out of sight. */ showAc: boolean; /** Nothing follows it in the step. */ last: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  /** Room kept under the choices as they fold away, so that the button pressed is not pulled down with the end of the page. */
  const [room, setRoom] = useState(0);
  if (!hasGear(gear)) return null;
  const spare = last ? SPARE : 0;
  const { armor, main, off, shieldLeftOff } = choicesOf(gear);
  const chosen = gear.wearing.armorChosen || gear.wearing.shieldChosen || gear.hands.mainChosen || gear.hands.offChosen;
  const toggle = () => {
    let short = 0;
    if (open) {
      const fold = root.current?.querySelector<HTMLElement>(".pick-fold");
      const body = root.current?.closest<HTMLElement>(".coach-body");
      const scroller = body && getComputedStyle(body).overflowY === "auto" ? body : document.documentElement;
      short = Math.max(0, scroller.scrollTop + scroller.clientHeight - (scroller.scrollHeight - (fold?.offsetHeight ?? 0) - spare));
    }
    setRoom(short);
    setOpen(!open);
  };
  return (
    <section ref={root} className="eq-wear" aria-label="What you're wearing and holding">
      <div className="eq-wear-line">
        <div>
          <h3 className="eq-ask">What you&apos;re wearing and holding</h3>
          <p className="eq-summary" aria-live="polite">
            {summaryOf(gear)}
          </p>
          {shieldLeftOff && !chosen && <p className="b-quiet eq-note">Shield left off because your weapons need both hands.</p>}
        </div>
        <button type="button" className="b-btn eq-wear-btn" aria-expanded={open} aria-label={open ? "Done choosing what you wear and hold" : "Change what you wear and hold"} onClick={toggle}>
          {open ? "Done" : "Change"}
        </button>
      </div>
      <Unfold>
        {open ? (
          <div>
            {[armor, main, off].map((c) => c && <ChoiceList key={c.label} choice={c} gear={gear} compact={false} />)}
          </div>
        ) : null}
      </Unfold>
      <WeaponsMissing gear={gear} />
      <Unwearable gear={gear} />
      {showAc && (
        <p className="eq-wear-ac" aria-live="polite">
          Armour Class: <strong>{ac && ac.text !== "—" ? ac.text : "Not recorded."}</strong>
        </p>
      )}
      {ac?.messages && <AcMessages messages={ac.messages} />}
      {(open || room > 0) && <div style={{ height: open ? spare : room }} />}
    </section>
  );
}

/** The sheet's picker under Armour Class: the armour, and whether the shield is carried. */
export function ArmourChoices({ gear }: { gear: Gear }) {
  const { armor, carry } = choicesOf(gear);
  return (
    <div className="eq-worn">
      {armor && <ChoiceList choice={armor} gear={gear} compact />}
      {carry && <ChoiceList choice={carry} gear={gear} compact />}
      <Unwearable gear={gear} />
    </div>
  );
}

/** The sheet's picker in the Attacks box: what is in each hand. */
export function HandChoices({ gear }: { gear: Gear }) {
  const { main, off } = choicesOf(gear);
  return (
    <div className="eq-worn">
      {main && <ChoiceList choice={main} gear={gear} compact />}
      {off && <ChoiceList choice={off} gear={gear} compact />}
      <WeaponsMissing gear={gear} />
    </div>
  );
}

/** The sheet's line under Armour Class: "Chain mail + Shield", or "No armour". Null when nothing owned goes there. */
export function wornLine({ owned, wearing }: Pick<Gear, "owned" | "wearing">): string | null {
  if (owned.armors.length + owned.shields.length + owned.unknown.length === 0) return null;
  return [wearing.armor?.name ?? "No armour", wearing.shield?.name].filter(Boolean).join(" + ");
}
