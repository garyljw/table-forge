import { useId, type ReactNode } from "react";
import { Why } from "./Why.js";

export const Prompt = ({ children }: { children: ReactNode }) => <span className="b-quiet">{children}</span>;

export const Meaning = ({ meaning, from }: { meaning: string; from?: string }) => (
  <>
    <p>{meaning}</p>
    {from && <p className="b-quiet">From: {from}</p>}
  </>
);

/** One labelled box on the sheet. */
export function Box({ title, why, children }: { title: string; why?: ReactNode; children: ReactNode }) {
  const headId = useId();
  return (
    <section className="sheet-box" aria-labelledby={headId}>
      <h2 id={headId}>{title}</h2>
      <div className="sheet-value">{children}</div>
      {why && <Why about={`about ${title.toLowerCase()}`}>{why}</Why>}
    </section>
  );
}
