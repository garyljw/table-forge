/** The words for a feature's own numbers: what its line says, and where each number comes from. The maths is core's `featureNumbers`. */
import { abilityName, skillName, type FeatureNumberPart, type FeatureNumberResult, type OwnerRole } from "@table-forge/core";
import { formatModifier, saveGoesUp } from "./builderLogic.js";
import { STEP_OF_ROLE, type SumPart } from "./builderSheet.js";

/** One number on a feature line. */
export interface SheetNumber {
  shows: FeatureNumberResult["shows"];
  /** The line's words, around the emphasised part. */
  before: string;
  strong: string;
  after: string;
  /** The same as it reads in the middle of a list of changes ("heals 1d10 + 1"). */
  said: string;
  /** It waits for the ability scores. */
  unknown: boolean;
  /** The sum, when there is more than one part to it. */
  parts: SumPart[];
  /** With a sum, anything it cannot say ("At least 1."); without one, where the number comes from. */
  note: string | null;
}

/** Who the feature belongs to, and the picked dragon ancestor's name. */
export interface NumberOwner {
  role: OwnerRole;
  owner: string;
  ancestor: string | null;
}

type Words = [before: string, strong: string, after: string];

const count = (n: number, noun: string) => `${noun}${n === 1 ? "" : "s"}`;

function words(r: FeatureNumberResult): Words {
  switch (r.shows) {
    case "area": {
      const { shape, lengthFeet, widthFeet } = r.breath;
      return ["", widthFeet ? `${lengthFeet} by ${widthFeet} ft` : `${lengthFeet} ft`, ` ${shape}`];
    }
    case "resistance":
      return ["Half ", r.damageType, " damage"];
    case "saveDC": {
      const save = r.save ? `${abilityName(r.save)} save` : null;
      if (r.total === null) return [`${save ? `${save} DC` : "Save DC"} needs ability scores`, "", ""];
      return [save ? `${save}, ` : "Save ", `DC ${r.total}`, ""];
    }
    case "check":
      return r.total === null ? [`${skillName(r.skill)} check needs ability scores`, "", ""] : [`${skillName(r.skill)} `, formatModifier(r.total), ""];
  }
  const { total, text } = r;
  if (total === null || text === null) {
    const what = {
      uses: "Uses need",
      healing: "Healing needs",
      healingPool: "Healing pool needs",
      damage: "Damage needs",
      damageBonus: "Damage bonus needs",
      temporaryHitPoints: "Temporary hit points need",
      die: "The die needs",
      spellSlotLevels: "Spell slots need",
    }[r.shows];
    return [`${what} ability scores`, "", ""];
  }
  switch (r.shows) {
    case "uses":
      // Nothing to use has no "per".
      return ["", text, ` ${count(total, "use")}${total === 0 ? "" : r.per === "rest" ? " per rest" : " per long rest"}`];
    case "healing":
      return ["Heals ", text, ""];
    case "healingPool":
      return ["Pool of ", text, ` hit ${count(total, "point")}`];
    case "damage":
      return ["", text, `${r.types.length > 0 ? ` ${r.types.join(" or ")}` : ""} damage`];
    case "damageBonus":
      return ["", formatModifier(total), " damage"];
    case "temporaryHitPoints":
      return ["", text, ` temporary hit ${count(total, "point")}`];
    case "die":
      return ["", text.replace(/^1d/, "d"), " to add"];
    case "spellSlotLevels":
      return ["Slots worth ", text, ` ${count(total, "level")}`];
  }
}

/** A part that shows as a chip: never the fixed number a save starts from. */
type ShownPart = Exclude<FeatureNumberPart, { kind: "base" }>;

function sumPart(part: ShownPart, first: boolean, by: NumberOwner): SumPart {
  const step = STEP_OF_ROLE[by.role];
  const added = (n: number) => (first ? String(n) : formatModifier(n));
  switch (part.kind) {
    case "dice":
      return { value: part.dice, label: by.owner, step };
    case "flat":
      return { value: added(part.value), label: by.owner, step };
    case "ability":
      return { value: part.value === null ? "?" : formatModifier(part.value), label: abilityName(part.ability), step: "abilities" };
    case "level":
      return { value: added(part.value), label: levelWords(part), step };
    case "proficiency":
      return { value: formatModifier(part.value), label: part.times === 2 ? "proficiency, counted twice" : "proficiency", step: "class" };
  }
}

const levelWords = (p: Extract<FeatureNumberPart, { kind: "level" }>) =>
  p.half ? `half your level (${p.level}), rounded up` : p.times === 1 ? "your level" : `${p.times} × your level (${p.level})`;

/** Where a number with a single part comes from. */
function source(part: ShownPart | undefined, by: NumberOwner): string {
  if (part === undefined) return `from your dragon ancestor${by.ancestor ? `, ${by.ancestor}` : ""}`;
  if (part.kind === "ability") return `your ${abilityName(part.ability)} modifier (${part.value === null ? "?" : formatModifier(part.value)})`;
  if (part.kind === "level") return `${levelWords(part)}, from ${by.owner}`;
  return `set by your ${by.role}, ${by.owner}, at your level`;
}

export function sheetNumber(r: FeatureNumberResult, by: NumberOwner): SheetNumber {
  const [before, strong, after] = words(r);
  const line = `${before}${strong}${after}`;
  // A save's or a skill's name keeps its capital in the middle of a list.
  const named = r.shows === "check" || (r.shows === "saveDC" && r.save !== null);
  const unknown = "total" in r && r.total === null;
  // A save number is only the answer: no sum.
  const all = r.shows !== "saveDC" && "parts" in r ? r.parts.filter((p): p is ShownPart => p.kind !== "base") : [];
  const least = "atLeast" in r && r.atLeast !== null ? r.atLeast : null;
  const sum = !unknown && all.length > 1;
  let note: string | null;
  if (unknown) note = `${line}: choose how to set your base scores in the Ability scores step.`;
  else if (r.shows === "saveDC") {
    const ability = r.parts.find((p) => p.kind === "ability")!.ability;
    note = `Enemies need ${r.total} or more ${r.save ? `on their ${abilityName(r.save)} save` : "to resist this"}. ${saveGoesUp(ability)}`;
  } else if (sum) note = least === null ? null : `At least ${least}.`;
  else note = `${line}: ${source(all[0], by)}${least === null ? "" : `, at least ${least}`}.`;
  return {
    shows: r.shows,
    before,
    strong,
    after,
    said: named ? line : line.charAt(0).toLowerCase() + line.slice(1),
    unknown,
    parts: sum ? all.map((p, i) => sumPart(p, i === 0, by)) : [],
    note,
  };
}

/** The numbers that are new or read differently, in words; with `gone`, also those that are no longer there. */
export function changedNumbers(was: readonly SheetNumber[] = [], now: readonly SheetNumber[] = [], gone = true): string[] {
  const changed = now.filter((n) => was.find((o) => o.shows === n.shows)?.said !== n.said).map((n) => n.said);
  const lost = gone ? was.filter((o) => !now.some((n) => n.shows === o.shows)).map((o) => `no longer ${o.said}`) : [];
  return [...changed, ...lost];
}
