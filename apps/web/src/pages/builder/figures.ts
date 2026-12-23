import { POINT_BUY_MIN, encodeBasket, encodeEquipmentPicks, encodeWearing, withQuantity, type ArmorStats, type EquipmentPick, type WearingChoice } from "@table-forge/core";
import type { BuilderOptionsResponse, EquipmentTable } from "@table-forge/shared";
import { baseScores } from "../abilityScoreState.js";
import { ARMOR_CLASS_KEY } from "../builderArmor.js";
import { ATTACK_KEY_PREFIX, offHandKey } from "../builderAttacks.js";
import { buildSheetModel, deriveSelection, withPatch, type SheetModel, type WeaponCategories } from "../builderSheet.js";
import type { EquipmentEnv } from "../builderEquipment.js";

export type Hand = "main" | "off";

/** What this character would get from a choice, in words, or null when the sheet has no figure for it (yet). */
export interface Figures {
  /** From one item of an equipment group's pick. */
  pick: (groupId: string, pick: EquipmentPick, ref: EquipmentTable | null, itemId: string | null) => string | null;
  /** From buying one more of a shop item, which is the weapon or armour record `itemId`. */
  buy: (shopId: string, ref: EquipmentTable, itemId: string) => string | null;
  /** From a change to what is worn and held: the attack of `weapon` in that hand, or with no weapon the Armour Class. */
  worn: (patch: Partial<WearingChoice>, weapon?: { id: string; hand: Hand }) => string | null;
}

/**
 * The figures beside the equipment, shop and wearing options. Each is read from the sheet as it would be with that choice (for an equipment pick
 * of armour or a shield, with it put on), made the same way as the sheet's own preview, so a row and the sheet never disagree. The sheets
 * made are kept, so that hovering works nothing out again: make a new one of these when the draft or the rules data changes.
 */
export function makeFigures(options: BuilderOptionsResponse, get: (key: string) => string | null, weaponCategories: WeaponCategories, env: EquipmentEnv): Figures {
  const sheets = new Map<string, SheetModel>();
  let now: ReturnType<typeof deriveSelection> | null = null;
  const sheet = (patch: Record<string, string | undefined>) => {
    // A value taken away is not the same as one left alone.
    const key = JSON.stringify(Object.entries(patch).map(([k, v]) => [k, v ?? null]));
    let model = sheets.get(key);
    if (!model) {
      model = buildSheetModel(deriveSelection(options, withPatch(get, patch)), weaponCategories, env);
      sheets.set(key, model);
    }
    return model;
  };
  const current = () => (now ??= deriveSelection(options, get));
  // Point buy starts with every score at its lowest: until a point is spent, no scores have been set.
  const unscored = () => current().abilities.method === "pointBuy" && baseScores(current().abilities).every((x) => x === POINT_BUY_MIN);
  const armorClass = (model: SheetModel) => {
    const ac = model[ARMOR_CLASS_KEY]?.text;
    return ac && ac !== "—" ? ac : null;
  };
  const attackOf = (model: SheetModel, id: string, hand?: Hand) => {
    const main = model[`${ATTACK_KEY_PREFIX}weapon.${id}`];
    const off = model[offHandKey(id)];
    const attack = (hand === "off" ? (off ?? main) : (main ?? off))?.attack;
    return attack?.state === "ok" && attack.bonus !== null && attack.damage !== null ? `${attack.bonus} to hit, ${attack.damage}` : null;
  };
  /** From `change` to what is owned, which gives the item: a weapon's attack, or the Armour Class with the armour or shield put on. */
  const gained = (change: () => Record<string, string>, ref: EquipmentTable | null, itemId: string | null) => {
    if (itemId === null || (ref !== "weapons" && ref !== "armor")) return null;
    const armor: ArmorStats | undefined = ref === "armor" ? env.armors.get(itemId) : undefined;
    if ((ref === "armor" && !armor) || unscored()) return null;
    const owned = change();
    if (!armor) return attackOf(sheet(owned), itemId);
    const ac = armorClass(sheet({ ...owned, ...(armor.category === "shield" ? { ws: "1" } : { wa: itemId }) }));
    if (!ac) return null;
    // What is filled in for the player leaves off armour that carries a penalty: the sheet will not show this figure until they put it on.
    if (armorClass(sheet(owned)) === ac) return `Armour Class ${ac}`;
    return `Armour Class ${ac} if you ${armor.category === "shield" ? "carry" : "wear"} it`;
  };
  return {
    pick: (groupId, pick, ref, itemId) => gained(() => ({ eq: encodeEquipmentPicks({ ...current().equipmentPicks, [groupId]: pick }) }), ref, itemId),
    buy: (shopId, ref, itemId) =>
      gained(
        () => {
          const basket = current().gold.basket;
          return { gb: encodeBasket(withQuantity(basket, shopId, (basket.find((l) => l.itemId === shopId)?.quantity ?? 0) + 1)) };
        },
        ref,
        itemId,
      ),
    worn: (patch, weapon) => {
      if (unscored()) return null;
      const model = sheet(encodeWearing({ ...current().wearing, ...patch }));
      if (weapon) return attackOf(model, weapon.id, weapon.hand);
      const ac = armorClass(model);
      return ac && `Armour Class ${ac}`;
    },
  };
}
