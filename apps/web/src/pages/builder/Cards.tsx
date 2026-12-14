import { useId } from "react";
import { TIER_LABEL, splitRecommended, type Card } from "../builderLogic.js";
import { joinList } from "../../format.js";
import { Why } from "./Why.js";

function CardItem({ card, name, selected, onPick, onPreview, repick }: { card: Card; name: string; selected: boolean; onPick: () => void; onPreview?: (c: Card | null) => void; repick?: boolean }) {
  const nameId = useId();
  const infoId = useId();
  const badge = card.fit ? TIER_LABEL[card.fit.tier] : null;
  return (
    <div className="b-card-item">
      <div
        className={`b-card${selected ? " is-selected" : ""}`}
        onMouseEnter={onPreview && (() => onPreview(card))}
        onMouseLeave={onPreview && (() => onPreview(null))}
        onFocus={onPreview && (() => onPreview(card))}
        onBlur={onPreview && (() => onPreview(null))}
      >
        <label className="b-card-main">
          <input type="radio" className="b-radio" name={name} checked={selected} onChange={onPick} onClick={selected && repick ? onPick : undefined} aria-labelledby={nameId} aria-describedby={infoId} />
          <span className="b-card-top">
            <span id={nameId} className="b-card-name">{card.name}</span>
            {selected && <span className="b-check" aria-hidden="true">✓ Picked</span>}
          </span>
          <span id={infoId} className="b-card-info">
            {/* Reading order is name, badge, tagline; the tagline is moved up under the name by CSS `order`. */}
            {badge && <span className={`b-badge tier-${card.fit!.tier}`}>{badge}</span>}
            {card.tagline && <span className="b-tagline">{card.tagline}</span>}
            {card.goodFor && <span className="b-goodfor">Good for: {joinList(card.goodFor, "and")}</span>}
            {card.noFacts ? (
              <span className="b-quiet">Details not recorded yet</span>
            ) : (
              card.chips.length > 0 && (
                <span className="b-chips">
                  {card.chips.map((c) => (
                    <span key={c} className="b-chip">{c}</span>
                  ))}
                </span>
              )
            )}
          </span>
        </label>
        {card.fit && card.fit.reasons.length > 0 && (
          <Why about={`for ${card.name}`}>
            <p>
              {card.plainFit ? (TIER_LABEL[card.fit.tier] ?? "Not a strong match") : `${TIER_LABEL[card.fit.tier] ?? "Match"} (score ${card.fit.score})`}
              {card.fitFrom ? `. Best with ${card.fitFrom}.` : ""}
            </p>
            <ul>
              {card.fit.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Why>
        )}
      </div>
    </div>
  );
}

/** A responsive grid of selectable cards (a radio group). Recommended cards come first under their own heading. */
export function CardGroup({ label, name, cards, isSelected, onPick, onPreview, repick, heading: H = "h3" }: {
  label: string;
  name: string;
  cards: Card[];
  isSelected: (c: Card) => boolean;
  onPick: (c: Card) => void;
  /** Hovering or focusing a card calls this with it, and with null when it is left. */
  onPreview?: (c: Card | null) => void;
  /** Tapping the card that is already picked still calls `onPick` (the phone tray then says nothing changes). */
  repick?: boolean;
  heading?: "h3" | "h4";
}) {
  const { recommended, others } = splitRecommended(cards);
  const grid = (list: Card[], aria: string) => (
    <div className="b-grid" role="radiogroup" aria-label={aria}>
      {list.map((c) => (
        <CardItem key={c.key} card={c} name={name} selected={isSelected(c)} onPick={() => onPick(c)} onPreview={onPreview} repick={repick} />
      ))}
    </div>
  );
  if (cards.length === 0) return <p className="b-quiet">Nothing to choose from.</p>;
  return (
    <div>
      {recommended.length > 0 && (
        <>
          <H className="b-group-title">Recommended for you</H>
          {grid(recommended, `${label}: recommended`)}
        </>
      )}
      {others.length > 0 && (
        <>
          {recommended.length > 0 && <H className="b-group-title">Other options</H>}
          {grid(others, recommended.length > 0 ? `${label}: other options` : label)}
        </>
      )}
    </div>
  );
}
