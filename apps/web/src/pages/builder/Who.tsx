import { useContext } from "react";
import type { StepId } from "../builderSteps.js";
import { useEntryView } from "./sheetView.js";
import { SheetUiContext } from "./sheetUi.js";
import type { SheetModel } from "../builderSheet.js";
import { article } from "./questions.js";
import { useOpener } from "./Picker.js";

export interface SlotPick {
  /** The picked name, or null when nothing is picked. */
  value: string | null;
  /** The name a preview would give, when it differs from the picked one. */
  preview?: string | null;
  open: boolean;
  next: boolean;
  /** A choice that goes with this one and is still to make: said after it, as a link. */
  missing?: { label: string; key: string; onPress: () => void } | null;
}

/** One choice inside the sentence: a button that opens its step. Pointing at a filled one keeps what came from it bright. */
function Slot({ step, label, pick, empty, controls, onOpen, onSource }: { step: StepId; label: string; pick: SlotPick; empty: string; controls?: string; onOpen: (id: StepId) => void; onSource: (id: StepId | null) => void }) {
  const opener = useOpener();
  const show = () => onSource(pick.value === null ? null : step);
  const hide = () => onSource(null);
  const changed = pick.preview !== undefined;
  const shown = changed ? pick.preview : pick.value;
  return (
    <button
      type="button"
      data-slot={step}
      className={`slot st-${step === "background" ? "bg" : step}${shown === null ? " empty" : ""}${changed ? " is-preview" : ""}${pick.open ? " on" : ""}${pick.value === null && pick.next ? " next" : ""}`}
      aria-current={pick.open ? "step" : undefined}
      aria-controls={pick.open ? controls : undefined}
      onClick={() => onOpen(step)}
      onMouseEnter={show}
      onMouseLeave={hide}
      onFocus={show}
      onBlur={hide}
      {...opener(`slot:${step}`)}
    >
      {shown ?? empty}
      <span className="sr-only">
        {" "}
        ({pick.value === null ? "choose" : "change"} {label}
        {pick.next && pick.value === null ? ", next step" : ""})
      </span>
    </button>
  );
}

function Missing({ pick }: { pick: SlotPick }) {
  const opener = useOpener();
  const m = pick.missing;
  if (!m) return null;
  return (
    // Its room is kept while a preview renames the slot.
    <span className="who-missing" style={pick.preview !== undefined ? { visibility: "hidden" } : undefined}>
      <span aria-hidden="true"> · </span>
      <button type="button" className="todo" onClick={m.onPress} {...opener(m.key)}>
        {m.label}
      </button>
    </span>
  );
}

/** The character's name, and the sentence that holds the choices: "Level 1 [class], a [race] who used to be a [background]". */
export function Who({
  name,
  onName,
  race,
  cls,
  background,
  controls,
  onOpen,
  onSource,
  display,
}: {
  name: string;
  onName: (v: string) => void;
  race: SlotPick;
  cls: SlotPick;
  background: SlotPick;
  controls?: string;
  onOpen: (id: StepId) => void;
  onSource: (id: StepId | null) => void;
  display: SheetModel;
}) {
  const { source } = useContext(SheetUiContext);
  // The subclass is written inside the class slot; a new one washes the sentence, and a preview marks only the slot it renames.
  const subclass = useEntryView(display.subclass);
  // "a" or "an" goes with the name on show; an empty slot takes "a".
  const articleFor = (pick: SlotPick) => article((pick.preview !== undefined ? pick.preview : pick.value) ?? "");
  const slot = { controls, onOpen, onSource };
  return (
    <header className={`who${source ? " is-pointing" : ""} ${subclass.className.replace("is-preview", "")}`}>
      <input type="text" className="name" aria-label="Character name" value={name} onChange={(e) => onName(e.target.value)} placeholder="Name your character" />
      <p className="sentence">
        Level 1{" "}
        {/* Held together, so the comma never starts a line. */}
        <span className="with-comma">
          <Slot step="class" label="class" pick={cls} empty="class" {...slot} />
          <Missing pick={cls} />,
        </span>{" "}
        {articleFor(race)}{" "}
        <span className="with-comma">
          <Slot step="race" label="race" pick={race} empty="race" {...slot} />
          <Missing pick={race} />
        </span>{" "}
        who used to be {articleFor(background)}{" "}
        <Slot step="background" label="background" pick={background} empty="…something else" {...slot} />
      </p>
    </header>
  );
}
