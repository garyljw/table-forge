import "@fontsource/grenze/500.css";
import "@fontsource/grenze/600.css";
import "@fontsource/grenze/700.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./builder/builder.css";
import "./builder/spells.css";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation, useSearch } from "wouter";
import { encodeFightingStylePick, encodeBasket, encodeEquipmentPicks, encodeWearing, fightingStyleChoice, encodeGoldRoll, encodePicks, equipmentGroups, packContentsById, packShopItems, parseBasket, parseEquipmentPicks, parsePicks, parseWearing, wealthOf, withQuantity, rollFits, featurePickValues, type EquipmentPick, type FeatureChoice, type GoldRoll, type WearingChoice } from "@table-forge/core";
import type { DraftValues } from "../hooks/builderDraftStorage.js";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import { getBuilderOptions } from "../api/builder.js";
import { Async } from "../components/States.js";
import { useApi } from "../hooks/useApi.js";
import { useMediaQuery } from "../hooks/useMediaQuery.js";
import { useDebouncedParam } from "../hooks/useQueryParams.js";
import { BUILDER_DOCUMENTS, allowedBackgrounds, aloneCard, backgroundCards, backgroundMatchState, baseClasses, baseSpecies, classCards, classRanking, raceCards, fightingStyleCards, featureCards, subclassAtLevel1, subclassesOf, subclassSpells, subclassWord, subspeciesOf, withAlone, type Card } from "./builderLogic.js";
import { baseScores, freeChoices, leanAbilities } from "./abilityScoreState.js";
import type { ParamPatch } from "../hooks/useQueryParams.js";
import { Ask, CardGroup, CardList, Choice } from "./builder/Cards.js";
import { PickerContext, PickerSection, PickerSite, type PickerSiteName } from "./builder/Picker.js";
import { backgroundQuestion, classQuestion, equipmentQuestion, featureQuestion, raceQuestion, skillsQuestion, spellsQuestion, styleQuestion, subclassQuestion, subraceQuestion, article } from "./builder/questions.js";
import { NextBar } from "./builder/NextBar.js";
import { keepInPlace, reveal } from "./builder/reveal.js";
import { makeFigures } from "./builder/figures.js";
import { AbilityScores } from "./builder/AbilityScores.js";
import { Coach, loadCoachHidden, saveCoachHidden } from "./builder/Coach.js";
import { closeAllPopups } from "./builder/Popup.js";
import { SheetViewContext, useGlow } from "./builder/sheetView.js";
import { STEP_CLASS, StepBar } from "./builder/StepBar.js";
import { SheetUiContext, useSheetUi } from "./builder/sheetUi.js";
import { Who } from "./builder/Who.js";
import { useArmorCategories, useItemGroups, useRollTables, useShopItems, useTrinketTable, useWeapons, weaponCategoriesOf } from "./builder/useEquipmentRules.js";
import { Confirm } from "./builder/Confirm.js";
import { EquipmentPicks } from "./builder/EquipmentPicks.js";
import { FreeTrinket } from "./builder/FreeTrinket.js";
import { EquipmentMode, GoldShop } from "./builder/GoldShop.js";
import { ArmourChoices, HandChoices, WearingLine, wornLine, type Gear } from "./builder/Wearing.js";
import { itemSetGroupIds, rollTableIds, type EquipmentEnv } from "./builderEquipment.js";
import { groupTitles } from "./builderEquipment.js";
import { BUILDER_LEVEL, STEP_OF_ROLE, buildSheetModel, choiceSources, deriveSelection, describeChange, diffSheets, equipmentDataOf, equipmentOf, finalModifiers, pickInput, wearingOf, withPatch } from "./builderSheet.js";
import { STEPS, stepList, afterPick, equipmentLeft, featuresLeft, firstUnfinished, nextStep, outstanding, skillsLeft, stepAfter, stepSummary, stepsDone, toolChoicesDone, toolsLeft, type StepId } from "./builderSteps.js";
import { activeAfterPick, activeChoice, choiceTitles, distinctTitles, isWasted, rowPicks, sheetChoices, skillStepChoices, skillsProgress } from "./builderPicks.js";
import { useCrumbsBeside } from "./builder/useCrumbsBeside.js";
import { SheetBody } from "./builder/Sheet.js";
import { ToolPicks, toolPrompt } from "./builder/ToolPicks.js";
import { SkillPicks } from "./builder/SkillPicks.js";
import { FeatureNames } from "./builder/FeatureNames.js";
import { SheetTools } from "./builder/SheetTools.js";
import type { SkillRowPicks } from "./builder/Abilities.js";
import { fillRest, spellModel, spellsLeft, spellsProgress } from "./builderSpells.js";
import { FillRest, type Fill } from "./builder/FillRest.js";
import { SpellChooser } from "./builder/SpellChooser.js";
import { MissingLine, SpellSection } from "./builder/SpellSection.js";
import { SpellStep } from "./builder/SpellStep.js";
import { BUILDER_PARAMS, spellPickPatch, useCharacter } from "./builder/useCharacter.js";

/** A card's change: fixed values, or one built on the draft as it is when used, so that a waiting tray never carries old picks. */
type CardPatch = ParamPatch | ((current: DraftValues) => ParamPatch);

type PickerId = "class" | "race" | "background";

/** How long a finished pick stays on show before its picker closes itself. */
export const PICK_SEEN = 350;

/** The pickers for a step's choices, which can have something still to choose. */
type StepPicker = PickerId | "languages" | "equipment";
/** What a sheet's picker chooses, when the coach is hidden. What is worn and held is always filled in, so those are not steps. */
type PickerName = StepPicker | "armour" | "hands";
/** Each picker's heading, its region's name, where it unfolds, and the button that takes focus if the one that opened it has gone. */
const PICKERS: Record<PickerName, { title: string; label: string; site: PickerSiteName; fallback: string }> = {
  class: { title: "Class", label: "Choose a class", site: "who", fallback: "slot:class" },
  race: { title: "Race", label: "Choose a race", site: "who", fallback: "slot:race" },
  background: { title: "Background", label: "Choose a background", site: "who", fallback: "slot:background" },
  languages: { title: "Languages", label: "Choose languages", site: "languages", fallback: "head:languages" },
  equipment: { title: "Equipment", label: "Choose equipment", site: "equipment", fallback: "head:equipment" },
  armour: { title: "Armour", label: "Choose armour", site: "armour", fallback: "head:armour" },
  hands: { title: "In your hands", label: "Choose what you hold", site: "hands", fallback: "head:hands" },
};
const isStepPicker = (p: PickerName): p is StepPicker => p !== "armour" && p !== "hands";

/** The width below which the builder uses the phone layout (the same breakpoint as the stylesheet). */
export const NARROW_QUERY = "(max-width: 699px)";

export function CharacterBuilderPage() {
  const state = useApi((s) => getBuilderOptions(s), "builder-options");
  return (
    <section className="cb-page">
      <h1 className="sr-only">Character builder</h1>
      <Async state={state}>{(options) => <Builder options={options} />}</Async>
    </section>
  );
}

function Builder({ options }: { options: BuilderOptionsResponse }) {
  if (baseClasses(options).length === 0 && baseSpecies(options).length === 0 && allowedBackgrounds(options).length === 0) {
    return <p className="builder-note cb-note">Character building currently uses the Player&apos;s Handbook, which isn&apos;t available to you yet.</p>;
  }
  return <GuidedBuilder options={options} />;
}

function GuidedBuilder({ options }: { options: BuilderOptionsResponse }) {
  const { params, update, saveFailed, sel, spells, magic } = useCharacter(options);
  const [name, setName, resetName] = useDebouncedParam(params.get("name") ?? "", (v) => update({ name: v }));
  const narrow = useMediaQuery(NARROW_QUERY);
  // Phone only: whether the choices or the sheet are showing.
  const [phoneView, setPhoneView] = useState<"choose" | "sheet">("choose");
  const classBtnRef = useRef<HTMLButtonElement>(null);
  const backgroundBtnRef = useRef<HTMLButtonElement>(null);
  const raceBtnRef = useRef<HTMLButtonElement>(null);
  const abilitiesBtnRef = useRef<HTMLButtonElement>(null);
  const skillsBtnRef = useRef<HTMLButtonElement>(null);
  const equipmentBtnRef = useRef<HTMLButtonElement>(null);
  const spellsBtnRef = useRef<HTMLButtonElement>(null);
  /** The spell choice on show (its id), and whether the sheet holds the choosing open while the coach is hidden. Neither is kept. */
  /** A link from the spellbook asks for the Spells step at one of its tabs (`?spells=<choice>`); read once, then dropped from the address. */
  const search = useSearch();
  const [location, navigate] = useLocation();
  const [asked] = useState(() => new URLSearchParams(search).get("spells"));
  const [spellTab, setSpellTab] = useState<string | null>(asked);
  const [spellsOpen, setSpellsOpen] = useState(asked !== null);
  useEffect(() => {
    if (asked !== null) navigate(location, { replace: true });
  }, []);
  /** Set by a press that opens the Spells step: the sheet's section is then brought into view. */
  const showSpells = useRef(asked !== null);
  /** Bumped to replay the pulse round the lit Spells section. */
  const [spellPulse, setSpellPulse] = useState(0);
  const focusPanel = useRef(false);
  // Bumped to ask for focus when the step itself does not change (it may still be hidden or not yet on screen).
  const [focusRequest, setFocusRequest] = useState(0);
  const coachBodyRef = useRef<HTMLDivElement>(null);
  const cbRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  useCrumbsBeside(cbRef, topRef);
  const panelId = useId();
  const abilitiesId = useId();
  const coachId = useId();
  // Whether the coach is folded away (wide screens). Remembered, apart from the draft.
  const [coachHidden, setCoachHidden] = useState(loadCoachHidden);
  // With the coach hidden a wide screen picks skills on the sheet: the choice the player asked for ("" for none). It is not kept.
  const [wantedChoice, setWantedChoice] = useState<string | null>(null);
  const hideCoach = (hidden: boolean) => {
    setWantedChoice(null);
    setCoachHidden(hidden);
    saveCoachHidden(hidden);
  };
  // The part of the sentence being pointed at, if any: what did not come from it is faded.
  const [source, setSource] = useState<StepId | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const startAgainRef = useRef<HTMLButtonElement>(null);
  const coachToggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirmingReset) yesRef.current?.focus();
  }, [confirmingReset]);

  const { race, subrace, subraceNone, cls, subclass, background, abilities, picks, increases, choices, checked, choicePicks } = sel;

  const ranking = cls ? classRanking(cls, subclass) : null;
  const raceSubs = race ? subspeciesOf(options, race.summary.id) : [];
  // Only a class that chooses its subclass at level 1 offers one (and needs one).
  const clsSubs = cls && subclassAtLevel1(cls) ? subclassesOf(options, cls.summary.id) : [];

  const races = raceCards(options, ranking, race);
  const classes = classCards(options, increases, cls);

  const subracePending = race !== null && raceSubs.length > 0 && subrace === null && !subraceNone;
  const subclassPending = clsSubs.length > 0 && subclass === null;
  // The Fighting Style the class offers at this level (if any), and whether it is still to pick.
  const styleChoice = fightingStyleChoice(cls ? { name: cls.summary.name, facts: cls.facts } : null, BUILDER_LEVEL);
  const stylePending = styleChoice !== null && sel.fightingStyle === null;
  // The rules data the equipment step reads: the weapons (also for the "already have" marks on the sheet), armour categories, packs and item-set groups.
  const { weapons, failed: weaponsFailed } = useWeapons();
  const weaponCategories = useMemo(() => weaponCategoriesOf(weapons), [weapons]);
  const armors = useArmorCategories();
  const packs = useMemo(() => packContentsById(options.packs), [options.packs]);
  const groupIds = itemSetGroupIds(equipmentGroups(choiceSources(sel), BUILDER_LEVEL), packs);
  const { groups: itemGroups, failed: failedGroups } = useItemGroups(groupIds);
  // A roll table is fetched only when the background's equipment rolls on one.
  const { tables: rollTables, failed: failedTables } = useRollTables(rollTableIds(equipmentGroups(choiceSources(sel), BUILDER_LEVEL)));
  // The item list for the shop is fetched only once gold is taken (and the class has gold to take).
  const wealth = wealthOf(choiceSources(sel).cls, BUILDER_LEVEL);
  const goldOn = sel.gold.on && wealth !== null;
  const shopState = useShopItems(goldOn);
  // The shop sells the item list and the equipment packs.
  const packItems = useMemo(() => packShopItems(options.packs.filter((p) => (BUILDER_DOCUMENTS as readonly string[]).includes(p.summary.documentKey))), [options.packs]);
  const shop = useMemo(() => ({ items: shopState.items && [...packItems, ...shopState.items], failed: shopState.failed }), [shopState, packItems]);
  // The trinket table is needed for the Equipment step (class and background picked) or for a roll already stored.
  const trinket = useTrinketTable((cls !== null && background !== null) || sel.trinketRoll !== null);
  const equipmentEnv: EquipmentEnv = useMemo(() => ({ trinket, weapons, armors, packs, groups: itemGroups, rollTables, failed: { weapons: weaponsFailed, groups: failedGroups, rollTables: failedTables }, shop }), [trinket, weapons, armors, packs, itemGroups, rollTables, weaponsFailed, failedGroups, failedTables, shop]);
  const equipment = equipmentOf(sel, equipmentEnv);
  const trinketValid = sel.trinketRoll !== null && rollFits(sel.trinketRoll, trinket.status === "loaded" ? trinket.table : null);
  /** A free trinket is there to be had. It is never something left to do. */
  const trinketOpen = !!cls && !!background && trinket.status === "loaded" && !trinketValid;
  const equipmentData = equipmentDataOf(sel, equipmentEnv);
  const hasSpells = sel.spellChoices.length > 0;
  /** What the class calls its subclass, everywhere the player reads of it. */
  const subWord = subclassWord(cls);
  const SubWord = subWord.charAt(0).toUpperCase() + subWord.slice(1);
  const stepInputs = {
    subclassWord: subWord,
    className: cls?.summary.name ?? null,
    subclassName: subclass?.summary.name ?? null,
    raceName: race?.summary.name ?? null,
    subraceName: subrace?.summary.name ?? null,
    subracePending,
    subclassPending,
    stylePending,
    features: {
      class: featuresLeft(sel.featureChoices, sel.featureChecked, "class"),
      race: featuresLeft(sel.featureChoices, sel.featureChecked, "race"),
    },
    backgroundName: background?.summary.name ?? null,
    ...(hasSpells ? { spells: { left: spellsLeft(magic), ...spellsProgress(magic) } } : {}),
    abilities,
    increases,
    picks,
    toolsDone: toolChoicesDone(choices, checked),
    skills: skillsProgress(choices, checked),
    equipment: { ...equipment.progress, complete: equipment.complete },
    left: {
      class: toolsLeft(choices, checked, "class"),
      race: toolsLeft(choices, checked, "race"),
      background: toolsLeft(choices, checked, "background"),
      skills: skillsLeft(choices, checked),
      equipment: equipmentLeft(equipment, equipmentData, sel.gold.roll, shop.failed),
    },
  };
  const done = stepsDone(stepInputs);
  // Which step is open (only one at a time). On load: the first unfinished step, or none.
  const [openId, setOpenId] = useState<StepId | null>(() => (asked !== null && hasSpells ? "spells" : firstUnfinished(done)));
  // Opening or closing a step closes any open pop-up. Not on first mount: a pop-up opened right after the page appears is not "a step change"
  // (the mount effect used to run after such a click and close it, a race that tests hit under load).
  const lastOpenId = useRef(openId);
  useEffect(() => {
    if (lastOpenId.current === openId) return;
    lastOpenId.current = openId;
    closeAllPopups();
  }, [openId]);
  // Each step starts at its top; a pick within a step leaves the scroll where it is.
  useLayoutEffect(() => {
    if (coachBodyRef.current) coachBodyRef.current.scrollTop = 0;
  }, [openId]);
  useEffect(() => {
    if (focusPanel.current && openId !== null) {
      focusPanel.current = false;
      // A phone has put the page at its top, where it should stay.
      panelRef.current?.focus({ preventScroll: narrow });
    }
    // Also after the coach is shown, or a phone moves from the sheet to the choices.
  }, [openId, coachHidden, phoneView, focusRequest]);

  // What hovering or focusing a choice would change (laptop), the pending choice shown in the tray (phone).
  const [preview, setPreview] = useState<ParamPatch | null>(null);
  const [tray, setTray] = useState<{
    name: string;
    patch: CardPatch;
  } | null>(null);
  const trayRef = useRef<HTMLElement>(null);
  const trayOpener = useRef<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const get = (k: string) => params.get(k);
  // The weapons and the rest of the equipment data arrive after the sheet is first shown, so their arrival never makes the sheet glow.
  const committedModel = buildSheetModel(sel, weaponCategories, equipmentEnv, spells);
  const wearing = wearingOf(sel, equipmentEnv, committedModel, equipment);
  // Rules data arriving, or failing to load, moves the glow baseline without glowing. (A failed item group or background roll table
  // changes nothing that is compared, so they are left out: their sets also change when the player changes background.)
  const arrived = useMemo(() => ({}), [weapons, weaponsFailed, armors, packs, itemGroups, rollTables, shopState, trinket, spells]);
  // Counts "Start again" and the Clear buttons: they are not choices, so the coach says nothing about them.
  const [resets, setResets] = useState(0);
  // What the coach says about a change lasts while this does.
  const hold = `${openId}:${resets}`;
  /** How many times the coach has finished folding or unfolding: the sheet's held heights were measured at widths on the way. */
  const [folds, setFolds] = useState(0);
  const { glow, said } = useGlow(committedModel, arrived, hold);
  // Phone only: the card just chosen from the tray, which the foot bar confirms where the player now is. It goes with the next change or step change.
  const [note, setNote] = useState<{ name: string; hold: string } | null>(null);
  useEffect(() => setNote((n) => (n && n.hold !== hold ? null : n)), [hold]);
  const [justChosen, setJustChosen] = useState<{ name: string } | null>(null);
  const bgMatch = backgroundMatchState(cls !== null, finalModifiers(committedModel), abilities.method === "pointBuy" && baseScores(abilities).every((x) => x === 8));
  const backgroundCardList = backgroundCards(options, bgMatch.modifiers);
  const previewSel = preview ? deriveSelection(options, withPatch(get, preview)) : null;
  const previewModel = previewSel ? buildSheetModel(previewSel, weaponCategories, equipmentEnv, spells) : null;
  const sheetUi = useSheetUi(previewModel ? null : source);
  /** A card's change as it would be on the draft as it is now. */
  const patchNow = (patch: CardPatch): ParamPatch => (typeof patch === "function" ? patch(Object.fromEntries(params)) : patch);
  const trayModel = tray ? buildSheetModel(deriveSelection(options, withPatch(get, patchNow(tray.patch))), weaponCategories, equipmentEnv, spells) : null;
  const trayChanges = trayModel ? diffSheets(committedModel, trayModel) : [];
  useEffect(() => {
    if (tray) trayRef.current?.focus();
  }, [tray]);
  // The tray is phone-only: leaving the phone layout closes it.
  useEffect(() => {
    if (!narrow) setTray(null);
  }, [narrow]);
  useEffect(() => setPreview(null), [openId, coachHidden]);
  /** Commits a change to the draft: the preview is over. */
  const commit = (patch: CardPatch) => {
    setPreview(null);
    setNote(null);
    update(patch);
  };
  // Picks of choices that are gone (the background changed, say) are removed from the draft too, so they cannot come back.
  // This component only exists once the builder options have loaded, so a pick is never judged against missing data.
  const storedPicks = params.get("pk") ?? "";
  const cleanPicks = encodePicks(choicePicks);
  useEffect(() => {
    if (storedPicks !== cleanPicks) update({ pk: cleanPicks === "" ? undefined : cleanPicks });
  }, [storedPicks, cleanPicks, update]);
  // The same for equipment picks of groups that are gone (the class or background changed).
  const storedEq = params.get("eq") ?? "";
  const cleanEq = encodeEquipmentPicks(sel.equipmentPicks);
  useEffect(() => {
    if (storedEq !== cleanEq) update({ eq: cleanEq === "" ? undefined : cleanEq });
  }, [storedEq, cleanEq, update]);
  // The same for spell picks of choices that are gone (the class or race changed).
  const storedSp = params.get("sp") ?? "";
  const cleanSp = encodePicks(sel.spellPicks);
  useEffect(() => {
    if (storedSp !== cleanSp) update({ sp: cleanSp === "" ? undefined : cleanSp });
  }, [storedSp, cleanSp, update]);
  /** A press on a spell's + button, built on the picks stored right now. It commits at once, on a phone too. */
  const pickSpell = (choiceId: string, spellId: string) =>
    commit((cur) => spellPickPatch(sel, spells, cur, choiceId, spellId));
  /** The new `pk` text with one choice's picks replaced, built on the picks stored right now. */
  const withPicks = (cur: DraftValues, choiceId: string, next: string[]): ParamPatch => ({ pk: encodePicks({ ...parsePicks(cur.pk), [choiceId]: next }) || undefined });
  /** A change to one tool choice. The new value builds on the latest stored picks, not on this render's. */
  const setToolPick = (choiceId: string, next: string[]) => commit((cur) => withPicks(cur, choiceId, next));
  /** A change to one skill, expertise or language choice. On a phone it commits at once (as the ability +/- buttons do). */
  const setSkillPick = (choiceId: string, next: string[]) => commit((cur) => withPicks(cur, choiceId, next));
  const previewSkillPick = (choiceId: string, next: string[] | null) => setPreview(next ? { pk: encodePicks({ ...choicePicks, [choiceId]: next }) || undefined } : null);
  /** A change to one equipment group's pick. It commits at once, on a phone too. */
  const setEquipmentPick = (groupId: string, pick: EquipmentPick) => commit((cur) => ({ eq: encodeEquipmentPicks({ ...parseEquipmentPicks(cur.eq), [groupId]: pick }) || undefined }));
  const previewEquipmentPick = (groupId: string, pick: EquipmentPick | null) => setPreview(pick ? { eq: encodeEquipmentPicks({ ...sel.equipmentPicks, [groupId]: pick }) || undefined } : null);
  /** Taking gold instead of the equipment, or going back. The equipment picks are kept. It commits at once, on a phone too. */
  const setGoldMode = (on: boolean) => commit({ gm: on ? "1" : undefined });
  /** The gold roll (dice rolled in the app, or a total typed in). */
  const setGoldRoll = (roll: GoldRoll) => commit({ gr: encodeGoldRoll(roll) || undefined });
  /** Buying one more or one fewer of an item, built on the basket stored right now. */
  const adjustBasket = (itemId: string, delta: number) =>
    commit((cur) => {
      const now = parseBasket(cur.gb).find((l) => l.itemId === itemId)?.quantity ?? 0;
      return { gb: encodeBasket(withQuantity(parseBasket(cur.gb), itemId, now + delta)) || undefined };
    });
  const clearBasket = () => commit({ gb: undefined });
  /** What is worn and held, as chosen by the player or (until then) filled in. A pick changes only what it names. */
  const wearingPatch = (current: WearingChoice, patch: Partial<WearingChoice>): ParamPatch => encodeWearing({ ...current, ...patch });
  const setWearing = (patch: Partial<WearingChoice>) => commit((cur) => wearingPatch(parseWearing(cur.wa, cur.ws, cur.hm, cur.ho), patch));
  const previewWearing = (patch: Partial<WearingChoice> | null) => setPreview(patch ? wearingPatch(sel.wearing, patch) : null);
  // One place to choose at a time: the coach while it shows (and on a phone, always), otherwise the sheet.
  const onSheet = !narrow && coachHidden;
  // What is chosen on the sheet in a picker (the rest have their own controls on it). Not kept, and never the coach's open step.
  const [picker, setPicker] = useState<{ step: PickerName; opener: string; target?: string } | null>(null);
  const pickerId = useId();
  const pressed = useRef("");
  const openerEl = (key: string) => [...(sheetRef.current?.querySelectorAll<HTMLElement>("[data-opener]") ?? [])].find((el) => el.dataset.opener === key) ?? null;
  /** Where focus goes once the picker has closed. */
  const returnTo = useRef<{ step: PickerName; opener: string } | null>(null);
  /** `follow`: bring the page to where an equipment picker was, when its top is off the screen (not for its own button, which stays put). */
  const closePicker = (follow = true) => {
    if (picker) returnTo.current = picker;
    const top = follow && picker?.step === "equipment" ? sheetRef.current?.querySelector(".picker.is-equipment")?.getBoundingClientRect().top : undefined;
    if (top !== undefined && top < 0) window.scrollBy?.({ top: top - 8, behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setPreview(null);
    setPickedCard(null);
    setPicker(null);
  };
  useEffect(() => {
    const to = returnTo.current;
    if (picker !== null || !to) return;
    returnTo.current = null;
    // The button may have gone with what it asked for: then the step's part of the sentence, or its heading's button.
    const el = openerEl(to.opener) ?? openerEl(PICKERS[to.step].fallback) ?? sheetRef.current;
    el?.focus({ preventScroll: true });
    // Focus brought back is not pointing at that part of the sentence, so nothing fades.
    setSource(null);
  }, [picker]);
  // The coach shown (or a phone's width) takes over: there is one place to choose.
  useEffect(() => {
    if (!onSheet) {
      setPicker(null);
      setSpellsOpen(false);
    }
  }, [onSheet]);
  /** Where a picker unfolds: below the row its button is in, or (for the far buttons about the class) in the class's usual place. */
  const siteOf = (step: PickerName, opener: string): PickerSiteName => (opener.startsWith("note:") ? "notes" : PICKERS[step].site);
  /** A card picked in a picker: it closes once its step has nothing left. */
  const [pickedCard, setPickedCard] = useState<object | null>(null);
  const openPicker = (step: PickerName, target?: string) => {
    const opener = pressed.current;
    const button = openerEl(opener);
    // The equipment's picker opens above its buttons, so the page follows the one pressed, open or closed.
    if (picker?.opener === opener) {
      if (button && step === "equipment") keepInPlace(button);
      return closePicker(false);
    }
    closeAllPopups();
    setPreview(null);
    setPickedCard(null);
    if (button && step === "equipment") {
      // As far as keeps the choice asked for (else the picker's top) on the screen.
      const limit = () => {
        const open = sheetRef.current?.querySelector(".pick-fold:not([inert]) .picker.is-equipment");
        return target ? [...(open?.querySelectorAll<HTMLElement>("[data-todo]") ?? [])].find((el) => el.dataset.todo === target) : open;
      };
      keepInPlace(button, { limit });
    } else if (button && picker && siteOf(picker.step, picker.opener) !== siteOf(step, opener)) keepInPlace(button);
    setPicker({ step, opener, target });
  };
  const skillInput = pickInput(sel, finalModifiers(committedModel));
  const active = onSheet ? activeChoice(choices, checked, wantedChoice) : null;
  // Rows switched off come back when there are other choices to make.
  const choiceIds = sheetChoices(choices).map((c) => c.id).join();
  useEffect(() => setWantedChoice((w) => (w === "" ? null : w)), [choiceIds]);
  const pickSkill = (c: NonNullable<typeof active>, next: string[]) => {
    setSkillPick(c.id, next);
    setWantedChoice(activeAfterPick(choices, checked, c, next));
  };
  const bonuses = freeChoices(race, subrace, increases, picks);
  let skillRows: SkillRowPicks | null = null;
  if (active) {
    skillRows = {};
    const titles = choiceTitles(skillInput);
    // A skill picked for another choice leads to that choice, where it can be put back.
    for (const c of sheetChoices(choices)) {
      if (c.id === active.id) continue;
      for (const v of checked[c.id]?.picks ?? []) {
        // A wasted pick does not mark its skill as picked here: something else gives it.
        if (isWasted(checked[c.id], v)) continue;
        skillRows[v as keyof SkillRowPicks] = { state: "other", action: `Picked for ${titles.get(c.id)}: press to change that choice`, onPress: () => setWantedChoice(c.id) };
      }
    }
    const what = active.kind === "expertise" ? " for expertise" : "";
    for (const { skill, state, next } of rowPicks(skillInput, active)) {
      if (!next || state === "taken" || state === "full") continue;
      if (state === "wasted") {
        // Looks like any other taken skill (dotted if another choice has it); a press still removes the wasted pick.
        skillRows[skill] = { state: skillRows[skill] ? "other" : "wasted", action: "You already have this, so your pick is wasted: press to remove it", onPress: () => pickSkill(active, next) };
        continue;
      }
      skillRows[skill] = {
        state,
        action: state === "picked" ? `Your pick${what}: press to remove it` : `Press to pick this skill${what}`,
        onPress: () => pickSkill(active, next),
        onPoint: (on) => previewSkillPick(active.id, on ? next : null),
      };
    }
  }
  const toolPicks = (step: PickerId) => {
    const list = choices.filter((c) => c.kind === "tool" && c.step === step);
    return list.length === 0 ? null : <ToolPicks choices={list} checked={checked} onChange={setToolPick} />;
  };
  // The tool picks still to make, for the sheet's "Still to choose": as they are picked, never as a preview would leave them.
  const openTools = choices.filter((c) => c.kind === "tool" && checked[c.id]?.complete !== true);
  const toolTitles = distinctTitles(openTools, (c) => c.id, toolPrompt, (c) => `${toolPrompt(c)} (${c.sourceName})`);
  const toolsToChoose = openTools.map((c) => {
    const step = STEP_OF_ROLE[c.ownerRole];
    return { id: c.id, title: toolTitles.get(c.id)!, step, tag: { text: c.ownerName, step } };
  });
  /** A pick from a card: on a phone it opens the tray first, elsewhere it commits at once. */
  const pick = (cardName: string, patch: CardPatch) => {
    if (!narrow) return commit(patch);
    trayOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setTray({ name: cardName, patch });
  };
  const closeTray = () => {
    setTray(null);
    trayOpener.current?.focus();
  };
  const chooseFromTray = () => {
    if (!tray) return;
    const { name: chosen, patch } = tray;
    // At once: where to go is decided from the step as it is with the pick in it.
    flushSync(() => {
      setTray(null);
      commit(patch);
      setJustChosen({ name: chosen });
    });
  };
  const cardProps = (patchOf: (c: Card) => CardPatch) => ({
    onPick: (c: Card) => pick(c.name, patchOf(c)),
    onPreview: narrow ? undefined : (c: Card | null) => setPreview(c ? patchNow(patchOf(c)) : null),
    repick: narrow,
  });
  // Re-choosing what is already picked must not clear its sub-pick (subclass, subrace, free-choice picks).
  const classPatch = (c: Card): ParamPatch => (c.primary === cls?.summary.id ? { class: c.primary } : { class: c.primary, subclass: undefined, fs: undefined });
  const stylePatch = (c: Card): ParamPatch => ({ fs: c.secondary ? encodeFightingStylePick(c.primary, c.secondary) : undefined });
  const subclassPatch = (c: Card): ParamPatch => ({
    subclass: c.secondary ?? undefined,
  });
  const racePatch = (c: Card): ParamPatch => (c.primary === race?.summary.id ? { race: c.primary } : { race: c.primary, subrace: undefined, abc: undefined });
  const subracePatch = (c: Card): ParamPatch => ((c.secondary === null ? subraceNone : c.secondary === subrace?.summary.id) ? { subrace: c.secondary ?? "none" } : { subrace: c.secondary ?? "none", abc: undefined });
  const backgroundPatch = (c: Card): ParamPatch => ({ background: c.primary });
  // Picking the same option again keeps the names typed for it.
  const featurePatch = (choice: FeatureChoice) => (c: Card): CardPatch => (cur) =>
    parsePicks(cur.pk)[choice.id]?.[0] === c.secondary ? {} : withPicks(cur, choice.id, featurePickValues(c.secondary!));
  /** The names typed for an option. They are dropped if another option has been picked since they were typed. */
  const setFeatureNames = (choiceId: string, option: string, names: string[]) =>
    commit((cur) => (parsePicks(cur.pk)[choiceId]?.[0] === option ? withPicks(cur, choiceId, featurePickValues(option, names)) : {}));
  const featuresOf = (step: FeatureChoice["step"]) => sel.featureChoices.filter((c) => c.step === step);

  const hasPicks = name.trim() !== "" || BUILDER_PARAMS.some((k) => params.has(k));
  /** A commit that takes choices away: not something to report. A waiting tray is closed: its card may belong to what is going. */
  const clear = (patch: ParamPatch) => {
    setResets((n) => n + 1);
    setTray(null);
    commit(patch);
  };
  const startAgain = () => {
    clear(Object.fromEntries(BUILDER_PARAMS.map((k) => [k, undefined])));
    resetName();
    // Back to the start: the first step is open again.
    setOpenId("class");
    setConfirmingReset(false);
  };
  const cancelReset = () => {
    // At once: the button cannot take focus while it is still hidden behind the question.
    flushSync(() => setConfirmingReset(false));
    startAgainRef.current?.focus();
  };

  const btnFor = (id: StepId) => (id === "class" ? classBtnRef : id === "race" ? raceBtnRef : id === "background" ? backgroundBtnRef : id === "skills" ? skillsBtnRef : id === "equipment" ? equipmentBtnRef : id === "spells" ? spellsBtnRef : abilitiesBtnRef);
  /** A phone's choices, from their top, with focus in the step's panel. Only ever from a press: the view never changes by itself. */
  const showChoices = () => {
    setPhoneView("choose");
    window.scrollTo?.({ top: 0, behavior: "instant" });
    focusPanel.current = true;
    setFocusRequest((n) => n + 1);
  };
  /** Opens a step (or closes it when it is already open). On a phone, opening shows the choices, from their top. */
  const toggle = (id: StepId) => {
    // On a phone's sheet view the step is not on screen, so pressing it shows it rather than closing it.
    const closing = openId === id && !(narrow && phoneView === "sheet");
    setOpenId(closing ? null : id);
    if (!narrow && !closing && id === "spells") showSpells.current = true;
    if (!narrow || closing) return;
    setPhoneView("choose");
    window.scrollTo?.({ top: 0, behavior: "instant" });
  };
  /** Opens another step from the foot of the coach, moving focus into it. */
  const goTo = (n: StepId) => {
    setOpenId(n);
    if (narrow) return showChoices();
    focusPanel.current = true;
    showSpells.current = n === "spells";
  };
  /** Opens a step from the sheet (the sentence, or a "Still to choose" button) where the coach shows, and moves focus into the panel. */
  const openStep = (id: StepId) => {
    setSource(null);
    setOpenId(id);
    if (narrow) return showChoices();
    focusPanel.current = true;
    showSpells.current = id === "spells";
    setFocusRequest((n) => n + 1);
  };
  const smooth = (): ScrollBehavior => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const spellsSection = () => sheetRef.current?.querySelector<HTMLElement>(".sheet-spells");
  /** The coach's own buttons: to the Spells section on the sheet, whether or not it is in view, with focus on its tab. */
  const showSpellsSection = (choiceId?: string) => {
    if (choiceId) flushSync(() => setSpellTab(choiceId));
    const el = spellsSection();
    el?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: "start", behavior: smooth() });
    setSpellPulse((n) => n + 1);
  };
  // The choosing is below the abilities: opening its step brings it to the top, unless it is already high in the view.
  useEffect(() => {
    if (!showSpells.current) return;
    showSpells.current = false;
    const el = spellsSection();
    if (!el) return;
    const { top } = el.getBoundingClientRect();
    if (top >= 0 && top < window.innerHeight / 3) return;
    el.scrollIntoView?.({ block: "start", behavior: smooth() });
  }, [openId, focusRequest]);
  // The Spells step goes with the magic (another class was picked): then whatever is next takes its place.
  useEffect(() => {
    if (openId === "spells" && !hasSpells) setOpenId(firstUnfinished(done));
  }, [openId, hasSpells]);
  const panelRef = useRef<HTMLElement>(null);
  // The open picker's choices. One folding away elsewhere unmounts after the new one, so only its own detach empties this.
  const pickerBody = useRef<HTMLDivElement | null>(null);
  const setPickerBody = useCallback((el: HTMLDivElement | null) => {
    if (!el) return;
    pickerBody.current = el;
    return () => {
      if (pickerBody.current === el) pickerBody.current = null;
    };
  }, []);
  /** Where the choices are: the open picker with the coach hidden, otherwise the coach's panel. */
  const choicesEl = () => (onSheet ? pickerBody.current : panelRef.current);
  const closeOnEscape = (e: React.KeyboardEvent) => {
    // A hidden coach has no step to close.
    if (e.key !== "Escape" || openId === null || (!narrow && coachHidden)) return;
    // Only from inside the open panel, the bar under it or its own button (not, say, the name box).
    const t = e.target as Element;
    const btn = btnFor(openId);
    if (!panelRef.current?.contains(t) && !btn.current?.contains(t) && !t.closest(".nextbar")) return;
    e.stopPropagation();
    setOpenId(null);
    btn.current?.focus();
  };
  /** Focuses a choice in the open step's panel and brings it into view. */
  const focusTodo = (target: string) => {
    const all = [...(choicesEl()?.querySelectorAll<HTMLElement>("[data-todo]") ?? [])];
    const el = all.find((x) => x.dataset.todo === target) ?? choicesEl();
    if (!el) return;
    el.focus({ preventScroll: true });
    reveal(el, el);
  };
  /** Focuses the first of these on the sheet and brings it into view (only as far as needed). */
  const focusOnSheet = (...selectors: string[]) => {
    const el = selectors.map((s) => sheetRef.current?.querySelector<HTMLElement>(s)).find((x) => x != null);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView?.({ block: "nearest", behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  /** A sheet button: with the coach hidden, to the control on the sheet or a picker (never the coach); otherwise to the step in the coach. */
  const chooseFromSheet = (id: StepId, what?: string) => {
    if (!onSheet && (what === "subclass" || what === "subrace")) {
      // To the choice itself, not only to its step.
      flushSync(() => {
        setSource(null);
        setOpenId(id);
        if (narrow) setPhoneView("choose");
      });
      return focusTodo(what);
    }
    if (id === "spells") {
      if (what) setSpellTab(what);
      return onSheet ? setSpellsOpen(true) : openStep(id);
    }
    if (onSheet && id === "abilities") {
      if (what === "bonus") return focusOnSheet(`[data-choice="${bonuses.find((f) => f.picked.length < f.choice.count)?.index}"]:not(:disabled)`);
      return focusOnSheet(abilities.method === "roll" && !abilities.rolls ? "[data-roll]" : "[data-todo=scores]");
    }
    if (onSheet && id === "skills") {
      const titles = choiceTitles(skillInput);
      const c = sheetChoices(choices).find((x) => titles.get(x.id) === what);
      if (c) {
        // At once, so that the rows are that choice's by the time one takes focus.
        flushSync(() => setWantedChoice(c.id));
        return focusOnSheet('[data-pick="open"] button', '[data-pick="picked"] button', `[data-choice-id="${c.id}"]`);
      }
      const language = skillStepChoices(choices).find((x) => x.kind === "language" && titles.get(x.id) === what);
      return openPicker("languages", language && `pick:${language.id}`);
    }
    if (onSheet && id === "equipment") {
      const titles = groupTitles(equipment.groups, equipmentData);
      const group = equipment.groups.find((c) => titles.get(c.group.id) === what);
      return openPicker("equipment", group && `group:${group.group.id}`);
    }
    if (onSheet && (id === "class" || id === "race" || id === "background")) return openPicker(id, what);
    openStep(id);
  };
  /** The foot bar leads to what is left. Unrolled dice come before the scores they give. */
  const showTodo = (target: string) => {
    if (target.startsWith("spells:")) {
      // The tab first: then it is there to focus. On a wide screen it is on the sheet, not in the coach.
      flushSync(() => setSpellTab(target.slice("spells:".length)));
      if (!narrow) return focusOnSheet(`[data-todo="${target}"]`);
    }
    focusTodo(target === "scores" && abilities.method === "roll" && !abilities.rolls ? "rolls" : target);
  };
  // A phone moves on visibly after a card is chosen: to what the step still needs, or to the next unfinished step.
  useEffect(() => {
    if (!justChosen || openId === null) return;
    const to = afterPick(openId, stepInputs);
    setNote({ name: justChosen.name, hold: to && "step" in to ? `${to.step}:${resets}` : hold });
    if (to && "step" in to) return goTo(to.step);
    const panel = panelRef.current;
    if (!panel) return;
    const opener = trayOpener.current;
    const go = () => {
      if (to) return showTodo(to.target);
      // Nothing left anywhere: stay on the pick, with Finish in the bar.
      const el = opener && panel.contains(opener) ? opener : panel;
      el.focus({ preventScroll: true });
      reveal(el, el);
    };
    // The picked card unfolds, moving what is below it: measure once it has.
    const moving = [...panel.querySelectorAll(".b-fold")].flatMap((x) => x.getAnimations?.() ?? []);
    if (moving.length === 0) go();
    else
      Promise.all(moving.map((m) => m.finished)).then(
        () => panel.isConnected && go(),
        // Cut short by another pick, which moves on for itself.
        () => {},
      );
    // Only a new choice moves: everything else it reads is as of that render.
  }, [justChosen]);
  const backToSheet = () => {
    setOpenId(null);
    setPhoneView("sheet");
  };
  /** Finished with the coach, for now: a phone goes to the sheet, a wide screen folds the coach away (the open step is left as it is, for "Show coach"). */
  const finish = () => {
    if (narrow) return backToSheet();
    setPreview(null);
    setSource(null);
    closeAllPopups();
    // At once, so that the button says "Show coach" by the time it takes focus: none is left in the folded coach.
    flushSync(() => hideCoach(true));
    coachToggleRef.current?.focus({ preventScroll: true });
    // A jump, not a glide: the sheet is re-laying out as the coach folds, which stops a smooth scroll part way (WebKit). It suits reduced motion too.
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: "instant" });
  };

  const equipmentAsk = equipmentQuestion(
    !cls || !background ? "waiting" : goldOn ? "gold" : equipment.groups.length === 0 ? "empty" : equipment.groups.some((g) => g.group.options.length > 1) ? "choose" : "fixed",
    narrow,
  );
  // The last thing in the step, whichever way the equipment is got.
  const freeTrinket = cls && background && <FreeTrinket source={trinket} stored={sel.trinketRoll} valid={trinketValid} onSet={(value) => commit({ tk: value })} />;
  const pickerCardProps = (patchOf: (c: Card) => CardPatch) => ({
    onPick: (c: Card) => {
      // At once: whether the picker stays is decided from the step as it is with the pick in it.
      flushSync(() => commit(patchOf(c)));
      setPickedCard({});
    },
    onPreview: (c: Card | null) => setPreview(c ? patchNow(patchOf(c)) : null),
    repick: false,
  });
  /** A step's feature choices, in the coach or (compact) in the sheet's picker. */
  const featureSections = (step: FeatureChoice["step"], compact: boolean) => {
    const Cards = compact ? CardList : CardGroup;
    const cards = compact ? pickerCardProps : cardProps;
    const list = featuresOf(step);
    return list.map((c, n) => {
      const now = sel.featureChecked[c.id]!;
      const option = now.option;
      // Folded when something follows, or so that the names to type sit right under the picked row.
      const folds = n < list.length - 1 || toolPicks(step) !== null || !!option?.asksNames;
      return (
        <Choice key={c.id} compact={compact} todo={`feature:${c.id}`} term={c.sourceName} question={featureQuestion(c)}>
          <Cards label={c.sourceName} name={`feature-${c.id}`} heading="h4" fold={folds ? c.sourceName : undefined} cards={featureCards(c)} isSelected={(card) => option?.name === card.secondary} {...cards(featurePatch(c))} />
          {now.stale !== null && (
            <p className="tool-problems" role="alert">
              {now.stale} is not one of the options — pick another.
            </p>
          )}
          {option?.asksNames && <FeatureNames key={option.name} choice={c.choice} option={option.name} names={now.names} duplicate={now.duplicate} onNames={(names) => setFeatureNames(c.id, option.name, names)} />}
        </Choice>
      );
    });
  };
  /** The Class step's choices, in the coach or (compact) in the sheet's picker. */
  const classChoices = (compact: boolean) => {
    const Cards = compact ? CardList : CardGroup;
    const cards = compact ? pickerCardProps : cardProps;
    return (
      <>
        <div role="group" aria-label="Classes" data-todo="cards" tabIndex={-1}>
          <Cards label="Class" name="class" fold={clsSubs.length > 0 || styleChoice !== null || featuresOf("class").length > 0 || toolPicks("class") !== null ? "class" : undefined} cards={classes.base} isSelected={(c) => cls?.summary.id === c.primary} {...cards(classPatch)} />
        </div>
        {cls && clsSubs.length > 0 && (
          <Choice compact={compact} todo="subclass" term={SubWord} question={subclassQuestion(cls.summary.name, subWord)}>
            <Cards label={SubWord} name="subclass" heading="h4" fold={styleChoice !== null || featuresOf("class").length > 0 || toolPicks("class") !== null ? subWord : undefined} cards={classes.subs} isSelected={(c) => subclass?.summary.id === c.secondary} {...cards(subclassPatch)} />
          </Choice>
        )}
        {cls && styleChoice && (
          <Choice compact={compact} todo="style" term="Fighting Style" question={styleQuestion(cls.summary.name)}>
            <Cards
              label="Fighting Style"
              name="fightingStyle"
              heading="h4"
              fold={featuresOf("class").length > 0 || toolPicks("class") !== null ? "Fighting Style" : undefined}
              cards={fightingStyleCards(cls.summary.id, styleChoice)}
              isSelected={(c) => sel.fightingStyle === c.secondary}
              {...cards(stylePatch)}
            />
          </Choice>
        )}
        {featureSections("class", compact)}
        {toolPicks("class")}
        <div className="b-foot">
          {cls && (
            <button type="button" className="b-btn b-clear" onClick={() => clear({ class: undefined, subclass: undefined, fs: undefined })}>
              Clear class
            </button>
          )}
        </div>
      </>
    );
  };
  /** The Race step's choices. */
  const raceChoices = (compact: boolean) => {
    const Cards = compact ? CardList : CardGroup;
    const cards = compact ? pickerCardProps : cardProps;
    return (
      <>
        <div role="group" aria-label="Races" data-todo="cards" tabIndex={-1}>
          <Cards label="Race" name="race" fold={raceSubs.length > 0 || featuresOf("race").length > 0 || toolPicks("race") !== null ? "race" : undefined} cards={races.base} isSelected={(c) => race?.summary.id === c.primary} {...cards(racePatch)} />
        </div>
        {race && raceSubs.length > 0 && (
          <Choice compact={compact} todo="subrace" term="Subrace" question={subraceQuestion(race.summary.name)}>
            <Cards
              label="Subrace"
              name="subrace"
              heading="h4"
              fold={featuresOf("race").length > 0 || toolPicks("race") !== null ? "subrace" : undefined}
              cards={withAlone(races.subs, aloneCard(options, ranking, race))}
              isSelected={(c) => (c.secondary === null ? subraceNone : subrace?.summary.id === c.secondary)}
              {...cards(subracePatch)}
            />
          </Choice>
        )}
        {featureSections("race", compact)}
        {toolPicks("race")}
        <div className="b-foot">
          {race && (
            <button
              type="button"
              className="b-btn b-clear"
              onClick={() =>
                clear({
                  race: undefined,
                  subrace: undefined,
                  abc: undefined,
                })
              }
            >
              Clear race
            </button>
          )}
        </div>
      </>
    );
  };
  /** The Background step's choices. */
  const backgroundChoices = (compact: boolean) => {
    const Cards = compact ? CardList : CardGroup;
    const cards = compact ? pickerCardProps : cardProps;
    return (
      <>
        <div role="group" aria-label="Backgrounds" data-todo="cards" tabIndex={-1}>
          <Cards label="Background" name="background" fold={toolPicks("background") !== null ? "background" : undefined} cards={backgroundCardList} isSelected={(c) => background?.summary.id === c.primary} {...cards(backgroundPatch)} />
        </div>
        {toolPicks("background")}
        <div className="b-foot">
          {background && (
            <button type="button" className="b-btn b-clear" onClick={() => clear({ background: undefined })}>
              Clear background
            </button>
          )}
        </div>
      </>
    );
  };
  // The figures beside the equipment options. Worked out only as rows are drawn, and kept until the draft or the rules data changes.
  const draft = params.toString();
  const figures = useMemo(() => {
    const at = new URLSearchParams(draft);
    return makeFigures(options, (k) => at.get(k), weaponCategories, equipmentEnv);
  }, [options, draft, weaponCategories, equipmentEnv]);
  const gear: Gear = { ...wearing, weaponsFailed, figures, onChange: setWearing, onPreview: narrow ? undefined : previewWearing };
  /** The Equipment step's choices. */
  const equipmentChoices = (compact: boolean) => (
    <>
      {compact && !(cls && background) && equipmentAsk.lines.map((l) => (
        <p key={l} className="b-hint">{l}</p>
      ))}
      {cls && background && <EquipmentMode gold={goldOn} wealth={wealth} pouch={background.facts?.some((f) => f.kind === "pouchGold") ?? false} compact={compact} onChange={setGoldMode} />}
      {!compact && cls && background && equipmentAsk.lines.map((l) => (
        <p key={l} className="b-hint">{l}</p>
      ))}
      {goldOn && wealth ? (
        <GoldShop equipment={equipment} wealth={wealth} roll={sel.gold.roll} items={shop.items} failed={shop.failed} basket={sel.gold.basket} data={equipmentData} figures={figures} compact={compact} phone={narrow} onRoll={setGoldRoll} onAdjust={adjustBasket} onClear={clearBasket} />
      ) : (
        <EquipmentPicks equipment={equipment} data={equipmentData} compact={compact} figures={figures} onChange={setEquipmentPick} onPreview={narrow ? undefined : previewEquipmentPick} />
      )}
      {/* On the sheet, what is worn and held is changed where it shows: under Armour Class and in the Attacks box. */}
      {!compact && cls && background && <WearingLine gear={gear} ac={committedModel.armorClass} showAc={narrow} last={!trinketOpen && !trinketValid} />}
      {freeTrinket}
    </>
  );
  const languages = skillStepChoices(choices).filter((c) => c.kind === "language");
  /** Null where there is never anything left to choose. */
  const leftIn = (step: PickerName) =>
    !isStepPicker(step) ? null :
    (step === "languages" ? skillsLeft(languages, checked) : outstanding(step, stepInputs)).map((t) => t.label).join(", ");
  // A class, race or background pick that leaves its step done closes the picker, after a moment to see it; otherwise what is left comes into view.
  useEffect(() => {
    if (!pickedCard || !picker || !isStepPicker(picker.step) || picker.step === "languages" || picker.step === "equipment") return;
    const next = outstanding(picker.step, stepInputs)[0];
    if (!next) {
      const later = window.setTimeout(() => closePicker(), PICK_SEEN);
      return () => window.clearTimeout(later);
    }
    const el = [...(pickerBody.current?.querySelectorAll<HTMLElement>("[data-todo]") ?? [])].find((x) => x.dataset.todo === next.target);
    if (el && next.target !== "cards") el.scrollIntoView?.({ block: "nearest" });
    // Only a new pick decides: everything else it reads is as of that render.
  }, [pickedCard]);
  const pickerContent = (step: PickerName) => {
    if (step === "armour") return <ArmourChoices gear={gear} />;
    if (step === "hands") return <HandChoices gear={gear} />;
    if (step === "class") return classChoices(true);
    if (step === "race") return raceChoices(true);
    if (step === "background") return backgroundChoices(true);
    if (step === "equipment") return equipmentChoices(true);
    if (languages.length === 0) return <p className="b-quiet">{!race || !background ? "Pick your race and background first: they decide which languages you can choose." : "There are no languages to choose."}</p>;
    return <SkillPicks input={{ ...skillInput, choices: languages }} onChange={setSkillPick} onPreview={previewSkillPick} />;
  };
  const pickerSection = (p: NonNullable<typeof picker>) => (
    <PickerSection
      key={p.opener}
      id={pickerId}
      kind={p.step}
      title={PICKERS[p.step].title}
      label={PICKERS[p.step].label}
      left={leftIn(p.step)}
      opener={p.opener}
      target={p.target}
      anchor={() => openerEl(p.opener)}
      bodyRef={setPickerBody}
      above={p.step === "equipment"}
      onClose={() => closePicker()}
    >
      {pickerContent(p.step)}
    </PickerSection>
  );
  const openers = onSheet
    ? {
        open: picker?.opener ?? null,
        id: pickerId,
        press: (key: string) => (pressed.current = key),
        site: picker && siteOf(picker.step, picker.opener),
        render: () => picker && pickerSection(picker),
      }
    : null;
  // The three names in the sentence, as picked and as a preview would leave them.
  const sentenceNames = (s: typeof sel) => ({
    race: s.subrace?.summary.name ?? s.race?.summary.name ?? null,
    class: s.cls ? `${s.cls.summary.name}${s.subclass ? ` (${s.subclass.summary.name})` : ""}` : null,
    background: s.background?.summary.name ?? null,
  });
  const picked = sentenceNames(sel);
  const previewed = preview ? sentenceNames(deriveSelection(options, withPatch(get, preview))) : picked;

  const summaries = Object.fromEntries(stepList(hasSpells).map((s) => [s.id, stepSummary(s.id, stepInputs, done[s.id])])) as Record<StepId, string>;
  // The step marked as next: the first unfinished one, open or not.
  const nextUnfinished = nextStep(done, null);
  const allDone = Object.values(done).every(Boolean);
  const showSheet = !narrow || phoneView === "sheet";
  const showChoose = !narrow || phoneView === "choose";
  const scoreControls = onSheet ? { state: abilities, onChange: commit, onPreview: setPreview, leans: leanAbilities(ranking), bonuses, ranking } : null;
  const panelClass = (id: StepId) => `sheet-select ${STEP_CLASS[id]}`;
  const panelOnScreen = showChoose && (narrow || !coachHidden) && openId !== null ? (openId === "abilities" ? abilitiesId : panelId) : undefined;
  const steps = <StepBar spells={hasSpells} open={openId} done={done} summaries={summaries} next={nextUnfinished} controls={panelOnScreen} onSelect={toggle} buttonRef={btnFor} />;
  // The sentence outlines the slot whose step is on screen; with no step on screen, the next one.
  const missingPick = (step: "class" | "race", what: "subclass" | "subrace", word: string) => ({ label: `choose ${article(word)} ${word}`, key: `who:${what}`, onPress: () => chooseFromSheet(step, what) });
  const slot = (id: "class" | "race" | "background") => ({ missing: id === "class" && subclassPending ? missingPick("class", "subclass", subWord) : id === "race" && subracePending ? missingPick("race", "subrace", "subrace") : null, value: picked[id], preview: previewed[id] === picked[id] ? undefined : previewed[id], open: onSheet ? picker?.step === id : openId === id && showChoose, next: panelOnScreen === undefined && nextUnfinished === id });
  // Equipment is the last step: the bar leads back from it to anything still unfinished.
  const onFrom = openId === null ? null : (stepAfter(openId, hasSpells) ?? nextStep(done, "equipment"));
  const display = previewModel ?? committedModel;
  // Spells are chosen on the sheet on a wide screen (a phone has them in the coach): while the coach is on that step, or while asked for.
  const choosingSpells = !narrow && hasSpells && (coachHidden ? spellsOpen : openId === "spells");
  /** "Clear spells", its room kept while there is nothing to clear. */
  const clearSpells = () => clear({ sp: undefined });

  // While a subclass that would bring spells is still to pick, the Spells section says so.
  const brings = subclassPending ? subclassSpells(clsSubs, BUILDER_LEVEL) : null;
  const spellsMissing = brings && {
    lead: brings === "gives" ? `Your ${subWord} also gives you spells.` : `Your ${subWord} adds spells to choose from.`,
    action: `Choose ${article(subWord)} ${subWord}`,
    onChoose: () => chooseFromSheet("class", "subclass"),
  };

  // "Choose the rest for me" can be undone until a spell changes, or the player moves on or changes class or race.
  const fill = hasSpells ? fillRest(magic, sel.spellPicks) : null;
  const fillAt = [onSheet ? spellsOpen : openId, cls?.summary.id, subclass?.summary.id, race?.summary.id, subrace?.summary.id].join(":");
  const [filled, setFilled] = useState<{ before: string; after: string; added: number; at: string } | null>(null);
  const undoable = filled && filled.at === fillAt && filled.after === storedSp ? filled : null;
  useEffect(() => {
    if (filled && !undoable) setFilled(null);
  }, [filled, undoable]);
  const spellFill: Fill = {
    can: fill !== null,
    done: undoable?.added ?? null,
    onFill: () => {
      if (!fill) return;
      const after = encodePicks(fill.picks);
      setFilled({ before: storedSp, after, added: fill.added, at: fillAt });
      commit({ sp: after });
    },
    onUndo: () => {
      setFilled(null);
      commit({ sp: undoable?.before || undefined });
    },
  };

  return (
    <div ref={cbRef} className={`cb${!narrow && coachHidden ? " coach-hidden" : ""}`} onKeyDown={closeOnEscape} onTransitionEnd={(e) => e.target === e.currentTarget && e.propertyName === "grid-template-columns" && setFolds((n) => n + 1)}>
      <SheetViewContext.Provider
        value={{
          committed: committedModel,
          previewing: previewModel !== null,
          glow,
        }}
      >
        <SheetUiContext.Provider value={sheetUi}>
        <PickerContext.Provider value={openers}>
          {narrow && steps}
          <div ref={sheetRef} tabIndex={-1} className="cb-sheet" role="region" aria-label="Character sheet">
            <div ref={topRef} className="cb-top">
              {saveFailed && (
                <p className="builder-note" role="alert">
                  Your browser isn&apos;t letting this page keep your character, so it will be lost if you refresh or leave.
                </p>
              )}
              <p className="b-quiet b-unsaved">Not saved yet: saving comes next.</p>
              {showSheet && <p className="b-quiet explain-hint">Press any number to see where it comes from.</p>}
              <span className="cb-space" />
              {/* Always there, hidden, so that neither its appearing nor the question moves anything. */}
              <div className="b-reset">
                <button type="button" ref={startAgainRef} className="quiet-btn" style={hasPicks && !confirmingReset ? undefined : { visibility: "hidden" }} onClick={() => setConfirmingReset(true)}>
                  Start again
                </button>
                {confirmingReset && <Confirm label="Confirm start again" question="Clear all choices?" yes="Yes, start again" yesRef={yesRef} onYes={startAgain} onCancel={cancelReset} passEscape />}
              </div>
              {!narrow && (
                <button type="button" ref={coachToggleRef} className="quiet-btn" aria-expanded={!coachHidden} aria-controls={coachId} onClick={() => hideCoach(!coachHidden)}>
                  {coachHidden ? "Show coach" : "Hide coach"}
                </button>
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
              <>
                <Who name={name} onName={setName} race={slot("race")} cls={slot("class")} background={slot("background")} controls={panelOnScreen} onOpen={chooseFromSheet} onSource={setSource} display={display} />
                <PickerSite at="who" />
                <SheetBody
                  worn={onSheet && cls && background ? wornLine(wearing) : null}
                  canChangeHands={onSheet && !!cls && !!background && wearing.weapons.length > 0}
                  onWear={openPicker}
                  race={race}
                  subrace={subrace}
                  background={background}
                  cls={cls}
                  subclass={subclass}
                  increases={increases}
                  subracePending={subracePending}
                  picks={picks}
                  checked={checked}
                  toolsToChoose={toolsToChoose}
                  display={display}
                  hold={`${hold}:${folds}`}
                  onOpenStep={chooseFromSheet}
                  tools={onSheet && <SheetTools scores={abilities} onChange={commit} input={skillInput} active={active?.id ?? null} onActivate={(id) => setWantedChoice(id === active?.id ? "" : id)} onPick={pickSkill} />}
                  scoreControls={scoreControls}
                  skillRows={skillRows}
                  spells={
                    magic.magic && (
                      <SpellSection
                        model={magic}
                        shown={previewSel ? spellModel(previewSel, spells) : magic}
                        display={display}
                        choosing={choosingSpells}
                        lit={choosingSpells && !coachHidden ? spellPulse : null}
                        tab={spellTab}
                        onTab={setSpellTab}
                        onPick={pickSpell}
                        onChoose={(choiceId) => chooseFromSheet("spells", choiceId)}
                        onDone={onSheet ? () => setSpellsOpen(false) : undefined}
                        onClear={onSheet && storedSp !== "" ? clearSpells : undefined}
                        fill={onSheet ? spellFill : undefined}
                        missing={spellsMissing}
                        hold={`${hold}:${folds}`}
                      />
                    )
                  }
                />
              </>
            )}
          </div>

          {showChoose && (
            <Coach id={coachId} hidden={!narrow && coachHidden} sticky={!narrow}>
              {!narrow && steps}
              <div ref={coachBodyRef} className="coach-body">
                {openId === null && (
                  <div className="coach-none">
                    <p>{nextUnfinished ? "No step is open." : "Everything is chosen. Press any number on the sheet to see how it is worked out."}</p>
                    {nextUnfinished && (
                      <button type="button" className="b-btn b-next" onClick={() => openStep(nextUnfinished)}>
                        Next: {STEPS.find((x) => x.id === nextUnfinished)!.label} {"\u2192"}
                      </button>
                    )}
                    {allDone && (
                      <button type="button" className="b-btn b-next" onClick={finish}>
                        Finish
                      </button>
                    )}
                  </div>
                )}
          {openId === "class" && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("class")} aria-label="Choose a class">
              <Ask question={classQuestion(narrow, increases && race ? race.summary.name : null)} />
              {classChoices(false)}
            </section>
          )}
          {openId === "race" && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("race")} aria-label="Choose a race">
              <Ask question={raceQuestion(cls && races.base.some((c) => c.fit) ? cls.summary.name : null)} />
              {raceChoices(false)}
            </section>
          )}
          {openId === "background" && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("background")} aria-label="Choose a background">
              <Ask question={backgroundQuestion(bgMatch.hint)} />
              {backgroundChoices(false)}
            </section>
          )}
          {/* With the coach hidden the choices are made on the sheet (and its pickers), so no step offers them here as well. */}
          {openId === "skills" && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("skills")} aria-label="Choose skills and languages">
              <Ask question={skillsQuestion(!cls || !race || !background ? "waiting" : skillStepChoices(choices).length === 0 ? "none" : "choose")} />
              <SkillPicks input={skillInput} reserve={!narrow} onChange={setSkillPick} onPreview={narrow ? undefined : previewSkillPick} />
            </section>
          )}
          {openId === "spells" && hasSpells && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("spells")} aria-label="Choose spells">
              <Ask question={spellsQuestion(narrow)} />
              {narrow ? (
                <>
                  <MissingLine missing={spellsMissing} />
                  <FillRest fill={spellFill} />
                  <SpellChooser model={magic} tab={spellTab} onTab={setSpellTab} onPick={pickSpell} level="h3" />
                </>
              ) : (
                <SpellStep model={magic} tab={spellTab} onShow={showSpellsSection} onPick={pickSpell} fill={spellFill} />
              )}
              <div className="b-foot">
                {storedSp !== "" && (
                  <button type="button" className="b-btn b-clear" onClick={clearSpells}>
                    Clear spells
                  </button>
                )}
              </div>
            </section>
          )}
          {openId === "equipment" && !onSheet && (
            <section ref={panelRef} tabIndex={-1} id={panelId} className={panelClass("equipment")} aria-label="Choose equipment">
              {/* Once there is a choice of how to get it, the words that differ between the two go below the buttons, so that those stay put. */}
              <Ask question={cls && background ? { ...equipmentAsk, lines: [] } : equipmentAsk} />
              {equipmentChoices(false)}
            </section>
          )}
                {openId === "abilities" && !onSheet && (
                  <AbilityScores
                    race={race}
                    subrace={subrace}
                    increases={increases}
                    scores={abilities}
                    picks={picks}
                    ranking={ranking}
                    className={cls?.summary.name ?? null}
                    onChange={commit}
                    shown={display}
                    sectionRef={panelRef}
                    id={abilitiesId}
                    onPreview={narrow ? undefined : setPreview}
                  />
                )}
              </div>
              {openId !== null && (
                <NextBar items={outstanding(openId, stepInputs)} next={onFrom} narrow={narrow} onShow={showTodo} onGo={goTo} onSheet={narrow && openId === "equipment" ? backToSheet : undefined} said={said} chosen={note?.hold === hold ? note.name : undefined} hold={hold} last={stepAfter(openId, hasSpells) === null} onFinish={allDone ? finish : undefined} onTrinket={openId === "equipment" && trinketOpen ? () => showTodo("trinket") : undefined} />
              )}
            </Coach>
          )}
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
        </PickerContext.Provider>
        </SheetUiContext.Provider>
      </SheetViewContext.Provider>
    </div>
  );
}
