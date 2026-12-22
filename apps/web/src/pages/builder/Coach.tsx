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

/** Keeps the coach exactly as tall as the window below it, so it fills the screen whether or not the page header has scrolled away. */
function useFillHeight(on: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const fit = () => {
      const top = Math.max(0, el.parentElement!.getBoundingClientRect().top);
      el.style.height = `${window.innerHeight - top}px`;
    };
    fit();
    window.addEventListener("scroll", fit, { passive: true });
    window.addEventListener("resize", fit);
    return () => {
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
