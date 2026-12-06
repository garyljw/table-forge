import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "wouter";

type NavItem = { href: string; label: string };
type NavGroup = { id: string; label: string; items: NavItem[] };

const DIRECT: NavItem[] = [
  { href: "/spells", label: "Spells" },
  { href: "/monsters", label: "Monsters" },
];

const GROUPS: NavGroup[] = [
  {
    id: "characters",
    label: "Characters",
    items: [
      { href: "/builder", label: "Character builder" },
      { href: "/classes", label: "Classes" },
      { href: "/races", label: "Races" },
      { href: "/backgrounds", label: "Backgrounds" },
      { href: "/feats", label: "Feats" },
    ],
  },
  {
    id: "items",
    label: "Items",
    items: [
      { href: "/equipment", label: "Equipment" },
      { href: "/magic-items", label: "Magic items" },
    ],
  },
  {
    id: "rules",
    label: "Rules",
    items: [
      { href: "/rulebook", label: "Rules" },
      { href: "/rules", label: "Rules sections" },
      { href: "/reference", label: "Reference" },
      { href: "/conditions", label: "Conditions" },
      { href: "/roll-tables", label: "Roll tables" },
    ],
  },
];

const CREDITS: NavItem = { href: "/credits", label: "Credits" };
const BOOK_OWNERS: NavItem = { href: "/admin/books", label: "Book owners" };

/** Path -> label for every section in the nav: the one source the breadcrumbs use for names. */
export const SECTION_LABELS: Record<string, string> = Object.fromEntries(
  [...DIRECT, ...GROUPS.flatMap((g) => g.items), CREDITS, BOOK_OWNERS].map((i) => [i.href, i.label]),
);

function isActive(location: string, href: string): boolean {
  return location === href || location.startsWith(`${href}/`);
}

function NavLink({ href, label, className }: NavItem & { className?: string }) {
  const [location] = useLocation();
  const active = isActive(location, href);
  const classes = [className, active ? "active" : ""].filter(Boolean).join(" ") || undefined;
  return (
    <Link href={href} data-trail-root="" aria-current={active ? "page" : undefined} className={classes}>
      {label}
    </Link>
  );
}

function NavMenu({
  group,
  open,
  onToggle,
  buttonRef,
  extra,
}: {
  group: NavGroup;
  open: boolean;
  onToggle: () => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
  extra: NavItem[];
}) {
  const [location] = useLocation();
  const panelId = useId();
  const active = group.items.some((i) => isActive(location, i.href));
  // On phones the extras live inside this panel, so the button lights up for them too (desktop CSS ignores this).
  const activeExtra = !active && extra.some((i) => isActive(location, i.href));
  return (
    <div className="nav-group">
      <button
        type="button"
        ref={buttonRef}
        className={`nav-button${active ? " active" : ""}${activeExtra ? " active-extra" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        {group.label}
        <span className="nav-caret" aria-hidden="true" />
      </button>
      <div id={panelId} className="nav-panel" hidden={!open}>
        {group.items.map((i) => (
          <NavLink key={i.href} {...i} />
        ))}
        {extra.map((i) => (
          <NavLink key={i.href} {...i} className="phone-only" />
        ))}
      </div>
    </div>
  );
}

export function MainNav({ isAdmin }: { isAdmin: boolean }) {
  const [location] = useLocation();
  const [openId, setOpenId] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement | null>());

  // Any route change closes the open menu.
  useEffect(() => {
    setOpenId(null);
  }, [location]);

  useEffect(() => {
    if (openId === null) return;
    const onPointerDown = (e: Event) => {
      if (navRef.current && e.target instanceof Node && !navRef.current.contains(e.target)) setOpenId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      buttons.current.get(openId)?.focus();
      setOpenId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openId]);

  const trailing = isAdmin ? [CREDITS, BOOK_OWNERS] : [CREDITS];

  return (
    <nav
      className="main-nav"
      aria-label="Main"
      ref={navRef}
      onClick={(e) => {
        // Choosing a link always closes the menu, even when it is the page already shown.
        if (e.target instanceof Element && e.target.closest("a")) setOpenId(null);
      }}
      onBlur={(e) => {
        // Keyboard focus moved outside the nav.
        if (e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) setOpenId(null);
      }}
    >
      {DIRECT.map((n) => (
        <NavLink key={n.href} {...n} />
      ))}
      {GROUPS.map((g) => (
        <NavMenu
          key={g.id}
          group={g}
          open={openId === g.id}
          onToggle={() => setOpenId(openId === g.id ? null : g.id)}
          buttonRef={(el) => {
            buttons.current.set(g.id, el);
          }}
          extra={g.id === "rules" ? trailing : []}
        />
      ))}
      <div className="nav-trailing">
        {trailing.map((n) => (
          <NavLink key={n.href} {...n} />
        ))}
      </div>
    </nav>
  );
}
