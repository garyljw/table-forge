import { useContext, useId, useState } from "react";
import type { SheetEntry, SheetModel } from "../builderSheet.js";
import type { StepId } from "../builderSteps.js";
import { Panel } from "./Panel.js";
import { PickerContext, PickerSite, useOpener } from "./Picker.js";
import { Meaning, Prompt } from "./parts.js";
import { PendingChoices } from "./PendingChoices.js";
import { RemovedItems, SourceNames, Tallest, useListDiff, useSettled } from "./sheetView.js";
import { EntryDetail, useDim } from "./sheetUi.js";

/** The equipment: every starting item with its quantity; a pack is one line that opens to its contents. */
export function EquipmentBox({ display, onOpenStep }: { display: SheetModel; onOpenStep?: (id: StepId) => void }) {
  const entry = display.equipment;
  const items = entry?.items ?? [];
  const pending = useSettled(display).equipmentChoices;
  const diff = useListDiff(entry);
  const attrs = useOpener()("head:equipment");
  const openers = useContext(PickerContext);
  const hold = openers?.open ?? "";
  const toChoose = pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} label="equipment choices" onOpenStep={onOpenStep} step="equipment" />;
  const list = (items.length > 0 || diff.removed.length > 0) && (
    <ul className="tool-list equip-list">
      {items.map((t, i) => (
        <EquipmentLine key={`${t}-${i}`} text={t} entry={entry!} index={i} added={diff.added.has(i)} />
      ))}
      <RemovedItems items={diff.removed} />
    </ul>
  );
  return (
    <Panel
      title="Equipment"
      level="h2"
      action={
        "data-opener" in attrs && (
          <button type="button" className="quiet-btn head-pick" aria-label="Change equipment" {...attrs} onClick={() => onOpenStep?.("equipment")}>
            Change
          </button>
        )
      }
      entry={entry}
      top={
        openers && (
          <>
            {/* Above the picker, so that neither the button pressed nor a preview moves it. */}
            <Tallest hold={hold}>{toChoose}</Tallest>
            <PickerSite at="equipment" />
          </>
        )
      }
      detail={
        entry && items.length > 0 ? (
          <>
            <Meaning meaning="What your character starts with: your class and your background each give a list, and you choose between the options. A pack is a bundle; open it to see what is inside." />
            <EntryDetail entry={entry} />
          </>
        ) : undefined
      }
    >
      {items.length === 0 && <Prompt>None yet.</Prompt>}
      {/* With the coach hidden the list is under the picker, so it is held as tall as it has been: trying an option moves nothing. */}
      {openers ? <Tallest hold={hold}>{list}</Tallest> : list}
      {!openers && toChoose}
    </Panel>
  );
}

function EquipmentLine({ text, entry, index, added }: { text: string; entry: SheetEntry; index: number; added: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const contents = entry.itemContents?.[index] ?? null;
  const stats = entry.itemStats?.[index] ?? null;
  const tags = entry.itemTags?.[index] ?? [];
  const dim = useDim(tags.map((t) => t.step));
  return (
    <li className={[entry.itemDim?.[index] ? "is-covered" : "", added ? "is-added" : "", dim ? "dim" : ""].filter(Boolean).join(" ") || undefined}>
      {added && <span className="sr-only">new: </span>}
      {contents ? (
        <>
          <button type="button" className="pack-toggle" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
            {text}
            <span className="sr-only">{open ? ", hide what is inside" : ", show what is inside"}</span>
          </button>{" "}
          <span aria-hidden="true">{open ? "▴" : "▾"}</span>
        </>
      ) : (
        text
      )}
      {stats && (
        <>
          {" "}
          <span className="eq-stat">— {stats}</span>
        </>
      )}
      <SourceNames tags={tags} />
      {contents && open && (
        <ul id={id} className="pack-contents" aria-label={`Inside ${text}`}>
          {contents.map((c, k) => (
            <li key={k}>{c}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
