const GAP = 8;

/** How much of the foot of a phone's screen is taken by the coach's bar and whatever it sits on. */
function footHeight(): number {
  const bar = document.querySelector<HTMLElement>(".nextbar");
  return bar ? bar.offsetHeight + (parseFloat(getComputedStyle(bar).bottom) || 0) : 0;
}

/**
 * Scrolls just far enough to show `first` to `last` (the top of `first` wins when both do not fit): the coach's body where that is
 * what scrolls, otherwise (on a phone) the page, keeping clear of the bar at its foot. Only ever called after a press.
 */
export function reveal(first: HTMLElement, last: HTMLElement): void {
  // The bar is always on screen: tabbing to it moves nothing.
  if (first.closest(".nextbar")) return;
  const body = first.closest<HTMLElement>(".coach-body, .picker-body");
  const own = body !== null && getComputedStyle(body).overflowY === "auto";
  const view = own ? body.getBoundingClientRect() : { top: 0, bottom: window.innerHeight - footHeight() };
  const top = first.getBoundingClientRect().top - GAP;
  const bottom = last.getBoundingClientRect().bottom + GAP;
  const by = top < view.top ? top - view.top : bottom > view.bottom ? Math.min(bottom - view.bottom, top - view.top) : 0;
  if (by === 0) return;
  const behavior = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  if (own) body.scrollBy?.({ top: by, behavior });
  else window.scrollBy({ top: by, behavior });
}
