import { useId, type ReactNode } from "react";

/** One collapsible step of the builder. Generic: a later step (abilities, background, ...) is just another one of these. */
export function BuilderSection({ title, summary, done, open, onToggle, children }: {
  title: string;
  summary: string | null;
  done: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = useId();
  const headId = useId();
  return (
    <section className={`b-panel${open ? " is-open" : ""}${done ? " is-done" : ""}`} aria-labelledby={headId}>
      <div className="b-panel-head">
        <h2 id={headId}>
          {done && <span className="b-tick" aria-hidden="true">✓ </span>}
          {title}
          {done && summary !== null && <span className="b-summary">: {summary}</span>}
        </h2>
        <button type="button" className="b-btn" aria-label={`${open ? "Close" : done ? "Change" : "Open"} ${title.toLowerCase()}`} aria-expanded={open} aria-controls={open ? bodyId : undefined} onClick={onToggle}>
          {open ? "Close" : done ? "Change" : "Open"}
        </button>
      </div>
      {open && (
        <div id={bodyId} className="b-panel-body">
          {children}
        </div>
      )}
    </section>
  );
}
