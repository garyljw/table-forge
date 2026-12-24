import { useContext, type ReactNode } from "react";
import { NONE, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { Meaning, Prompt } from "./parts.js";
import { PickerContext, useOpener } from "./Picker.js";
import { SourceNames, useSettled } from "./sheetView.js";
import { EntryDetail, Fold, useOpen, useValue } from "./sheetUi.js";
import { keepInPlace } from "./reveal.js";
import { VITAL_HINTS } from "./skillHints.js";
import { AcMessages } from "./Wearing.js";

const GAP_TEXT = { class: "Pick a class to see this.", race: "Pick a race to see this.", scores: "Set your ability scores.", unrecorded: "Not recorded." } as const;
/** What to say when there is nothing to show. */
const missing = (e: SheetEntry | undefined) => (e?.gap ? GAP_TEXT[e.gap] : "Not worked out yet.");

const shown = (e: SheetEntry | undefined) => (e && e.text !== NONE ? e.text : null);

/**
 * A small value under a big one (hit dice, size, darkvision): a region of its own, so it previews and glows by itself.
 * Nothing shows before the class or race is picked; after that, a fact that is not recorded says so.
 */
function Small({ entry, label }: { entry: SheetEntry | undefined; label: string }) {
  const v = useValue(entry);
  if (!entry || (shown(entry) === null && entry.gap !== "unrecorded")) return null;
  return (
    <section className={`vit-small ${v.className}`} aria-label={label} data-key={entry.key}>
      {label} <b>{shown(entry) ?? "Not recorded"}</b>
      {v.was !== null && <span className="was">was {v.was}</span>}
      <SourceNames tags={entry.tags} isNew={v.isNewTag} />
    </section>
  );
}

/** One vital number. Pressing it widens its cell and shows the sum beside it. */
function Vital({ entry, title, hint, small, after, withExplain, children }: { entry: SheetEntry | undefined; title: string; hint?: string; small?: ReactNode; after?: ReactNode; withExplain?: boolean; children?: ReactNode }) {
  const v = useValue(entry);
  const at = useOpen(entry?.key ?? title, title.toLowerCase());
  const value = shown(entry);
  // The fading goes on the cell's own content, so a small value under it fades or stays bright by its own source.
  const faded = v.dim ? " dim" : "";
  const cellClass = v.className.split(" ").filter((c) => c !== "dim").join(" ");
  return (
    <section className={`vit-cell ${cellClass}`} aria-label={title} data-key={entry?.key} data-opened={at.open || undefined}>
      <div className="vit-main">
        <button
          {...at.buttonProps}
          className={`vit-btn${faded}`}
          onClick={(e) => {
            // On a phone, another cell going back to its place must not take this one away from the pointer.
            keepInPlace(e.currentTarget);
            at.buttonProps.onClick(e);
          }}
        >
          <span className="vit-lab">{title}</span>
          <span className="vit-num">
            <span className={`sheet-value big${value === null ? " blank" : ""}`}>{value ?? <Prompt>{missing(entry)}</Prompt>}</span>
            {v.was !== null && <span className="was">was {v.was}</span>}
          </span>
        </button>
        <SourceNames tags={entry?.tags} isNew={v.isNewTag} />
        {small}
        {after && <div className={`vit-after${faded}`}>{after}</div>}
      </div>
      <Fold at={at}>
        {entry && (
          <EntryDetail entry={entry} hint={hint} withExplain={withExplain}>
            {children}
          </EntryDetail>
        )}
      </Fold>
    </section>
  );
}

/** The row of vital numbers under the sentence: Armour Class, hit points, initiative, speed, proficiency bonus and passive Perception. */
export function VitalsRow({ display, worn, onWear }: { display: SheetModel; /** While the sheet is choosing: what is worn. */ worn: string | null; onWear: () => void }) {
  const { armorClass, hp, hitDice, initiative, speed, size, profBonus, passivePerception, darkvision } = display;
  // Warnings are about what is picked: ones that came and went with the pointer would move everything below.
  const messages = useSettled(display).armorClass?.messages;
  const picking = useContext(PickerContext) !== null;
  const opener = useOpener();
  const wornButton = worn !== null && (
    <button type="button" className="quiet-btn vit-worn" aria-label={`Change armour: ${worn}`} title={worn} {...opener("head:armour")} onClick={onWear}>
      <span>{worn}</span>
    </button>
  );
  return (
    <div className="sheet-vitals vit" role="group" aria-label="Armour Class, hit points, initiative, speed, proficiency and senses">
      <Vital entry={armorClass} title="Armour Class" hint={VITAL_HINTS.armorClass} small={wornButton} after={messages && <AcMessages messages={messages} />}>
        <Meaning meaning={`It comes from what you wear, your Dexterity and some class features. ${picking && worn !== null ? "Press what you are wearing to change it." : "Choose what you wear in the Equipment step."}`} />
      </Vital>
      <Vital entry={hp} title="Hit points" hint={VITAL_HINTS.hp} small={<Small entry={hitDice} label="Hit dice" />}>
        <p>It goes down as you are hurt and comes back when you rest.</p>
        {hitDice && shown(hitDice) !== null && <p>{hitDice.explain}</p>}
      </Vital>
      <Vital entry={initiative} title="Initiative" hint={VITAL_HINTS.initiative} />
      <Vital entry={speed} title="Speed" hint={VITAL_HINTS.speed} withExplain small={<Small entry={size} label="Size" />}>
        <p>One map square is 5 ft.</p>
        {size && <p>{size.explain}</p>}
      </Vital>
      <Vital entry={profBonus} title="Proficiency bonus" hint={VITAL_HINTS.profBonus} />
      <Vital entry={passivePerception} title="Passive Perception" hint={VITAL_HINTS.passivePerception} small={<Small entry={darkvision} label="Darkvision" />}>
        {darkvision && <p>{darkvision.explain}</p>}
      </Vital>
    </div>
  );
}
