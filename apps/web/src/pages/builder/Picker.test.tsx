import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Unfold } from "./Picker.js";

// jsdom lays nothing out: an element is as tall as the `data-h` marks inside it add up to.
let slides: { keys: string[]; finish: () => void }[] = [];
beforeEach(() => {
  slides = [];
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return [...this.querySelectorAll<HTMLElement>("[data-h]")].reduce((sum, el) => sum + Number(el.dataset.h), 0);
  });
  HTMLElement.prototype.animate = function (keyframes) {
    const slide = { cancel() {}, onfinish: null as null | (() => void), oncancel: null };
    slides.push({ keys: (keyframes as { height: string }[]).map((k) => k.height), finish: () => act(() => slide.onfinish?.()) });
    return slide as unknown as Animation;
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as Partial<HTMLElement>).animate;
});

const part = (h: number) => <p data-h={h} />;
const picker = (open: boolean, inner: React.ReactNode, extra = 0) => (
  <Unfold>
    {open ? (
      <div>
        {part(100 + extra)}
        <Unfold>{inner}</Unfold>
      </div>
    ) : null}
  </Unfold>
);

describe("Unfold", () => {
  it("slides once to the full height when the one inside is already open, and closes from it", () => {
    const view = render(picker(false, part(40)));
    view.rerender(picker(true, part(40)));
    expect(slides.map((s) => s.keys)).toEqual([["0px", "140px"]]);
    slides[0]!.finish();
    view.rerender(picker(false, part(40)));
    expect(slides.map((s) => s.keys).slice(1)).toEqual([["140px", "0px"]]);
  });

  it("still slides one inside that opens or closes later", () => {
    const view = render(picker(false, null));
    view.rerender(picker(true, null));
    slides[0]!.finish();
    view.rerender(picker(true, part(40)));
    expect(slides.map((s) => s.keys)).toContainEqual(["0px", "40px"]);
  });

  it("follows a height change that happened while it was sliding", () => {
    const view = render(picker(false, null));
    view.rerender(picker(true, null));
    const inner = view.container.querySelector("[data-h]") as HTMLElement;
    inner.dataset.h = "130";
    slides[0]!.finish();
    expect(slides.at(-1)!.keys).toEqual(["100px", "130px"]);
  });
});
