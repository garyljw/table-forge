import { useId, type ReactNode } from "react";
import { armorStatLine, isTwoHanded, weaponDetailLine, type ArmorStats, type Hands, type OwnedWeapon, type Wearables, type Wearing, type WearingChoice } from "@table-forge/core";
import type { SheetEntry } from "../builderSheet.js";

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

/** The off-hand option for the shield (never a weapon record's id). */
const SHIELD_VALUE = "__shield";

interface Option {
  value: string;
  name: string;
  stats: string | null;
}

const weaponOption = (w: OwnedWeapon): Option => ({ value: w.id, name: w.name, stats: w.record ? weaponDetailLine(w.record) : null });

/**
 * One choice of what to wear or hold, as a group of buttons. Hovering or focusing one previews it (when `onPreview` is given) unless it is
 * already in effect; clicking it picks it. The one in effect, and a disabled group, do neither (so a filled-in choice is not pinned).
 */
function ChoiceButtons({ label, options, selected, disabled, describedBy, patchOf, onChange, onPreview, children }: { label: string; options: readonly Option[]; selected: string; disabled?: boolean; describedBy?: string; patchOf: (value: string) => Partial<WearingChoice>; onChange: (patch: Partial<WearingChoice>) => void; onPreview?: (patch: Partial<WearingChoice> | null) => void; children?: ReactNode }) {
  const id = useId();
  return (
    <div className="wear-slot" role="group" aria-labelledby={id} aria-describedby={describedBy}>
      <span id={id} className="wear-label">
        {label}
      </span>
      <div className="pick-options">
        {options.map((o) => {
          const on = o.value === selected;
          const preview = () => !disabled && !on && onPreview?.(patchOf(o.value));
          const end = () => onPreview?.(null);
          return (
            <button
              key={o.value}
              type="button"
              className="b-btn tool-btn pick-btn"
              aria-pressed={on}
              aria-disabled={disabled || undefined}
              aria-describedby={describedBy}
              onClick={() => {
                if (disabled) return;
                if (!on) onChange(patchOf(o.value));
                end();
              }}
              onMouseEnter={preview}
              onMouseLeave={end}
              onFocus={preview}
              onBlur={end}
            >
              <span className="pick-line">
                <span className="pick-name">{o.name}</span>
              </span>
              {o.stats && <span className="pick-sub">{o.stats}</span>}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}

/**
 * "What you're wearing and holding": the armour, the weapon in the main hand and the off hand (a one-handed weapon or the shield), from what
 * the character owns, with the Armour Class that gives and any warnings. Nothing here blocks anything; it does not affect whether the
 * Equipment step is done. Until the player picks, the choice is filled in for them.
 */
export function WearingPanel({ owned, weapons, wearing, hands, weaponsFailed, ac, onChange, onPreview }: { owned: Wearables; weapons: readonly OwnedWeapon[]; wearing: Wearing; hands: Hands; weaponsFailed: boolean; ac: SheetEntry | undefined; onChange: (patch: Partial<WearingChoice>) => void; onPreview?: (patch: Partial<WearingChoice> | null) => void }) {
  const id = useId();
  if (owned.armors.length === 0 && owned.shields.length === 0 && owned.unknown.length === 0 && weapons.length === 0) return null;
  const shield = owned.shields[0] ?? null;
  const chosen = wearing.armorChosen || wearing.shieldChosen || hands.mainChosen || hands.offChosen;
  // While the weapon list is not there, only the shield can be chosen.
  const listed = hands.resolved ? weapons : [];
  // Only a picked two-handed weapon locks the off hand. A filled-in one gives way to whatever is chosen there.
  const bothHands = isTwoHanded(hands.main?.record ?? null) ? hands.main : null;
  const locked = bothHands !== null && hands.mainChosen;
  const offWeapons = listed.filter((w) => !isTwoHanded(w.record) && w.quantity > (hands.main?.id === w.id ? 1 : 0));
  const offValue = bothHands ? "none" : wearing.shield ? SHIELD_VALUE : (hands.off?.id ?? "none");
  // A weapon or Empty is stored as the off-hand pick alone (it keeps the shield off by itself). While the hands are unresolved, Empty only
  // puts the shield down, so a stored off-hand weapon is not lost.
  const setOff = (value: string): Partial<WearingChoice> => (value === SHIELD_VALUE ? { shield: true, off: null } : hands.resolved ? { shield: null, off: value } : { shield: false });
  // The shield was left off only because no weapon leaves a hand free for it.
  const shieldLeftOff = shield !== null && !wearing.shield && listed.length > 0 && listed.every((w) => isTwoHanded(w.record));
  const empty: Option = { value: "none", name: "Empty", stats: null };
  return (
    <section className="eq-wear" aria-label="What you're wearing and holding">
      <h3 className="b-step-title">What you&apos;re wearing and holding</h3>
      <p className="b-hint">{chosen ? "Your choice. The results are on the sheet." : shieldLeftOff ? "Chosen for you: your best weapons, with the shield left off because your weapons need both hands. Change it if you like." : "Chosen for you: the best Armour Class with no penalties, and your best weapons. Change it if you like."}</p>
      {owned.armors.length > 0 && (
        <ChoiceButtons label="Armour" options={[{ value: "none", name: "None", stats: null }, ...owned.armors.map((a) => ({ value: a.id, name: a.name, stats: a.stats ? armorStatLine(a.stats) : null }))]} selected={wearing.armor?.id ?? "none"} patchOf={(armorId) => ({ armorId })} onChange={onChange} onPreview={onPreview} />
      )}
      {listed.length > 0 && <ChoiceButtons label="Main hand" options={[empty, ...listed.map(weaponOption)]} selected={hands.main?.id ?? "none"} patchOf={(main) => ({ main })} onChange={onChange} onPreview={onPreview} />}
      {(shield || listed.length > 0) && (
        <ChoiceButtons label="Off hand" options={[empty, ...offWeapons.map(weaponOption), ...(shield ? [{ value: SHIELD_VALUE, name: shieldLabel(shield), stats: null }] : [])]} selected={offValue} disabled={locked} describedBy={bothHands ? `${id}-both` : undefined} patchOf={setOff} onChange={onChange} onPreview={onPreview}>
          {bothHands && (
            <span id={`${id}-both`} className="b-quiet">
              Both hands are on the {bothHands.name}.{!locked && (shield || offWeapons.length > 0) ? " Choose something here to put it away." : ""}
            </span>
          )}
        </ChoiceButtons>
      )}
      {!hands.resolved && weapons.length > 0 && <p className="b-quiet">{weaponsFailed ? "Your weapons could not be loaded. Reload the page to try again." : "Your weapons are still loading."}</p>}
      {owned.unknown.length > 0 && <p className="b-quiet">{owned.unknown.join(", ")} cannot be worn yet: its details are not loaded.</p>}
      <p className="eq-wear-ac" aria-live="polite">
        Armour Class: <strong>{ac && ac.text !== "—" ? ac.text : "Not recorded."}</strong>
      </p>
      {ac?.messages && <AcMessages messages={ac.messages} />}
    </section>
  );
}

/** The shield option's wording: "Shield · +2 AC" when the record is just called "Shield", otherwise "<name> — <stat line>". */
export function shieldLabel(shield: { name: string; stats?: ArmorStats | null }): string {
  if (!shield.stats) return shield.name;
  const line = armorStatLine(shield.stats);
  return shield.name.trim().toLowerCase() === "shield" ? line : `${shield.name} — ${line}`;
}
