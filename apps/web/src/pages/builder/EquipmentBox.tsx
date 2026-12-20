import { useId, useState } from "react";
import type { SheetEntry, SheetModel } from "../builderSheet.js";
import type { StepId } from "../builderSteps.js";
import { STEP_CLASS } from "./StepBar.js";
import { Box, Meaning, Prompt } from "./parts.js";
import { PendingChoices } from "./Proficiencies.js";

/** The Equipment box: every starting item with its quantity and a tag for the class or background it came from; a pack is one line that opens to its contents. */
export function EquipmentBox({ display, onOpenStep }: { display: SheetModel; onOpenStep?: (id: StepId) => void }) {
  const entry = display.equipment;
  const items = entry?.items ?? [];
  const pending = display.equipmentChoices;
  return (
    <Box title="Equipment" entry={entry} why={items.length > 0 ? <Meaning meaning="What your character starts with: your class and your background each give a list, and you choose between the options. A pack is a bundle; open it to see what is inside." /> : undefined}>
      {items.length === 0 ? (
        <Prompt>None yet.</Prompt>
      ) : (
        <ul className="tool-list equip-list">
          {items.map((t, i) => (
            <EquipmentLine key={`${t}-${i}`} text={t} entry={entry!} index={i} />
          ))}
        </ul>
      )}
      {pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} label="equipment choices" onOpenStep={onOpenStep} inBox step="equipment" />}
    </Box>
  );
}

function EquipmentLine({ text, entry, index }: { text: string; entry: SheetEntry; index: number }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const contents = entry.itemContents?.[index] ?? null;
  const stats = entry.itemStats?.[index] ?? null;
  return (
    <li className={entry.itemDim?.[index] ? "is-covered" : undefined}>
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
      {(entry.itemTags?.[index] ?? []).map((tag) => (
        <span key={`${tag.step}:${tag.text}`} className={`tag ${STEP_CLASS[tag.step]}`}>
          {tag.text}
        </span>
      ))}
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
