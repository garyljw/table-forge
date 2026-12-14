import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeAllPopups } from "./Popup.js";
import { Why } from "./Why.js";
import { Box } from "./parts.js";

afterEach(() => {
  cleanup();
  closeAllPopups();
  vi.restoreAllMocks();
});

const setup = () => {
  render(
    <div>
      <Why about="about things">
        <a href="/one">First link</a> <a href="/two">Last link</a>
      </Why>
      <button type="button">After</button>
    </div>,
  );
  const opener = screen.getByRole("button", { name: "Why? about things" });
  opener.focus();
  fireEvent.click(opener);
  return opener;
};
const popup = () => document.querySelector(".ab-pop");

describe("pop-up keyboard order", () => {
  it("Tab from the opener moves into the pop-up's first link", () => {
    const opener = setup();
    fireEvent.keyDown(opener, { key: "Tab" });
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "First link" }));
    expect(popup()).not.toBeNull();
  });

  it("Tab past the last link closes it and lands on the element after the opener", () => {
    const opener = setup();
    fireEvent.keyDown(opener, { key: "Tab" });
    const last = screen.getByRole("link", { name: "Last link" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" }));
  });

  it("Shift+Tab from the first link goes back to the opener and keeps the pop-up open", () => {
    const opener = setup();
    const first = screen.getByRole("link", { name: "First link" });
    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(opener);
    expect(popup()).not.toBeNull();
  });

  it("focus leaving both the opener and the pop-up closes it; Escape from a link returns focus to the opener", () => {
    const opener = setup();
    const first = screen.getByRole("link", { name: "First link" });
    first.focus();
    expect(popup()).not.toBeNull();
    fireEvent.keyDown(first, { key: "Escape" });
    expect(popup()).toBeNull();
    expect(document.activeElement).toBe(opener);
    fireEvent.click(opener);
    act(() => screen.getByRole("button", { name: "After" }).focus());
    expect(popup()).toBeNull();
  });

  it("Tab past the last link when the opener is not in the tab order just closes it, without moving focus elsewhere", () => {
    render(
      <div>
        <button type="button">Before</button>
        <Why about="about things">
          <a href="/one">Only link</a>
        </Why>
      </div>,
    );
    const opener = screen.getByRole("button", { name: "Why? about things" });
    fireEvent.click(opener);
    opener.hidden = true; // no longer tabbable
    const link = screen.getByRole("link", { name: "Only link" });
    link.focus();
    const notPrevented = fireEvent.keyDown(link, { key: "Tab" });
    expect(popup()).toBeNull();
    expect(notPrevented).toBe(true);
    expect(document.activeElement).not.toBe(screen.getByRole("button", { name: "Before" }));
  });
});

describe("explaining a box by clicking it", () => {
  it("does nothing while text is selected, and opens when it is not", () => {
    render(
      <Box title="Hit die" entry={{ key: "hitDie", label: "Hit die", text: "d10", tags: [], explain: "Hit die d10." } as never}>
        d10
      </Box>,
    );
    const box = screen.getByRole("region", { name: "Hit die" });
    vi.spyOn(window, "getSelection").mockReturnValue({ toString: () => "d1" } as Selection);
    fireEvent.click(box);
    expect(popup()).toBeNull();
    vi.restoreAllMocks();
    fireEvent.click(box);
    expect(popup()).not.toBeNull();
  });
});
