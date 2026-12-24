import { flushSync } from "react-dom";

/**
 * One box opening as another shuts would take what is below there and back: in a row, the one shutting shrinks before the other has
 * grown. So the smallest thing holding both goes straight from the height it has to the height it will end at, on the folds' own curve.
 */

/** How long a fold takes (`.fold` in builder.css). */
const SLIDE_MS = 380;
/** The same with a little to spare, by when a shut fold is gone. A timer, as `transitionend` cannot be relied on. */
export const FOLD_MS = 430;

/** No animation: reduced motion, or nothing to animate with (tests). */
export const still = () => typeof document.documentElement.animate !== "function" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/** The slide under way, if any. */
let running: { el: HTMLElement; stop: () => void } | null = null;

const contentOf = (fold: Element | null | undefined) => fold?.firstElementChild?.firstElementChild as HTMLElement | null | undefined;

/** The height `el` will end at and the width of the opened text then, read from an unseen copy of the sheet with shut folds gone. */
function ending(sheet: HTMLElement, el: HTMLElement): { height: number; width: number } {
  const path: number[] = [];
  for (let x: Element = el; x !== sheet; x = x.parentElement!) path.unshift([...x.parentElement!.children].indexOf(x));
  const copy = sheet.cloneNode(true) as HTMLElement;
  // A copied radio button would take the tick from the real one.
  copy.querySelectorAll("[name]").forEach((x) => x.removeAttribute("name"));
  copy.querySelectorAll(".fold[data-closing]").forEach((fold) => {
    fold.removeAttribute("data-closing");
    fold.firstElementChild?.replaceChildren();
  });
  Object.assign(copy.style, { position: "absolute", visibility: "hidden", top: "0", left: "0", margin: "0", width: `${sheet.offsetWidth}px` });
  sheet.parentElement!.append(copy);
  const twin = path.reduce<Element>((x, i) => x.children[i]!, copy);
  const found = { height: twin.getBoundingClientRect().height, width: contentOf(copy.querySelector(".fold.o"))?.offsetWidth ?? 0 };
  copy.remove();
  return found;
}

function slide(el: HTMLElement, from: number, to: number, opening: HTMLElement | null | undefined, again: boolean) {
  // What rewraps on the way must not reach what is below.
  Object.assign(el.style, { overflow: "clip", overflowClipMargin: "4px", alignContent: "start" });
  const ease = getComputedStyle(el).getPropertyValue("--ease").trim() || "ease-out";
  const animation = el.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: SLIDE_MS, easing: ease, fill: "forwards" });
  const stop = () => {
    clearTimeout(timer);
    animation.cancel();
    Object.assign(el.style, { overflow: "", overflowClipMargin: "", alignContent: "" });
    // A fold that is now shutting holds its own width.
    if (opening && opening.closest(".fold.o")) opening.style.width = "";
    running = null;
  };
  const timer = setTimeout(() => {
    stop();
    // Words that arrived on the way (a spell's text) are slid to as well.
    const now = el.getBoundingClientRect().height;
    if (again && el.isConnected && Math.abs(now - to) > 1) slide(el, to, now, null, false);
  }, FOLD_MS + 20);
  running = { el, stop };
}

/** The longest the height is held for a text that has not arrived. */
const WAIT_MS = 2000;

const loading = (content: HTMLElement | null | undefined) => !!content?.querySelector("[data-loading]");

/** Keeps `el` at `height` while the opened text is on its way, so that what is below does not go up only to come back. */
function hold(el: HTMLElement, height: number, content: HTMLElement, then: () => void) {
  Object.assign(el.style, { height: `${height}px`, overflow: "clip", overflowClipMargin: "4px", alignContent: "start" });
  const stop = () => {
    clearTimeout(timer);
    watch.disconnect();
    Object.assign(el.style, { height: "", overflow: "", overflowClipMargin: "", alignContent: "" });
    content.style.width = "";
    running = null;
  };
  const done = () => {
    stop();
    if (el.isConnected) then();
  };
  const watch = new MutationObserver(() => {
    if (!loading(content)) done();
  });
  // The line that replaces the loading one can be the same element with the mark taken off.
  watch.observe(content, { childList: true, subtree: true, attributeFilter: ["data-loading"] });
  const timer = setTimeout(done, WAIT_MS);
  running = { el, stop };
}

/** Makes a `change` to which box is open. `pressed` is the button that asked for it, if one did. */
export function settle(pressed: Element | null, change: () => void): void {
  const sheet = document.querySelector<HTMLElement>(".cb-sheet");
  let box = pressed && sheet?.contains(pressed) ? pressed : null;
  while (box && box !== sheet && !box.querySelector(":scope > .fold")) box = box.parentElement;
  const own = box?.querySelector(":scope > .fold");
  const others = sheet && (!pressed || box) ? [...sheet.querySelectorAll<HTMLElement>(".fold.o, .fold[data-closing]")].filter((f) => f !== own) : [];
  // Alone, a box opens and shuts just as the fold does it.
  const alone = !running && (!box || others.length === 0);
  if (!sheet || alone) {
    running?.stop();
    return change();
  }
  const involved: Element[] = [...others, ...(box ? [box] : []), ...(running ? [running.el] : [])];
  let shared: HTMLElement | null = involved[0] as HTMLElement;
  while (shared && !involved.every((x) => shared!.contains(x))) shared = shared.parentElement;
  if (!shared || !sheet.contains(shared)) {
    running?.stop();
    return change();
  }
  const el = shared;
  const from = el.getBoundingClientRect().height;
  running?.stop();
  flushSync(change);
  if (!el.isConnected) return;
  // With reduced motion (or nothing to animate with) the shut box is gone already, and nothing slides: it is only held.
  const quiet = still() || !el.animate;
  const measure = () => (quiet ? { height: el.getBoundingClientRect().height, width: 0 } : ending(sheet, el));
  const opening = contentOf(el.querySelector(".fold.o"));
  // The opened text is laid out at its final width from the start, so that it does not rewrap as its box widens.
  const widen = (width: number) => opening && width && (opening.style.width = `${width}px`);
  const go = () => {
    const { height, width } = measure();
    if (quiet) return;
    widen(width);
    slide(el, from, height, opening, true);
  };
  const end = measure();
  if (opening && loading(opening) && end.height < from - 1) {
    widen(end.width);
    return hold(el, from, opening, go);
  }
  go();
}
