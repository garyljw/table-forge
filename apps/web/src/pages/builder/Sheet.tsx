import { useContext, type ComponentProps, type ReactNode } from "react";
import { ABILITY_ORDER, validateChoicePicks, type CheckedChoice, type ChoicePicks, type SpeciesIncreases } from "@table-forge/core";
import type { SheetModel } from "../builderSheet.js";
import { NONE, abilityKey } from "../builderSheet.js";
import type { BackgroundOption, ClassOption, SpeciesOption } from "../builderLogic.js";
import type { StepId } from "../builderSteps.js";
import { About } from "./About.js";
import { AbilityColumns, type ScoreControls, type SkillRowPicks } from "./Abilities.js";
import { Attacks } from "./Attacks.js";
import { EquipmentBox } from "./EquipmentBox.js";
import { Features } from "./Features.js";
import { PendingChoices } from "./PendingChoices.js";
import { PickerContext, PickerSite, useOpener } from "./Picker.js";
import { Tallest, useSettled } from "./sheetView.js";
import { Training } from "./Training.js";
import { VitalsRow } from "./Vitals.js";

export interface SheetBodyProps {
  /** What to show: the committed sheet, or a preview of a choice. */
  display: SheetModel;
  background: BackgroundOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  increases: SpeciesIncreases | null;
  subracePending: boolean;
  picks: ChoicePicks;
  /** While the sheet is choosing: what is worn, under Armour Class (null when nothing owned goes there). */
  worn: string | null;
  canChangeHands: boolean;
  /** Opens the picker of armour, or of what is held. */
  onWear: (what: "armour" | "hands") => void;
  /** The player's picks of tools, skills, expertise and languages, checked, by choice id. */
  checked: Readonly<Record<string, CheckedChoice>>;
  /** A "Still to choose" button leads to this step; `what` says which choice in it. */
  /** The tool picks still to make. */
  toolsToChoose?: ComponentProps<typeof Training>["toolsToChoose"];
  onOpenStep?: (id: StepId, what?: string) => void;
  /** Above the ability columns, and in them, while a wide screen's coach is hidden: the choices are made on the sheet. */
  tools?: ReactNode;
  scoreControls?: ScoreControls | null;
  /** The skill rows that can be picked from, while the sheet is picking. */
  skillRows?: SkillRowPicks | null;
  /** The Spells section, for a character with magic. */
  spells?: ReactNode;
  /** Changes with the step (and a reset): the blocks may get shorter again. */
  hold: string;
}

/** What the dots beside saves and skills mean. The rarer marks are only explained while one is on the sheet. */
function DotLegend({ display }: { display: SheetModel }) {
  const rows = Object.values(display).filter((e) => e.key.startsWith("save.") || e.key.startsWith("skill."));
  return (
    <ul className="dot-legend" aria-label="What the dots mean">
      <li>
        <span className="prof-dot on" aria-hidden="true" />
        Filled dot: you are trained, so you add your proficiency bonus
      </li>
      {rows.some((e) => e.expert) && (
        <li>
          <span className="prof-dot on expert" aria-hidden="true" />
          Ringed dot: expertise, so the bonus counts twice
        </li>
      )}
      {rows.some((e) => e.caveat) && (
        <li>
          <span className="prof-dot unknown" aria-hidden="true" />
          Dashed dot: not known yet
        </li>
      )}
    </ul>
  );
}

/** What is still to do for the ability area, and the plain facts about race bonuses that are not in the numbers. */
function AbilityNotes({ display: shown, race, increases, subracePending, picks, onOpenStep }: Pick<SheetBodyProps, "display" | "race" | "increases" | "subracePending" | "picks" | "onOpenStep">) {
  const display = useSettled(shown);
  const unset = ABILITY_ORDER.filter((a) => (display[abilityKey(a)]?.text ?? NONE) === NONE);
  const valid = increases ? validateChoicePicks(increases.choices, picks) : [];
  const toPick = increases ? increases.choices.filter((c, i) => (valid[i]?.length ?? 0) < c.count) : [];
  const skills = display.skillChoices;
  const opener = useOpener();
  return (
    <div className="ab-notes">
      <DotLegend display={display} />
      {(increases?.choices.length ?? 0) > 0 && (
        <button type="button" className="todo" style={toPick.length > 0 ? undefined : { visibility: "hidden" }} onClick={() => onOpenStep?.("abilities", "bonus")}>
          Pick your race&apos;s ability bonus
        </button>
      )}
      {skills && (skills.items?.length ?? 0) > 0 && <PendingChoices entry={skills} label="skills to choose" onOpenStep={onOpenStep} />}
      {!race && <p className="b-quiet">Pick a race to add its bonuses.</p>}
      {subracePending && race && (
        <button type="button" className="todo" onClick={() => onOpenStep?.("race", "subrace")} {...opener("note:subrace")}>
          Choose a subrace, or just {race.summary.name}
        </button>
      )}
      {race && !increases && <p className="b-quiet">Race bonuses are not recorded yet for this race.</p>}
      {/*
        The same words however many are left (the columns show which). Last in the line, and its room always kept, so that the line wraps the
        same with or without it and setting or clearing scores moves nothing below.
      */}
      <button type="button" className="todo" style={unset.length > 0 ? undefined : { visibility: "hidden" }} onClick={() => onOpenStep?.("abilities", "scores")}>
        Set your ability scores
      </button>
    </div>
  );
}

/** The sheet below the name: the vital numbers, the ability columns, attacks, equipment, training, and what is known about the character. */
export function SheetBody(props: SheetBodyProps) {
  const { display, cls, subclass, race, subrace, background, checked, onOpenStep, hold } = props;
  // Trying equipment can lengthen the lists under its picker: room for that is made as the picker opens, so that a preview moves nothing.
  const site = useContext(PickerContext)?.site;
  const tryingGear = site === "equipment";
  return (
    <>
      <VitalsRow display={display} worn={props.worn} onWear={() => props.onWear("armour")} />
      <PickerSite at="armour" />
      {props.tools}
      <AbilityColumns display={display} controls={props.scoreControls} picks={props.skillRows} />
      {/* Kept as tall as it has been, so that choosing what it lists does not pull up what follows. */}
      <Tallest hold={hold}>
        <AbilityNotes {...props} />
      </Tallest>
      <PickerSite at="notes" />
      {props.spells}
      {/* Across the whole sheet, above the box whose buttons open it. */}
      <PickerSite at="equipment" />
      <Tallest className="low" hold={hold} spare={tryingGear ? 96 : 0}>
        <div className="low-col">
          <Attacks display={display} onChooseGear={onOpenStep} onChangeHands={props.canChangeHands ? () => props.onWear("hands") : undefined} />
        </div>
        <div className="low-col">
          <EquipmentBox display={display} onOpenStep={onOpenStep} />
        </div>
        <Training display={display} selection={{ cls, subclass, race, subrace }} toolsToChoose={props.toolsToChoose} onOpenStep={onOpenStep} />
      </Tallest>
      <Tallest hold={hold}>
        <Features display={display} cls={cls} subclass={subclass} race={race} subrace={subrace} background={background} onOpenStep={onOpenStep} />
      </Tallest>
      <Tallest hold={hold}>
        <About display={display} cls={cls} subclass={subclass} race={race} subrace={subrace} background={background} checked={checked} onOpenStep={onOpenStep} />
      </Tallest>
    </>
  );
}
