import type { AbilityKey } from "@table-forge/shared";
import { abilityName } from "./describe.js";
import type { EquipmentWeapon } from "./equipment.js";
import type { MartialArts } from "./martialArts.js";
import type { FightingStylePick } from "./armorClass.js";
import type { WeaponTrainingResult } from "./training.js";

/**
 * Attack lines (2014 rules): to-hit and damage for each weapon the character owns, plus the unarmed strike.
 * Built only from the weapon records' structured fields (category, kind, dice, type, range, property names and the versatile die),
 * the final ability modifiers, the proficiency bonus, the weapon training, the Fighting Style, the recorded martial arts feature
 * (which needs no armour, no shield and only covered weapons held) and what is in each hand (see `hands.ts`). Never from rules prose.
 * A piece that is not recorded is "Not recorded." (null), never a guess. Wording beyond that is the caller's job.
 */

/** The recorded weapon properties, as normalised keys. Names not in this list are ignored. */
export const WEAPON_PROPERTY_KEYS = ["ammunition", "finesse", "heavy", "light", "loading", "range", "reach", "special", "thrown", "two-handed", "versatile"] as const;
export type WeaponPropertyKey = (typeof WEAPON_PROPERTY_KEYS)[number];

/** Turns a record's properties (name and detail) into the normalised keys and the versatile die (only when it is a plain "NdM"). */
export function normaliseWeaponProperties(properties: readonly { name: string; detail: string | null }[] | null | undefined): { properties: WeaponPropertyKey[]; versatileDice: string | null } {
  const keys: WeaponPropertyKey[] = [];
  let versatileDice: string | null = null;
  for (const p of properties ?? []) {
    const key = p.name.trim().toLowerCase().replace(/[\s_]+/g, "-") as WeaponPropertyKey;
    if (!(WEAPON_PROPERTY_KEYS as readonly string[]).includes(key)) continue;
    if (!keys.includes(key)) keys.push(key);
    const detail = p.detail?.trim() ?? "";
    if (key === "versatile" && versatileDice === null && DICE.test(detail)) versatileDice = detail;
  }
  return { properties: keys, versatileDice };
}

const DICE = /^\d+d\d+$/;
const FLAT = /^\d+$/;

/** One part of a to-hit or damage figure, for "Where from?". `from` says what kind of source it is; `owner` names it ("Strength", "Archery"). */
export interface AttackPart {
  label: string;
  value: number;
  from: "ability" | "proficiency" | "feature";
  owner: string;
  /** A short plain explanation shown after the label (for example why Dexterity was used). */
  detail?: string;
}

export interface AttackInput {
  /** The final ability modifiers, or null while any ability has no score. */
  mods: Record<AbilityKey, number> | null;
  proficiencyBonus: number;
  /** Every weapon the character owns, once each. `record` is null while the weapon's record is not loaded. `quantity` (default 1) only decides whether a spare copy is carried. */
  weapons: readonly { id: string; name: string; record: EquipmentWeapon | null; quantity?: number }[];
  /** The weapon ids in the main and off hand (null for empty, or holding no weapon). Absent or null: the hands are not known, so no line says where its weapon is. */
  held?: { main: string | null; off: string | null } | null;
  training: WeaponTrainingResult;
  fightingStyle: FightingStylePick | null;
  /** The martial arts feature the character has at their level (`martialArtsOf`), or null. */
  martialArts: MartialArts | null;
  /** True when armour is worn (a shield is not armour here). */
  armorWorn: boolean;
  shieldCarried: boolean;
}

/** What the martial arts feature changed on one line. */
export interface MartialArtsUse {
  name: string;
  /** True when Dexterity is used only because of the feature. */
  dexterity: boolean;
  /** The die the martial arts die replaced on the one-handed (or only) figure, or null when the line keeps its own. */
  replacedDice: string | null;
  replacedTwoHandedDice: string | null;
}

/** The bonus action attack with the off-hand weapon, and why the ability modifier is or is not in its damage. */
export interface BonusAttack {
  ability: AbilityKey;
  /** "style": a Fighting Style adds it; "negative": a penalty always counts; "leftOut": it is not added. */
  modifier: "style" | "negative" | "leftOut";
  /** The style's name when `modifier` is "style". */
  styleName: string | null;
}

export interface AttackLine {
  name: string;
  /** Where the weapon is: in a hand, or carried (worked out as if swapped into the main hand). Null for the unarmed strike, and while the hands are not known. */
  hand: "main" | "off" | "carried" | null;
  /** Set on the off-hand line when it is a bonus action attack (two light melee weapons). */
  bonusAttack: BonusAttack | null;
  /** The weapon record's id; null for the unarmed strike. */
  weaponId: string | null;
  /** The attack bonus, or null when it cannot be worked out (no ability scores yet, or the weapon is not recorded). */
  bonus: number | null;
  /** The damage with its type ("1d8+3 slashing (1d10+3 two-handed)"), "Special" for a weapon that deals none, or null when not recorded. */
  damage: string | null;
  /** What the attack bonus is made of, in order. Empty while `bonus` is null. */
  bonusParts: AttackPart[];
  /** What the damage figure adds to the dice: the ability modifier, then any style bonus. Empty when `damage` is null or "Special". */
  damageParts: AttackPart[];
  /** The weapon's dice as recorded ("1d8"), or null. */
  dice: string | null;
  /** The two-handed die and its figure, when the weapon is versatile and the die is recorded. */
  twoHandedDice: string | null;
  notes: string[];
  /** What the martial arts feature changed, or null when it changed nothing or does not apply to this line. */
  martialArts: MartialArtsUse | null;
  /** False when the weapon's record is not loaded or not usable: the line is just the name and "Not recorded.". */
  recorded: boolean;
}

export const UNARMED_NAME = "Unarmed strike";

const signed = (n: number) => (n < 0 ? `-${-n}` : n === 0 ? "" : `+${n}`);

/** The figure for one damage roll: "1d8+3", "1d6", "4" (a flat 1 plus 3), or null when the dice are not recorded in a form we can read. */
function figure(dice: string, modifier: number): string | null {
  if (DICE.test(dice)) return `${dice}${signed(modifier)}`;
  if (FLAT.test(dice)) return String(Math.max(0, Number(dice) + modifier));
  return null;
}

export function trainedIn(training: WeaponTrainingResult, w: EquipmentWeapon): boolean {
  if (training.categories.some((c) => c.category === w.category)) return true;
  const name = w.name.trim().toLowerCase();
  return training.specific.some((s) => (s.weaponId !== null ? s.weaponId === w.id : s.name.trim().toLowerCase() === name));
}

function unrecorded(name: string, weaponId: string | null): AttackLine {
  return { name, weaponId, hand: null, bonusAttack: null, bonus: null, damage: null, bonusParts: [], damageParts: [], dice: null, twoHandedDice: null, notes: [], martialArts: null, recorded: false };
}

export const averageDamage = (dice: string): number | null => {
  if (FLAT.test(dice)) return Number(dice);
  if (!DICE.test(dice)) return null;
  const [n, sides] = dice.split("d").map(Number);
  return (n! * (sides! + 1)) / 2;
};

/** The martial arts die when its average beats the weapon's own; a tie, or dice that can't be read, keeps the weapon's own. */
function betterDice(own: string, martial: string): string {
  const a = averageDamage(own);
  const b = averageDamage(martial);
  return a !== null && b !== null && b > a ? martial : own;
}

/** Whether the feature covers this weapon: named by id, or a simple melee weapon without an excluded property. */
export function coversWeapon(feature: MartialArts, w: EquipmentWeapon): boolean {
  if (feature.weaponIds.includes(w.id)) return true;
  const rule = feature.simpleMelee;
  if (!rule || w.category !== "simple" || w.kind !== "melee") return false;
  if (rule.exceptProperties.length === 0) return true;
  // With properties not recorded the exclusions can't be checked, so it does not count.
  return !!w.properties && !rule.exceptProperties.some((p) => w.properties!.includes(p));
}

export const isTwoHanded = (w: EquipmentWeapon | null): boolean => !!w?.properties?.includes("two-handed");
/** A light melee weapon held in one hand (what two-weapon fighting needs). A weapon with unrecorded properties is not counted as light. */
export const isLightMelee = (w: EquipmentWeapon | null): boolean => !!w && w.kind === "melee" && !!w.properties?.includes("light") && !isTwoHanded(w);

/** How one weapon is used in a setup: the ability, the dice after any martial arts die, and the style bonus. Shared by the lines and by the default weapon choice. */
export function weaponUse(
  w: EquipmentWeapon,
  use: {
    mods: Record<AbilityKey, number> | null;
    /** The martial arts feature when it applies to this weapon in this setup, else null. */
    martial: MartialArts | null;
    /** The Dueling style is picked and this is the only weapon held. */
    dueling: boolean;
    /** The off hand is empty, so a versatile weapon can be used in both hands. */
    offFree: boolean;
  },
) {
  const { mods, martial } = use;
  const props = new Set<string>(w.properties ?? []);
  const melee = w.kind === "melee";
  // Which ability: Strength for melee, Dexterity for ranged, the higher of the two for finesse (a tie is Strength).
  let ability: AbilityKey = melee ? "strength" : "dexterity";
  let detail: string | undefined;
  if (props.has("finesse")) {
    if (mods) ability = mods.dexterity > mods.strength ? "dexterity" : "strength";
    detail = "finesse: your higher of Strength and Dexterity";
  }
  let featureDexterity = false;
  if (martial && melee && !props.has("finesse")) {
    if (mods && mods.dexterity > mods.strength) {
      ability = "dexterity";
      featureDexterity = true;
    }
    detail = `${martial.name}: your higher of Strength and Dexterity`;
  }
  const dice = w.damageDice?.trim() ?? "";
  const usedDice = martial && dice !== "" && dice !== "0" ? betterDice(dice, martial.die) : dice;
  const ownTwo = use.offFree && props.has("versatile") && w.versatileDice && DICE.test(w.versatileDice) ? w.versatileDice : null;
  const usedTwo = ownTwo !== null && martial ? betterDice(ownTwo, martial.die) : ownTwo;
  return { ability, detail, featureDexterity, dice, usedDice, ownTwo, usedTwo, dueling: use.dueling && melee && !props.has("two-handed") };
}

/** "you're wearing armour, carrying a shield and holding your Zorp axe" */
function offReason(armorWorn: boolean, shield: boolean, uncovered: readonly string[]): string | null {
  const reasons = [armorWorn ? "wearing armour" : null, shield ? "carrying a shield" : null, uncovered.length > 0 ? `holding ${uncovered.map((n) => `your ${n}`).join(" and ")}` : null].filter((x): x is string => x !== null);
  if (reasons.length === 0) return null;
  return `you're ${reasons.length === 1 ? reasons[0] : `${reasons.slice(0, -1).join(", ")} and ${reasons.at(-1)}`}`;
}

type Owned = AttackInput["weapons"][number];

/** What is held while one line is worked out: the weapons in each hand and whether the shield is up. */
interface Setup {
  main: Owned | null;
  off: Owned | null;
  shield: boolean;
}

/**
 * The attack lines: the main hand weapon, the off-hand weapon, the unarmed strike, then every other weapon owned (each worked out as if
 * swapped into the main hand).
 */
export function attackLines(input: AttackInput): AttackLine[] {
  const { mods, proficiencyBonus: pb, training, fightingStyle } = input;
  const style = fightingStyle?.effect ?? null;
  const featurePart = (label: string, value: number): AttackPart => ({ label, value, from: "feature", owner: fightingStyle!.owner });
  const feature = input.martialArts;

  const byId = new Map<string, Owned>();
  for (const o of input.weapons) if (!byId.has(o.id)) byId.set(o.id, o);
  const mainId = input.held?.main ?? null;
  const offId = input.held?.off ?? null;
  const held: Setup = { main: (mainId && byId.get(mainId)) || null, off: (offId && byId.get(offId)) || null, shield: input.shieldCarried };

  /** The feature in a setup: whether it is on, and why not. */
  const featureIn = (s: Setup) => {
    const uncovered = [...new Set([s.main, s.off].filter((o): o is Owned => !!o && !!o.record && !!feature && !coversWeapon(feature, o.record)).map((o) => o.name))];
    const reason = feature ? offReason(input.armorWorn, s.shield, uncovered) : null;
    return { active: reason === null ? feature : null, offNote: reason === null ? null : `${feature!.name} is off: ${reason}` };
  };

  const weaponLine = (owned: Owned, hand: "main" | "off" | "carried" | null, setup: Setup, needsHands: string | null): AttackLine => {
    const w = owned.record;
    if (!w) return { ...unrecorded(owned.name, owned.id), hand };
    const propsUnknown = w.properties === null;
    const props = new Set<string>(w.properties ?? []);
    const melee = w.kind === "melee";
    const notes: string[] = [];
    if (needsHands) notes.push(needsHands);

    const { active, offNote } = featureIn(setup);
    const covered = feature !== null && coversWeapon(feature, w);
    const martial = covered ? active : null;
    const other = hand === "off" ? setup.main : setup.off;
    const offFree = hand !== "off" && !setup.off && !setup.shield;
    const bonusPossible = hand === "off" && isLightMelee(w) && isLightMelee(setup.main?.record ?? null);
    const u = weaponUse(w, { mods, martial, dueling: style === "dueling" && !other, offFree });
    const mod = mods ? mods[u.ability] : null;
    const abilityPart = (value: number): AttackPart => ({ label: abilityName(u.ability), value, from: "ability", owner: abilityName(u.ability), ...(u.detail ? { detail: u.detail } : {}) });

    // To hit.
    const bonusParts: AttackPart[] = [];
    let bonus: number | null = null;
    if (mod !== null) {
      bonusParts.push(abilityPart(mod));
      const trained = trainedIn(training, w);
      if (trained) bonusParts.push({ label: "Proficiency", value: pb, from: "proficiency", owner: "Proficiency bonus" });
      else notes.push("Not trained: no proficiency bonus");
      if (style === "archery" && w.kind === "ranged") bonusParts.push(featurePart(fightingStyle!.name, 2));
      bonus = bonusParts.reduce((n, p) => n + p.value, 0);
    }

    // The off-hand bonus attack adds the ability modifier only when it is a penalty, or a style says so.
    let bonusAttack: BonusAttack | null = null;
    if (bonusPossible && mod !== null) {
      const modifier = mod < 0 ? "negative" : style === "twoWeaponFighting" ? "style" : "leftOut";
      bonusAttack = { ability: u.ability, modifier, styleName: modifier === "style" ? fightingStyle!.name : null };
    }
    const damageMod = mod === null ? 0 : bonusAttack?.modifier === "leftOut" ? 0 : mod;

    // Damage.
    let damage: string | null = null;
    const damageParts: AttackPart[] = [];
    let twoHandedDice: string | null = null;
    let replacedDice: string | null = null;
    let replacedTwoHandedDice: string | null = null;
    if (u.dice === "" || u.dice === "0") {
      damage = "Special";
    } else if (mod !== null) {
      const oneHand = damageMod + (u.dueling ? 2 : 0);
      const base = figure(u.usedDice, oneHand);
      if (base !== null) {
        if (u.usedDice !== u.dice) replacedDice = u.dice;
        const type = w.damageType ? ` ${w.damageType}` : "";
        if (bonusAttack?.modifier !== "leftOut") damageParts.push(abilityPart(mod));
        if (u.dueling) damageParts.push(featurePart(fightingStyle!.name, 2));
        const two = u.usedTwo !== null ? figure(u.usedTwo, mod) : null;
        if (two !== null) twoHandedDice = u.usedTwo;
        if (u.usedTwo !== u.ownTwo) replacedTwoHandedDice = u.ownTwo;
        damage = `${base}${type}${two !== null ? ` (${two} two-handed)` : ""}`;
        const lowest = (d: string, m: number) => (FLAT.test(d) ? Number(d) : Number(d.split("d")[0])) + m;
        if (lowest(u.usedDice, oneHand) < 0 || (two !== null && lowest(u.usedTwo!, mod) < 0)) notes.push("Damage is never below 0");
      }
    }

    if (bonusPossible) notes.push("Bonus action, after you attack with your main hand");
    else if (hand === "off") notes.push("No bonus action attack: each hand needs a light melee weapon");

    if (propsUnknown) notes.push("Weapon properties not recorded: finesse, versatile and thrown can't be checked.");
    else if (props.has("versatile") && !(w.versatileDice && DICE.test(w.versatileDice))) notes.push("Two-handed damage not recorded.");

    // Style reminder (no change to the numbers): only when the weapon is used in two hands.
    if (style === "greatWeaponFighting" && melee) {
      if (props.has("two-handed")) notes.push("Reroll 1s and 2s on damage");
      else if (props.has("versatile") && offFree) notes.push("Reroll 1s and 2s on damage (two hands)");
    }

    // Range and handling.
    if (w.range && (props.has("thrown") || !melee)) notes.push(`${melee ? "thrown" : "range"} ${w.range.normalFeet}/${w.range.longFeet} ft`);
    if (props.has("reach")) notes.push("reach");
    if (props.has("ammunition")) notes.push("ammunition");
    if (props.has("loading")) notes.push("loading");
    if (props.has("heavy")) notes.push("heavy");
    if (props.has("special")) notes.push("special rules");
    if (covered && offNote) notes.push(offNote);

    const use: MartialArtsUse | null =
      martial && (u.featureDexterity || replacedDice !== null || replacedTwoHandedDice !== null)
        ? { name: martial.name, dexterity: u.featureDexterity, replacedDice, replacedTwoHandedDice }
        : null;
    return { name: owned.name, weaponId: owned.id, hand, bonusAttack, bonus, damage, bonusParts, damageParts: damage === "Special" ? [] : damageParts, dice: u.usedDice === "" ? null : u.usedDice, twoHandedDice, notes, martialArts: use, recorded: true };
  };

  const out: AttackLine[] = [];
  if (held.main) out.push(weaponLine(held.main, "main", held, null));
  if (held.off) out.push(weaponLine(held.off, "off", held, null));

  // The unarmed strike: always proficient, 1 + Strength bludgeoning, unless martial arts changes the ability and the die.
  const { active, offNote } = featureIn(held);
  const ability: AbilityKey = active && mods && mods.dexterity > mods.strength ? "dexterity" : "strength";
  const mod = mods?.[ability] ?? null;
  const die = active ? betterDice("1", active.die) : "1";
  const unarmed: AttackLine = { ...unrecorded(UNARMED_NAME, null), recorded: true, dice: die, notes: [] };
  if (mod !== null) {
    const ab: AttackPart = { label: abilityName(ability), value: mod, from: "ability", owner: abilityName(ability), ...(active ? { detail: `${active.name}: your higher of Strength and Dexterity` } : {}) };
    unarmed.bonusParts = [ab, { label: "Proficiency", value: pb, from: "proficiency", owner: "Proficiency bonus" }];
    unarmed.bonus = mod + pb;
    unarmed.damageParts = [ab];
    unarmed.damage = `${figure(die, mod)} bludgeoning`;
    if (active && (ability === "dexterity" || die !== "1")) unarmed.martialArts = { name: active.name, dexterity: ability === "dexterity", replacedDice: die !== "1" ? "1" : null, replacedTwoHandedDice: null };
    if ((FLAT.test(die) ? Number(die) : Number(die.split("d")[0])) + mod < 0) unarmed.notes.push("Damage is never below 0");
  }
  if (active?.bonusUnarmedStrike) unarmed.notes.push(`One extra unarmed strike as a bonus action after you take the Attack action with this or a ${active.name} weapon`);
  if (offNote) unarmed.notes.push(offNote);
  out.push(unarmed);

  // Everything else owned: as if swapped into the main hand, the off hand unchanged.
  for (const owned of byId.values()) {
    const inHands = (held.main?.id === owned.id ? 1 : 0) + (held.off?.id === owned.id ? 1 : 0);
    // A spare of the main hand weapon would only repeat the main hand line.
    if (held.main?.id === owned.id || inHands >= (owned.quantity ?? 1)) continue;
    // A two-handed weapon needs the off hand put away first, so it is worked out with the off hand empty.
    const busy = isTwoHanded(owned.record) ? (held.off ? held.off.name : held.shield ? "shield" : null) : null;
    const setup: Setup = isTwoHanded(owned.record) ? { main: owned, off: null, shield: false } : { main: owned, off: held.off, shield: held.shield };
    out.push(weaponLine(owned, input.held ? "carried" : null, setup, busy ? `Needs both hands: put away your ${busy} first` : null));
  }
  return out;
}
