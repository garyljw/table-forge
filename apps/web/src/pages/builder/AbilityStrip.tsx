import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ABILITY_ORDER, abilityName } from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { abilityAbbr, formatModifier } from "../builderLogic.js";
import { abilityKey, type SheetEntry, type SheetModel } from "../builderSheet.js";
import { Tags, useEntryView } from "./sheetView.js";

const POPUP_WIDTH = 320;

/**
 * The slim row of six ability scores at the top of the sheet (wide screens), which stays in view while the page scrolls.
 * It shows `shown` (the committed sheet, or a preview): a changed chip gets the dashed outline and "was X", a just-changed one pulses,
 * and clicking one opens a small pop-up under it with the breakdown. `resetKey` changes when the step does, which closes the pop-up.
 */
export function AbilityStrip({ shown, resetKey }: { shown: SheetModel; resetKey?: string | null }) {
  const [open, setOpen] = useState<AbilityKey | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const chipRefs = useRef(new Map<AbilityKey, HTMLButtonElement>());
  const popupId = useId();
  const [pos, setPos] = useState<{ left: number; width: number } | null>(null);

  useEffect(() => setOpen(null), [resetKey]);

  // Click outside the strip closes the pop-up (clicks inside are handled by the chips and the pop-up itself).
  useEffect(() => {
    if (open === null) return;
    const onDown = (ev: MouseEvent) => {
      if (!stripRef.current?.contains(ev.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  // Sit directly under the chip, shifted so it stays inside the strip's (the sheet's) edges.
  useLayoutEffect(() => {
    if (open === null) return;
    const place = () => {
      const strip = stripRef.current;
      const chip = chipRefs.current.get(open);
      if (!strip || !chip) return;
      const width = Math.min(POPUP_WIDTH, strip.clientWidth);
      const centre = chip.offsetLeft + chip.offsetWidth / 2;
      setPos({ left: Math.max(0, Math.min(centre - width / 2, strip.clientWidth - width)), width });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || open === null) return;
    e.stopPropagation();
    const chip = chipRefs.current.get(open);
    setOpen(null);
    chip?.focus();
  };

  return (
    <div ref={stripRef} className="ab-strip" role="group" aria-label="Ability scores" onKeyDown={onKeyDown}>
      {ABILITY_ORDER.map((a) => (
        <Chip
          key={a}
          ability={a}
          entry={shown[abilityKey(a)]}
          expanded={open === a}
          popupId={popupId}
          buttonRef={(el) => {
            if (el) chipRefs.current.set(a, el);
            else chipRefs.current.delete(a);
          }}
          onToggle={() => setOpen((cur) => (cur === a ? null : a))}
        />
      ))}
      {open !== null && (
        <Popup id={popupId} ability={open} entry={shown[abilityKey(open)]} style={pos ? { left: pos.left, width: pos.width } : { left: 0, width: POPUP_WIDTH, maxWidth: "100%" }} />
      )}
    </div>
  );
}

function Chip({
  ability,
  entry,
  expanded,
  popupId,
  buttonRef,
  onToggle,
}: {
  ability: AbilityKey;
  entry: SheetEntry | undefined;
  expanded: boolean;
  popupId: string;
  buttonRef: (el: HTMLButtonElement | null) => void;
  onToggle: () => void;
}) {
  const view = useEntryView(entry);
  const none = entry === undefined || entry.modifier === null || entry.modifier === undefined;
  return (
    <button
      type="button"
      ref={buttonRef}
      className={`ab-chip${view.className ? ` ${view.className}` : ""}`}
      aria-expanded={expanded}
      aria-controls={expanded ? popupId : undefined}
      onClick={onToggle}
    >
      <span className="ab-chip-abbr" aria-hidden="true">
        {abilityAbbr(ability).toUpperCase()}
      </span>
      <span className="b-sr">{abilityName(ability)}</span>
      <span className="ab-chip-row">
        <span className="ab-chip-score">{entry?.text ?? "—"}</span>
        <span className="ab-chip-mod">{none ? "—" : formatModifier(entry.modifier!)}</span>
      </span>
      {view.was !== null && <span className="was ab-chip-was">was {view.was}</span>}
    </button>
  );
}

function Popup({ id, ability, entry, style }: { id: string; ability: AbilityKey; entry: SheetEntry | undefined; style: React.CSSProperties }) {
  const view = useEntryView(entry);
  const titleId = `${id}-title`;
  const none = entry === undefined || entry.modifier === null || entry.modifier === undefined;
  return (
    <div id={id} className="ab-pop" role="region" aria-labelledby={titleId} style={style}>
      <p className="ab-pop-head">
        <b id={titleId}>{abilityName(ability)}</b>
        <span className="ab-pop-score">
          {entry?.text ?? "—"} ({none ? "—" : formatModifier(entry.modifier!)})
        </span>
      </p>
      <Tags entry={entry} isNew={view.isNewTag} />
      {entry && <p className="ab-pop-text">{entry.explain}</p>}
    </div>
  );
}
