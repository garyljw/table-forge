import { useEffect, useRef, type ReactNode } from "react";

const KEY = "table-forge.builder.coach";

/** Whether the coach was hidden last time. Kept apart from the character draft. */
export function loadCoachHidden(): boolean {
  try {
    return localStorage.getItem(KEY) === "hidden";
  } catch {
    return false;
  }
}

export function saveCoachHidden(hidden: boolean): void {
  try {
    if (hidden) localStorage.setItem(KEY, "hidden");
    else localStorage.removeItem(KEY);
  } catch {
    // Not being able to remember this is harmless.
  }
}

/**
 * Keeps the coach exactly as tall as the part of the window its column shows, so it fills the screen whether or not the page header has
 * scrolled away and stays stuck to the top with the footer showing. Any taller and it would be pushed up, then slide back under the
 * pointer when a hover preview made the sheet (and so the column) taller.
 */
function useFillHeight(on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const column = el.parentElement!;
    const room = () => {
      const { top, bottom } = column.getBoundingClientRect();
      return Math.min(window.innerHeight, bottom) - Math.max(0, top);
    };
    const fit = () => {
      el.style.height = `${room()}px`;
    };
    // The column also changes height with the sheet. Growing then stops where the choices, scrolled to their end, would slide down.
    const follow = () => {
      const body = el.querySelector(".coach-body");
      const spare = body && body.scrollTop > 0 ? parseFloat(el.style.height) + body.scrollHeight - body.scrollTop - body.clientHeight : Infinity;
      el.style.height = `${Math.min(room(), spare)}px`;
    };
    fit();
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    // The coach is never taller than the window, so it cannot resize the column back.
    const watch = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
    watch?.observe(column);
    return () => {
      watch?.disconnect();
      window.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      el.style.height = "";
    };
  }, [on]);
  return ref;
}

/** The coach: the red panel beside the sheet (below it on a phone) that holds the steps and the current choices. */
export function Coach({ id, hidden, sticky, children }: { id: string; hidden: boolean; sticky: boolean; children: ReactNode }) {
  const ref = useFillHeight(sticky);
  return (
    <aside id={id} className="coach" aria-label="Coach" inert={hidden}>
      <div ref={ref} className="coach-in">
        {children}
      </div>
    </aside>
  );
}
