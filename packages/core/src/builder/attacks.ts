import type { AbilityKey } from "@table-forge/shared";
import { abilityName } from "./describe.js";
import type { EquipmentWeapon } from "./equipment.js";
import type { MartialArts } from "./martialArts.js";
import type { FightingStylePick } from "./armorClass.js";
import type { WeaponTrainingResult } from "./training.js";

/**
 * Attack lines (2014 rules): to-hit and damage for each weapon the character owns, plus the unarmed strike.
 * Built only from the weapon records' structured fields (category, kind, dice, type, range, property names and the versatile die),
 * the final ability modifiers, the proficiency bonus, the weapon training, the Fighting Style and the recorded martial arts feature
 * (which needs no armour and no shield; what is in each hand is not tracked). Never from rules prose.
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
  /** Every weapon the character owns, once each (quantity never multiplies a line). `record` is null while the weapon's record is not loaded. */
  weapons: readonly { id: string; name: string; record: EquipmentWeapon | null }[];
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

export interface AttackLine {
  name: string;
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

function trainedIn(training: WeaponTrainingResult, w: EquipmentWeapon): boolean {
  if (training.categories.some((c) => c.category === w.category)) return true;
  const name = w.name.trim().toLowerCase();
  return training.specific.some((s) => (s.weaponId !== null ? s.weaponId === w.id : s.name.trim().toLowerCase() === name));
}

function unrecorded(name: string, weaponId: string | null): AttackLine {
  return { name, weaponId, bonus: null, damage: null, bonusParts: [], damageParts: [], dice: null, twoHandedDice: null, notes: [], martialArts: null, recorded: false };
}

const average = (dice: string): number | null => {
  if (FLAT.test(dice)) return Number(dice);
  if (!DICE.test(dice)) return null;
  const [n, sides] = dice.split("d").map(Number);
  return (n! * (sides! + 1)) / 2;
};

/** The martial arts die when its average beats the weapon's own; a tie, or dice that can't be read, keeps the weapon's own. */
function betterDice(own: string, martial: string): string {
  const a = average(own);
  const b = average(martial);
  return a !== null && b !== null && b > a ? martial : own;
}

/** Whether the feature covers this weapon: named by id, or a simple melee weapon without an excluded property. */
function covers(feature: MartialArts, w: EquipmentWeapon): boolean {
  if (feature.weaponIds.includes(w.id)) return true;
  const rule = feature.simpleMelee;
  if (!rule || w.category !== "simple" || w.kind !== "melee") return false;
  if (rule.exceptProperties.length === 0) return true;
  // With properties not recorded the exclusions can't be checked, so it does not count.
  return !!w.properties && !rule.exceptProperties.some((p) => w.properties!.includes(p));
}

/** The attack lines: each owned weapon in the order given, then the unarmed strike. */
export function attackLines(input: AttackInput): AttackLine[] {
  const { mods, proficiencyBonus: pb, training, fightingStyle } = input;
  const style = fightingStyle?.effect ?? null;
  const featurePart = (label: string, value: number): AttackPart => ({ label, value, from: "feature", owner: fightingStyle!.owner });
  const feature = input.martialArts;
  const blockers = [input.armorWorn ? "wearing armour" : null, input.shieldCarried ? "carrying a shield" : null].filter(Boolean);
  const active = blockers.length === 0 ? feature : null;
  const offNote = feature && blockers.length > 0 ? `${feature.name} is off: you're ${blockers.join(" and ")}` : null;
  const featureDetail = active ? `${active.name}: your higher of Strength and Dexterity` : "";
  const out: AttackLine[] = [];
  const seen = new Set<string>();

  for (const owned of input.weapons) {
    if (seen.has(owned.id)) continue;
    seen.add(owned.id);
    const w = owned.record;
    if (!w) {
      out.push(unrecorded(owned.name, owned.id));
      continue;
    }
    const propsUnknown = w.properties === null;
    const props = new Set<string>(w.properties ?? []);
    const melee = w.kind === "melee";
    const notes: string[] = [];

    // Which ability: Strength for melee, Dexterity for ranged, the higher of the two for finesse (a tie is Strength).
    let ability: AbilityKey = melee ? "strength" : "dexterity";
    let detail: string | undefined;
    if (props.has("finesse")) {
      if (mods) ability = mods.dexterity > mods.strength ? "dexterity" : "strength";
      detail = "finesse: your higher of Strength and Dexterity";
    }
    const covered = feature !== null && covers(feature, w);
    const martial = covered ? active : null;
    let featureDexterity = false;
    if (martial && melee && !props.has("finesse")) {
      if (mods && mods.dexterity > mods.strength) {
        ability = "dexterity";
        featureDexterity = true;
      }
      detail = featureDetail;
    }
    const mod = mods ? mods[ability] : null;
    const abilityPart = (value: number): AttackPart => ({ label: abilityName(ability), value, from: "ability", owner: abilityName(ability), ...(detail ? { detail } : {}) });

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

    // Damage.
    const dice = w.damageDice?.trim() ?? "";
    let damage: string | null = null;
    const damageParts: AttackPart[] = [];
    let twoHandedDice: string | null = null;
    let usedDice = dice;
    let replacedDice: string | null = null;
    let replacedTwoHandedDice: string | null = null;
    if (dice === "" || dice === "0") {
      damage = "Special";
    } else if (mod !== null) {
      const dueling = style === "dueling" && melee && !props.has("two-handed");
      const oneHand = mod + (dueling ? 2 : 0);
      if (martial) usedDice = betterDice(dice, martial.die);
      const base = figure(usedDice, oneHand);
      if (base !== null) {
        if (usedDice !== dice) replacedDice = dice;
        const type = w.damageType ? ` ${w.damageType}` : "";
        damageParts.push(abilityPart(mod));
        if (dueling) damageParts.push(featurePart(fightingStyle!.name, 2));
        const ownTwo = props.has("versatile") && w.versatileDice && DICE.test(w.versatileDice) ? w.versatileDice : null;
        const usedTwo = ownTwo !== null && martial ? betterDice(ownTwo, martial.die) : ownTwo;
        const two = usedTwo !== null ? figure(usedTwo, mod) : null;
        if (two !== null) twoHandedDice = usedTwo;
        if (usedTwo !== ownTwo) replacedTwoHandedDice = ownTwo;
        damage = `${base}${type}${two !== null ? ` (${two} two-handed)` : ""}`;
        const lowest = (d: string, m: number) => (FLAT.test(d) ? Number(d) : Number(d.split("d")[0])) + m;
        if (lowest(usedDice, oneHand) < 0 || (two !== null && lowest(usedTwo!, mod) < 0)) notes.push("Damage is never below 0");
        if (dueling) notes.push("Dueling +2 only with no other weapon in hand");
      }
    }

    if (propsUnknown) notes.push("Weapon properties not recorded: finesse, versatile and thrown can't be checked.");
    else if (props.has("versatile") && !(w.versatileDice && DICE.test(w.versatileDice))) notes.push("Two-handed damage not recorded.");

    // Style reminders (no change to the numbers).
    if (style === "greatWeaponFighting" && melee && (props.has("two-handed") || props.has("versatile"))) notes.push(props.has("two-handed") ? "Reroll 1s and 2s on damage" : "Reroll 1s and 2s on damage (two hands)");
    if (style === "twoWeaponFighting" && melee && props.has("light")) notes.push("Add your modifier to the off-hand attack's damage");

    // Range and handling.
    if (w.range && (props.has("thrown") || !melee)) notes.push(`${melee ? "thrown" : "range"} ${w.range.normalFeet}/${w.range.longFeet} ft`);
    if (props.has("reach")) notes.push("reach");
    if (props.has("ammunition")) notes.push("ammunition");
    if (props.has("loading")) notes.push("loading");
    if (props.has("heavy")) notes.push("heavy");
    if (props.has("special")) notes.push("special rules");
    if (covered && offNote) notes.push(offNote);

    const use: MartialArtsUse | null =
      martial && (featureDexterity || replacedDice !== null || replacedTwoHandedDice !== null)
        ? { name: martial.name, dexterity: featureDexterity, replacedDice, replacedTwoHandedDice }
        : null;
    out.push({ name: owned.name, weaponId: owned.id, bonus, damage, bonusParts, damageParts: damage === "Special" ? [] : damageParts, dice: usedDice === "" ? null : usedDice, twoHandedDice, notes, martialArts: use, recorded: true });
  }

  // The unarmed strike: always proficient, 1 + Strength bludgeoning, unless martial arts changes the ability and the die.
  const ability: AbilityKey = active && mods && mods.dexterity > mods.strength ? "dexterity" : "strength";
  const mod = mods?.[ability] ?? null;
  const die = active ? betterDice("1", active.die) : "1";
  const unarmed: AttackLine = { ...unrecorded(UNARMED_NAME, null), recorded: true, dice: die, notes: [] };
  if (mod !== null) {
    const ab: AttackPart = { label: abilityName(ability), value: mod, from: "ability", owner: abilityName(ability), ...(active ? { detail: featureDetail } : {}) };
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
  return out;
}
