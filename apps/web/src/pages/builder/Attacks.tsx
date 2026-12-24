import { useContext, useId } from "react";
import { type SheetEntry, type SheetModel } from "../builderSheet.js";
import { ATTACK_KEY_PREFIX, NOT_RECORDED } from "../builderAttacks.js";
import { CANTRIP_ATTACK_PREFIX } from "../builderSpells.js";
import type { StepId } from "../builderSteps.js";
import { Panel } from "./Panel.js";
import { Prompt } from "./parts.js";
import { PickerContext, PickerSite, useOpener } from "./Picker.js";
import { SourceNames, Tallest } from "./sheetView.js";
import { EntryDetail, Fold, stepsOf, useOpen, useValue } from "./sheetUi.js";
import { VITAL_HINTS } from "./skillHints.js";

const HAND_LABEL = { main: "Main hand", off: "Off hand", carried: "Carried" } as const;

/** One attack line: the name, what to add to the d20, and the damage. Pressing it shows the sum. */
function AttackRow({ entry }: { entry: SheetEntry }) {
  const v = useValue(entry);
  const a = entry.attack;
  const cantrip = entry.key.startsWith(CANTRIP_ATTACK_PREFIX);
  const dc = a?.bonus?.startsWith("DC ") ? a.bonus.slice(3) : null;
  const at = useOpen(entry.key, `${entry.label.toLowerCase()}${a?.hand === "off" ? " off hand" : ""} attack`);
  return (
    <li className={`sheet-attack ${v.className}`} data-key={entry.key} data-opened={at.open || undefined}>
      <button {...at.buttonProps} className="atk-btn">
        {/* Only under a hand label, where a preview's "was" then has room without moving anything. */}
        {a?.hand && (
          <span className="atk-top">
            <span className="atk-hand">{HAND_LABEL[a.hand]}</span>
            {v.was !== null && <span className="was">was {v.was}</span>}
          </span>
        )}
        <span className="atk-name">
          {entry.label}
          {!a?.hand && v.was !== null && (
            <span className="was" title={`was ${v.was}`}>
              {" "}
              was {v.was}
            </span>
          )}
        </span>
        <span className="sr-only">{dc !== null ? ", saving throw " : ", to hit "}</span>
        <span className="atk-bonus">{a?.state === "ok" ? (dc !== null ? <><small>DC </small>{dc}</> : a.bonus) : a?.state === "unrecorded" ? <Prompt>{NOT_RECORDED}</Prompt> : <Prompt>—</Prompt>}</span>
        <span className="sr-only">, damage </span>
        <span className="atk-damage">{a?.state === "ok" ? (a.damage ?? <Prompt>{NOT_RECORDED}</Prompt>) : a?.state === "scores" ? <Prompt>Needs ability scores</Prompt> : null}</span>
        {a && a.notes.length > 0 && <span className="atk-notes">{a.notes.join(" · ")}</span>}
      </button>
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
      <Fold at={at}>
        {/* A cantrip with chips is an attack roll, and they say it all; without them its own words do. */}
        <EntryDetail entry={entry} hint={cantrip && !entry.parts ? undefined : VITAL_HINTS.attacks} withExplain={!cantrip} />
      </Fold>
    </li>
  );
}

/** The attacks: the main and off hand, the unarmed strike, then the other weapons owned. Lines are the sheet's `attack.*` entries, in model order. */
export function Attacks({ display, onChooseGear, onChangeHands }: { display: SheetModel; onChooseGear?: (id: StepId) => void; /** While the sheet is choosing, and a weapon is owned. */ onChangeHands?: () => void }) {
  const opener = useOpener();
  const cantripsId = useId();
  // Trying another weapon can lengthen the list under the picker: room for that is made as it opens, so that a preview moves nothing below.
  const trying = useContext(PickerContext)?.site === "hands";
  const lines = Object.values(display).filter((e) => e.key.startsWith(ATTACK_KEY_PREFIX));
  const cantrips = lines.filter((e) => e.key.startsWith(CANTRIP_ATTACK_PREFIX));
  const others = lines.filter((e) => !cantrips.includes(e));
  return (
    <Panel title="Attacks" level="h2" className="sheet-attacks" linesDim={lines.length > 0} steps={[...new Set(lines.flatMap(stepsOf))]}
      action={
        onChangeHands && (
          <button type="button" className="quiet-btn head-pick" aria-label="Change what you hold" {...opener("head:hands")} onClick={onChangeHands}>
            Change
          </button>
        )
      }
      top={<PickerSite at="hands" />}
    >
      <Tallest hold={trying ? "trying" : ""} spare={trying ? 96 : 0}>
      {lines.length === 0 ? (
        <Prompt>Your weapons appear here, with exactly what to roll.</Prompt>
      ) : (
        <>
          <ul className="atk-list">
            {others.map((e) => (
              <AttackRow key={e.key} entry={e} />
            ))}
          </ul>
          {cantrips.length > 0 && (
            <>
              <p className="atk-group" id={cantripsId}>
                Cantrips
              </p>
              <ul className="atk-list" aria-labelledby={cantripsId}>
                {cantrips.map((e) => (
                  <AttackRow key={e.key} entry={e} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {lines.some((e) => e.noWeapons) && (
        <button type="button" className="todo" onClick={() => onChooseGear?.("equipment")} {...opener("attacks")}>
          Choose or buy a weapon
        </button>
      )}
      </Tallest>
    </Panel>
  );
}
