// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useCrumbsBeside } from "./useCrumbsBeside.js";

// jsdom has no layout, so each element says how wide it is: `data-w` on one line, and nothing to spare once it has shrunk.
function Harness({ room, alert = false, restart = false }: { room: number; alert?: boolean; restart?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  useCrumbsBeside(root, top);
  return (
    <main>
      <nav className="crumbs">
        <ol>
          <li data-w="100">Home</li>
          <li data-w="100">Zorp</li>
        </ol>
      </nav>
      <div ref={root} className="cb">
        <div className="sheet" data-room={room}>
          <div ref={top}>
            {alert && <p className="builder-note">Zorp alert</p>}
            <p data-w="300">Zorp line</p>
            {restart && <button data-w="200">Zorp again</button>}
          </div>
        </div>
      </div>
    </main>
  );
}

/** What a real ResizeObserver does when something changes size. */
let resize = () => {};

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(seen: () => void) {
        resize = () => act(seen);
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    const natural = Number(this.dataset.w ?? 0);
    return this.style.width === "max-content" ? natural : Math.min(natural, 10);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function (this: Element) {
    return Number((this as HTMLElement).dataset.room ?? 0);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const beside = () => [".cb", ".crumbs"].map((s) => document.querySelector(s)!.classList.contains("beside"));

describe("sharing the breadcrumb row", () => {
  it("measures the widths on one line, so it stacks again when the room goes or something is added", async () => {
    const { rerender } = render(<Harness room={600} />);
    expect(beside()).toEqual([true, true]);
    rerender(<Harness room={450} />);
    resize();
    expect(beside()).toEqual([false, false]);
    rerender(<Harness room={600} />);
    resize();
    expect(beside()).toEqual([true, true]);
    rerender(<Harness room={600} restart />);
    await waitFor(() => expect(beside()).toEqual([false, false]));
  });

  it("never shares it while the alert shows", async () => {
    const { rerender } = render(<Harness room={2000} alert />);
    expect(beside()).toEqual([false, false]);
    rerender(<Harness room={2000} />);
    await waitFor(() => expect(beside()).toEqual([true, true]));
  });

  it("asks for a fresh fit when it changes, and only then", () => {
    const resized = vi.fn();
    window.addEventListener("resize", resized);
    const { rerender } = render(<Harness room={600} />);
    expect(resized).toHaveBeenCalledTimes(1);
    rerender(<Harness room={600} />);
    resize();
    expect(resized).toHaveBeenCalledTimes(1);
    rerender(<Harness room={450} />);
    resize();
    expect(resized).toHaveBeenCalledTimes(2);
    window.removeEventListener("resize", resized);
  });
});
