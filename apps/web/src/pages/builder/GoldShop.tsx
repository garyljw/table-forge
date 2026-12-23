import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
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
  itemStatLine,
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
  type ShopLine,
  type StartingEquipment,
  type Wealth,
} from "@table-forge/core";
import { contentText } from "../builderEquipment.js";
import { Confirm, RollAgain, useAskAgain } from "./Confirm.js";
import { rollDie } from "./AbilityInputs.js";
import type { Figures } from "./figures.js";
import { ItemText } from "./GearButton.js";
import { Unfold } from "./Picker.js";
import { keepInPlace } from "./reveal.js";

/** The choice at the top of the Equipment step: the class and background packages, or gold instead. */
export function EquipmentMode({ gold, wealth, pouch, compact, onChange }: { gold: boolean; wealth: Wealth | null; /** The background gives a pouch of gold, which goes too. */ pouch: boolean; compact: boolean; onChange: (gold: boolean) => void }) {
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
      {/* An experienced player is told only what cannot be done. */}
      <p id={hintId} className={compact && wealth !== null ? "sr-only" : "b-hint"}>
        {gold
          ? `You give up the equipment from your class and background${pouch ? " (and your background's pouch of gold)" : ""}, and buy your own. Your picks are kept if you switch back.`
          : wealth === null
            ? "Starting gold is not recorded for this class yet, so gold cannot be taken instead."
            : "Or take gold instead of the equipment below, then buy your own."}
      </p>
    </div>
  );
}

interface ShopProps {
  equipment: StartingEquipment;
  /** The item list, null while it loads. */
  items: readonly ShopItem[] | null;
  failed: boolean;
  basket: readonly BasketLine[];
  data: Pick<EquipmentData, "weapons" | "armorStatsOf">;
  figures: Figures;
  /** Buy one more (+1) or one fewer (-1) of an item. */
  onAdjust: (itemId: string, delta: number) => void;
  /** Put everything in the basket back (the gold roll stays). */
  onClear: () => void;
  /** On the sheet, for someone who knows the game: no coaching, the basket beside the items. */
  compact: boolean;
  phone: boolean;
}

/** The Equipment step in gold mode: set the gold (roll it or type in a real roll), then buy from the item list with a running total. */
export function GoldShop({ wealth, roll, onRoll, ...shop }: ShopProps & { wealth: Wealth; roll: GoldRoll | null; onRoll: (roll: GoldRoll) => void }) {
  const checked = checkGoldRoll(wealth, roll);
  return (
    <div className="st-equipment gold-shop" role="group" aria-label="Starting gold and shop" data-todo="gold" tabIndex={-1}>
      <GoldRollPanel wealth={wealth} roll={roll} gp={checked.ok ? checked.gp : null} compact={shop.compact} onRoll={onRoll} />
      {checked.ok && <Shop {...shop} />}
    </div>
  );
}

function GoldRollPanel({ wealth, roll, gp, compact, onRoll }: { wealth: Wealth; roll: GoldRoll | null; gp: number | null; compact: boolean; onRoll: (r: GoldRoll) => void }) {
  const range = wealthRange(wealth);
  const typedId = useId();
  const errId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const asked = useAskAgain();
  const roll_ = () => {
    asked.answer();
    onRoll(rollWealth(wealth, rollDie));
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
    // A typed roll replaces the gold, so an open "Clear gold?" question is answered.
    asked.answer();
    onRoll({ kind: "typed", total });
  };
  return (
    <div className="gold-roll">
      {!compact && (
        <>
          <h3 className="eq-ask">How much gold do you have?</h3>
          <p className="b-hint">Roll your starting gold ({wealthText(wealth)}), or type in your own roll.</p>
        </>
      )}
      <div className="gold-line">
        {roll === null ? (
          <button type="button" className="b-btn gold-main" onClick={roll_}>
            Roll {wealth.dice}d{wealth.sides}
          </button>
        ) : (
          <RollAgain asked={asked} question="Clear gold?" onYes={roll_} />
        )}
        <form className="gold-typed" onSubmit={submit} noValidate>
          <label htmlFor={typedId}>Or type in</label>
          <input id={typedId} type="text" inputMode="numeric" autoComplete="off" aria-label={`Or type in your own roll as gold (${range.minGp} to ${range.maxGp} gp)`} value={text} aria-invalid={error ? true : undefined} aria-describedby={error ? errId : undefined} onChange={(e) => setText(e.target.value)} />
          <span aria-hidden="true">gp</span>
          <button type="submit" className="b-btn">
            Use this gold
          </button>
        </form>
        {/* Always there, so that the first roll is announced. */}
        <GoldResult wealth={wealth} roll={roll} gp={gp} />
      </div>
      {error && (
        <p id={errId} className="ab-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function GoldResult({ wealth, roll, gp }: { wealth: Wealth; roll: GoldRoll | null; gp: number | null }) {
  return (
    <p className="gold-result" aria-live="polite">
      {roll === null || gp === null ? null : roll.kind === "rolled" ? (
        <>
          <span className="ab-dice" aria-label="Your dice">
            {roll.dice.map((d, i) => (
              <span key={i} className="ab-die">
                {d}
              </span>
            ))}
          </span>{" "}
          = <strong>{gp} gp</strong>
          <span className="b-sr"> ({rollText(wealth, roll, gp)})</span>
        </>
      ) : (
        <>
          Typed in: <strong>{gp} gp</strong>
        </>
      )}
    </p>
  );
}

/** The groups that are open until the player says otherwise. */
const OPEN_AT_FIRST: readonly ShopGroup[] = ["weapons", "armour"];

/** A press that changes what is bought: the button pressed stays where it is, whatever grows or shrinks above it. */
const staying = (change: () => void) => (e: MouseEvent<HTMLButtonElement>) => {
  keepInPlace(e.currentTarget);
  change();
};

function Shop({ equipment, items, failed, basket, data, figures, onAdjust, onClear, compact, phone }: ShopProps) {
  const searchId = useId();
  const [q, setQ] = useState("");
  const [folds, setFolds] = useState<Partial<Record<ShopGroup, boolean>>>({});
  const shop = equipment.shop;
  const qty = useMemo(() => new Map(basket.map((l) => [l.itemId, l.quantity] as const)), [basket]);
  const buyable = useMemo(() => (items ?? []).filter(isBuyable).sort((a, b) => a.name.localeCompare(b.name)), [items]);
  const unpriced = (items?.length ?? 0) - buyable.length;
  const needle = q.trim().toLowerCase();
  if (failed) {
    return (
      <p className="b-quiet" role="alert">
        The item list could not be loaded. Reload the page to try again.
      </p>
    );
  }
  if (items === null || shop === null) return <p className="b-quiet">Loading the item list{"…"}</p>;
  const shown = needle === "" ? buyable : buyable.filter((i) => i.name.toLowerCase().includes(needle));
  const sections = SHOP_GROUPS.map((g) => ({ ...g, rows: shown.filter((i) => shopGroupOf(i.category) === g.id) })).filter((s) => s.rows.length > 0);
  const problems = equipment.problems.length > 0 && (
    <ul className="tool-problems" role="alert">
      {equipment.problems.map((p, i) => (
        <li key={i}>{p}</li>
      ))}
    </ul>
  );
  const gone = shop.gone.length > 0 && (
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
  );
  const total = (
    <div className={`shop-total${shop.over ? " is-over" : ""}`}>
      <p className="shop-sum" aria-live="polite">
        <strong>{shop.over ? `${formatCopper(-shop.leftCp)} over` : `${formatCopper(shop.leftCp)} left`}</strong> {"·"} <span>{formatCopper(shop.spentCp)} spent</span>
      </p>
      <EmptyBasket empty={basket.length === 0} onClear={onClear} />
    </div>
  );
  const list = (
    <div className="shop-items">
      {!compact && <h3 className="eq-ask">What do you want to buy?</h3>}
      <div className="shop-search">
        <label htmlFor={searchId}>Search the items</label> <input id={searchId} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {sections.length === 0 && <p className="b-quiet">No items match.</p>}
      {sections.map((s) => {
        // A search shows every match: nothing is folded until it is cleared.
        const open = needle !== "" || (folds[s.id] ?? OPEN_AT_FIRST.includes(s.id));
        const bought = s.rows.reduce((n, i) => n + (qty.get(i.id) ?? 0), 0);
        return (
          <section key={s.id} aria-label={s.label} className="shop-group">
            <h4>
              <button type="button" className="shop-head" aria-expanded={open} aria-disabled={needle !== "" || undefined} onClick={staying(() => needle === "" && setFolds({ ...folds, [s.id]: !open }))}>
                <span className="shop-mark" aria-hidden="true">
                  {open ? "▾" : "▸"}
                </span>
                {s.label} <span className="shop-count">{s.rows.length === 1 ? "1 item" : `${s.rows.length} items`}</span>
                {bought > 0 && <span className="shop-bought"> {bought} bought</span>}
              </button>
            </h4>
            <Unfold>
              {open ? (
                <ul className="shop-list">
                  {s.rows.map((i) => (
                    <ShopRow key={i.id} item={i} quantity={qty.get(i.id) ?? 0} fits={canAfford(shop, i)} data={data} figures={figures} compact={compact} onAdjust={(d) => onAdjust(i.id, d)} />
                  ))}
                </ul>
              ) : null}
            </Unfold>
          </section>
        );
      })}
      {unpriced > 0 && <p className="b-quiet">{unpriced === 1 ? "1 item has" : `${unpriced} items have`} no listed price, so {unpriced === 1 ? "it" : "they"} cannot be bought here.</p>}
    </div>
  );
  if (compact) {
    const lines = shop.lines.filter((l) => l.name !== null && l.unitCp > 0);
    return (
      <div className="shop is-split">
        <div className="shop-cols">
          {list}
          <div className="basket" role="group" aria-label="Your basket">
            <h3 className="eq-list-head">Your basket</h3>
            {lines.length === 0 ? (
              <p className="b-quiet">Nothing bought yet.</p>
            ) : (
              <ul className="basket-lines">
                {lines.map((l) => (
                  <BasketRow key={l.itemId} line={l} fits={shop.leftCp >= l.unitCp} onAdjust={(d) => onAdjust(l.itemId, d)} />
                ))}
              </ul>
            )}
            {gone}
            {total}
            {problems}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="shop">
      {problems}
      {total}
      {phone && shop.lines.length > 0 && <p className="basket-line">Basket: {shop.lines.map((l) => `${l.quantity > 1 ? `${l.quantity} × ` : ""}${l.name ?? basketName(l.itemId)}`).join(", ")}</p>}
      {gone}
      {list}
    </div>
  );
}

/** "Empty basket", which asks first (same pattern as "Roll again"); Escape or Cancel keeps the basket. The question lies over the total,
 * and the button keeps its room while there is nothing to empty, so the total never changes height. */
function EmptyBasket({ empty, onClear }: { empty: boolean; onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (confirming) yesRef.current?.focus({ preventScroll: true });
    else if (refocus.current) {
      refocus.current = false;
      btnRef.current?.focus({ preventScroll: true });
    }
  }, [confirming]);
  const close = () => {
    refocus.current = true;
    setConfirming(false);
  };
  // A basket emptied another way takes its question with it: it must not come back unasked at the next purchase.
  if (empty && confirming) setConfirming(false);
  return (
    <>
      <button type="button" ref={btnRef} className="b-btn shop-empty" style={empty || confirming ? { visibility: "hidden" } : undefined} onClick={() => setConfirming(true)}>
        Empty basket
      </button>
      {confirming && !empty && (
        <Confirm
          label="Confirm empty basket"
          question="Put everything back?"
          yes="Yes, empty it"
          yesRef={yesRef}
          onYes={() => {
            // The button is hidden once the basket is empty; there is nothing to return focus to.
            setConfirming(false);
            onClear();
          }}
          onCancel={close}
        />
      )}
    </>
  );
}

/** "− n +". A button that cannot be used stays in reach, so that its reason can be read; `bare` hides all but the "+" until something is bought. */
function Quantity({ name, label, quantity, blocked, describedBy, bare, onAdjust }: { name: string; label: string; quantity: number; blocked: boolean; describedBy?: string; bare?: boolean; onAdjust: (delta: number) => void }) {
  const hide = bare && quantity === 0 ? ({ visibility: "hidden" } as const) : undefined;
  return (
    <span className="shop-qty" role="group" aria-label={label}>
      <button type="button" className="b-btn ab-step" style={hide} aria-label={`Buy one fewer ${name}`} aria-disabled={quantity === 0 || undefined} onClick={staying(() => quantity > 0 && onAdjust(-1))}>
        {"−"}
      </button>
      <span className="shop-n" style={hide} aria-label={`${quantity} of ${name}`}>
        {quantity}
      </span>
      <button type="button" className="b-btn ab-step" aria-label={`Buy one more ${name}`} aria-disabled={blocked || undefined} aria-describedby={describedBy} onClick={staying(() => !blocked && onAdjust(1))}>
        +
      </button>
    </span>
  );
}

function ShopRow({ item, quantity, fits, data, figures, compact, onAdjust }: { item: ShopItem; quantity: number; fits: boolean; data: ShopProps["data"]; figures: Figures; compact: boolean; onAdjust: (delta: number) => void }) {
  const cost = formatCopper(gpToCopper(item.costGp));
  const noteId = useId();
  const atMax = quantity >= MAX_QUANTITY;
  const blocked = !fits || atMax;
  const [open, setOpen] = useState(false);
  const insideId = useId();
  const record = shopRecord(item);
  const weapon = record.ref === "weapons" ? data.weapons?.find((w) => w.id === record.itemId) : undefined;
  const name = item.pack ? (
    <>
      <button type="button" className="pack-toggle" aria-expanded={open} aria-controls={open ? insideId : undefined} onClick={() => setOpen(!open)}>
        {item.name}
        <span className="sr-only">{open ? ", hide what is inside" : ", show what is inside"}</span>
      </button>{" "}
      <span aria-hidden="true">{open ? "▴" : "▾"}</span>
    </>
  ) : (
    item.name
  );
  return (
    <li className={`shop-row${quantity > 0 ? " is-bought" : ""}`}>
      <ItemText name={name} figure={figures.buy(item.id, record.ref, record.itemId)} stats={(compact ? itemStatLine : itemDetailLine)(record.ref, record.itemId, data)} weapon={weapon} compact={compact} />
      {/* The reason sits under the price, in room the row always has: nothing moves when the gold runs short. */}
      <span className="shop-cost">
        {cost}
        {blocked && (
          <span id={noteId} className="shop-poor">
            {atMax ? `At most ${MAX_QUANTITY}` : "Not enough gold"}
          </span>
        )}
      </span>
      <Quantity name={item.name} label={`${item.name}, ${cost} each`} quantity={quantity} blocked={blocked} describedBy={blocked ? noteId : undefined} bare={compact} onAdjust={onAdjust} />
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

function BasketRow({ line, fits, onAdjust }: { line: ShopLine; fits: boolean; onAdjust: (delta: number) => void }) {
  const noteId = useId();
  const atMax = line.quantity >= MAX_QUANTITY;
  const blocked = !fits || atMax;
  return (
    <li className="basket-row">
      <span className="basket-name">{line.name}</span>
      <span className="shop-cost">{formatCopper(line.lineCp)}</span>
      <Quantity name={line.name!} label={`${line.name} in your basket`} quantity={line.quantity} blocked={blocked} describedBy={blocked ? noteId : undefined} onAdjust={onAdjust} />
      {blocked && (
        <span id={noteId} className="sr-only">
          {atMax ? `At most ${MAX_QUANTITY}` : "Not enough gold"}
        </span>
      )}
    </li>
  );
}
