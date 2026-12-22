import { useId } from "react";
import type { SheetEntry, SheetModel } from "../builderSheet.js";
import { NONE } from "../builderSheet.js";
import { ATTACK_KEY_PREFIX, NOT_RECORDED } from "../builderAttacks.js";
import { VITAL_HINTS } from "./skillHints.js";
import { Box, Meaning, Prompt } from "./parts.js";
import { Tags, useExplain } from "./sheetView.js";
import { useHint } from "./Hint.js";
import { AcMessages } from "./WearingPanel.js";

/** What to show in a box with nothing to show: the entry's own explanation says what is missing, so the box says it briefly. */
function missing(e: SheetEntry | undefined, needs: "class" | "race"): string {
  const t = e?.explain ?? "";
  if (/Pick a (class|race)/.test(t)) return `Pick a ${needs} to see this.`;
  if (/not recorded/i.test(t)) return "Not recorded.";
  return "Not worked out yet.";
}

/** One box with a single value (hit points, hit dice, speed, size). */
function VitalBox({ title, entry, needs, hint, meaning }: { title: string; entry: SheetEntry | undefined; needs: "class" | "race"; hint?: string; meaning: string }) {
  const value = entry && entry.text !== NONE ? entry.text : null;
  return (
    <Box title={title} entry={entry} hint={hint} why={<Meaning meaning={meaning} />}>
      {value ?? <Prompt>{missing(entry, needs)}</Prompt>}
    </Box>
  );
}

/** The Armour Class box: the number, then any warnings and notes about what is worn. */
function ArmorClassBox({ entry }: { entry: SheetEntry | undefined }) {
  const value = entry && entry.text !== NONE ? entry.text : null;
  return (
    <Box title="Armour Class" entry={entry} hint={VITAL_HINTS.armorClass} why={<Meaning meaning="How hard you are to hit: an attack hits if its roll is at least this number. It comes from what you wear, your Dexterity and some class features. Choose what you wear in the Equipment step." />}>
      {value ?? <Prompt>{missing(entry, "class")}</Prompt>}
      {entry?.messages && <AcMessages messages={entry.messages} />}
    </Box>
  );
}

/** One line in the Senses box, with its own tags, preview, glow and "Where from?". */
function SenseLine({ entry, label, hint }: { entry: SheetEntry | undefined; label: string; hint?: string }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  const tip = useHint(label, hint);
  if (!entry) return null;
  return (
    <div className={`sheet-sense${className ? ` ${className}` : ""}`} {...boxProps}>
      <h3 className="b-step-title" ref={tip.ref} {...tip.props}>
        {label}
      </h3>
      {tip.tip}
      <div className="sheet-value">{entry.text !== NONE ? entry.text : <Prompt>{missing(entry, "race")}</Prompt>}</div>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn" aria-label={`Where ${label.toLowerCase()} comes from`} {...buttonProps}>
        Where from?
      </button>
      {pop}
    </div>
  );
}

/** The Senses box: darkvision and passive Perception. */
function SensesBox({ display }: { display: SheetModel }) {
  const headId = useId();
  return (
    <section className="sheet-box" aria-labelledby={headId}>
      <h2 id={headId}>Senses</h2>
      <SenseLine entry={display.darkvision} label="Darkvision" />
      <SenseLine entry={display.passivePerception} label="Passive Perception" hint={VITAL_HINTS.passivePerception} />
    </section>
  );
}

/** The row of compact boxes for the character's vital numbers: hit points, hit dice, speed, size and senses. */
export function VitalsRow({ display }: { display: SheetModel }) {
  return (
    <div className="sheet-vitals" role="group" aria-label="Armour Class, hit points, speed and senses">
      <ArmorClassBox entry={display.armorClass} />
      <VitalBox title="Hit points" entry={display.hp} needs="class" hint={VITAL_HINTS.hp} meaning="How much damage you can take before you fall unconscious. It comes from your class's hit die, your Constitution modifier and any extra hit points your race or class gives." />
      <VitalBox title="Hit dice" entry={display.hitDice} needs="class" hint={VITAL_HINTS.hitDice} meaning="Dice you can spend during a short rest to heal. You have one for each level, and the size of the die comes from your class." />
      <VitalBox title="Speed" entry={display.speed} needs="race" hint={VITAL_HINTS.speed} meaning="How far you can walk on your turn, in feet. It comes from your race, or from your subrace when that changes it." />
      <VitalBox title="Size" entry={display.size} needs="race" meaning="How big your character is. It comes from your race." />
      <SensesBox display={display} />
    </div>
  );
}

const HAND_LABEL = { main: "Main hand", off: "Off hand", carried: "Carried" } as const;

/** One attack line, with its own tags, preview, glow and "Where from?". */
function AttackRow({ entry }: { entry: SheetEntry }) {
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  const a = entry.attack;
  return (
    <li className={`sheet-attack${className ? ` ${className}` : ""}`} {...boxProps}>
      {a?.hand && <span className="atk-hand">{HAND_LABEL[a.hand]}</span>}
      <span className="atk-name">{entry.label}</span>
      <span className="atk-bonus" aria-label="Attack bonus">
        {a?.state === "ok" ? a.bonus : a?.state === "unrecorded" ? <Prompt>{NOT_RECORDED}</Prompt> : <Prompt>—</Prompt>}
      </span>
      <span className="atk-damage" aria-label="Damage">
        {a?.state === "ok" ? (a.damage ?? <Prompt>{NOT_RECORDED}</Prompt>) : a?.state === "scores" ? <Prompt>Needs ability scores</Prompt> : null}
      </span>
      {a && a.notes.length > 0 && <span className="atk-notes">{a.notes.join(" · ")}</span>}
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <button type="button" className="b-why-btn" aria-label={`Where ${entry.label.toLowerCase()}${a?.hand === "off" ? " off hand" : ""} attack comes from`} {...buttonProps}>
        Where from?
      </button>
      {pop}
    </li>
  );
}

/** The Attacks box: the main and off hand, the unarmed strike, then the other weapons owned. Lines are the sheet's `attack.*` entries, in model order. */
export function AttacksBox({ display }: { display: SheetModel }) {
  const headId = useId();
  const tip = useHint("Attacks", VITAL_HINTS.attacks);
  const lines = Object.values(display).filter((e) => e.key.startsWith(ATTACK_KEY_PREFIX));
  return (
    <section className="sheet-box sheet-attacks" aria-labelledby={headId}>
      <h2 id={headId} ref={tip.ref} {...tip.props}>
        Attacks
      </h2>
      {tip.tip}
      {lines.length === 0 ? (
        <Prompt>Not worked out yet.</Prompt>
      ) : (
        <ul className="atk-list">
          {lines.map((e) => (
            <AttackRow key={e.key} entry={e} />
          ))}
        </ul>
      )}
    </section>
  );
}
