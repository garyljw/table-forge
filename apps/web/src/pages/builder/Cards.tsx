import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { TIER_LABEL, splitRecommended, type Card } from "../builderLogic.js";
import { joinList } from "../../format.js";
import type { Question } from "./questions.js";
import { reveal } from "./reveal.js";

function CardItem({ card, name, selected, onPick, onPreview, onAgain, hidden }: { card: Card; name: string; selected: boolean; onPick: () => void; onPreview?: (c: Card | null) => void; onAgain?: () => void; hidden: boolean }) {
  const nameId = useId();
  const fitId = useId();
  const infoId = useId();
  const moreId = useId();
  const badge = card.fit ? TIER_LABEL[card.fit.tier] : null;
  const chips = card.noFacts ? [] : card.chips;
  const reasons = card.fit?.reasons ?? [];
  const hasMore = Boolean(card.goodFor) || chips.length > 0 || reasons.length > 0;
  // The picked row is always unfolded; another can be opened to read it without choosing it.
  const [asked, setAsked] = useState(false);
  if (selected && asked) setAsked(false);
  const open = hasMore && (selected || asked);
  return (
    <div className="b-card-item" hidden={hidden}>
      <div
        className={`b-card${selected ? " is-selected" : ""}`}
        onMouseEnter={onPreview && (() => onPreview(card))}
        onMouseLeave={onPreview && (() => onPreview(null))}
        onFocus={onPreview && (() => onPreview(card))}
        onBlur={onPreview && (() => onPreview(null))}
      >
        {/* The More button sits beside the tagline, outside the label so pressing it picks nothing. */}
        <div className="b-row">
          <label className={`b-card-main${hasMore ? " has-more" : ""}`}>
            <input type="radio" className="b-radio" name={name} checked={selected} onChange={onPick} onClick={selected ? onAgain : undefined} aria-labelledby={nameId} aria-describedby={`${fitId} ${infoId}${open ? ` ${moreId}` : ""}`} />
            <span className="b-card-top">
              <span id={nameId} className="b-card-name">{card.name}</span>
              <span id={fitId} className="b-fit">{badge}</span>
            </span>
            <span id={infoId} className="b-card-info">
              {card.tagline && <span className="b-tagline">{card.tagline}</span>}
              {card.noFacts && <span className="b-quiet">Details not recorded yet</span>}
            </span>
          </label>
          {hasMore && !selected && (
            <button type="button" className="b-more-btn" aria-expanded={asked} aria-controls={moreId} aria-label={`More about ${card.name}`} onClick={() => setAsked(!asked)}>
              {asked ? "Less" : "More"}
            </button>
          )}
        </div>
        {hasMore && (
          <div id={moreId} className={`b-fold${open ? " is-open" : ""}`}>
            <div inert={!open}>
              <div className="b-more">
                {card.goodFor && <span className="b-goodfor">Good for: {joinList(card.goodFor, "and")}</span>}
                {chips.length > 0 && (
                  <span className="b-chips">
                    {chips.map((c) => (
                      <span key={c} className="b-chip">{c}</span>
                    ))}
                  </span>
                )}
                {card.fitFrom && <span>Best with {card.fitFrom}.</span>}
                {reasons.length > 0 && (
                  <ul className="b-reasons">
                    {reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** A step's question, with the line or two under it. */
export function Ask({ question }: { question: Question }) {
  return (
    <>
      <h2>{question.title}</h2>
      {question.lines.map((l) => (
        <p key={l} className="b-hint">{l}</p>
      ))}
    </>
  );
}

/** A follow-up choice of the step, which the bar at the foot of the coach can lead to. `term` is its name in the rules. */
export function Choice({ todo, term, question, compact = false, children }: { todo: string; term: string; question: Question; /** In a picker the term stands alone. */ compact?: boolean; children: ReactNode }) {
  return (
    <div role="group" aria-label={term} data-todo={todo} tabIndex={-1}>
      <h3 className="b-step-title">{compact ? term : question.title}</h3>
      {!compact &&
        question.lines.map((l) => (
          <p key={l} className="b-hint">{l}</p>
        ))}
      {children}
    </div>
  );
}

/** The same cards in a sheet's picker: one line for each name, alphabetically ("Just <race>" ahead of them), the current one marked. */
export function CardList({ label, cards, isSelected, onPick, onPreview }: { label: string; cards: Card[]; isSelected: (c: Card) => boolean; onPick: (c: Card) => void; onPreview?: (c: Card | null) => void }) {
  if (cards.length === 0) return <p className="b-quiet">Nothing to choose from.</p>;
  return (
    <div className="b-names" role="group" aria-label={label}>
      {[...cards].sort((a, b) => Number(b.alone ?? false) - Number(a.alone ?? false) || a.name.localeCompare(b.name)).map((c) => (
        <button
          key={c.key}
          type="button"
          className="b-btn b-name"
          aria-pressed={isSelected(c)}
          onClick={() => onPick(c)}
          onMouseEnter={() => onPreview?.(c)}
          onMouseLeave={() => onPreview?.(null)}
          onFocus={() => onPreview?.(c)}
          onBlur={() => onPreview?.(null)}
        >
          {c.name}
          {c.note && (
            <>
              <span className="b-name-note" aria-hidden="true">
                {" · "}
                {c.note}
              </span>
              <span className="sr-only">, {c.note} damage</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}

/**
 * A responsive grid of selectable cards (a radio group). Recommended cards come first under their own heading. With `fold` (there is
 * another choice further down), a picked group shows only the picked card and a button to see them all again.
 */
export function CardGroup({ label, name, cards, isSelected, onPick, onPreview, repick, fold, heading: H = "h3" }: {
  label: string;
  name: string;
  cards: Card[];
  isSelected: (c: Card) => boolean;
  onPick: (c: Card) => void;
  /** Hovering or focusing a card calls this with it, and with null when it is left. */
  onPreview?: (c: Card | null) => void;
  /** Tapping the card that is already picked still calls `onPick` (the phone tray then says nothing changes). */
  repick?: boolean;
  /** What the button calls the choice ("class"). Without it the group never folds. */
  fold?: string;
  heading?: "h3" | "h4";
}) {
  const { recommended, others } = splitRecommended(cards);
  const picked = cards.find(isSelected)?.key ?? null;
  const [unfolded, setUnfolded] = useState(false);
  const folded = fold !== undefined && picked !== null && !unfolded;
  const root = useRef<HTMLDivElement>(null);
  const listId = useId();
  // True while the arrow keys are moving through the cards: each move is a pick, which must not fold the rest away.
  const arrowing = useRef(false);
  const lastPicked = useRef(picked);
  // What to bring into view after the next render, only ever set by a press.
  const toReveal = useRef<"pick" | "focus" | null>(null);
  useLayoutEffect(() => {
    if (lastPicked.current === picked) return;
    lastPicked.current = picked;
    if (arrowing.current) return;
    setUnfolded(false);
    // A phone (`repick`) picks through the tray, and the page decides where to go from there.
    if (picked !== null && !repick) toReveal.current = "pick";
  }, [picked, repick]);
  useLayoutEffect(() => {
    const what = toReveal.current;
    const el = root.current;
    if (!what || !el) return;
    // Wait for the fold to happen.
    if (what === "pick" && unfolded) return;
    toReveal.current = null;
    if (what === "focus") {
      const active = document.activeElement;
      if (active instanceof HTMLElement) reveal(active, active);
      return;
    }
    const input = el.querySelector<HTMLInputElement>("input:checked");
    const card = input?.closest<HTMLElement>(".b-card-item");
    if (!input || !card || fold === undefined) return;
    if (!el.contains(document.activeElement) && !document.activeElement?.closest(".coach-body")) input.focus({ preventScroll: true });
    const following = [...(el.closest(".sheet-select")?.querySelectorAll<HTMLElement>("[data-todo]") ?? [])].find((n) => !n.contains(el) && el.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
    const last = following?.querySelector<HTMLElement>("h3") ?? following ?? card;
    // The picked row unfolds (and the one before it folds): measure once they have finished moving.
    const moving = [...el.querySelectorAll(".b-fold")].flatMap((f) => f.getAnimations?.() ?? []);
    if (moving.length === 0) reveal(card, last);
    else
      Promise.all(moving.map((m) => m.finished)).then(
        () => card.isConnected && reveal(card, last),
        // Cut short by another pick, which reveals for itself.
        () => {},
      );
  });
  // A click elsewhere must not move the page under the pointer, so it stops the keyboard rule rather than folding.
  useEffect(() => {
    const stop = () => (arrowing.current = false);
    document.addEventListener("pointerdown", stop, true);
    return () => document.removeEventListener("pointerdown", stop, true);
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    const t = e.target as HTMLInputElement;
    if (t.type !== "radio") return;
    if (e.key.startsWith("Arrow")) {
      arrowing.current = true;
      setUnfolded(true);
    } else if (e.key === " " || e.key === "Enter") {
      arrowing.current = false;
      if (e.key === "Enter" && t.checked) setUnfolded(false);
    }
  };
  const grid = (list: Card[], aria: string) => (
    <div className="b-grid" role="radiogroup" aria-label={aria} hidden={folded && !list.some(isSelected)}>
      {list.map((c) => (
        <CardItem
          key={c.key}
          card={c}
          name={name}
          selected={isSelected(c)}
          hidden={folded && !isSelected(c)}
          onPick={() => onPick(c)}
          onPreview={onPreview}
          onAgain={() => {
            // Pressing the card already picked folds the others away again.
            setUnfolded(false);
            if (repick) onPick(c);
          }}
        />
      ))}
    </div>
  );
  if (cards.length === 0) return <p className="b-quiet">Nothing to choose from.</p>;
  return (
    <div
      ref={root}
      onKeyDown={onKeyDown}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null;
        if (!arrowing.current || !to || e.currentTarget.contains(to) || !e.currentTarget.closest(".coach")?.contains(to)) return;
        arrowing.current = false;
        toReveal.current = "focus";
        setUnfolded(false);
      }}
    >
      <div id={listId}>
        {recommended.length > 0 && (
          <>
            <H className="b-group-title" hidden={folded && !recommended.some(isSelected)}>Recommended for you</H>
            {grid(recommended, `${label}: recommended`)}
          </>
        )}
        {others.length > 0 && (
          <>
            {recommended.length > 0 && <H className="b-group-title" hidden={folded && !others.some(isSelected)}>Other options</H>}
            {grid(others, recommended.length > 0 ? `${label}: other options` : label)}
          </>
        )}
      </div>
      {fold !== undefined && picked !== null && (
        <button
          type="button"
          className="b-btn b-change"
          aria-expanded={!folded}
          aria-controls={listId}
          onClick={() => {
            arrowing.current = false;
            if (folded) {
              // The picked card is already showing, so it can take focus before the others come back.
              root.current?.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
              toReveal.current = "focus";
              setUnfolded(true);
            } else setUnfolded(false);
          }}
        >
          Change {fold}
        </button>
      )}
    </div>
  );
}
