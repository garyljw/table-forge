import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import {
  MAX_QUANTITY,
  SHOP_GROUPS,
  basketName,
  canAfford,
  checkGoldRoll,
  formatCopper,
  gpToCopper,
  isBuyable,
  itemDetailLine,
  parseTypedGp,
  typedGpHelp,
  rollText,
  rollWealth,
  shopGroupOf,
  shopRecord,
  wealthRange,
  wealthText,
  type BasketLine,
  type EquipmentData,
  type GoldRoll,
  type ShopGroup,
  type ShopItem,
  type StartingEquipment,
  type Wealth,
} from "@table-forge/core";
import { contentText } from "../builderEquipment.js";
import { rollDie } from "./AbilityInputs.js";

/** The choice at the top of the Equipment step: the class and background packages, or gold instead. */
export function EquipmentMode({ gold, wealth, onChange }: { gold: boolean; wealth: Wealth | null; onChange: (gold: boolean) => void }) {
  const hintId = useId();
  return (
    <div className="eq-mode">
      <div role="toolbar" aria-label="How to get your starting equipment" aria-describedby={hintId} className="ab-methods">
        <button type="button" className="b-btn ab-method-btn" aria-pressed={!gold} onClick={() => gold && onChange(false)}>
          Take the equipment
        </button>
        <button
          type="button"
          className="b-btn ab-method-btn"
          aria-pressed={gold}
          aria-disabled={wealth === null || undefined}
          onClick={() => wealth !== null && !gold && onChange(true)}
        >
          Take gold instead{wealth ? ` (${wealthText(wealth)})` : ""}
        </button>
      </div>
      <p id={hintId} className="b-hint">
        {gold
          ? "You give up both your class's and your background's equipment (and your background's pouch of gold) and buy what you want with your starting gold. Your equipment picks are kept if you switch back."
          : wealth === null
            ? "Starting gold is not recorded for this class yet, so gold cannot be taken instead."
            : "Or take gold instead of the equipment below, then buy your own."}
      </p>
    </div>
  );
}

/** The Equipment step in gold mode: set the gold (roll it or type in a real roll), then buy from the item list with a running total. */
export function GoldShop({
  equipment,
  wealth,
  roll,
  items,
  failed,
  basket,
  data,
  onRoll,
  onAdjust,
  onClear,
}: {
  equipment: StartingEquipment;
  wealth: Wealth;
  roll: GoldRoll | null;
  /** The item list, null while it loads. */
  items: readonly ShopItem[] | null;
  failed: boolean;
  basket: readonly BasketLine[];
  data: Pick<EquipmentData, "weapons" | "armorStatsOf">;
  onRoll: (roll: GoldRoll) => void;
  /** Buy one more (+1) or one fewer (-1) of an item. */
  onAdjust: (itemId: string, delta: number) => void;
  /** Put everything in the basket back (the gold roll stays). */
  onClear: () => void;
}) {
  const checked = checkGoldRoll(wealth, roll);
  return (
    <div className="skill-pick st-equipment gold-shop" role="group" aria-label="Starting gold and shop" data-todo="gold" tabIndex={-1}>
      <GoldRollPanel wealth={wealth} roll={roll} gp={checked.ok ? checked.gp : null} onRoll={onRoll} />
      {equipment.problems.length > 0 && checked.ok && equipment.shop !== null && (
        <ul className="tool-problems" role="alert">
          {equipment.problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      {checked.ok && <Shop equipment={equipment} items={items} failed={failed} basket={basket} data={data} onAdjust={onAdjust} onClear={onClear} />}
    </div>
  );
}

function GoldRollPanel({ wealth, roll, gp, onRoll }: { wealth: Wealth; roll: GoldRoll | null; gp: number | null; onRoll: (r: GoldRoll) => void }) {
  const range = wealthRange(wealth);
  const typedId = useId();
  const errId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const againRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (confirming) yesRef.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      againRef.current?.focus();
    }
  }, [confirming]);
  const roll_ = () => {
    refocus.current = confirming;
    onRoll(rollWealth(wealth, rollDie));
    setConfirming(false);
    setError(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const total = parseTypedGp(wealth, text);
    if (total === null) {
      setError(typedGpHelp(wealth));
      return;
    }
    setError(null);
    setText("");
    // A typed roll replaces the gold, so an open "Throw away this gold?" question is answered; put focus on "Roll again".
    if (confirming) {
      refocus.current = true;
      setConfirming(false);
    }
    onRoll({ kind: "typed", total });
  };
  const hasRoll = roll !== null;
  return (
    <div className="gold-roll">
      <h3 className="b-step-title">
        <span className="tag pick-tag">Starting gold: {wealthText(wealth)}</span>
      </h3>
      <p className="b-hint">
        Roll {wealth.dice} dice with {wealth.sides} sides and multiply the total by {wealth.multiplier} (from {range.minGp} to {range.maxGp} gp). Roll them here, or type in the gold from your own roll.
      </p>
      <div className="ab-toolbar">
        {!hasRoll ? (
          <button type="button" className="b-btn ab-action" onClick={roll_}>
            Roll {wealth.dice}d{wealth.sides}
          </button>
        ) : confirming ? (
          <div
            role="group"
            aria-label="Confirm roll again"
            className="b-reset-confirm ab-action"
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.stopPropagation();
              refocus.current = true;
              setConfirming(false);
            }}
          >
            <span>Throw away this gold?</span>
            <button type="button" ref={yesRef} className="b-btn b-danger" onClick={roll_}>
              Yes, roll again
            </button>
            <button
              type="button"
              className="b-btn"
              onClick={() => {
                refocus.current = true;
                setConfirming(false);
              }}
            >
              Cancel
            </button>
          </div>
        ) : (
          <button type="button" ref={againRef} className="b-btn ab-action" onClick={() => setConfirming(true)}>
            Roll again
          </button>
        )}
        <form className="gold-typed" onSubmit={submit} noValidate>
          <label htmlFor={typedId}>Or type in your own roll as gold ({range.minGp} to {range.maxGp} gp)</label>{" "}
          <input id={typedId} type="text" inputMode="numeric" autoComplete="off" value={text} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => setText(e.target.value)} />{" "}
          <button type="submit" className="b-btn">
            Use this gold
          </button>
        </form>
      </div>
      {error && (
        <p id={errId} className="ab-error" role="alert">
          {error}
        </p>
      )}
      {roll !== null && <GoldResult wealth={wealth} roll={roll} gp={gp} />}
    </div>
  );
}

function GoldResult({ wealth, roll, gp }: { wealth: Wealth; roll: GoldRoll; gp: number | null }) {
  if (gp === null) return null;
  return (
    <p className="gold-result" aria-live="polite">
      {roll.kind === "rolled" ? (
        <>
          <span className="ab-dice" aria-label="Your dice">
            {roll.dice.map((d, i) => (
              <span key={i} className="ab-die">
                {d}
              </span>
            ))}
          </span>{" "}
          = {roll.dice.reduce((a, b) => a + b, 0)} × {wealth.multiplier} = <strong>{gp} gp</strong>
        </>
      ) : (
        <>
          Typed in: <strong>{gp} gp</strong>
        </>
      )}
      {roll.kind === "rolled" && <span className="b-sr"> ({rollText(wealth, roll, gp)})</span>}
    </p>
  );
}

function Shop({ equipment, items, failed, basket, data, onAdjust, onClear }: { equipment: StartingEquipment; items: readonly ShopItem[] | null; failed: boolean; basket: readonly BasketLine[]; data: Pick<EquipmentData, "weapons" | "armorStatsOf">; onAdjust: (id: string, delta: number) => void; onClear: () => void }) {
  const searchId = useId();
  const groupId = useId();
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<ShopGroup | "all">("all");
  const shop = equipment.shop;
  const qty = useMemo(() => new Map(basket.map((l) => [l.itemId, l.quantity] as const)), [basket]);
  const buyable = useMemo(() => (items ?? []).filter(isBuyable), [items]);
  const unpriced = (items?.length ?? 0) - buyable.length;
  const needle = q.trim().toLowerCase();
  const shown = buyable.filter((i) => (group === "all" || shopGroupOf(i.category) === group) && (needle === "" || i.name.toLowerCase().includes(needle)));
  if (failed) {
    return (
      <p className="b-quiet" role="alert">
        The item list could not be loaded. Reload the page to try again.
      </p>
    );
  }
  if (items === null || shop === null) return <p className="b-quiet">Loading the item list{"…"}</p>;
  const sections = SHOP_GROUPS.map((g) => ({ ...g, rows: shown.filter((i) => shopGroupOf(i.category) === g.id).sort((a, b) => a.name.localeCompare(b.name)) })).filter((s) => s.rows.length > 0);
  return (
    <div className="shop">
      <div className={`shop-total${shop.over ? " is-over" : ""}`}>
        <p className="shop-sum" aria-live="polite">
          <span>Spent {formatCopper(shop.spentCp)}</span> {"·"} <strong>{shop.over ? `${formatCopper(-shop.leftCp)} over` : `${formatCopper(shop.leftCp)} left`}</strong>
        </p>
        <EmptyBasket empty={basket.length === 0} onClear={onClear} />
      </div>
      <div className="shop-filters">
        <label htmlFor={searchId}>Search the items</label> <input id={searchId} type="search" value={q} onChange={(e) => setQ(e.target.value)} />{" "}
        <label htmlFor={groupId}>Show</label>{" "}
        <select id={groupId} value={group} onChange={(e) => setGroup(e.target.value as ShopGroup | "all")}>
          <option value="all">Everything</option>
          {SHOP_GROUPS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      {shop.gone.length > 0 && (
        <div className="shop-gone">
          <h4>Not for sale any more</h4>
          <ul>
            {shop.gone.map((l) => (
              <li key={l.itemId}>
                {l.name ?? basketName(l.itemId)} × {l.quantity}{" "}
                <button type="button" className="b-btn" aria-label={`Take ${l.name ?? basketName(l.itemId)} out`} onClick={() => onAdjust(l.itemId, -l.quantity)}>
                  Take out
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {sections.length === 0 && <p className="b-quiet">No items match.</p>}
      {sections.map((s) => (
        <section key={s.id} aria-label={s.label} className="shop-group">
          <h4>{s.label}</h4>
          <ul className="shop-list">
            {s.rows.map((i) => (
              <ShopRow key={i.id} item={i} quantity={qty.get(i.id) ?? 0} fits={canAfford(shop, i)} atMax={(qty.get(i.id) ?? 0) >= MAX_QUANTITY} stats={shopStats(i, data)} onAdjust={(d) => onAdjust(i.id, d)} />
            ))}
          </ul>
        </section>
      ))}
      {unpriced > 0 && <p className="b-quiet">{unpriced === 1 ? "1 item has" : `${unpriced} items have`} no listed price, so {unpriced === 1 ? "it" : "they"} cannot be bought here.</p>}
    </div>
  );
}

/** The stat line of a shop item, from its own weapon or armour record (with a weapon's properties). */
function shopStats(item: ShopItem, data: Pick<EquipmentData, "weapons" | "armorStatsOf">): string | null {
  const r = shopRecord(item);
  return itemDetailLine(r.ref, r.itemId, data);
}

/** "Empty basket", which asks first (same pattern as "Roll again"); Escape or Cancel keeps the basket. The question lies over the total,
 * and the button keeps its room while there is nothing to empty, so the total never changes height. */
function EmptyBasket({ empty, onClear }: { empty: boolean; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (confirming) yesRef.current?.focus();
    else if (refocus.current) {
      refocus.current = false;
      btnRef.current?.focus();
    }
  }, [confirming]);
  const close = () => {
    refocus.current = true;
    setConfirming(false);
  };
  const asking = confirming && !empty;
  return (
    <>
      <button type="button" ref={btnRef} className="b-btn shop-empty" style={empty || asking ? { visibility: "hidden" } : undefined} onClick={() => setConfirming(true)}>
        Empty basket
      </button>
      {asking && (
        <div
          role="group"
          aria-label="Confirm empty basket"
          className="b-reset-confirm"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            close();
          }}
        >
          <span>Put everything back?</span>
          <button
            type="button"
            ref={yesRef}
            className="b-btn b-danger"
            onClick={() => {
              // The button is hidden once the basket is empty; there is nothing to return focus to.
              setConfirming(false);
              onClear();
            }}
          >
            Yes, empty it
          </button>
          <button type="button" className="b-btn" onClick={close}>
            Cancel
          </button>
        </div>
      )}
    </>
  );
}

function ShopRow({ item, quantity, fits, atMax, stats, onAdjust }: { item: ShopItem; quantity: number; fits: boolean; atMax: boolean; stats: string | null; onAdjust: (delta: number) => void }) {
  const cost = formatCopper(gpToCopper(item.costGp));
  const noteId = useId();
  const blocked = !fits || atMax;
  const [open, setOpen] = useState(false);
  const insideId = useId();
  return (
    <li className={`shop-row${quantity > 0 ? " is-bought" : ""}`}>
      <span className="shop-name">
        {item.pack ? (
          <>
            <button type="button" className="pack-toggle" aria-expanded={open} aria-controls={open ? insideId : undefined} onClick={() => setOpen(!open)}>
              {item.name}
              <span className="sr-only">{open ? ", hide what is inside" : ", show what is inside"}</span>
            </button>{" "}
            <span aria-hidden="true">{open ? "▴" : "▾"}</span>
          </>
        ) : (
          item.name
        )}
        {stats && <span className="eq-stat"> {"—"} {stats}</span>}
      </span>
      <span className="shop-cost">{cost}</span>
      <span className="shop-qty" role="group" aria-label={`${item.name}, ${cost} each`}>
        <button type="button" className="b-btn ab-step" aria-label={`Buy one fewer ${item.name}`} disabled={quantity === 0} onClick={() => onAdjust(-1)}>
          {"−"}
        </button>
        <span className="shop-n" aria-label={`${quantity} of ${item.name}`}>
          {quantity}
        </span>
        <button type="button" className="b-btn ab-step" aria-label={`Buy one more ${item.name}`} disabled={blocked} aria-describedby={blocked ? noteId : undefined} onClick={() => onAdjust(1)}>
          +
        </button>
      </span>
      {blocked && (
        <span id={noteId} className="b-quiet shop-poor">
          {atMax ? `At most ${MAX_QUANTITY}` : "Not enough gold"}
        </span>
      )}
      {item.pack && open && (
        <ul id={insideId} className="pack-contents" aria-label={`Inside ${item.name}`}>
          {item.pack.contents.map((c, k) => (
            <li key={k}>{contentText(c)}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
