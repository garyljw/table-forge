import type { AbilityKey, ClassFact, FightingStyleEffect } from "@table-forge/shared";
import { abilityName } from "./describe.js";
import type { ArmorStats } from "./equipmentStats.js";
import type { FactSet } from "./proficiency.js";
import type { ArmorTraining } from "./training.js";

/**
 * Armour Class (2014 rules), from what is worn, the ability modifiers, the class's recorded Armour Class facts and the Fighting Style.
 * Pure and built only from recorded facts and the armour records' structured fields (never from rules prose).
 * It reads the RAW class facts: `unarmoredArmorClass` and `armorRestriction` are in NON_RULE_KINDS, so `ruleFactsOf` / `classRuleFacts` drop them.
 * Penalties are warnings the player sees, never blocks. Wording is short and plain; the caller decides where it shows.
 */

/** One piece the character could wear: an armour or a shield, with its record's stats (null when the record is not loaded). */
export interface WornPiece {
  id: string;
  name: string;
  stats: ArmorStats | null;
}

/** The Fighting Style the player picked, with the class that gave it. */
export interface FightingStylePick {
  name: string;
  effect: FightingStyleEffect;
  owner: string;
}

export interface ArmorClassInput {
  /** The final ability modifiers, or null while any ability has no score. */
  mods: Record<AbilityKey, number> | null;
  /** The final Strength score (not the modifier), or null while it has none. */
  strength: number | null;
  armor: WornPiece | null;
  shield: WornPiece | null;
  /** The armour the character is trained in (`armorTraining`). */
  training: readonly Pick<ArmorTraining, "armor">[];
  cls?: FactSet<ClassFact> | null;
  subclass?: FactSet<ClassFact> | null;
  level: number;
  fightingStyle: FightingStylePick | null;
  /** True when a recorded species fact (`heavyArmorNoSpeedPenalty`) says heavy armour never slows the character: the Strength shortfall is then a note, not a warning. */
  noSpeedPenalty?: boolean;
}

/** One part of the total: "Chain mail 16", "Shield 2", "Dexterity 2". `from` and `owner` say where it came from, for the sheet's tags. */
export interface AcPart {
  label: string;
  value: number;
  /** `armor` and `shield` name the piece (`owner`); `ability` is a modifier; `feature` is a class or subclass feature (`owner` is the class); `base` is the plain 10. */
  from: "base" | "armor" | "shield" | "ability" | "feature";
  owner: string | null;
}

export type AcMessageCode = "untrained" | "strength" | "stealth" | "restrictedArmor" | "restrictedShield" | "metalShield" | "lostFeature" | "unrecorded";

/** A warning (something costs the character) or a note (worth knowing). */
export interface AcMessage {
  kind: "warning" | "note";
  code: AcMessageCode;
  text: string;
}

export interface ArmorClassResult {
  /** The Armour Class, or null when it cannot be worked out (see `missing`). */
  total: number | null;
  /** Why `total` is null: some ability has no score, or a worn piece's record is not loaded. */
  missing: "scores" | "armor" | "shield" | null;
  /** What the total is made of, in order. Empty while `total` is null. */
  parts: AcPart[];
  /** Worn armour gives no name here (null); with none worn it is "No armour" or the name of the feature that gives the best formula ("Unarmored Defense"). */
  basis: string | null;
  /** The speed lost to worn armour that needs more Strength than the character has, or null (nothing worn that is too heavy, Strength unknown, or the penalty is waived by a species fact). */
  speedPenalty: SpeedPenalty | null;
  /** Warnings first, then notes. */
  messages: AcMessage[];
}

/** Worn armour that needs more Strength than the character has: speed drops by `feet`. */
export interface SpeedPenalty {
  feet: number;
  /** The Strength score the armour needs. */
  needs: number;
  /** The armour's name. */
  armor: string;
}

/** Speed lost to armour that needs more Strength than the character has (2014 rules). */
export const HEAVY_ARMOR_SPEED_PENALTY = 10;

const SHIELD_NAME = "shields";
const UNTRAINED_EFFECT = "disadvantage on Strength and Dexterity checks, saves and attacks, and no spellcasting";

interface UnarmoredFormula {
  base: number;
  abilities: readonly AbilityKey[];
  shield: "allowed" | "notAllowed";
  name: string;
  owner: string;
}

/** The unarmoured formulas the character has at `level`, from the raw class and subclass facts. */
function unarmoredFormulas(input: Pick<ArmorClassInput, "cls" | "subclass" | "level">): UnarmoredFormula[] {
  const out: UnarmoredFormula[] = [];
  for (const set of [input.cls, input.subclass]) {
    for (const f of set?.facts ?? []) {
      if (f.kind === "unarmoredArmorClass" && f.level <= input.level) out.push({ base: f.base, abilities: f.abilities, shield: f.shield, name: f.source.name, owner: set!.name });
    }
  }
  return out;
}

interface Restriction {
  owner: string;
  forbiddenArmorIds: readonly string[];
  shields: "nonMetalOnly" | "forbidden" | "allowed";
}

function restrictions(input: Pick<ArmorClassInput, "cls" | "subclass" | "level">): Restriction[] {
  const out: Restriction[] = [];
  for (const set of [input.cls, input.subclass]) {
    for (const f of set?.facts ?? []) {
      if (f.kind === "armorRestriction" && f.level <= input.level) out.push({ owner: set!.name, forbiddenArmorIds: f.forbiddenArmorIds, shields: f.shields });
    }
  }
  return out;
}

interface Calc {
  total: number | null;
  missing: ArmorClassResult["missing"];
  parts: AcPart[];
  basis: string | null;
}

/** The maths for one combination of worn pieces (no messages). */
function calc(input: ArmorClassInput, armor: WornPiece | null, shield: WornPiece | null): Calc {
  const mods = input.mods;
  if (!mods) return { total: null, missing: "scores", parts: [], basis: null };
  const parts: AcPart[] = [];
  let basis: string | null = null;
  let missing: Calc["missing"] = null;
  if (armor) {
    const s = armor.stats;
    if (!s) missing = "armor";
    else {
      parts.push({ label: armor.name, value: s.acBase, from: "armor", owner: armor.name });
      if (s.addsDexModifier && s.dexModifierCap !== 0) {
        const cap = s.dexModifierCap;
        parts.push({ label: cap === null ? abilityName("dexterity") : `${abilityName("dexterity")} (max ${cap})`, value: cap === null ? mods.dexterity : Math.min(mods.dexterity, cap), from: "ability", owner: abilityName("dexterity") });
      }
    }
  } else {
    // No armour: the plain 10 + Dexterity, or the best recorded formula (a shield may switch a formula off).
    const best = { total: 10 + mods.dexterity, base: { label: "Base", value: 10, from: "base", owner: null } as AcPart, abilities: ["dexterity"] as readonly AbilityKey[], name: "No armour", owner: null as string | null };
    for (const f of unarmoredFormulas(input)) {
      if (shield && f.shield === "notAllowed") continue;
      const total = f.base + f.abilities.reduce((n, a) => n + mods[a], 0);
      if (total > best.total) Object.assign(best, { total, base: { label: "Base", value: f.base, from: "feature", owner: f.owner } as AcPart, abilities: f.abilities, name: f.name, owner: f.owner });
    }
    basis = best.name;
    parts.push(best.base, ...best.abilities.map((a): AcPart => ({ label: abilityName(a), value: mods[a], from: "ability", owner: abilityName(a) })));
  }
  if (shield) {
    if (!shield.stats) missing ??= "shield";
    else parts.push({ label: shield.name, value: shield.stats.acBase, from: "shield", owner: shield.name });
  }
  if (armor && input.fightingStyle?.effect === "defense") parts.push({ label: input.fightingStyle.name, value: 1, from: "feature", owner: input.fightingStyle.owner });
  if (missing) return { total: null, missing, parts: [], basis };
  return { total: parts.reduce((n, p) => n + p.value, 0), missing: null, parts, basis };
}

/** Armour Class for what is worn, with the parts it is made of and every warning and note. */
export function armorClass(input: ArmorClassInput): ArmorClassResult {
  const { armor, shield } = input;
  const c = calc(input, armor, shield);
  const warnings: AcMessage[] = [];
  const notes: AcMessage[] = [];
  const warn = (code: AcMessageCode, text: string) => void (warnings.some((m) => m.text === text) || warnings.push({ kind: "warning", code, text }));
  const note = (code: AcMessageCode, text: string) => void (notes.some((m) => m.text === text) || notes.push({ kind: "note", code, text }));

  let speedPenalty: SpeedPenalty | null = null;
  const trained = (a: "light" | "medium" | "heavy" | "shields") => input.training.some((t) => t.armor === a);
  const rules = restrictions(input);

  if (armor) {
    const s = armor.stats;
    if (!s) note("unrecorded", `${armor.name}: its Armour Class is not recorded.`);
    else {
      if (s.category !== "shield" && !trained(s.category)) warn("untrained", `Not trained in ${s.category} armour: ${UNTRAINED_EFFECT}.`);
      if (s.strengthRequired && input.strength !== null && input.strength < s.strengthRequired) {
        if (input.noSpeedPenalty) note("strength", `Needs Strength ${s.strengthRequired}, but your speed isn't reduced.`);
        else {
          warn("strength", `Too heavy: needs Strength ${s.strengthRequired}, speed −${HEAVY_ARMOR_SPEED_PENALTY} ft.`);
          speedPenalty = { feet: HEAVY_ARMOR_SPEED_PENALTY, needs: s.strengthRequired, armor: armor.name };
        }
      }
      if (s.stealthDisadvantage) note("stealth", "Disadvantage on Stealth checks.");
    }
    for (const r of rules) if (r.forbiddenArmorIds.includes(armor.id)) warn("restrictedArmor", `${r.owner}s won't wear metal armour (${armor.name} is metal).`);
  }
  if (shield) {
    if (!shield.stats) note("unrecorded", `${shield.name}: its Armour Class is not recorded.`);
    if (!trained("shields")) warn("untrained", `Not trained with ${SHIELD_NAME}: ${UNTRAINED_EFFECT}.`);
    for (const r of rules) {
      if (r.shields === "forbidden") warn("restrictedShield", `${r.owner}s won't use shields.`);
      else if (r.shields === "nonMetalOnly") note("metalShield", "Make sure the shield isn't metal.");
    }
  }

  // A formula that is switched off by what is worn, when it would give more without it.
  if (c.total !== null && input.mods) {
    for (const f of unarmoredFormulas(input)) {
      const armourOff = armor !== null;
      const shieldOff = shield !== null && f.shield === "notAllowed";
      if (!armourOff && !shieldOff) continue;
      const keepsShield = shield !== null && !shieldOff;
      if (keepsShield && !shield.stats) continue;
      const alt = f.base + f.abilities.reduce((n, a) => n + input.mods![a], 0) + (keepsShield ? shield!.stats!.acBase : 0);
      if (alt > c.total) note("lostFeature", `${f.name} would give ${alt} without ${[armourOff ? "armour" : null, shieldOff ? "the shield" : null].filter(Boolean).join(" or ")}.`);
    }
  }

  return { total: c.total, missing: c.missing, parts: c.parts, basis: c.basis, speedPenalty, messages: [...warnings, ...notes] };
}

/** "Chain mail 16 + Shield 2 + Defense 1" from the parts (a negative part reads "− 1"). */
export function formulaText(parts: readonly Pick<AcPart, "label" | "value">[]): string {
  return parts.map((p, i) => (i === 0 ? `${p.label} ${p.value}` : p.value < 0 ? ` − ${p.label} ${-p.value}` : ` + ${p.label} ${p.value}`)).join("").replace(/^\s+/, "");
}

