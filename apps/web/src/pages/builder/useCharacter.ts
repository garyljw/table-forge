import { encodePicks, hasMagic, parsePicks, pressSpell } from "@table-forge/core";
import type { BuilderOptionsResponse } from "@table-forge/shared";
import type { DraftValues } from "../../hooks/builderDraftStorage.js";
import { useBuilderDraft } from "../../hooks/useBuilderDraft.js";
import type { ParamPatch } from "../../hooks/useQueryParams.js";
import { ABILITY_PARAMS } from "../abilityScoreState.js";
import { deriveSelection, type Selection } from "../builderSheet.js";
import { spellModel, type SpellsState } from "../builderSpells.js";
import { useBuilderSpells } from "./useSpells.js";

/** Every key the builder stores in its draft (this browser's localStorage, not the URL). `abc` holds the free-choice ability increases, groups split by ";", abilities by ","; `pk` holds the picks of tools, skills, expertise and languages, encoded by core `encodePicks`; `eq` holds the starting-equipment picks, encoded by core `encodeEquipmentPicks`. `gm` ("1") is "gold instead", `gr` the gold roll (`encodeGoldRoll`), `gb` what is being bought (`encodeBasket`). `fs` is the Fighting Style pick, `<classId>:<name>` (`encodeFightingStylePick`, so it only counts for that class); `wa` is the armour worn (a record id, or `none`) and `ws` the shield (`1` or `0`); `hm` and `ho` are the weapons in the main and off hand (a weapon record id, or `none`); `tk` is the number rolled for the free trinket; `sp` holds the spells picked, by choice id (encoded as `pk`). */
export const BUILDER_PARAMS = ["name", "class", "subclass", "race", "subrace", "background", "abc", "pk", "eq", "gm", "gr", "gb", "fs", "wa", "ws", "hm", "ho", "tk", "sp", ...ABILITY_PARAMS] as const;

/** The character in progress and its magic, as every page that shows it reads them: the builder and the spellbook. */
export function useCharacter(options: BuilderOptionsResponse) {
  const { params, update, saveFailed } = useBuilderDraft(BUILDER_PARAMS);
  // Picks from the saved draft are only used when they match the data (and each other).
  const sel = deriveSelection(options, (k) => params.get(k));
  // The spell list is fetched only for a character with magic.
  const spells = useBuilderSpells(hasMagic(sel.casting));
  return { params, update, saveFailed, sel, spells, magic: spellModel(sel, spells) };
}

/** One press on a spell (pick or unpick), built on the picks stored right now. */
export function spellPickPatch(sel: Selection, spells: SpellsState, current: DraftValues, choiceId: string, spellId: string): ParamPatch {
  const next = pressSpell(sel.spellChoices, parsePicks(current.sp), sel.casting, spells.spells, choiceId, spellId);
  return next === null ? {} : { sp: encodePicks(next) || undefined };
}
