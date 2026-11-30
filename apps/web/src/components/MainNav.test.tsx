import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { memoryLocation } from "wouter/memory-location";
import { Router } from "wouter";
import { afterEach, describe, expect, it } from "vitest";
import { MainNav } from "./MainNav.js";

afterEach(cleanup);

function setup(path = "/", isAdmin = false) {
  const { hook } = memoryLocation({ path });
  return render(
    <Router hook={hook}>
      <MainNav isAdmin={isAdmin} />
    </Router>,
  );
}

const btn = (name: string) => screen.getByRole("button", { name });

describe("MainNav", () => {
  it("renders direct links and the three group buttons", () => {
    setup();
    expect(screen.getByRole("link", { name: "Spells" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Monsters" })).toBeTruthy();
    for (const n of ["Characters", "Items", "Rules"]) expect(btn(n)).toBeTruthy();
  });

  it("opens and closes a group", () => {
    setup();
    const b = btn("Characters");
    expect(b.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("true");
    for (const n of ["Classes", "Races", "Backgrounds", "Feats"]) {
      expect(screen.getByRole("link", { name: n })).toBeTruthy();
    }
    fireEvent.click(b);
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("link", { name: "Classes" })).toBeNull();
  });

  it("opening one group closes another", () => {
    setup();
    fireEvent.click(btn("Characters"));
    fireEvent.click(btn("Items"));
    expect(btn("Characters").getAttribute("aria-expanded")).toBe("false");
    expect(btn("Items").getAttribute("aria-expanded")).toBe("true");
  });

  it("Escape closes and returns focus to the button", () => {
    setup();
    const b = btn("Items");
    fireEvent.click(b);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(b.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(b);
  });

  it("closes on outside click", () => {
    setup();
    fireEvent.click(btn("Items"));
    fireEvent.pointerDown(document.body);
    expect(btn("Items").getAttribute("aria-expanded")).toBe("false");
  });

  it("marks the group active for a child route", () => {
    setup("/feats/alert");
    expect(btn("Characters").className).toContain("active");
    expect(btn("Items").className).not.toContain("active");
    fireEvent.click(btn("Characters"));
    expect(screen.getByRole("link", { name: "Feats" }).getAttribute("aria-current")).toBe("page");
  });

  it("does not treat /rulebook as /rules", () => {
    setup("/rulebook");
    fireEvent.click(btn("Rules"));
    expect(screen.getByRole("link", { name: "Rules sections" }).getAttribute("aria-current")).toBeNull();
    expect(screen.getByRole("link", { name: "Rules" }).getAttribute("aria-current")).toBe("page");
  });

  it("shows Book owners only for admins", () => {
    setup();
    expect(screen.queryAllByRole("link", { name: "Book owners", hidden: true })).toHaveLength(0);
    cleanup();
    setup("/", true);
    expect(screen.queryAllByRole("link", { name: "Book owners", hidden: true }).length).toBeGreaterThan(0);
  });

  it("closes when the current page's link is chosen", () => {
    setup("/feats");
    fireEvent.click(btn("Characters"));
    fireEvent.click(screen.getByRole("link", { name: "Feats" }));
    expect(btn("Characters").getAttribute("aria-expanded")).toBe("false");
  });

  it("lights the Rules button for phone-only extras", () => {
    setup("/credits");
    expect(btn("Rules").className).toContain("active-extra");
    expect(btn("Characters").className).not.toContain("active");
  });

  it("closes when keyboard focus leaves the nav", () => {
    render(
      <>
        <button type="button">outside</button>
        <Router hook={memoryLocation({ path: "/" }).hook}>
          <MainNav isAdmin={false} />
        </Router>
      </>,
    );
    fireEvent.click(btn("Items"));
    fireEvent.blur(btn("Items"), { relatedTarget: screen.getByRole("button", { name: "outside" }) });
    expect(btn("Items").getAttribute("aria-expanded")).toBe("false");
  });
});
