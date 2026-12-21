import { useId } from "react";
import { armorStatLine, type ArmorStats, type Wearables, type Wearing, type WearingChoice } from "@table-forge/core";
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

/**
 * "What you're wearing": the armour (from what the character owns) and whether a shield is carried, with the Armour Class that gives and any
 * warnings. Nothing here blocks anything; it does not affect whether the Equipment step is done. Until the player picks, the best Armour Class
 * without any warning is shown.
 */
export function WearingPanel({ owned, wearing, ac, onChange }: { owned: Wearables; wearing: Wearing; ac: SheetEntry | undefined; onChange: (patch: Partial<WearingChoice>) => void }) {
  const id = useId();
  if (owned.armors.length === 0 && owned.shields.length === 0 && owned.unknown.length === 0) return null;
  const shield = owned.shields[0] ?? null;
  const chosen = wearing.armorChosen || wearing.shieldChosen;
  return (
    <section className="eq-wear" aria-label="What you're wearing">
      <h3 className="b-step-title">What you&apos;re wearing</h3>
      <p className="b-hint">{chosen ? "Your choice. Your Armour Class is on the sheet." : "Chosen for you: the best Armour Class with no penalties. Change it if you like."}</p>
      {owned.armors.length > 0 && (
        <div className="eq-sub">
          <label htmlFor={`${id}-armor`}>Armour</label>
          <select id={`${id}-armor`} value={wearing.armor?.id ?? "none"} onChange={(e) => onChange({ armorId: e.target.value })}>
            <option value="none">None</option>
            {owned.armors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.stats ? `${a.name} — ${armorStatLine(a.stats)}` : a.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {shield && (
        <div className="eq-sub">
          <label>
            <input type="checkbox" checked={wearing.shield !== null} onChange={(e) => onChange({ shield: e.target.checked })} /> Carry a shield ({shieldLabel(shield)})
          </label>
        </div>
      )}
      {owned.unknown.length > 0 && <p className="b-quiet">{owned.unknown.join(", ")} cannot be worn yet: its details are not loaded.</p>}
      <p className="eq-wear-ac" aria-live="polite">
        Armour Class: <strong>{ac && ac.text !== "—" ? ac.text : "Not recorded."}</strong>
      </p>
      {ac?.messages && <AcMessages messages={ac.messages} />}
    </section>
  );
}

/** The shield checkbox detail: "Shield · +2 AC" when the record is just called "Shield", otherwise "<name> — <stat line>". */
export function shieldLabel(shield: { name: string; stats?: ArmorStats | null }): string {
  if (!shield.stats) return shield.name;
  const line = armorStatLine(shield.stats);
  return shield.name.trim().toLowerCase() === "shield" ? line : `${shield.name} — ${line}`;
}
