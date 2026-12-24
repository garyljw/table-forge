/** The spellbook page's lists: every spell the character has (and, for a class that prepares from its whole list, may prepare). Pure. */
import type { SpellChoice } from "@table-forge/core";
import type { AbilityKey } from "@table-forge/shared";
import { choiceDone, spellOptions, type BuilderSpell, type OwnSpell, type SpellModel } from "./builderSpells.js";

export interface BookEntry {
  id: string;
  spell: BuilderSpell | null;
  name: string;
  ability: AbilityKey | null;
  /** Who gives it free. */
  from: string | null;
  always: boolean;
  /** The Prepare button, for a spell the player can prepare. */
  toggle: { on: boolean; off: boolean; note: string | null } | null;
}

export interface Book {
  cantrips: BookEntry[];
  levelled: BookEntry[];
  /** The choice of prepared spells, for a class that prepares. */
  ready: SpellChoice | null;
  prepared: number;
  /** Choices still to finish in the builder (preparing is done here). */
  todo: SpellChoice[];
}

const byName = (a: BookEntry, b: BookEntry) => a.name.localeCompare(b.name);

export function bookOf(m: SpellModel): Book {
  const ready = m.choices.find((c) => c.kind === "ready") ?? null;
  const list = (kind: string) => m.lists.find((l) => l.kind === kind)?.spells ?? [];
  const own = (s: OwnSpell): BookEntry => ({ id: s.id, spell: s.spell, name: s.spell?.name ?? "A spell that is not offered", ability: s.ability, from: s.free ? s.ownerName : null, always: false, toggle: null });
  const alwaysIds = new Set(m.casting.free.filter((f) => f.prepared === "always").map((f) => f.spellId));
  const has = (e: BookEntry): BookEntry => ({ ...e, always: e.from !== null && alwaysIds.has(e.id) });
  const prepared = ready ? (m.checked[ready.id]?.valid.length ?? 0) : 0;
  let levelled = [...list("ready"), ...list("known"), ...list("spells")].map(own).map(has);
  if (ready) {
    const full = ready.count === null || prepared >= ready.count;
    const options = spellOptions(m, ready).map((o): BookEntry => {
      const free = m.casting.free.find((f) => f.spellId === o.id);
      return has({
        id: o.id,
        spell: o.spell,
        name: o.name,
        ability: (o.free ? free?.ability : null) ?? m.casting.ability,
        from: o.free ? (free?.ownerName ?? null) : null,
        always: false,
        toggle: o.free && !o.picked ? null : { on: o.picked, off: !o.picked && (o.note !== null || full), note: o.note },
      });
    });
    // A spell a race or another pick gives is not one of the options, but the character has it.
    const offered = new Set(options.map((e) => e.id));
    levelled = [...options, ...levelled.filter((e) => !offered.has(e.id))];
  }
  return { cantrips: list("cantrips").map(own).sort(byName), levelled: levelled.sort(byName), ready, prepared, todo: m.choices.filter((c) => c.kind !== "ready" && !choiceDone(m, c)) };
}
