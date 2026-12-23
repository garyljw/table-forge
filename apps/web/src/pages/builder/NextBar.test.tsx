import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextBar } from "./NextBar.js";

describe("the foot of the coach", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("stays at its tallest within a step, and brings back the control it grows over", () => {
    let height = 80;
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(() => height);
    const scroll = vi.spyOn(window, "scrollBy").mockImplementation(() => {});
    const body = document.body.appendChild(document.createElement("div"));
    body.className = "coach-body";
    const pressed = body.appendChild(document.createElement("button"));
    pressed.getBoundingClientRect = () => ({ top: window.innerHeight + 10, bottom: window.innerHeight + 50 }) as DOMRect;
    const bar = (hold: string) => <NextBar items={[]} next="race" narrow={false} onShow={() => {}} onGo={() => {}} said={{ id: 1, hold: "class", lines: [{ key: "k", bold: "Zz", note: "" }] }} hold={hold} />;
    const { container, rerender } = render(bar("class"));
    const foot = () => container.querySelector<HTMLElement>(".nextbar")!.style.minHeight;
    expect(foot()).toBe("80px");
    expect(scroll).not.toHaveBeenCalled();
    // Pressed, though not focused (as a click leaves a button in Safari).
    fireEvent.pointerDown(pressed);
    height = 160;
    rerender(bar("class"));
    expect(foot()).toBe("160px");
    expect(scroll).toHaveBeenCalledOnce();
    height = 80;
    rerender(bar("class"));
    expect(foot()).toBe("160px");
    // Another step: what was said for the last one is not shown, so it cannot hold the foot open.
    rerender(bar("race"));
    expect(foot()).toBe("80px");
    expect(container.querySelector("li")).toBeNull();
  });
});
