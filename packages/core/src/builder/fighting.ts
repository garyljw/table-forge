import type { FactSource } from "@table-forge/shared";
import { describeClassFact } from "./describe.js";
import type { RuleClassFact as ClassFact } from "./tagline.js";
import { MAIN_ATTACK_WEIGHTS, SHORT_REST_SLOT_MULTIPLIER, type SpellcastingNumbers } from "./weights.js";

export type MainAttackStyle = "melee weapons" | "ranged or finesse weapons" | "unarmed" | "weapons" | "spells";

export interface FightReason {
  kind: ClassFact["kind"];
  weight: number;
  source: FactSource | null;
  label: string;
}

export interface SpellcastingSummary {
  role: "main" | "support" | "none";
  /** Total spell slots (all spell levels, not cantrips) at the level looked at. */
  slots: number;
  cantrips: number;
  /** When the slots come back; null when there are none. "both" when the class and subclass differ. */
  recovery: "longRest" | "shortRest" | "both" | null;
  reasons: FightReason[];
}

export interface MainAttack {
  style: MainAttackStyle;
  reasons: FightReason[];
  weaponScore: number;
  spellScore: number;
}

export interface HowClassFights {
  mainAttack: MainAttack;
  spellcasting: SpellcastingSummary;
}

/**
 * For each feature (and fact kind) the number at the highest level that is not above `maxLevel`, then summed over the features.
 * A class table fact says what the class has AT that level, so only the latest one counts.
 */
function latestPerSource<T extends ClassFact>(facts: readonly T[], value: (f: T) => number): T[] {
  const latest = new Map<string, T>();
  for (const f of facts) {
    const key = `${f.source.featureId ?? f.source.name}|${f.kind === "spellSlots" ? f.recovery : ""}`;
    const prev = latest.get(key);
    if (!prev || f.level > prev.level || (f.level === prev.level && value(f) > value(prev))) latest.set(key, f);
  }
  return [...latest.values()];
}

/** Slots and cantrips from the facts at or below `maxLevel`. */
export function spellcastingNumbers(facts: readonly ClassFact[], maxLevel: number): { numbers: SpellcastingNumbers; slotFacts: ClassFact[]; cantripFacts: ClassFact[] } {
  const inRange = facts.filter((f) => f.level <= maxLevel);
  const slotFacts = latestPerSource(inRange.filter((f): f is Extract<ClassFact, { kind: "spellSlots" }> => f.kind === "spellSlots"), (f) => f.slots);
  const cantripFacts = latestPerSource(inRange.filter((f): f is Extract<ClassFact, { kind: "cantripsKnown" }> => f.kind === "cantripsKnown"), (f) => f.count);
  let longRestSlots = 0;
  let shortRestSlots = 0;
  for (const f of slotFacts) {
    if (f.kind !== "spellSlots") continue;
    if (f.recovery === "shortRest") shortRestSlots += f.slots;
    else longRestSlots += f.slots;
  }
  const cantrips = cantripFacts.reduce((t, f) => t + (f.kind === "cantripsKnown" ? f.count : 0), 0);
  return { numbers: { longRestSlots, shortRestSlots, cantrips }, slotFacts, cantripFacts };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * How the class fights: what it is built around (weapons or spells) and how much spellcasting it has.
 * `facts` must already be the merged class and subclass facts at or below the level being looked at.
 */
export function howClassFights(facts: readonly ClassFact[], maxLevel: number): HowClassFights {
  const { numbers, slotFacts, cantripFacts } = spellcastingNumbers(facts, maxLevel);
  const slots = numbers.longRestSlots + numbers.shortRestSlots;
  const eff = numbers.longRestSlots + SHORT_REST_SLOT_MULTIPLIER * numbers.shortRestSlots;
  const W = MAIN_ATTACK_WEIGHTS;

  // Weapon side.
  const weaponReasons: FightReason[] = [];
  const styleTotals = new Map<MainAttackStyle, number>();
  for (const f of facts) {
    if (f.kind === "attackStyle") {
      const label = f.style === "meleeWeapon" ? "melee weapons" : f.style === "unarmed" ? "unarmed" : "ranged or finesse weapons";
      styleTotals.set(label, (styleTotals.get(label) ?? 0) + W.attackStyle);
      weaponReasons.push({ kind: f.kind, weight: W.attackStyle, source: f.source, label: `${describeClassFact(f)} (${f.source.name})` });
    } else if (f.kind === "fightingStyle") {
      weaponReasons.push({ kind: f.kind, weight: W.fightingStyle, source: f.source, label: "Fighting Style: trains weapon fighting" });
    } else if (f.kind === "weaponTraining" && f.category === "martial") {
      weaponReasons.push({ kind: f.kind, weight: W.martialWeapons, source: f.source, label: "Martial weapon training" });
    }
  }
  const weaponScore = weaponReasons.reduce((t, r) => t + r.weight, 0);

  // Spell side.
  const spellReasons: FightReason[] = [];
  const cantripWeight = W.perCantrip * numbers.cantrips;
  const slotWeight = W.perEffectiveSlot * eff;
  const firstSource = (fs: ClassFact[]) => fs[0]?.source ?? null;
  if (numbers.cantrips > 0) spellReasons.push({ kind: "cantripsKnown", weight: cantripWeight, source: firstSource(cantripFacts), label: `${plural(numbers.cantrips, "cantrip")} known at level ${maxLevel} (cast every turn)` });
  if (slots > 0) {
    const shortOnly = numbers.longRestSlots === 0;
    spellReasons.push({
      kind: "spellSlots",
      weight: slotWeight,
      source: firstSource(slotFacts),
      label: `${plural(slots, "spell slot")} at level ${maxLevel}${shortOnly ? " (back after a short rest, so each counts double)" : numbers.shortRestSlots > 0 ? " (some back after a short rest, counting double)" : ""}`,
    });
  }
  const spellScore = cantripWeight + slotWeight;

  // Main attack.
  let style: MainAttackStyle;
  let reasons: FightReason[];
  if (spellScore > weaponScore) {
    style = "spells";
    reasons = spellReasons;
  } else {
    const order: MainAttackStyle[] = ["melee weapons", "ranged or finesse weapons", "unarmed"];
    const best = order.filter((o) => styleTotals.has(o)).sort((a, b) => styleTotals.get(b)! - styleTotals.get(a)!)[0];
    style = best ?? "weapons";
    reasons = weaponReasons;
  }

  const recoveries = new Set(slotFacts.map((f) => (f.kind === "spellSlots" ? f.recovery : null)));
  const recovery = slots === 0 ? null : recoveries.size > 1 ? "both" : numbers.shortRestSlots > 0 ? "shortRest" : "longRest";
  const hasCasting = slots > 0 || numbers.cantrips > 0 || facts.some((f) => f.kind === "spellcastingAbility");
  const role: SpellcastingSummary["role"] = !hasCasting ? "none" : style === "spells" ? "main" : "support";
  const summaryReasons: FightReason[] = [...spellReasons];
  if (hasCasting && role === "support") summaryReasons.push({ kind: "attackStyle", weight: 0, source: null, label: `Weapons come first (weapon score ${weaponScore} against spell score ${spellScore})` });
  if (role === "main") summaryReasons.push({ kind: "spellcastingAbility", weight: 0, source: null, label: `Spells come first (spell score ${spellScore} against weapon score ${weaponScore})` });

  return { mainAttack: { style, reasons, weaponScore, spellScore }, spellcasting: { role, slots, cantrips: numbers.cantrips, recovery, reasons: summaryReasons } };
}
