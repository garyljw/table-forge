import type { SheetEntry, SourceTag } from "../builderSheet.js";
import type { StepId } from "../builderSteps.js";
import { SourceNames, useEntryView } from "./sheetView.js";
import { useOpener } from "./Picker.js";

/** The tool picks still to make, in the same style: each leads to the step that makes it. */
export function PendingTools({ items, onOpenStep }: { items: readonly { id: string; title: string; step: StepId; tag: SourceTag }[]; onOpenStep?: (id: StepId, what?: string) => void }) {
  const opener = useOpener();
  return (
    <div className="prof-pending">
      <h4>
        Still to choose<span className="sr-only">: tools</span>
      </h4>
      <ul>
        {items.map((t) => (
          <li key={t.id}>
            <button type="button" className="todo pending-open" onClick={() => onOpenStep?.(t.step, `tool:${t.id}`)} {...opener(`pending:tool:${t.id}`)}>
              {t.title}
            </button>
            <SourceNames tags={[t.tag]} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The picks still to make (by default those of the Skills and languages step), each a button that opens the step that makes them. */
export function PendingChoices({ entry, label, onOpenStep, step = "skills" }: { entry: SheetEntry; label: string; onOpenStep?: (id: StepId, what?: string) => void; step?: StepId }) {
  const view = useEntryView(entry);
  const opener = useOpener();
  return (
    <div className={`prof-pending ${view.className}`} data-key={entry.key}>
      <h4>
        Still to choose<span className="sr-only">: {label}</span>
      </h4>
      <ul>
        {(entry.items ?? []).map((t, i) => {
          const id = entry.itemIds?.[i] ?? t;
          return (
            <li key={i}>
              <button type="button" className="todo pending-open" onClick={() => onOpenStep?.(step, id)} {...(step === "skills" || step === "equipment" ? opener(`pending:${step}:${id}`) : {})}>
                {t}
              </button>
              <SourceNames tags={entry.itemTags?.[i]} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
