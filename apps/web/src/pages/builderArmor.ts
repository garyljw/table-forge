import { FIGHTING_STYLE_TEXT, type FightingStyleChoice, type FightingStyleOption, type StartingEquipment, type Wearables, type Wearing } from "@table-forge/core";
import type { SheetEntry, SourceTag, SumPart } from "./builderSheet.js";
import { originStepsOf } from "./builderOrigins.js";

/** The sheet entries for Armour Class and the Fighting Style. Wording and tags only: the maths is in core `armorClass` / `resolveWearing`. */

export const ARMOR_CLASS_KEY = "armorClass";
export const FIGHTING_STYLE_KEY = "fightingStyle";

const addTag = (tags: SourceTag[], t: SourceTag) => void (tags.some((x) => x.text === t.text && x.step === t.step) || tags.push(t));

/** The Armour Class box: the total, where each part came from, and the warnings and notes. */
export function armorClassEntry(w: Wearing, items: StartingEquipment["items"]): SheetEntry {
  const r = w.result;
  // Armour and the shield come from whatever gave the item.
  const origins = (from: "armor" | "shield") => {
    const id = (from === "armor" ? w.armor : w.shield)?.id;
    return id === undefined ? [] : originStepsOf(items, "armor", id);
  };
  const tags: SourceTag[] = [];
  for (const p of r.parts) {
    if (p.from === "armor" || p.from === "shield") for (const step of origins(p.from)) addTag(tags, { text: p.owner ?? p.label, step });
    else if (p.from === "ability") addTag(tags, { text: p.owner ?? p.label, step: "abilities" });
    else if (p.from === "feature" && p.owner) addTag(tags, { text: p.owner, step: "class" });
  }
  const messages = r.messages.map((m) => ({ kind: m.kind, code: m.code, text: m.text }));
  // The plain starting number is never shown; a feature that starts from it is named for what it adds.
  const plain = (p: (typeof r.parts)[number]) => p.label === "Base" && p.value === 10;
  const lead =
    r.total === null
      ? undefined
      : `Enemies need ${r.total} or more to hit you.${r.parts.some((p) => p.from === "feature" && plain(p)) && r.basis ? ` ${r.basis} counts these:` : ""}`;
  let explain =
    lead ??
    (r.missing === "scores"
      ? "Armour Class needs your ability scores, which are not all set yet. Choose how to set your base scores in the Ability scores step."
      : "Armour Class is not recorded for what you are wearing, so it cannot be worked out.");
  if (messages.length > 0) explain += ` ${messages.map((m) => m.text).join(" ")}`;
  // A starting number (armour, or a feature's own) stands as it is; everything else is added to it.
  const parts: SumPart[] | undefined =
    r.total === null
      ? undefined
      : r.parts
          .filter((p) => !plain(p))
          .map((p) => ({
            value: p.from === "armor" || p.label === "Base" ? String(p.value) : `${p.value < 0 ? "−" : "+"}${Math.abs(p.value)}`,
            label: p.label === "Base" ? (r.basis ?? p.label) : p.label,
            step: p.from === "armor" || p.from === "shield" ? origins(p.from)[0] : p.from === "feature" ? "class" : "abilities",
          }));
  const gap = r.total !== null ? undefined : r.missing === "scores" ? ("scores" as const) : ("unrecorded" as const);
  return { parts, lead, gap, key: ARMOR_CLASS_KEY, label: "Armour Class", kind: "number", text: r.total === null ? "—" : String(r.total), tags, explain, messages };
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
