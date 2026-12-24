import { useId, type ReactNode } from "react";
import type { SheetEntry } from "../builderSheet.js";
import { SourceNames, useEntryView, useListDiff } from "./sheetView.js";
import { Fold, stepsOf, useDim, useOpen } from "./sheetUi.js";
import type { StepId } from "../builderSteps.js";

/**
 * One titled part of the lower sheet. With `detail` the heading is a button that opens it in place. With an `entry` it also previews and glows.
 */
export function Panel({ title, level: H = "h3", entry, detail, steps, linesDim = false, className = "", action, top, children }: { title: string; level?: "h2" | "h3" | "h4"; entry?: SheetEntry; detail?: ReactNode; steps?: StepId[]; linesDim?: boolean; className?: string; /** A button beside the heading. */ action?: ReactNode; /** What stands between the heading and the rest. */ top?: ReactNode; children: ReactNode }) {
  const headId = useId();
  const view = useEntryView(entry);
  // A list marks its own added and removed lines, so it neither repeats the old list nor colours what is unchanged.
  const list = useListDiff(entry);
  const at = useOpen(entry?.key ?? `panel.${title}`, title.toLowerCase());
  const dim = useDim(steps ?? stepsOf(entry));
  // Fading happens at one level only (two would multiply to nearly invisible): when the lines inside fade themselves, the panel does not.
  const dimAll = dim && !linesDim && !entry?.items?.length;
  return (
    <section className={["sheet-box", className, view.className, list.changed ? "is-list" : "", dimAll ? "dim" : "", at.open ? "is-explained" : ""].filter(Boolean).join(" ")} aria-labelledby={headId} data-key={entry?.key} data-opened={at.open || undefined}>
      <div className="box-head">
        <H id={headId}>
          {detail ? (
            <button {...at.buttonProps} className="box-btn">
              {title}
            </button>
          ) : (
            title
          )}
        </H>
        {action}
        {view.was !== null && !list.changed && (
          <span className="was" title={`was ${view.was}`}>
            was {view.was}
          </span>
        )}
      </div>
      {top}
      {detail && <Fold at={at}>{detail}</Fold>}
      <div className="sheet-value">{children}</div>
      <SourceNames tags={entry?.tags} isNew={view.isNewTag} />
    </section>
  );
}
