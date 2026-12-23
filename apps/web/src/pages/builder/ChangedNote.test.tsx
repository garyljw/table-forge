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

  it("fills four rows, the last counting what does not fit", () => {
    expect(lines(4)).toEqual(["Zz 1", "Zz 2", "Zz 3", "Zz 4"]);
    expect(lines(5)).toEqual(["Zz 1", "Zz 2", "Zz 3", "and 2 more, marked on the sheet"]);
  });

  it("fills two rows on a phone", () => {
    expect(lines(2, true)).toEqual(["Zz 1", "Zz 2"]);
    expect(lines(5, true)).toEqual(["Zz 1", "and 4 more, marked on the sheet"]);
  });

  it("says where changes will show, without reading it out, until there is one", () => {
    const { container, rerender } = render(<ChangedNote said={null} narrow={false} />);
    const held = container.querySelector("[aria-live] > *")!;
    expect(held.getAttribute("aria-hidden")).toBe("true");
    expect(held.textContent).toBe("What each change does to your sheet shows here.");
    rerender(<ChangedNote said={said(1)} narrow={false} />);
    expect(container.querySelector(".did-wait")).toBeNull();
    expect(container.querySelector("li")!.textContent!.trim()).toBe("Zz 1");
  });
});
