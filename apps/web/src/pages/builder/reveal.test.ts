import { afterEach, describe, expect, it, vi } from "vitest";
import { reveal } from "./reveal.js";

/** A button laid out below the foot of the window, inside a box of the given class. */
function below(className: string): HTMLElement {
  document.body.innerHTML = `<div class="${className}"><button>Go</button></div>`;
  const el = document.querySelector("button")!;
  el.getBoundingClientRect = () => ({ top: window.innerHeight + 100, bottom: window.innerHeight + 140 }) as DOMRect;
  return el;
}

describe("reveal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("scrolls the page to an element out of view, but never for one in the bar", () => {
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const inBar = below("nextbar");
    reveal(inBar, inBar);
    expect(scroll).not.toHaveBeenCalled();
    const inPanel = below("sheet-select");
    reveal(inPanel, inPanel);
    expect(scroll).toHaveBeenCalledOnce();
  });
});
