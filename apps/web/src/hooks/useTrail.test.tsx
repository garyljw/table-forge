import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Link, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PageTitleProvider, usePageTitle } from "./usePageTitle.js";
import { DetailFrame } from "../pages/DetailPages.js";
import { useTrail } from "./useTrail.js";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

function Probe() {
  const { trail } = useTrail({ "/spells": "Spells" });
  return <output data-testid="t">{trail.map((c) => c.url).join(" | ")}</output>;
}
function Page() {
  usePageTitle(null);
  return (
    <>
      <Link href="/spells" data-trail-root="">Spells</Link>
      <Link href="/spells/x">Detail</Link>
      <Link href="/spells" target="_blank" data-trail-root="">New tab</Link>
    </>
  );
}
function setup(path: string) {
  const { hook } = memoryLocation({ path });
  render(
    <Router hook={hook}>
      <PageTitleProvider>
        <Probe />
        <Page />
      </PageTitleProvider>
    </Router>,
  );
}
const out = () => screen.getByTestId("t").textContent;

describe("useTrail root links", () => {
  it("a root click resets the trail", () => {
    setup("/spells/x");
    fireEvent.click(screen.getByText("Detail"));
    fireEvent.click(screen.getByText("Spells"));
    expect(out()).toBe("/ | /spells");
  });
  it("modified clicks do not reset", () => {
    setup("/a");
    fireEvent.click(screen.getByText("Spells"), { ctrlKey: true });
    fireEvent.click(screen.getByText("Detail"));
    expect(out()).toContain("/a");
  });
  it("a target=_blank root link does not count", () => {
    setup("/a");
    fireEvent.click(screen.getByText("New tab"));
    fireEvent.click(screen.getByText("Detail"));
    expect(out()).toBe("/ | /a | /spells | /spells/x");
  });
  it("drops a stored trail that does not contain this page", () => {
    sessionStorage.setItem("table-forge.trail", JSON.stringify([{ url: "/" }, { url: "/spells" }]));
    setup("/monsters");
    expect(out()).toBe("/ | /monsters");
  });
  it("keeps a stored trail on reload of a page in it", () => {
    sessionStorage.setItem("table-forge.trail", JSON.stringify([{ url: "/" }, { url: "/spells" }, { url: "/spells/x" }]));
    setup("/spells/x");
    expect(out()).toBe("/ | /spells | /spells/x");
  });
  it("ignores malformed stored trails", () => {
    sessionStorage.setItem("table-forge.trail", JSON.stringify([{ url: 5 }, null, { url: "/x", title: 3 }]));
    setup("/spells/x");
    expect(out()).toBe("/ | /spells | /spells/x");
  });
  it("clicking a root link for the current page does not poison the next navigation", () => {
    setup("/spells");
    fireEvent.click(screen.getByText("Spells"));
    fireEvent.click(screen.getByText("Detail"));
    expect(out()).toBe("/ | /spells | /spells/x");
  });
});

describe("DetailFrame title", () => {
  function titled(state: Parameters<typeof DetailFrame>[0]["state"]) {
    const { hook } = memoryLocation({ path: "/spells/x" });
    const spy = vi.fn();
    function Show() {
      const { trail } = useTrail({});
      spy(trail.at(-1)?.title);
      return null;
    }
    render(
      <Router hook={hook}>
        <PageTitleProvider>
          <Show />
          <DetailFrame state={state} render={() => <p>ok</p>} />
        </PageTitleProvider>
      </Router>,
    );
    return spy;
  }
  it("sets the title when loaded", () => {
    const spy = titled({ status: "ok", data: { data: { name: "Fireball" } } } as never);
    act(() => {});
    expect(spy).toHaveBeenLastCalledWith("Fireball");
  });
  it("does not set a title on error or loading", () => {
    const spy = titled({ status: "error", message: "x", notFound: true } as never);
    expect(spy.mock.calls.every((c) => c[0] === "X")).toBe(true);
    cleanup();
    const spy2 = titled({ status: "loading" } as never);
    expect(spy2.mock.calls.every((c) => c[0] === "X")).toBe(true);
  });
});
