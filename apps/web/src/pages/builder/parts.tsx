import { useId, type ReactNode } from "react";
import type { SheetEntry } from "../builderSheet.js";
import { Why } from "./Why.js";
import { Tags, explainOnClick, useEntryView } from "./sheetView.js";

export const Prompt = ({ children }: { children: ReactNode }) => <span className="b-quiet">{children}</span>;

export const Meaning = ({ meaning, from }: { meaning: string; from?: string }) => (
  <>
    <p>{meaning}</p>
    {from && <p className="b-quiet">From: {from}</p>}
  </>
);

/** One labelled box on the sheet. With an `entry` it also shows its source tags, previews and glows, and a click explains it. */
export function Box({ title, why, children, entry }: { title: string; why?: ReactNode; children: ReactNode; entry?: SheetEntry }) {
  const headId = useId();
  const view = useEntryView(entry);
  return (
    <section className={`sheet-box${view.className ? ` ${view.className}` : ""}`} aria-labelledby={headId} onClick={entry ? explainOnClick(view.explain) : undefined}>
      <h2 id={headId}>{title}</h2>
      <div className="sheet-value">{children}</div>
      {view.was !== null && <span className="was">was {view.was}</span>}
      <Tags entry={entry} isNew={view.isNewTag} />
      <div className="box-actions">
        {why && <Why about={`about ${title.toLowerCase()}`}>{why}</Why>}
        {entry && (
          <button type="button" className="b-why-btn" aria-label={`Where ${title.toLowerCase()} comes from`} onClick={view.explain}>
            Where from?
          </button>
        )}
      </div>
    </section>
  );
}
