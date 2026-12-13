import { useEffect, useId, useRef, useState } from "react";
import { Link } from "wouter";
import { subclassChoiceLevel } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { getBuilderOptions } from "../api/builder.js";
import { Async } from "../components/States.js";
import { useApi } from "../hooks/useApi.js";
import { useBuilderDraft } from "../hooks/useBuilderDraft.js";
import { useMediaQuery } from "../hooks/useMediaQuery.js";
import { useDebouncedParam } from "../hooks/useQueryParams.js";
import { allowedBackgrounds, aloneCard, backgroundCards, baseClasses, baseSpecies, classCards, classRanking, raceCards, subclassesOf, subspeciesOf, withAlone, type Card } from "./builderLogic.js";
import { ABILITY_PARAMS } from "./abilityScoreState.js";
import type { ParamPatch } from "../hooks/useQueryParams.js";
import { CardGroup } from "./builder/Cards.js";
import { AbilityScores } from "./builder/AbilityScores.js";
import { AbilityStrip } from "./builder/AbilityStrip.js";
import { PickBox, StepBox } from "./builder/PickBox.js";
import { SheetViewContext, useGlow } from "./builder/sheetView.js";
import { STEP_CLASS, StepBar } from "./builder/StepBar.js";
import { DEFAULT_EXPLAIN, buildSheetModel, deriveSelection, describeChange, diffSheets, withPatch } from "./builderSheet.js";
import { STEPS, firstUnfinished, nextStep, stepAfter, stepSummary, stepsDone, type StepId } from "./builderSteps.js";
import { SheetBody } from "./builder/Sheet.js";

/** Every key the builder stores in its draft (this browser's localStorage, not the URL). `abc` holds the free-choice ability increases, groups split by ";", abilities by ",". */
const BUILDER_PARAMS = ["name", "class", "subclass", "race", "subrace", "background", "abc", ...ABILITY_PARAMS] as const;

type PickerId = "class" | "race" | "background";

/** The width below which the builder uses the phone layout (the same breakpoint as the stylesheet). */
export const NARROW_QUERY = "(max-width: 699px)";

export function CharacterBuilderPage() {
  const state = useApi((s) => getBuilderOptions(s), "builder-options");
  return (
    <section className="builder-wide">
      <h1>Character builder</h1>
      <Async state={state}>{(options) => <Builder options={options} />}</Async>
    </section>
  );
}

function Builder({ options }: { options: BuilderOptionsResponse }) {
  if (baseClasses(options).length === 0 && baseSpecies(options).length === 0 && allowedBackgrounds(options).length === 0) {
    return <p className="builder-note">Character building currently uses the Player&apos;s Handbook, which isn&apos;t available to you yet.</p>;
  }
  return <GuidedBuilder options={options} />;
}

function GuidedBuilder({ options }: { options: BuilderOptionsResponse }) {
  const { params, update, saveFailed } = useBuilderDraft(BUILDER_PARAMS);
  const [name, setName, resetName] = useDebouncedParam(params.get("name") ?? "", (v) => update({ name: v }));
  const narrow = useMediaQuery(NARROW_QUERY);
  // Phone only: whether the choices or the sheet are showing.
  const [phoneView, setPhoneView] = useState<"choose" | "sheet">("choose");
  const classBtnRef = useRef<HTMLButtonElement>(null);
  const backgroundBtnRef = useRef<HTMLButtonElement>(null);
  const raceBtnRef = useRef<HTMLButtonElement>(null);
  const abilitiesBtnRef = useRef<HTMLButtonElement>(null);
  const focusPanel = useRef(false);
  const panelId = useId();
  const abilitiesId = useId();
  const [confirmingReset, setConfirmingReset] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const startAgainRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmingReset) yesRef.current?.focus();
  }, [confirmingReset]);

  // Picks from the saved draft are only used when they match the data (and each other).
  const sel = deriveSelection(options, (k) => params.get(k));
  const { race, subrace, subraceNone, cls, subclass, background, abilities, picks, increases } = sel;

  const ranking = cls ? classRanking(cls, subclass) : null;
  const raceSubs = race ? subspeciesOf(options, race.summary.id) : [];
  const clsSubs = cls ? subclassesOf(options, cls.summary.id) : [];
  const choiceLevel = cls ? subclassChoiceLevel(cls.facts ?? undefined) : null;

  const races = raceCards(options, ranking, race);
  const classes = classCards(options, increases, cls);

  const subracePending = race !== null && raceSubs.length > 0 && subrace === null && !subraceNone;
  const stepInputs = {
    className: cls?.summary.name ?? null,
    subclassName: subclass?.summary.name ?? null,
    raceName: race?.summary.name ?? null,
    subraceName: subrace?.summary.name ?? null,
    subracePending,
    backgroundName: background?.summary.name ?? null,
    abilities,
    increases,
    picks,
  };
  const done = stepsDone(stepInputs);
  // Which step is open (only one at a time). On load: the first unfinished step, or none.
  const [openId, setOpenId] = useState<StepId | null>(() => firstUnfinished(done));
  useEffect(() => {
    if (focusPanel.current && openId !== null) {
      focusPanel.current = false;
      panelRef.current?.focus();
    }
  }, [openId]);

  // What hovering or focusing a choice would change (laptop), the pending choice shown in the tray (phone), and the box explained at the top.
  const [preview, setPreview] = useState<ParamPatch | null>(null);
  const [tray, setTray] = useState<{
    name: string;
    patch: ParamPatch;
    then: () => void;
  } | null>(null);
  const [explainKey, setExplainKey] = useState<string | null>(null);
  const trayRef = useRef<HTMLElement>(null);
  const trayOpener = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const get = (k: string) => params.get(k);
  const committedModel = buildSheetModel(sel);
  const glow = useGlow(committedModel);
  const previewModel = preview ? buildSheetModel(deriveSelection(options, withPatch(get, preview))) : null;
  const trayModel = tray ? buildSheetModel(deriveSelection(options, withPatch(get, tray.patch))) : null;
  const trayChanges = trayModel ? diffSheets(committedModel, trayModel) : [];
  useEffect(() => {
    if (tray) trayRef.current?.focus();
  }, [tray]);
  // The tray is phone-only: leaving the phone layout closes it.
  useEffect(() => {
    if (!narrow) setTray(null);
  }, [narrow]);
  useEffect(() => setPreview(null), [openId]);
  /** Commits a change to the draft: the preview is over. */
  const commit = (patch: ParamPatch) => {
    setPreview(null);
    update(patch);
  };
  /** A pick from a card: on a phone it opens the tray first, elsewhere it commits at once. */
  const pick = (cardName: string, patch: ParamPatch, then: () => void) => {
    if (narrow) {
      trayOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setTray({ name: cardName, patch, then });
      return;
    }
    commit(patch);
    then();
  };
  const closeTray = () => {
    setTray(null);
    trayOpener.current?.focus();
  };
  const chooseFromTray = () => {
    if (!tray) return;
    const t = tray;
    setTray(null);
    commit(t.patch);
    t.then();
    sheetRef.current?.focus();
  };
  const cardProps = (patchOf: (c: Card) => ParamPatch, then: (c: Card) => void) => ({
    onPick: (c: Card) => pick(c.name, patchOf(c), () => then(c)),
    onPreview: narrow ? undefined : (c: Card | null) => setPreview(c ? patchOf(c) : null),
    repick: narrow,
  });
  // Re-choosing what is already picked must not clear its sub-pick (subclass, subrace, free-choice picks).
  const classPatch = (c: Card): ParamPatch => (c.primary === cls?.summary.id ? { class: c.primary } : { class: c.primary, subclass: undefined });
  const subclassPatch = (c: Card): ParamPatch => ({
    subclass: c.secondary ?? undefined,
  });
  const racePatch = (c: Card): ParamPatch => (c.primary === race?.summary.id ? { race: c.primary } : { race: c.primary, subrace: undefined, abc: undefined });
  const subracePatch = (c: Card): ParamPatch => ({
    subrace: c.secondary ?? "none",
    abc: undefined,
  });
  const backgroundPatch = (c: Card): ParamPatch => ({ background: c.primary });

  const hasPicks = name.trim() !== "" || BUILDER_PARAMS.some((k) => params.has(k));
  const startAgain = () => {
    commit(Object.fromEntries(BUILDER_PARAMS.map((k) => [k, undefined])));
    resetName();
    setExplainKey(null);
    // Back to the start: the first step is open again.
    setOpenId("class");
    setConfirmingReset(false);
  };
  const cancelReset = () => {
    setConfirmingReset(false);
    startAgainRef.current?.focus();
  };

  const btnFor = (id: StepId) => (id === "class" ? classBtnRef : id === "race" ? raceBtnRef : id === "background" ? backgroundBtnRef : abilitiesBtnRef);
  /** Opens a step (or closes it when it is already open). On a phone, opening shows the choices. */
  const toggle = (id: StepId) => {
    setOpenId(openId === id ? null : id);
    if (narrow && openId !== id) setPhoneView("choose");
  };
  /** After a pick: stay open if the section still has a step to do (subclass, subrace), otherwise close. */
  const after = (id: PickerId, stillOpen: boolean) => {
    setOpenId(stillOpen ? id : null);
    if (stillOpen) return;
    // On a phone the pick is shown on the sheet; elsewhere the picked card is about to unmount, so hand focus to the box's button.
    if (narrow) setPhoneView("sheet");
    else btnFor(id).current?.focus();
  };
  const goNext = (id: StepId) => {
    const n = stepAfter(id);
    if (n === null) return;
    focusPanel.current = true;
    setOpenId(n);
  };
  const panelRef = useRef<HTMLElement>(null);
  const closeOnEscape = (e: React.KeyboardEvent) => {
    if (e.key !== "Escape" || openId === null) return;
    // Only from inside the open panel or its own button (not, say, the name box).
    const t = e.target as Node;
    const btn = btnFor(openId);
    if (!panelRef.current?.contains(t) && !btn.current?.contains(t)) return;
    e.stopPropagation();
    setOpenId(null);
    if (narrow) setPhoneView("sheet");
    else btn.current?.focus();
  };
  const nextButton = (id: StepId) => {
    const n = stepAfter(id);
    if (n === null) return null;
    return (
      <button type="button" className="b-btn b-next" onClick={() => goNext(id)}>
        Next: {STEPS.find((s) => s.id === n)!.label} {"\u2192"}
      </button>
    );
  };

  const raceSummary = race ? `${race.summary.name}${subrace ? ` — ${subrace.summary.name}` : ""}` : null;
  const backgroundCardList = backgroundCards(options);
  const classSummary = cls ? `${cls.summary.name}${subclass ? ` — ${subclass.summary.name}` : ""}` : null;

  const rulesLinks = (base: string, items: ({ summary: { id: string; name: string } } | null)[]) => {
    const picked = items.filter((i): i is { summary: { id: string; name: string } } => i !== null);
    if (picked.length === 0) return null;
    return (
      <p className="sheet-rules">
        Read the rules:{" "}
        {picked.map((i, n) => (
          <span key={i.summary.id}>
            {n > 0 && " · "}
            <Link href={`/${base}/${i.summary.id}`}>{i.summary.name}</Link>
          </span>
        ))}
      </p>
    );
  };

  const summaries = Object.fromEntries(STEPS.map((s) => [s.id, stepSummary(s.id, stepInputs, done[s.id])])) as Record<StepId, string>;
  const next = nextStep(done, openId);
  const showSheet = !narrow || phoneView === "sheet";
  const showChoose = !narrow || phoneView === "choose";
  const panelClass = (id: StepId) => `sheet-select ${STEP_CLASS[id]}`;

  return (
    <div className="builder">
      {saveFailed && (
        <p className="builder-note" role="alert">
          Your browser isn&apos;t letting this page keep your character, so it will be lost if you refresh or leave.
        </p>
      )}
      <SheetViewContext.Provider
        value={{
          committed: committedModel,
          previewing: previewModel !== null,
          glow,
          explainKey,
          onExplain: setExplainKey,
        }}
      >
        {narrow && <StepBar open={openId} done={done} summaries={summaries} next={next} controls={showChoose && openId !== null ? (openId === "abilities" ? abilitiesId : panelId) : undefined} onSelect={toggle} abilitiesRef={abilitiesBtnRef} />}
        <div ref={sheetRef} tabIndex={-1} className="builder-sheet" role="region" aria-label="Character sheet" onKeyDown={closeOnEscape}>
          {!narrow && <AbilityStrip shown={previewModel ?? committedModel} />}
          <div className="sheet-top">
            <p className="b-quiet b-unsaved">Not saved yet: saving comes next.</p>
            {hasPicks && (
              <div className="b-reset">
                {confirmingReset ? (
                  <div role="group" aria-label="Confirm start again" className="b-reset-confirm" onKeyDown={(e) => e.key === "Escape" && cancelReset()}>
                    <span>Clear all choices?</span>
                    <button type="button" ref={yesRef} className="b-btn b-danger" onClick={startAgain}>
                      Yes, start again
                    </button>
                    <button type="button" className="b-btn" onClick={cancelReset}>
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button type="button" ref={startAgainRef} className="b-btn" onClick={() => setConfirmingReset(true)}>
                    Start again
                  </button>
                )}
              </div>
            )}
          </div>

          {narrow && (
            <div className="phone-switch" role="group" aria-label="Show">
              <button type="button" className="b-btn" aria-pressed={phoneView === "choose"} onClick={() => setPhoneView("choose")}>
                Choose
              </button>
              <button type="button" className="b-btn" aria-pressed={phoneView === "sheet"} onClick={() => setPhoneView("sheet")}>
                Sheet
              </button>
            </div>
          )}

          {showSheet && (
            <div role="status" className="explain-line">
              <b>Where it comes from: </b>
              {explainKey !== null ? (committedModel[explainKey]?.explain ?? DEFAULT_EXPLAIN) : DEFAULT_EXPLAIN}
            </div>
          )}

          {showSheet && (
            <>
              <div className="sheet-head">
                <label className="sheet-field sheet-name">
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your character" />
                  <span className="sheet-label">Character name</span>
                </label>
                {narrow ? (
                  <>
                <PickBox
                  label="Class"
                  stepClass={STEP_CLASS.class}
                  value={classSummary}
                  open={openId === "class"}
                  controls={showChoose ? panelId : undefined}
                  onToggle={() => toggle("class")}
                  buttonRef={classBtnRef}
                  extra={rulesLinks("classes", [cls, subclass])}
                />
                <PickBox
                  label="Race"
                  stepClass={STEP_CLASS.race}
                  value={raceSummary}
                  open={openId === "race"}
                  controls={showChoose ? panelId : undefined}
                  onToggle={() => toggle("race")}
                  buttonRef={raceBtnRef}
                  extra={rulesLinks("races", [race, subrace])}
                />
                <PickBox
                  label="Background"
                  stepClass={STEP_CLASS.background}
                  value={background?.summary.name ?? null}
                  open={openId === "background"}
                  controls={showChoose ? panelId : undefined}
                  onToggle={() => toggle("background")}
                  buttonRef={backgroundBtnRef}
                  extra={rulesLinks("backgrounds", [background])}
                />
                  </>
                ) : (
                  STEPS.map((st, i) => (
                    <StepBox
                      key={st.id}
                      label={st.label}
                      num={i + 1}
                      done={done[st.id]}
                      value={st.id === "class" ? classSummary : st.id === "race" ? raceSummary : st.id === "background" ? (background?.summary.name ?? null) : summaries.abilities}
                      isNext={next === st.id}
                      open={openId === st.id}
                      controls={st.id === "abilities" ? abilitiesId : panelId}
                      onToggle={() => toggle(st.id)}
                      buttonRef={btnFor(st.id)}
                      stepClass={STEP_CLASS[st.id]}
                      extra={st.id === "class" ? rulesLinks("classes", [cls, subclass]) : st.id === "race" ? rulesLinks("races", [race, subrace]) : st.id === "background" ? rulesLinks("backgrounds", [background]) : null}
                    />
                  ))
                )}
              </div>
              {openId === null && !cls && !race && !background && <p className="b-hint sheet-invite">Click Class, Race or Background to choose.</p>}
            </>
          )}

          {showChoose && openId === "class" && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("class")} aria-label="Choose a class">
              <h2>Choose a class</h2>
              {increases && race && <p className="b-hint">Ordered by how well each class suits your {race.summary.name}.</p>}
              <CardGroup label="Class" name="class" cards={classes.base} isSelected={(c) => cls?.summary.id === c.primary} {...cardProps(classPatch, (c) => after("class", subclassesOf(options, c.primary).length > 0))} />
              {cls && clsSubs.length > 0 && (
                <>
                  <h3 className="b-step-title">Subclass</h3>
                  <p className="b-hint">{choiceLevel !== null ? `You choose this at level ${choiceLevel}` : "You choose this later"} — you can pick now to preview it, or skip.</p>
                  <CardGroup label="Subclass" name="subclass" heading="h4" cards={classes.subs} isSelected={(c) => subclass?.summary.id === c.secondary} {...cardProps(subclassPatch, () => after("class", false))} />
                  <button
                    type="button"
                    className="b-btn"
                    onClick={() => {
                      pick("no subclass", { subclass: "none" }, () => after("class", false));
                    }}
                  >
                    Skip subclass for now
                  </button>
                </>
              )}
              <div className="b-foot">
                {cls && (
                  <button type="button" className="b-btn b-clear" onClick={() => commit({ class: undefined, subclass: undefined })}>
                    Clear class
                  </button>
                )}
                {nextButton("class")}
              </div>
            </section>
          )}
          {showChoose && openId === "race" && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("race")} aria-label="Choose a race">
              <h2>Choose a race</h2>
              {ranking && cls && <p className="b-hint">Ordered by how well each race suits your {cls.summary.name}.</p>}
              <CardGroup label="Race" name="race" cards={races.base} isSelected={(c) => race?.summary.id === c.primary} {...cardProps(racePatch, (c) => after("race", subspeciesOf(options, c.primary).length > 0))} />
              {race && raceSubs.length > 0 && (
                <>
                  <h3 className="b-step-title">Subrace</h3>
                  <CardGroup
                    label="Subrace"
                    name="subrace"
                    heading="h4"
                    cards={withAlone(races.subs, aloneCard(options, ranking, race))}
                    isSelected={(c) => (c.secondary === null ? subraceNone : subrace?.summary.id === c.secondary)}
                    {...cardProps(subracePatch, () => after("race", false))}
                  />
                </>
              )}
              <div className="b-foot">
                {race && (
                  <button
                    type="button"
                    className="b-btn b-clear"
                    onClick={() =>
                      commit({
                        race: undefined,
                        subrace: undefined,
                        abc: undefined,
                      })
                    }
                  >
                    Clear race
                  </button>
                )}
                {nextButton("race")}
              </div>
            </section>
          )}
          {showChoose && openId === "background" && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("background")} aria-label="Choose a background">
              <h2>Choose a background</h2>
              <CardGroup label="Background" name="background" cards={backgroundCardList} isSelected={(c) => background?.summary.id === c.primary} {...cardProps(backgroundPatch, () => after("background", false))} />
              <div className="b-foot">
                {background && (
                  <button type="button" className="b-btn b-clear" onClick={() => commit({ background: undefined })}>
                    Clear background
                  </button>
                )}
                {nextButton("background")}
              </div>
            </section>
          )}
          {!narrow && (
            <AbilityScores
              layout="panel"
              race={race}
              subrace={subrace}
              increases={increases}
              subracePending={subracePending}
              scores={abilities}
              picks={picks}
              ranking={ranking}
              onChange={commit}
              editing={openId === "abilities"}
              footer={nextButton("abilities")}
              sectionRef={openId === "abilities" ? panelRef : undefined}
              id={abilitiesId}
              onPreview={setPreview}
            />
          )}
          {narrow && phoneView === "choose" && openId === null && <p className="b-hint">Pick a step above to choose.</p>}

          {(showSheet || openId === "abilities") && (
            <SheetBody
              race={race}
              subrace={subrace}
              background={background}
              cls={cls}
              subclass={subclass}
              choiceLevel={choiceLevel}
              increases={increases}
              subracePending={subracePending}
              abilities={abilities}
              picks={picks}
              onAbilities={commit}
              display={previewModel ?? committedModel}
              onPreview={narrow ? undefined : setPreview}
              abilitiesOpen={narrow && showChoose && openId === "abilities"}
              abilitiesFooter={nextButton("abilities")}
              abilitiesRef={openId === "abilities" ? panelRef : undefined}
              abilitiesId={abilitiesId}
              part={!narrow ? "noAbilities" : showSheet ? "all" : "abilitiesOnly"}
            />
          )}
        </div>
        {tray && (
          <section
            ref={trayRef}
            tabIndex={-1}
            className="tray"
            aria-label={`If you choose ${tray.name}`}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.stopPropagation();
                closeTray();
              }
            }}
          >
            <p className="tray-title">If you choose {tray.name}, your sheet changes:</p>
            <ul className="tray-lines">
              {trayChanges.map((c) => (
                <li key={c.key}>{describeChange(c)}</li>
              ))}
              {trayChanges.length === 0 && <li className="b-quiet">Nothing new: this is your current choice.</li>}
            </ul>
            <div className="tray-buttons">
              <button type="button" className="b-btn" onClick={closeTray}>
                Back
              </button>
              <button type="button" className="b-btn b-next" onClick={chooseFromTray}>
                Choose {tray.name}
              </button>
            </div>
          </section>
        )}
      </SheetViewContext.Provider>
    </div>
  );
}
