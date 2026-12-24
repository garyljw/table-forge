import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { forgetRulesTexts, useFetchAhead, useRulesText } from "./rulesText.js";
import { settle } from "./settle.js";

/** Requests that are answered by hand. */
function server() {
  const sent: { key: string; answer: (text: string) => Promise<void>; fail: () => Promise<void> }[] = [];
  const source = (key: string) => ({
    key,
    load: () =>
      new Promise<string>((resolve, reject) => {
        sent.push({ key, answer: (t) => act(async () => resolve(t)), fail: () => act(async () => reject(new Error("zz"))) });
      }),
  });
  return { sent, source, keys: () => sent.map((s) => s.key) };
}
type Source = ReturnType<ReturnType<typeof server>["source"]>;

function Text({ source }: { source: Source }) {
  const state = useRulesText(source);
  return <p>{state.status === "ok" ? state.data : state.status}</p>;
}

function Line({ source, listed = true }: { source: Source; listed?: boolean }) {
  return <button {...useFetchAhead(source, listed)}>{source.key}</button>;
}

const settled = () => act(() => vi.advanceTimersByTimeAsync(700));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  forgetRulesTexts();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("rules texts", () => {
  it("are there on the first render when opened again, with no second request and nothing stored", async () => {
    const stored = vi.fn();
    vi.stubGlobal("localStorage", { setItem: stored, getItem: () => null });
    vi.stubGlobal("sessionStorage", { setItem: stored, getItem: () => null });
    const s = server();
    const first = render(<Text source={s.source("zz_one")} />);
    expect(first.container.textContent).toBe("loading");
    await s.sent[0]!.answer("Zorp words");
    expect(first.container.textContent).toBe("Zorp words");
    first.unmount();
    expect(render(<Text source={s.source("zz_one")} />).container.textContent).toBe("Zorp words");
    expect(s.keys()).toEqual(["zz_one"]);
    expect(stored).not.toHaveBeenCalled();
  });

  it("are asked for again after a failure", async () => {
    const s = server();
    const first = render(<Text source={s.source("zz_one")} />);
    await s.sent[0]!.fail();
    expect(first.container.textContent).toBe("error");
    first.unmount();
    const second = render(<Text source={s.source("zz_one")} />);
    expect(second.container.textContent).toBe("loading");
    await s.sent[1]!.answer("Zorp words");
    expect(second.container.textContent).toBe("Zorp words");
  });

  it("are fetched ahead after a wait, three at a time, once each", async () => {
    const s = server();
    render(
      <>
        {["zz_a", "zz_a", "zz_b", "zz_c", "zz_d", "zz_e"].map((k, i) => (
          <Line key={i} source={s.source(k)} />
        ))}
        <Line source={s.source("zz_preview")} listed={false} />
      </>,
    );
    expect(s.keys()).toEqual([]);
    await settled();
    expect(s.keys()).toEqual(["zz_a", "zz_b", "zz_c"]);
    await s.sent[0]!.answer("a");
    expect(s.keys()).toEqual(["zz_a", "zz_b", "zz_c", "zz_d"]);
    await s.sent[1]!.fail();
    expect(s.keys()).toEqual(["zz_a", "zz_b", "zz_c", "zz_d", "zz_e"]);
  });

  it("are fetched at once when a line is reached for, once, and not at all for a line no longer listed", async () => {
    const s = server();
    const view = render(<Line source={s.source("zz_a")} />);
    const button = screen.getByRole("button");
    fireEvent.pointerEnter(button);
    fireEvent.focus(button);
    fireEvent.pointerDown(button);
    await settled();
    expect(s.keys()).toEqual(["zz_a"]);
    view.rerender(<Line key="b" source={s.source("zz_b")} />);
    view.unmount();
    await settled();
    expect(s.keys()).toEqual(["zz_a"]);
  });
});

describe("a swap to a text that has not arrived", () => {
  // The shared box is 300px before the swap and 100px after it, while the new text is missing.
  function swap() {
    const view = render(
      <div className="cb-sheet">
        <div id="shared">
          <div id="old">
            <div className="fold o">
              <div>
                <div>old</div>
              </div>
            </div>
          </div>
          <div id="new">
            <button>new</button>
            <div className="fold">
              <div />
            </div>
          </div>
        </div>
      </div>,
    );
    const at = (id: string) => view.container.querySelector<HTMLElement>(`#${id}`)!;
    const shared = at("shared");
    let height = 300;
    shared.getBoundingClientRect = () => ({ height: shared.style.height ? parseFloat(shared.style.height) : height }) as DOMRect;
    settle(screen.getByRole("button"), () => {
      height = 100;
      at("old").querySelector(".fold")!.className = "fold";
      at("new").querySelector(".fold")!.className = "fold o";
      at("new").querySelector(".fold > div")!.innerHTML = "<div><p data-loading>loading</p></div>";
    });
    return { shared, text: () => at("new").querySelector("p")! };
  }

  it("holds the height until it does", async () => {
    const { shared, text } = swap();
    expect(shared.style.height).toBe("300px");
    // As React does for a failure: the same element, without the mark.
    await act(async () => void text().removeAttribute("data-loading"));
    expect(shared.style.height).toBe("");
  });

  it("lets go after two seconds if it never does", async () => {
    const { shared } = swap();
    await act(() => vi.advanceTimersByTimeAsync(2100));
    expect(shared.style.height).toBe("");
    expect(shared.style.overflow).toBe("");
  });
});
