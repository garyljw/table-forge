import type { MouseEvent, ReactNode } from "react";
import { weaponPropertiesText } from "@table-forge/core";

/**
 * One thing to choose, of equipment or of what is worn and held: a light row in the coach, a small chip on the sheet. Pointing at it or
 * focusing it says so (`onPoint`), for the sheet's preview.
 */
export function GearButton({ compact, pressed, bad, disabled, describedBy, onPress, onPoint, children }: { compact: boolean; pressed: boolean; bad?: boolean; disabled?: boolean; describedBy?: string; onPress: (e: MouseEvent<HTMLButtonElement>) => void; onPoint?: (on: boolean) => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`b-btn ${compact ? "b-name eq-chip" : "eq-row"}${bad ? " is-bad" : ""}`}
      aria-pressed={pressed}
      aria-disabled={disabled || undefined}
      aria-describedby={describedBy}
      onClick={(e) => !disabled && onPress(e)}
      onMouseEnter={() => !disabled && onPoint?.(true)}
      onMouseLeave={() => onPoint?.(false)}
      onFocus={() => !disabled && onPoint?.(true)}
      onBlur={() => onPoint?.(false)}
    >
      {children}
    </button>
  );
}

/**
 * The words of one item: its name, then what this character would get from it (`figure`), or its own line (`stats`) while that cannot be
 * worked out. A weapon's properties go under its figure where there is room.
 */
export function ItemText({ name, figure, stats, weapon, compact }: { name: ReactNode; figure: string | null; stats: string | null; weapon?: Parameters<typeof weaponPropertiesText>[0] | null; compact: boolean }) {
  const shown = figure ?? stats;
  const props = figure && weapon && !compact ? weaponPropertiesText(weapon) : null;
  return (
    <span className="eq-item">
      <span className="eq-name">{name}</span>
      {shown && <> <span className="eq-fig">{shown}</span></>}
      {props && <> <span className="eq-props">{props}</span></>}
    </span>
  );
}
