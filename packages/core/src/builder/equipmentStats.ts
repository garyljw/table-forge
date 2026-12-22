import type { EquipmentTable } from "@table-forge/shared";
import type { EquipmentData } from "./equipment.js";

/**
 * Short stat lines for weapons, armour and shields, shown beside their names in the Equipment step and box.
 * Built only from the records' structured fields (never from description text). For armour, the structured fields win over the record's
 * `acDisplay` wording: they are what the rules maths uses, and the wording is only a human-readable copy of them.
 */

/** The damage fields of a weapon record. */
export interface WeaponDamage {
  damageDice: string;
  damageType: string | null;
}

/** The armour fields the stat line needs. */
export interface ArmorStats {
  category: "light" | "medium" | "heavy" | "shield";
  /** Base AC; for a shield, the bonus it adds. */
  acBase: number;
  addsDexModifier: boolean;
  /** The most Dexterity modifier that counts, or null for no cap. */
  dexModifierCap: number | null;
  /** The Strength score that avoids the speed penalty, or null / absent for none. Read by the Armour Class code, not by the stat line. */
  strengthRequired?: number | null;
  /** True when wearing it gives disadvantage on Stealth checks. */
  stealthDisadvantage?: boolean;
}

/** The separator between the parts of a stat line, everywhere. */
const SEP = " · ";

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * "Simple melee · 1d8 slashing", "Martial ranged · 1d8 piercing". The class words come from the record's structured `category` and `kind`;
 * a field that is missing is left out, never guessed. Dice only when the type is not recorded. A weapon with no damage ("0" or no dice)
 * still gets its class-only line ("Martial ranged"). Null only when nothing at all is known (no class and no damage).
 */
export function weaponStatLine(w: Partial<WeaponDamage> & { category?: string | null; kind?: string | null }): string | null {
  const dice = w.damageDice?.trim();
  const damage = !dice || dice === "0" ? null : w.damageType ? `${dice} ${w.damageType}` : dice;
  const cls = [w.category, w.kind].filter((x): x is string => !!x).join(" ");
  const parts = [cls ? capital(cls) : null, damage].filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(SEP) : null;
}

/** The extra weapon fields the longer line needs. */
export interface WeaponExtras {
  /** Normalised property keys, or null when the weapon's properties could not be read. */
  properties?: readonly string[] | null;
  versatileDice?: string | null;
  range?: { normalFeet: number; longFeet: number } | null;
}

/** The order the properties are listed in. A range is written last, unless the weapon is thrown (then it follows "thrown"). */
const PROPERTY_ORDER = ["ammunition", "finesse", "heavy", "light", "loading", "reach", "special", "thrown", "two-handed", "versatile"] as const;

/** "finesse, light, thrown 20/60 ft", "ammunition, loading, two-handed, range 80/320 ft". Null when the properties are not recorded or there is nothing to say. */
export function weaponPropertiesText(w: WeaponExtras): string | null {
  const props = w.properties;
  if (!props) return null;
  const range = w.range ? `${w.range.normalFeet}/${w.range.longFeet} ft` : null;
  const parts: string[] = PROPERTY_ORDER.filter((p) => props.includes(p)).map((p) => {
    if (p === "thrown" && range) return `${p} ${range}`;
    if (p === "versatile" && w.versatileDice) return `${p} ${w.versatileDice}`;
    return p;
  });
  if (range && !props.includes("thrown")) parts.push(`range ${range}`);
  return parts.length > 0 ? parts.join(", ") : null;
}

/** The stat line followed by the properties: "Martial melee · 1d8 slashing · versatile 1d10". For choosing a weapon; the sheet keeps the short line. */
export function weaponDetailLine(w: Parameters<typeof weaponStatLine>[0] & WeaponExtras): string | null {
  const parts = [weaponStatLine(w), weaponPropertiesText(w)].filter((x): x is string => x !== null);
  return parts.length > 0 ? parts.join(SEP) : null;
}

const ARMOR_CLASS_WORD: Record<ArmorStats["category"], string> = { light: "Light", medium: "Medium", heavy: "Heavy", shield: "Shield" };

/** "Light · AC 11 + Dex", "Medium · AC 14 + Dex (max 2)", "Heavy · AC 16", and "Shield · +2 AC" for a shield (its `acBase` is the bonus it adds). */
export function armorStatLine(a: ArmorStats): string {
  const word = ARMOR_CLASS_WORD[a.category];
  if (a.category === "shield") return `${word}${SEP}+${a.acBase} AC`;
  // A cap of 0 means no Dexterity bonus counts at all, so it reads as a flat AC.
  const dex = a.addsDexModifier && a.dexModifierCap !== 0;
  if (!dex) return `${word}${SEP}AC ${a.acBase}`;
  return `${word}${SEP}${a.dexModifierCap === null ? `AC ${a.acBase} + Dex` : `AC ${a.acBase} + Dex (max ${a.dexModifierCap})`}`;
}

/** As `itemStatLine`, with a weapon's properties added (used wherever something is being chosen). */
export function itemDetailLine(ref: EquipmentTable | null, itemId: string | null, data: Pick<EquipmentData, "weapons" | "armorStatsOf">): string | null {
  if (ref === "weapons") {
    const w = data.weapons?.find((x) => x.id === itemId);
    return w ? weaponDetailLine(w) : null;
  }
  return itemStatLine(ref, itemId, data);
}

/** The stat line of one item by its table and id, or null when it is not a weapon or armour, has no id, its record is not loaded, or (for a weapon) nothing at all is known about it. */
export function itemStatLine(ref: EquipmentTable | null, itemId: string | null, data: Pick<EquipmentData, "weapons" | "armorStatsOf">): string | null {
  if (itemId === null) return null;
  if (ref === "weapons") {
    const w = data.weapons?.find((x) => x.id === itemId);
    return w ? weaponStatLine(w) : null;
  }
  if (ref === "armor") {
    const a = data.armorStatsOf?.(itemId);
    return a ? armorStatLine(a) : null;
  }
  return null;
}
