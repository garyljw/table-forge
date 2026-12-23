import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Coach } from "./Coach.js";

describe("the coach's height", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** A coach whose column is laid out from `top` to `bottom` of the window. */
  function setUp(column: { top: number; bottom: number }) {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ ...column }) as DOMRect);
    const view = render(
      <Coach id="c" hidden={false} sticky>
        x
      </Coach>,
    );
    return { ...view, height: () => view.container.querySelector<HTMLElement>(".coach-in")!.style.height };
  }

  it("is the part of its column that the window shows", () => {
    const h = window.innerHeight;
    const column = { top: 80, bottom: h + 500 };
    const { height } = setUp(column);
    expect(height()).toBe(`${h - 80}px`);
    // Scrolled to the foot of the page: the column starts above the window and ends inside it.
    Object.assign(column, { top: -300, bottom: h - 70 });
    act(() => void window.dispatchEvent(new Event("scroll")));
    expect(height()).toBe(`${h - 70}px`);
  });

  it("follows its column when that changes size, without sliding scrolled choices, and stops watching when it goes", () => {
    let resized = () => {};
    const watched: Element[] = [];
    const disconnect = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe = (el: Element) => watched.push(el);
        disconnect = disconnect;
      },
    );
    const h = window.innerHeight;
    const column = { top: -300, bottom: h - 70 };
    const { height, container, unmount } = setUp(column);
    expect(watched).toEqual([container.querySelector(".coach")]);
    column.bottom = h - 20;
    act(() => resized());
    expect(height()).toBe(`${h - 20}px`);
    // The choices are scrolled to their end: growing would slide them down, so it waits for a scroll of the page.
    const body = container.querySelector(".coach-in")!.appendChild(document.createElement("div"));
    body.className = "coach-body";
    Object.defineProperties(body, { scrollTop: { value: 200 }, scrollHeight: { value: 600 }, clientHeight: { value: 400 } });
    column.bottom = h;
    act(() => resized());
    expect(height()).toBe(`${h - 20}px`);
    column.bottom = h - 40;
    act(() => resized());
    expect(height()).toBe(`${h - 40}px`);
    column.bottom = h;
    act(() => void window.dispatchEvent(new Event("scroll")));
    expect(height()).toBe(`${h}px`);
    unmount();
    expect(disconnect).toHaveBeenCalled();
  });
});
