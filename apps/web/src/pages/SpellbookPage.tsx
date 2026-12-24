import "@fontsource/grenze/600.css";
import "@fontsource-variable/hanken-grotesk/index.css";
import "./builder/builder.css";
import "./builder/spells.css";
import "./builder/spellbook.css";
import type { BuilderOptionsResponse, ConditionDetailResponse } from "@table-forge/shared";
import { useId, useRef, useState } from "react";
import { Link } from "wouter";
import { getBuilderOptions } from "../api/builder.js";
import { getCondition, getSpell, listConditions } from "../api/rules.js";
import { Markdown } from "../components/Markdown.js";
import { Async } from "../components/States.js";
import { capitalise, spellSubtitle } from "../format.js";
import { useApi } from "../hooks/useApi.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { formatModifier } from "./builderLogic.js";
import { BUILDER_LEVEL, type Selection } from "./builderSheet.js";
import { bookOf, type BookEntry } from "./builderSpellbook.js";
import { choiceHint, otherNumbersFor, slotsWords, spellConditions, spellTags, stillToChoose, type SpellModel } from "./builderSpells.js";
import { SpellsLoad } from "./builder/SpellChooser.js";
import { SpellDetails } from "./builder/SpellText.js";
import { spellPickPatch, useCharacter } from "./builder/useCharacter.js";

export function SpellbookPage() {
  const state = useApi((s) => getBuilderOptions(s), "builder-options");
  return (
    <section className="sb">
      <Async state={state}>{(options) => <Spellbook options={options} />}</Async>
    </section>
  );
}

const Back = () => (
  <p className="sb-back">
    <Link href="/builder">← Back to your sheet</Link>
  </p>
);

/** "Level 1 High Elf Wizard". */
function inWords(sel: Selection, name: string | null): string {
  const words = [`Level ${BUILDER_LEVEL}`, (sel.subrace ?? sel.race)?.summary.name, sel.cls?.summary.name].filter(Boolean).join(" ");
  const full = sel.subclass ? `${words} (${sel.subclass.summary.name})` : words;
  return name ? `${name}, ${full.charAt(0).toLowerCase()}${full.slice(1)}` : full;
}

/** Fetches a condition once per visit, however many spells name it. */
type ConditionLoader = (name: string) => Promise<ConditionDetailResponse>;

function conditionLoader(): ConditionLoader {
  const kept = new Map<string, Promise<ConditionDetailResponse>>();
  const load = async (name: string) => {
    const { items } = await listConditions({ q: name, pageSize: 50 });
    const named = items.filter((c) => c.name.toLowerCase() === name);
    // The book the builder works from first, then the free rules.
    const found = named.find((c) => c.documentKey === "phb-2014") ?? named.find((c) => c.documentKey === "srd-2014") ?? named[0];
    if (!found) throw new Error("Not found");
    return getCondition(found.id);
  };
  return (name) => {
    let p = kept.get(name);
    if (!p) {
      kept.set(name, (p = load(name)));
      // A failure is asked for again the next time it is shown.
      p.catch(() => kept.delete(name));
    }
    return p;
  };
}

type Fact = ReturnType<typeof spellConditions>[number];

function ConditionBox({ fact, load }: { fact: Fact; load: ConditionLoader }) {
  const state = useApi(() => load(fact.condition), fact.condition);
  const name = capitalise(fact.condition);
  return (
    <div className="sb-condition">
      <h4>{fact.effect === "causes" ? `What ${fact.condition} means` : `Protects against: ${fact.condition}`}</h4>
      {fact.note && <p className="sb-condition-note">{fact.note}</p>}
      {state.status === "loading" && (
        <p className="b-quiet" role="status">
          Loading what it does…
        </p>
      )}
      {state.status === "error" && (
        <p className="sheet-caveat" role="alert">
          What it does could not be loaded.
        </p>
      )}
      {state.status === "ok" && <Markdown headingStart={5}>{state.data.data.description}</Markdown>}
      <p>
        <Link href={`/conditions?q=${encodeURIComponent(name)}`}>{name} on the conditions page</Link>
      </p>
    </div>
  );
}

function Text({ id }: { id: string }) {
  const state = useApi((s) => getSpell(id, s), id);
  if (state.status === "loading")
    return (
      <p className="b-quiet" role="status">
        Loading the rules text…
      </p>
    );
  if (state.status === "error")
    return (
      <p className="sheet-caveat" role="alert">
        The rules text could not be loaded.
      </p>
    );
  return <SpellDetails spell={state.data.data} headingStart={4} />;
}

interface EntryProps {
  entry: BookEntry;
  model: SpellModel;
  load: ConditionLoader;
  anchor: string;
  /** Why the Prepare button is off (the id of those words). */
  why: string;
  onToggle: () => void;
}

function Entry({ entry, model, load, anchor, why, onToggle }: EntryProps) {
  const { spell, toggle } = entry;
  const tags = spellTags(spell);
  const numbers = otherNumbersFor(model, entry);
  return (
    <article className="sb-entry" aria-labelledby={anchor}>
      <header className="sb-entry-head">
        <div>
          <h3 id={anchor} tabIndex={-1}>
            {entry.name}
          </h3>
          {spell && <p className="sb-sub">{capitalise(spellSubtitle(spell.level, spell.school))}</p>}
        </div>
        {toggle && (
          <button
            type="button"
            className="sb-prepare"
            aria-pressed={toggle.on}
            aria-label={toggle.on ? `Prepared: ${entry.name}` : `Prepare ${entry.name}`}
            aria-disabled={toggle.off || undefined}
            aria-describedby={toggle.note ? `${anchor}-note` : toggle.off ? why : undefined}
            onClick={() => !toggle.off && onToggle()}
          >
            {toggle.on ? "Prepared ✓" : "Prepare"}
          </button>
        )}
        {entry.always && <span className="sb-always">Always prepared</span>}
      </header>
      {toggle?.note && (
        <p className="sb-note" id={`${anchor}-note`}>
          {toggle.note}
        </p>
      )}
      {entry.from && <p className="sb-note">From {entry.from}.</p>}
      {numbers && <p className="sb-note">{numbers}</p>}
      {tags.length > 0 && (
        <p className="spell-tags">
          {tags.map((t) => (
            <span key={t} className="spell-tag">
              {t}
            </span>
          ))}
        </p>
      )}
      <Text id={entry.id} />
      {spellConditions(spell).map((f) => (
        <ConditionBox key={f.condition} fact={f} load={load} />
      ))}
      <p className="sb-rules">
        <Link href={`/spells/${entry.id}`}>Rules page</Link>
      </p>
    </article>
  );
}

function Spellbook({ options }: { options: BuilderOptionsResponse }) {
  const { params, update, saveFailed, sel, spells, magic } = useCharacter(options);
  const isBook = magic.casting.spellbook !== null;
  const title = isBook ? "Spellbook" : "Your spells";
  usePageTitle(title);
  const id = useId();
  const [load] = useState(conditionLoader);
  const book = bookOf(magic);
  const { ready } = book;
  const wholeList = ready !== null && !isBook;
  const picks = ready ? (magic.checked[ready.id]?.picks ?? []) : [];
  const [view, setView] = useState<"prepared" | "all">(() => (picks.length > 0 ? "prepared" : "all"));
  /** What "Prepared" showed when it was chosen: unpreparing one leaves it where it is. */
  const [kept, setKept] = useState<ReadonlySet<string>>(() => new Set(picks));
  const fold = useRef<HTMLDetailsElement>(null);
  const levelled = wholeList && view === "prepared" ? book.levelled.filter((e) => !e.toggle || e.toggle.on || kept.has(e.id)) : book.levelled;

  if (!magic.magic)
    return (
      <>
        <h1>{title}</h1>
        <p>This character has no spells yet. Pick a class or race with magic on your sheet.</p>
        <Back />
      </>
    );

  const toggle = (spellId: string) => update((current) => spellPickPatch(sel, spells, current, ready!.id, spellId));
  const anchor = (spellId: string) => `${id}-${spellId}`;
  const jump = (spellId: string) => {
    if (fold.current) fold.current.open = false;
    const el = document.getElementById(anchor(spellId));
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el?.focus({ preventScroll: true });
    el?.closest("article")?.scrollIntoView?.({ block: "start", behavior: reduced ? "auto" : "smooth" });
  };
  const sections = [
    { key: "cantrips", title: "Cantrips", note: "Cast them any time.", entries: book.cantrips },
    { key: "levelled", title: "1st level", note: magic.casting.slots ? "Each one you cast uses a spell slot." : null, entries: levelled },
  ].filter((s) => s.entries.length > 0 || (s.key === "levelled" && ready));
  const why = `${id}-why`;
  const full = ready !== null && ready.count !== null && book.prepared >= ready.count;
  const numbers = magic.casting.numbers;
  const index = (
    <>
      {sections.map((s) => (
        <div key={s.key} className="sb-index-group">
          <p>{s.title}</p>
          <ul>
            {s.entries.map((e) => {
              const on = e.always || e.toggle?.on === true;
              return (
                <li key={e.id}>
                  <button type="button" className={on ? "is-on" : undefined} onClick={() => jump(e.id)}>
                    <span className="sb-mark" aria-hidden="true">
                      {on ? "✓" : ""}
                    </span>
                    {e.name}
                    {on && <span className="sr-only">, prepared</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </>
  );

  return (
    <>
      <header className="sb-head">
        <Back />
        <h1>{title}</h1>
        <p className="sb-who">{inWords(sel, params.get("name"))}</p>
        <p className="sb-numbers">
          {numbers?.saveDC.total != null && <span>Spell save DC {numbers.saveDC.total}</span>}
          {numbers?.attack.total != null && <span>Spell attack {formatModifier(numbers.attack.total)}</span>}
          {magic.casting.slots && <span>{slotsWords(magic.casting.slots)}</span>}
        </p>
        {saveFailed && (
          <p className="sheet-caveat" role="alert">
            This browser could not save the change.
          </p>
        )}
        {book.todo.length > 0 && (
          <ul className="sb-todo" aria-label="Spells still to choose">
            {book.todo.map((c) => (
              <li key={c.id}>
                <Link href={`/builder?spells=${encodeURIComponent(c.id)}`}>{stillToChoose(magic, c)}</Link>
              </li>
            ))}
          </ul>
        )}
      </header>
      <SpellsLoad model={magic} />
      {spells.spells && (
        <div className="sb-body">
          <nav className="sb-index" aria-label="Spells on this page">
            {index}
          </nav>
          <div className="sb-read">
            <details className="sb-jump" ref={fold}>
              <summary>Jump to a spell</summary>
              <nav aria-label="Jump to a spell">{index}</nav>
            </details>
            {sections.map((s) => (
              <section key={s.key} className="sb-section" aria-labelledby={`${id}-h-${s.key}`}>
                <h2 id={`${id}-h-${s.key}`}>{s.title}</h2>
                {s.note && <p className="sb-section-note">{s.note}</p>}
                {s.key === "levelled" && ready && (
                  <div className="sb-preparing">
                    <p aria-live="polite">
                      <b>{ready.count === null ? choiceHint(magic, ready) : `${book.prepared} of ${ready.count} prepared`}</b>
                    </p>
                    {full && (
                      <p id={why} className="sb-note">
                        You have prepared {ready.count}. Unprepare one first.
                      </p>
                    )}
                    {!full && ready.count === null && <span id={why} hidden>{choiceHint(magic, ready)}</span>}
                    {wholeList && (
                      <div className="sb-switch" role="group" aria-label="Which spells to show">
                        <button
                          type="button"
                          aria-pressed={view === "prepared"}
                          onClick={() => {
                            setKept(new Set(picks));
                            setView("prepared");
                          }}
                        >
                          Prepared
                        </button>
                        <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>
                          All you can prepare
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {s.entries.length === 0 && <p className="b-quiet">{wholeList ? "Nothing prepared yet." : "No spells in your book yet."}</p>}
                {s.entries.map((e) => (
                  <Entry key={e.id} entry={e} model={magic} load={load} anchor={anchor(e.id)} why={why} onToggle={() => toggle(e.id)} />
                ))}
              </section>
            ))}
            <div className="sb-end">
              <Back />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
