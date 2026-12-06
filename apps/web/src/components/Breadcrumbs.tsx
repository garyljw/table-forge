import { Fragment, useState } from "react";
import { Link } from "wouter";
import { displayTrail, HOME_URL, pathOf, type Crumb } from "../lib/trail.js";

/** Renders the trail. Hidden on the home page when it is the only crumb. */
export function Breadcrumbs({
  trail,
  url,
  sections,
}: {
  trail: Crumb[];
  url: string;
  sections: Record<string, string>;
}) {
  const [expanded, setExpanded] = useState(false);
  const crumbs = displayTrail(trail, url, sections);
  if (crumbs.length <= 1 && pathOf(url) === HOME_URL) return null;
  const lastIndex = crumbs.length - 1;
  // On phones a long trail shows first … previous > current; the "…" button expands it.
  const collapsible = crumbs.length > 3 && !expanded;
  return (
    <nav
      className={`crumbs${collapsible ? " collapsed" : ""}`}
      aria-label="Breadcrumb"
    >
      <ol>
        {crumbs.map((c, i) => {
          const mid = i > 0 && i < lastIndex - 1;
          return (
            <Fragment key={`${i}-${c.url}`}>
              {i === 1 && collapsible && (
                <li className="crumb-gap">
                  <button
                    type="button"
                    className="crumb-more"
                    aria-label="Show full path"
                    onClick={() => setExpanded(true)}
                  >
                    …
                  </button>
                </li>
              )}
              <li className={mid ? "crumb-mid" : undefined}>
                {i === lastIndex ? (
                  <span aria-current="page">{c.title}</span>
                ) : (
                  <Link href={c.url}>{c.title}</Link>
                )}
              </li>
            </Fragment>
          );
        })}
      </ol>
    </nav>
  );
}
