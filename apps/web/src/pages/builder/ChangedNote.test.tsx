import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ChangedNote } from "./ChangedNote.js";

const said = (n: number) => ({ id: 1, hold: "a", lines: Array.from({ length: n }, (_, i) => ({ key: `k${i}`, bold: `Zz ${i + 1}`, note: "" })) });
const lines = (n: number, narrow = false) => {
  cleanup();
  const { container } = render(<ChangedNote said={said(n)} narrow={narrow} />);
  return [...container.querySelectorAll("li")].map((li) => li.textContent!.trim());
};

describe("the lines under what that changed", () => {
  afterEach(cleanup);

  it("shows four and counts the rest, but never counts just one", () => {
    expect(lines(5)).toEqual(["Zz 1", "Zz 2", "Zz 3", "Zz 4", "Zz 5"]);
    expect(lines(10)).toEqual(["Zz 1", "Zz 2", "Zz 3", "Zz 4", "and 6 more, marked on the sheet"]);
  });

  it("shows two on a phone", () => {
    expect(lines(3, true)).toEqual(["Zz 1", "Zz 2", "Zz 3"]);
    expect(lines(5, true)).toEqual(["Zz 1", "Zz 2", "and 3 more, marked on the sheet"]);
  });

  it("is an empty live region before there is anything to say", () => {
    const { container } = render(<ChangedNote said={null} narrow={false} />);
    expect(container.querySelector("[aria-live]")!.textContent).toBe("");
  });

  it("holds the lines' space with a line that is not read out, until there is something to say", () => {
    const { container, rerender } = render(<ChangedNote said={null} narrow={false} wait />);
    const held = container.querySelector(".did-in")!;
    expect(held.getAttribute("aria-hidden")).toBe("true");
    expect(held.textContent).toBe("What each change does to your sheet shows here.");
    rerender(<ChangedNote said={said(1)} narrow={false} wait />);
    expect(container.querySelectorAll(".did-in")).toHaveLength(1);
    expect(container.querySelector("li")!.textContent!.trim()).toBe("Zz 1");
  });
});
