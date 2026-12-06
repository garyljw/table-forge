import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { afterEach, describe, expect, it } from "vitest";
import { Breadcrumbs } from "./Breadcrumbs.js";

afterEach(cleanup);
const sections = { "/classes": "Classes" };

function setup(url: string, trail: { url: string; title?: string }[]) {
  const { hook, history } = memoryLocation({ path: url, record: true });
  render(
    <Router hook={hook}>
      <Breadcrumbs trail={trail} url={url} sections={sections} />
    </Router>,
  );
  return history!;
}

describe("Breadcrumbs", () => {
  it("shows the trail with the current page unlinked", () => {
    setup("/spells/fireball", [{ url: "/classes" }, { url: "/classes/fighter", title: "Fighter" }, { url: "/spells/fireball", title: "Fireball" }]);
    expect(screen.getByRole("navigation", { name: "Breadcrumb" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Fighter" }).getAttribute("href")).toBe("/classes/fighter");
    expect(screen.getByText("Fireball").getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: "Fireball" })).toBeNull();
  });

  it("derives crumbs from the URL on a fresh tab", () => {
    setup("/classes/fighter", [{ url: "/classes/fighter" }]);
    expect(screen.getByRole("link", { name: "Home" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Classes" })).toBeTruthy();
    expect(screen.getByText("\u2026").getAttribute("aria-current")).toBe("page");
  });

  it("is hidden on the home page", () => {
    setup("/", [{ url: "/" }]);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("navigates to a crumb's exact URL, including its query", () => {
    const history = setup("/classes/fighter", [{ url: "/builder?class=fighter" }, { url: "/classes/fighter", title: "Fighter" }]);
    fireEvent.click(screen.getByRole("link", { name: "Builder" }));
    expect(history[history.length - 1]).toBe("/builder?class=fighter");
  });

  it("collapses long trails behind a button that expands them", () => {
    setup("/e", ["/a", "/b", "/c", "/d", "/e"].map((u) => ({ url: u, title: u.slice(1).toUpperCase() })));
    fireEvent.click(screen.getByRole("button", { name: "Show full path" }));
    expect(screen.getByRole("link", { name: "B" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show full path" })).toBeNull();
  });
});
