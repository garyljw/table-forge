import { useLayoutEffect, type RefObject } from "react";

/** From this width the small top line may share the breadcrumb's row. */
const SHARE_QUERY = "(min-width: 1181px)";

/** The width each would take on one line. Flex items shrink to fit, so their laid-out width always seems to fit. */
const widths = (els: Iterable<Element>) =>
  [...els].map((e) => {
    const { style, offsetWidth } = e as HTMLElement;
    const { width, flex } = style;
    style.width = "max-content";
    style.flex = "none";
    const natural = (e as HTMLElement).offsetWidth;
    style.width = width;
    style.flex = flex;
    return natural || offsetWidth;
  });
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

/**
 * Lets the top line sit on the breadcrumb's row, so the sheet starts higher, but only when both really fit there.
 * A trail can be any length, so both are measured; `--crumbs` is the room the trail takes.
 */
export function useCrumbsBeside(root: RefObject<HTMLDivElement | null>, top: RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const cb = root.current;
    const line = top.current;
    const crumbs = cb?.closest("main")?.querySelector<HTMLElement>(":scope > .crumbs");
    if (!cb || !line || !crumbs || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const gap = parseFloat(getComputedStyle(line).columnGap) || 0;
      const trail = sum(widths(crumbs.querySelectorAll("li"))) + (parseFloat(getComputedStyle(crumbs).paddingLeft) || 0);
      // A notice that takes a line of its own does not count, nor does the spacer.
      const items = widths([...line.children].filter((c) => !c.matches(".cb-space, .builder-note")));
      const need = trail + sum(items) + gap * items.length;
      const style = getComputedStyle(line.parentElement!);
      const room = line.parentElement!.clientWidth - (parseFloat(style.paddingRight) || 0);
      // The alert about not keeping the character needs a line to itself, so the row is not shared while it shows.
      const beside = window.matchMedia(SHARE_QUERY).matches && !line.querySelector(".builder-note") && need <= room;
      const flipped = cb.classList.contains("beside") !== beside;
      cb.classList.toggle("beside", beside);
      crumbs.classList.toggle("beside", beside);
      // The trail starts at the page edge and the line at the sheet's, so take off the sheet's own padding.
      cb.style.setProperty("--crumbs", `${Math.max(0, Math.ceil(trail - (parseFloat(style.paddingLeft) || 0)))}px`);
      // The sheet (and the coach beside it) moves up or down with this, so whatever measures the window must look again.
      if (flipped) window.dispatchEvent(new Event("resize"));
    };
    const sizes = new ResizeObserver(fit);
    const observeSizes = () => {
      for (const el of [line, crumbs, ...line.children, ...crumbs.querySelectorAll("li")]) sizes.observe(el);
    };
    // Size changes are not the whole story: a new trail, or something arriving on the top line (the alert too), must be measured as well.
    const changes = new MutationObserver(() => {
      observeSizes();
      fit();
    });
    changes.observe(line, { childList: true });
    changes.observe(crumbs, { childList: true, subtree: true, characterData: true });
    // React rewrites the builder's classes (hiding the coach, say), which drops `beside`.
    changes.observe(cb, { attributes: true, attributeFilter: ["class"] });
    observeSizes();
    fit();
    window.addEventListener("resize", fit);
    return () => {
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener("resize", fit);
      crumbs.classList.remove("beside");
    };
    // Set up once: the builder, its top line and the trail all stay for as long as the page does.
  }, [root, top]);
}
