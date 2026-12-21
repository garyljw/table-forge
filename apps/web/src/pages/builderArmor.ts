import { FIGHTING_STYLE_TEXT, formulaText, type FightingStyleChoice, type FightingStyleOption, type Wearables, type Wearing } from "@table-forge/core";
import type { SheetEntry, SourceTag } from "./builderSheet.js";

/** The sheet entries for Armour Class and the Fighting Style. Wording and tags only: the maths is in core `armorClass` / `resolveWearing`. */

export const ARMOR_CLASS_KEY = "armorClass";
export const FIGHTING_STYLE_KEY = "fightingStyle";

const addTag = (tags: SourceTag[], t: SourceTag) => void (tags.some((x) => x.text === t.text && x.step === t.step) || tags.push(t));

/** The Armour Class box: the total, where each part came from, and the warnings and notes. */
export function armorClassEntry(w: Wearing): SheetEntry {
  const r = w.result;
  const tags: SourceTag[] = [];
  for (const p of r.parts) {
    if (p.from === "armor" || p.from === "shield") addTag(tags, { text: p.owner ?? p.label, step: "equipment" });
    else if (p.from === "ability") addTag(tags, { text: p.owner ?? p.label, step: "abilities" });
    else if (p.from === "feature" && p.owner) addTag(tags, { text: p.owner, step: "class" });
  }
  const messages = r.messages.map((m) => ({ kind: m.kind, code: m.code, text: m.text }));
  let explain: string;
  if (r.total === null) {
    explain =
      r.missing === "scores"
        ? "Armour Class needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step."
        : "Armour Class is not recorded for what you are wearing, so it cannot be worked out.";
  } else {
    explain = `Armour Class ${r.total}: ${r.basis ? `${r.basis}: ` : ""}${formulaText(r.parts)} = ${r.total}.`;
  }
  if (messages.length > 0) explain += ` ${messages.map((m) => m.text).join(" ")}`;
  return { key: ARMOR_CLASS_KEY, label: "Armour Class", kind: "number", text: r.total === null ? "—" : String(r.total), tags, explain, messages };
}

/** The Fighting Style entry (only made when the class offers a choice at this level). */
export function fightingStyleEntry(choice: FightingStyleChoice, picked: FightingStyleOption | null): SheetEntry {
  const tags: SourceTag[] = [{ text: choice.owner, step: "class" }];
  return {
    key: FIGHTING_STYLE_KEY,
    label: "Fighting Style",
    kind: "text",
    text: picked?.name ?? "—",
    tags: picked ? tags : [],
    explain: picked ? `Fighting Style: ${picked.name} (${FIGHTING_STYLE_TEXT[picked.effect]}), from ${choice.owner}.` : `No Fighting Style picked yet. ${choice.owner} chooses one at level 1: pick it in the Class step.`,
  };
}

/** What the equipment panel needs to list: the owned armour and shields. Re-exported for the panel. */
export type { Wearables };
