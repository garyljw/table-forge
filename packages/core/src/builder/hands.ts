import type { ArmorClassInput, FightingStylePick } from "./armorClass.js";
import { averageDamage, coversWeapon, isLightMelee, isTwoHanded, trainedIn, weaponUse } from "./attacks.js";
import type { EquipmentWeapon } from "./equipment.js";
import type { MartialArts } from "./martialArts.js";
import type { WeaponTrainingResult } from "./training.js";
import { resolveWearing, type Wearables, type Wearing, type WearingChoice } from "./wearing.js";

/**
 * What is in each hand (2014 rules), decided together with the shield so Armour Class, the attack lines and the choices on screen always
 * agree. A two-handed weapon needs both hands; a shield takes the off hand. The player's valid picks come first; what is not picked is
 * filled in. A pick is never removed by another pick: it is only passed over while it cannot apply. Pure and built only from recorded facts
 * and the records' structured fields.
 */

/** A weapon the character owns. `quantity` is summed over every entry of the same record; `record` is null while it is not loaded. */
export interface OwnedWeapon {
  id: string;
  name: string;
  quantity: number;
  record: EquipmentWeapon | null;
}

export interface HandsInput {
  choice: WearingChoice;
  wearables: Pick<Wearables, "armors" | "shields">;
  /** The owned weapons, once each, or null while the weapon records are loading or could not be loaded (the hands are then unresolved). */
  weapons: readonly OwnedWeapon[] | null;
  /** What Armour Class needs; its modifiers and Fighting Style are also used to rank weapons. */
  armorInput: Omit<ArmorClassInput, "armor" | "shield">;
  training: WeaponTrainingResult;
  martialArts: MartialArts | null;
}

export interface Hands {
  /** False while the weapon records are not available: nothing is then held. */
  resolved: boolean;
  main: OwnedWeapon | null;
  /** The off-hand weapon (null when the off hand is empty or holds the shield). */
  off: OwnedWeapon | null;
  /** True when the player picked this (and it still applies). */
  mainChosen: boolean;
  offChosen: boolean;
}

/** The lower the key, the better; compared piece by piece, with the owned order breaking ties. */
function best(candidates: readonly OwnedWeapon[], key: (w: OwnedWeapon) => number[]): OwnedWeapon | null {
  let out: { w: OwnedWeapon; k: number[] } | null = null;
  for (const w of candidates) {
    const k = key(w);
    const i = out === null ? -1 : k.findIndex((v, n) => v !== out!.k[n]);
    if (out === null || (i >= 0 && k[i]! < out.k[i]!)) out = { w, k };
  }
  return out?.w ?? null;
}

export function resolveHands(input: HandsInput): { wearing: Wearing; hands: Hands } {
  const { choice, wearables, weapons, armorInput, training, martialArts } = input;
  const wear = (shield: boolean | null) => resolveWearing({ armorId: choice.armorId, shield }, wearables, armorInput);
  // With no weapon list a picked weapon can't be checked, but any off-hand pick (a weapon, or empty) rules out filling in the shield.
  if (weapons === null) return { wearing: wear(choice.off ? false : choice.shield), hands: { resolved: false, main: null, off: null, mainChosen: false, offChosen: false } };

  const style: FightingStylePick["effect"] | null = armorInput.fightingStyle?.effect ?? null;
  const mods = armorInput.mods;
  const byId = new Map(weapons.map((w) => [w.id, w] as const));
  const pickedMain = choice.main === "none" ? "none" : (byId.get(choice.main ?? "") ?? null);
  const mainPick = pickedMain === "none" ? null : pickedMain;
  const copiesLeft = (w: OwnedWeapon, taken: OwnedWeapon | null) => w.quantity - (taken?.id === w.id ? 1 : 0);
  const pickedOff = (() => {
    if (choice.off === "none") return "none" as const;
    const w = byId.get(choice.off ?? "");
    return w && !isTwoHanded(w.record) && copiesLeft(w, mainPick) > 0 ? w : null;
  })();
  const offPick = pickedOff === "none" ? null : pickedOff;
  const bothHands = isTwoHanded(mainPick?.record ?? null);

  // The shield.
  let wearing: Wearing;
  const hasShield = wearables.shields.length > 0;
  if (bothHands || pickedOff !== null) wearing = { ...wear(false), shieldChosen: hasShield };
  // Only while a weapon could still be filled in: a main hand emptied on purpose leaves a hand free for the shield.
  else if (choice.shield === null && pickedMain !== "none" && weapons.length > 0 && weapons.every((w) => isTwoHanded(w.record))) wearing = { ...wear(false), shieldChosen: false };
  else wearing = wear(choice.shield);
  const shield = wearing.shield !== null;

  /** Martial arts before looking at what is held. */
  const featureReady = martialArts !== null && wearing.armor === null && !shield;
  const covered = (w: OwnedWeapon | null) => !!martialArts && !!w?.record && coversWeapon(martialArts, w.record);

  /** The off hand that goes with a main hand weapon when nothing was picked: a second light melee weapon, or nothing. */
  const defaultOff = (main: OwnedWeapon | null): OwnedWeapon | null => {
    if (shield || style === "dueling" || !isLightMelee(main?.record ?? null) || (featureReady && covered(main))) return null;
    return best(
      weapons.filter((w) => isLightMelee(w.record) && copiesLeft(w, main) > 0),
      (w) => {
        const r = w.record!;
        const u = weaponUse(r, { mods, martial: null, dueling: false, offFree: false });
        const mod = mods?.[u.ability] ?? 0;
        return [trainedIn(training, r) ? 0 : 1, -((averageDamage(u.usedDice) ?? 0) + (style === "twoWeaponFighting" || mod < 0 ? mod : 0))];
      },
    );
  };

  const offFor = (main: OwnedWeapon | null): OwnedWeapon | null => (isTwoHanded(main?.record ?? null) || shield || pickedOff === "none" ? null : (offPick ?? defaultOff(main)));

  let main = mainPick;
  if (pickedMain === null) {
    // While martial arts is ready, only a weapon it covers is filled in (or none), so the default never switches the feature off.
    // A picked off-hand weapon it does not cover has switched it off already.
    const limit = featureReady && !(offPick && !covered(offPick));
    const fits = weapons.filter((w) => copiesLeft(w, offPick) > 0 && !((shield || offPick) && isTwoHanded(w.record)) && (!limit || covered(w)));
    main = best(fits, (w) => {
      const r = w.record;
      if (!r) return [1, Infinity, 1];
      const off = offFor(w);
      const ma = featureReady && covered(w) && (!off || covered(off));
      const u = weaponUse(r, { mods, martial: ma ? martialArts : null, dueling: style === "dueling" && !off, offFree: !off && !shield });
      const mod = mods?.[u.ability] ?? 0;
      // A weapon that deals no damage ranks as 0; dice that can't be read rank last.
      const special = u.dice === "" || u.dice === "0";
      const one = averageDamage(u.usedDice);
      const two = u.usedTwo === null ? null : averageDamage(u.usedTwo);
      const damage = special ? 0 : one === null ? -Infinity : Math.max(one + mod + (u.dueling ? 2 : 0), two === null ? -Infinity : two + mod);
      return [trainedIn(training, r) ? 0 : 1, -damage, r.kind === "melee" ? 0 : 1];
    });
  }

  return { wearing, hands: { resolved: true, main, off: offFor(main), mainChosen: pickedMain !== null, offChosen: pickedOff !== null && !bothHands } };
}
