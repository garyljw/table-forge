import { useContext } from "react";
import { Link } from "wouter";
import type { FeatureUse } from "@table-forge/shared";
import { getBackground, getClass, getSpecies } from "../../api/rules.js";
import { Markdown } from "../../components/Markdown.js";
import { joinList } from "../../format.js";
import { diffEntry, type SheetEntry, type SheetModel } from "../builderSheet.js";
import type { SheetFeature } from "../builderFeatures.js";
import type { BackgroundOption, ClassOption, SpeciesOption } from "../builderLogic.js";
import type { StepId } from "../builderSteps.js";
import { Panel } from "./Panel.js";
import { useOpener } from "./Picker.js";
import { Meaning, Prompt } from "./parts.js";
import { keepInPlace } from "./reveal.js";
import { useFetchAhead, useRulesText, type TextSource } from "./rulesText.js";
import { SheetViewContext, SourceNames, useSettled } from "./sheetView.js";
import { Chips, Fold, SheetUiContext, stepsOf, useDim, useOpen } from "./sheetUi.js";

const GROUPS: readonly [FeatureUse, string][] = [
  ["turn", "On your turn"],
  ["trigger", "When something happens"],
  ["always", "Always on"],
];

type FeatureSheetEntry = SheetEntry & { feature: SheetFeature };
const listed = (model: SheetModel) => Object.values(model).filter((e): e is FeatureSheetEntry => e.feature !== undefined);

/** Which rules page a record is on. */
const PAGE: Record<SheetFeature["role"], string> = { class: "classes", subclass: "classes", race: "races", subrace: "races", background: "backgrounds" };

type RulesRecord = Awaited<ReturnType<typeof getClass | typeof getSpecies | typeof getBackground>>;

/** The record with a feature's rules text. Several features can share one. */
function record(f: SheetFeature): TextSource<RulesRecord> {
  const page = PAGE[f.role];
  const get = page === "classes" ? getClass : page === "races" ? getSpecies : getBackground;
  return { key: `${page}/${f.recordId}`, load: () => get(f.recordId) };
}

/** The feature's own rules text in its record, or null when the record does not have it. */
function textIn({ data }: RulesRecord, f: SheetFeature, name: string): string | null {
  if ("features" in data) return data.features.find((x) => x.id === f.featureId)?.description ?? null;
  return ("traits" in data ? data.traits : data.benefits).find((x) => x.name === name)?.description ?? null;
}

/** The full rules text. Its record is usually here already, fetched ahead for the line on the sheet. */
function FeatureText({ entry }: { entry: FeatureSheetEntry }) {
  const f = entry.feature;
  const state = useRulesText(record(f));
  const text = state.status === "ok" ? textIn(state.data, f, entry.label) : null;
  return (
    <>
      {state.status === "loading" && (
        <p className="b-quiet" role="status" data-loading>
          Loading the rules text…
        </p>
      )}
      {state.status === "error" && (
        <p className="sheet-caveat" role="alert">
          The rules text could not be loaded.
        </p>
      )}
      {state.status === "ok" && (text ? <Markdown headingStart={5}>{text}</Markdown> : <p className="b-quiet">The rules text for this was not found.</p>)}
      <p>
        <Link href={`/${PAGE[f.role]}/${f.recordId}`}>Read about {f.owner} on the rules page</Link>
      </p>
    </>
  );
}

const From = ({ feature }: { feature: SheetFeature }) => (
  <p className="b-quiet">
    From your {feature.role}, {feature.owner}.
  </p>
);

/** The character's own numbers, under the summary. Each wraps as a whole. */
function Numbers({ numbers }: { numbers: SheetFeature["numbers"] }) {
  if (!numbers) return null;
  return (
    <>
      {" "}
      <span className="feat-nums">
        {numbers.map((n) => (
          <span key={n.shows} className={`feat-num${n.unknown ? " is-unknown" : ""}`}>
            {n.before}
            {n.strong && <b>{n.strong}</b>}
            {n.after}
            {/* So a screen reader pauses between them. */}
            <span className="sr-only">. </span>
          </span>
        ))}
      </span>
    </>
  );
}

/** Where each number comes from: its sum as chips, or one plain line. */
function HowWorkedOut({ numbers }: { numbers: SheetFeature["numbers"] }) {
  if (!numbers?.length) return null;
  return (
    <div className="feat-workings">
      {numbers.map((n) =>
        n.parts.length > 0 ? (
          <div key={n.shows} className="feat-how">
            <p>
              {n.before}
              {n.strong}
              {n.after}:
            </p>
            <Chips parts={n.parts} />
            {n.note && <p>{n.note}</p>}
          </div>
        ) : (
          <p key={n.shows}>{n.note}</p>
        ),
      )}
    </div>
  );
}

/** `todo` is as picked, not as a preview would leave it; `changed` marks a pick or number a preview would change. */
function Line({ entry, added, changed, todo, onOpenStep }: { entry: FeatureSheetEntry; added: boolean; changed: boolean; todo?: SheetFeature["todo"]; onOpenStep?: (id: StepId, what?: string) => void }) {
  const opener = useOpener();
  const at = useOpen(entry.key, entry.label);
  const glow = useContext(SheetViewContext).glow.get(entry.key);
  const dim = useDim(stepsOf(entry));
  // Not for a line only a preview shows.
  const ahead = useFetchAhead(added ? null : record(entry.feature), true);
  return (
    <li className={["feat", added ? "is-added" : "", changed ? "is-preview" : "", glow ? `glow-${glow}` : "", dim ? "dim" : ""].filter(Boolean).join(" ")} data-key={entry.key} data-opened={at.open || undefined}>
      <button
        {...at.buttonProps}
        {...ahead}
        className="feat-btn"
        onClick={(e) => {
          // Another line closing above must not take this one away from the pointer.
          keepInPlace(e.currentTarget);
          at.buttonProps.onClick(e);
        }}
      >
        {added && <span className="sr-only">new: </span>}
        <b>
          {entry.label}
          {entry.feature.pick && `: ${entry.feature.pick}`}
        </b>{" "}
        <span>{entry.text}</span>
        <Numbers numbers={entry.feature.numbers} />
      </button>
      {todo && (
        <button type="button" className="todo" aria-label={`Still to choose: ${entry.label}`} onClick={() => onOpenStep?.(todo.step, todo.what)} {...opener(`about:${todo.what}`)}>
          Still to choose
        </button>
      )}
      <SourceNames tags={entry.tags} />
      <Fold at={at}>
        <From feature={entry.feature} />
        <HowWorkedOut numbers={entry.feature.numbers} />
        <FeatureText entry={entry} />
      </Fold>
    </li>
  );
}

/** The Fighting Style choice. `feature` is its recorded line, when there is one: its rules text is shown here. */
function StylePanel({ entry, feature, onOpenStep }: { entry: SheetEntry; feature?: FeatureSheetEntry; onOpenStep?: (id: StepId, what?: string) => void }) {
  const opener = useOpener();
  useFetchAhead(feature ? record(feature.feature) : null, true);
  return (
    <li className="feat">
      <Panel
        title="Fighting Style"
        level="h4"
        entry={entry}
        steps={["class"]}
        detail={
          <>
            <Meaning meaning="A fighting specialty your class lets you pick once. It gives a small, permanent bonus. Pick it in the Class step." />
            <p>{entry.explain}</p>
            {feature && (
              <>
                <From feature={feature.feature} />
                <FeatureText entry={feature} />
              </>
            )}
          </>
        }
      >
        {entry.text !== "—" ? (
          entry.text
        ) : (
          <button type="button" className="todo" onClick={() => onOpenStep?.("class", "style")} {...opener("about:style")}>
            Not picked yet. Pick one in the Class step.
          </button>
        )}
      </Panel>
    </li>
  );
}

interface FeaturesProps {
  display: SheetModel;
  cls: ClassOption | null;
  subclass: ClassOption | null;
  race: SpeciesOption | null;
  subrace: SpeciesOption | null;
  background: BackgroundOption | null;
  onOpenStep?: (id: StepId, what?: string) => void;
}

/** Features and traits: one line each, grouped by when they matter; a line opens to its full rules text. */
export function Features({ display, cls, subclass, race, subrace, background, onOpenStep }: FeaturesProps) {
  const { committed, previewing } = useContext(SheetViewContext);
  const { openKey } = useContext(SheetUiContext);
  const settled = useSettled(display);
  const comparing = previewing && committed !== null;
  const entries = listed(display);
  const shown = entries.filter((e) => !e.feature.inStylePanel);
  const removed = comparing ? listed(committed).filter((e) => !e.feature.inStylePanel && !display[e.key]) : [];
  const style = display.fightingStyle;
  const styleFeature = entries.find((e) => e.feature.inStylePanel);

  // The notes are about what is picked, not about what is pointed at.
  const picked = [cls, subclass, race, subrace, background].flatMap((r) => (r ? [r] : []));
  const has = new Set(listed(settled).map((e) => e.feature.recordId));
  if (settled.fightingStyle && cls) has.add(cls.summary.id);
  const bare = picked.filter((r) => !has.has(r.summary.id));
  const unrecorded = bare.filter((r) => r.facts === null).map((r) => r.summary.name);
  // Recorded, with no lines: what it gives is all shown elsewhere on the sheet.
  const elsewhere = bare.filter((r) => r.facts !== null).map((r) => r.summary.name);

  return (
    <section className="sheet-features" aria-labelledby="sheet-features-title">
      <h2 id="sheet-features-title">Features and traits</h2>
      {picked.length === 0 && <Prompt>Pick a class, race or background to see what it gives you.</Prompt>}
      <div className="feat-groups">
        {GROUPS.map(([use, title]) => {
          const now = shown.filter((e) => e.feature.use === use);
          const gone = removed.filter((e) => e.feature.use === use);
          const panel = use === "always" ? style : undefined;
          if (now.length === 0 && gone.length === 0 && !panel) return null;
          const wide = now.some((e) => e.key === openKey) || panel?.key === openKey;
          return (
            <div key={use} className={`feat-group${wide ? " is-wide" : ""}`} role="group" aria-labelledby={`feat-${use}`}>
              <h3 id={`feat-${use}`}>{title}</h3>
              <ul>
                {panel && <StylePanel entry={panel} feature={styleFeature} onOpenStep={onOpenStep} />}
                {now.map((e) => (
                  <Line
                    key={e.key}
                    entry={e}
                    added={comparing && !committed[e.key]}
                    changed={comparing && !!committed[e.key] && diffEntry(committed[e.key], e).parts.length > 0}
                    todo={settled[e.key]?.feature?.todo}
                    onOpenStep={onOpenStep}
                  />
                ))}
                {gone.map((e) => (
                  <li key={e.key} className="feat is-removed" data-key={e.key}>
                    <span className="sr-only">removed: </span>
                    <s>
                      <b>{e.label}</b> {e.text}
                    </s>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      {unrecorded.length > 0 && <p className="b-quiet">Features are not recorded yet for {joinList(unrecorded, "and")}.</p>}
      {elsewhere.length > 0 && (
        <p className="b-quiet">
          What {joinList(elsewhere, "and")} {elsewhere.length === 1 ? "gives" : "give"} you is already in the numbers and lists above.
        </p>
      )}
    </section>
  );
}
