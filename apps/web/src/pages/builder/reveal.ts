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

/**
 * Keeps `el` where it is on the screen while things above it slide (for as long as a fold or a picker takes), by scrolling the coach's
 * body where that is what scrolls, otherwise the page. `top` is where it was (now, when not given). `limit` is something that must not be
 * pushed above the top of the screen: it wins over staying put.
 */
export function keepInPlace(el: HTMLElement, { top = el.getBoundingClientRect().top, limit }: { top?: number; limit?: () => Element | null | undefined } = {}): void {
  const body = el.closest<HTMLElement>(".coach-body");
  const own = body !== null && getComputedStyle(body).overflowY === "auto";
  const until = performance.now() + 450;
  const follow = () => {
    if (!el.isConnected) return;
    let by = el.getBoundingClientRect().top - top;
    const first = limit?.();
    if (first) by = Math.min(by, first.getBoundingClientRect().top - GAP);
    if (Math.abs(by) >= 1) (own ? body : window).scrollBy?.({ top: by, behavior: "instant" });
    if (performance.now() < until) requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}
