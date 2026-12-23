import { POINT_BUY_MIN, encodeEquipmentPicks, type ArmorStats, type EquipmentPick } from "@table-forge/core";
import type { BuilderOptionsResponse, EquipmentTable } from "@table-forge/shared";
import { baseScores } from "../abilityScoreState.js";
import { ARMOR_CLASS_KEY } from "../builderArmor.js";
import { ATTACK_KEY_PREFIX, offHandKey } from "../builderAttacks.js";
import { buildSheetModel, deriveSelection, withPatch, type SheetModel, type WeaponCategories } from "../builderSheet.js";
import type { EquipmentEnv } from "../builderEquipment.js";

/** What this character would get from one item of a group's pick, in words, or null when the sheet has no figure for it (yet). */
export type PickFigures = (groupId: string, pick: EquipmentPick, ref: EquipmentTable | null, itemId: string | null) => string | null;

/**
 * The figures beside the equipment options. Each is read from the sheet as it would be with that pick (and, for armour or a shield, with it
 * put on), made the same way as the sheet's own preview, so a row and the sheet never disagree. The sheets made are kept, so that hovering
 * works nothing out again: make a new one of these when the draft or the rules data changes.
 */
export function pickFigures(options: BuilderOptionsResponse, get: (key: string) => string | null, weaponCategories: WeaponCategories, env: EquipmentEnv): PickFigures {
  const sheets = new Map<string, SheetModel>();
  let now: ReturnType<typeof deriveSelection> | null = null;
  const sheet = (patch: Record<string, string>) => {
    const key = JSON.stringify(patch);
    let model = sheets.get(key);
    if (!model) {
      model = buildSheetModel(deriveSelection(options, withPatch(get, patch)), weaponCategories, env);
      sheets.set(key, model);
    }
    return model;
  };
  return (groupId, pick, ref, itemId) => {
    if (itemId === null || (ref !== "weapons" && ref !== "armor")) return null;
    const armor: ArmorStats | undefined = ref === "armor" ? env.armors.get(itemId) : undefined;
    if (ref === "armor" && !armor) return null;
    now ??= deriveSelection(options, get);
    // Point buy starts with every score at its lowest: until a point is spent, no scores have been set.
    if (now.abilities.method === "pointBuy" && baseScores(now.abilities).every((x) => x === POINT_BUY_MIN)) return null;
    const patch: Record<string, string> = { eq: encodeEquipmentPicks({ ...now.equipmentPicks, [groupId]: pick }) };
    if (armor?.category === "shield") patch.ws = "1";
    else if (armor) patch.wa = itemId;
    if (armor) {
      const ac = sheet(patch)[ARMOR_CLASS_KEY]?.text;
      if (!ac || ac === "—") return null;
      // What is filled in for the player leaves off armour that carries a penalty: the sheet will not show this figure until they put it on.
      if (sheet({ eq: patch.eq! })[ARMOR_CLASS_KEY]?.text === ac) return `Armour Class ${ac}`;
      return `Armour Class ${ac} if you ${armor.category === "shield" ? "carry" : "wear"} it`;
    }
    const model = sheet(patch);
    const attack = (model[`${ATTACK_KEY_PREFIX}weapon.${itemId}`] ?? model[offHandKey(itemId)])?.attack;
    return attack?.state === "ok" && attack.bonus !== null && attack.damage !== null ? `${attack.bonus} to hit, ${attack.damage}` : null;
  };
}
