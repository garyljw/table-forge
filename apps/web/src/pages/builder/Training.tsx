import type { ReactNode } from "react";
import { trainingEmptyText, type SheetEntry, type SheetModel, type Selection } from "../builderSheet.js";
import type { StepId } from "../builderSteps.js";
import { Panel } from "./Panel.js";
import { PendingChoices } from "./PendingChoices.js";
import { Meaning, Prompt } from "./parts.js";
import { RemovedItems, SourceNames, useListDiff, useSettled } from "./sheetView.js";
import { EntryDetail, useDim } from "./sheetUi.js";
import { VITAL_HINTS } from "./skillHints.js";

function Item({ text, entry, index, added }: { text: string; entry: SheetEntry; index: number; added: boolean }) {
  const tags = entry.itemTags?.[index] ?? [];
  const dim = useDim(tags.map((t) => t.step));
  // Something already covered is not a gain, so a preview shows it in the usual quiet way.
  const gain = added && !entry.itemDim?.[index];
  return (
    <li className={[entry.itemDim?.[index] ? "is-covered" : "", gain ? "is-added" : "", dim ? "dim" : ""].filter(Boolean).join(" ") || undefined}>
      {gain && <span className="sr-only">new: </span>}
      {text}
      <SourceNames tags={tags} />
    </li>
  );
}

/** A list of things the character can use or speak, whose heading opens to say where they come from. */
function ListPanel({ title, entry, meaning, none, hint, children }: { title: string; entry: SheetEntry | undefined; meaning: string; none: string; hint?: string; children?: ReactNode }) {
  const items = entry?.items ?? [];
  const diff = useListDiff(entry);
  return (
    <Panel
      title={title}
      entry={entry}
      detail={
        entry ? (
          <EntryDetail entry={entry} hint={hint}>
            <Meaning meaning={meaning} />
          </EntryDetail>
        ) : undefined
      }
    >
      {items.length === 0 && <Prompt>{none}</Prompt>}
      {(items.length > 0 || diff.removed.length > 0) && (
        <ul className="tool-list">
          {items.map((t, i) => (
            <Item key={`${t}-${i}`} text={t} entry={entry!} index={i} added={diff.added.has(i)} />
          ))}
          <RemovedItems items={diff.removed} />
        </ul>
      )}
      {children}
    </Panel>
  );
}

/** Armour, weapon and tool training, and languages. */
export function Training({ display, selection, onOpenStep }: { display: SheetModel; selection: Pick<Selection, "cls" | "subclass" | "race" | "subrace">; onOpenStep?: (id: StepId) => void }) {
  // Nothing to show means nothing is picked, a record has no recorded facts, or there is no training.
  const none = trainingEmptyText(selection);
  const pending = useSettled(display).languageChoices;
  return (
    <section className="low-col" aria-labelledby="sheet-training-title">
      <h2 id="sheet-training-title">Training and languages</h2>
      <ListPanel title="Armour" entry={display.armor} none={none} hint={VITAL_HINTS.armor} meaning="The kinds of armour you are trained in. Your class and race can give it." />
      <ListPanel title="Weapons" entry={display.weapons} none={none} hint={VITAL_HINTS.weapons} meaning="The weapons you are trained in: whole groups (simple, martial) and individual weapons. A weapon already in a group you have is dimmed." />
      <ListPanel title="Tools" entry={display.tools} none="None yet." meaning="Tools you are proficient with: your class, race and background give some outright, and you pick others." />
      <ListPanel title="Languages" entry={display.languages} none="None yet." meaning="Languages you can speak and read: your race and background give some outright, and you pick others.">
        {pending && (pending.items?.length ?? 0) > 0 && <PendingChoices entry={pending} label="languages to choose" onOpenStep={onOpenStep} />}
      </ListPanel>
    </section>
  );
}
