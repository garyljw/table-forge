import { useId, type ReactNode } from "react";
import type { SheetEntry } from "../builderSheet.js";
import { Why } from "./Why.js";
import { Tags, useExplain } from "./sheetView.js";
import { useHint } from "./Hint.js";

export const Prompt = ({ children }: { children: ReactNode }) => <span className="b-quiet">{children}</span>;

export const Meaning = ({ meaning, from }: { meaning: string; from?: string }) => (
  <>
    <p>{meaning}</p>
    {from && <p className="b-quiet">From: {from}</p>}
  </>
);

/** One labelled box on the sheet. With an `entry` it also shows its source tags, previews and glows, and a click explains it. */
export function Box({ title, why, children, entry, hint }: { title: string; why?: ReactNode; children: ReactNode; entry?: SheetEntry; hint?: string }) {
  const headId = useId();
  const tip = useHint(title, hint);
  const { view, className, boxProps, buttonProps, pop } = useExplain(entry);
  return (
    <section className={`sheet-box${className ? ` ${className}` : ""}`} aria-labelledby={headId} {...boxProps}>
      <h2 id={headId} ref={tip.ref} {...tip.props}>
        {title}
      </h2>
      {tip.tip}
      <div className="sheet-value">{children}</div>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <div className="box-actions">
        {why && <Why about={`about ${title.toLowerCase()}`}>{why}</Why>}
        {entry && (
          <button type="button" className="b-why-btn" aria-label={`Where ${title.toLowerCase()} comes from`} {...buttonProps}>
            Where from?
          </button>
        )}
      </div>
      {pop}
    </section>
  );
}
