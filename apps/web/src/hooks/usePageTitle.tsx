import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";

export type PublishedTitle = { path: string; title: string } | null;
type Ctx = { published: PublishedTitle; publish: (t: PublishedTitle) => void };

const TitleContext = createContext<Ctx>({ published: null, publish: () => {} });

export function PageTitleProvider({ children }: { children: React.ReactNode }) {
  const [published, publish] = useState<PublishedTitle>(null);
  const value = useMemo(() => ({ published, publish }), [published]);
  return <TitleContext.Provider value={value}>{children}</TitleContext.Provider>;
}

/** What the page has published as its title (read by the breadcrumb trail). */
export function usePublishedTitle(): PublishedTitle {
  return useContext(TitleContext).published;
}

/**
 * A page calls this with its title once it has one (null while loading, or on error / not found).
 * It is tied to the current path, and withdrawn when the page goes away.
 */
export function usePageTitle(title: string | null) {
  const { publish } = useContext(TitleContext);
  const [path] = useLocation();
  useEffect(() => {
    if (!title) return;
    publish({ path, title });
    return () => publish(null);
  }, [title, path, publish]);
}
