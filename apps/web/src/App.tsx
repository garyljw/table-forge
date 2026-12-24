import { useEffect } from "react";
import { Link, Route, Switch, useLocation, useSearch } from "wouter";
import { getMe } from "./api/admin.js";
import { useApi } from "./hooks/useApi.js";
import { AdminBooksPage } from "./pages/AdminBooksPage.js";
import { Breadcrumbs } from "./components/Breadcrumbs.js";
import { useTrail } from "./hooks/useTrail.js";
import { PageTitleProvider, usePageTitle } from "./hooks/usePageTitle.js";
import { displayTrail, HOME_URL, PENDING_TITLE, pathOf, sectionLabelFor } from "./lib/trail.js";
import { MainNav, SECTION_LABELS } from "./components/MainNav.js";
import { ErrorBoundary } from "./components/ErrorBoundary.js";
import { BackgroundsPage } from "./pages/BackgroundsPage.js";
import { CharacterBuilderPage } from "./pages/CharacterBuilderPage.js";
import { ClassesPage } from "./pages/ClassesPage.js";
import { ConditionsPage } from "./pages/ConditionsPage.js";
import { CreditsPage } from "./pages/CreditsPage.js";
import { EquipmentPage } from "./pages/EquipmentPage.js";
import { FeatsPage } from "./pages/FeatsPage.js";
import {
  ArmorDetailPage,
  BackgroundDetailPage,
  ClassDetailPage,
  ItemDetailPage,
  ItemSetDetailPage,
  FeatDetailPage,
  MagicItemDetailPage,
  MonsterDetailPage,
  RollTableDetailPage,
  RuleChapterPage,
  RuleSectionDetailPage,
  SpeciesDetailPage,
  SpellDetailPage,
  WeaponDetailPage,
} from "./pages/DetailPages.js";
import { HomePage } from "./pages/HomePage.js";
import { MagicItemsPage } from "./pages/MagicItemsPage.js";
import { MonstersPage } from "./pages/MonstersPage.js";
import { RacesPage } from "./pages/RacesPage.js";
import { ReferencePage } from "./pages/ReferencePage.js";
import { RulebookPage } from "./pages/RulebookPage.js";
import { RollTablesPage } from "./pages/RollTablesPage.js";
import { RuleSectionsPage } from "./pages/RuleSectionsPage.js";
import { SpellbookPage } from "./pages/SpellbookPage.js";
import { SpellsPage } from "./pages/SpellsPage.js";

function NotFound() {
  usePageTitle("Page not found");
  return (
    <section>
      <h1>Page not found</h1>
      <p>
        <Link href="/">Back to the start</Link>
      </p>
    </section>
  );
}

function ScrollToTop() {
  const [location] = useLocation();
  const page = new URLSearchParams(useSearch()).get("page");
  // New page or new results page: start at the top. Credits links with a #hash scroll themselves.
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [location, page]);
  return null;
}

/** SRD 5.1 attribution (CC-BY-4.0). Shown on every page, so it lives in the shell. */
function Footer() {
  return (
    <footer className="site-footer">
      <p>
        This work includes material from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC,
        available at{" "}
        <a href="https://dnd.wizards.com/resources/systems-reference-document">
          https://dnd.wizards.com/resources/systems-reference-document
        </a>
        . The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License, available at{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/legalcode">
          https://creativecommons.org/licenses/by/4.0/legalcode
        </a>
        . Other sources and their licences are listed on the <Link href="/credits">credits page</Link>.
      </p>
    </footer>
  );
}

function Shell() {
  const [location] = useLocation();
  const search = useSearch();
  // Asked once on load. It also records that this person has signed in. The link is cosmetic: the server checks admin on every request.
  const me = useApi((signal) => getMe(signal), "me");
  const isAdmin = me.status === "ok" && me.data.isAdmin;
  const { trail, url } = useTrail(SECTION_LABELS);
  const shown = displayTrail(trail, url, SECTION_LABELS).at(-1)?.title;
  // A record still loading shows "…" in the crumbs; the tab title uses its section's name meanwhile.
  const currentTitle = shown === PENDING_TITLE ? sectionLabelFor(pathOf(url), SECTION_LABELS) : shown;
  useEffect(() => {
    document.title = currentTitle && pathOf(url) !== HOME_URL ? `${currentTitle} · table-forge` : "table-forge";
  }, [currentTitle, url]);
  return (
    <div className="app">
      <header className="site-header">
        <Link href="/" className="brand" data-trail-root="">
          table-forge
        </Link>
        <MainNav isAdmin={isAdmin} />
      </header>
      <main>
        <Breadcrumbs key={pathOf(url)} trail={trail} url={url} sections={SECTION_LABELS} />
        <ScrollToTop />
        <ErrorBoundary resetKey={`${location}?${search}`}>
          <Switch>
            <Route path="/" component={HomePage} />
            <Route path="/spells" component={SpellsPage} />
            <Route path="/spells/:id">{(p: { id: string }) => <SpellDetailPage id={p.id} />}</Route>
            <Route path="/monsters" component={MonstersPage} />
            <Route path="/monsters/:id">{(p: { id: string }) => <MonsterDetailPage id={p.id} />}</Route>
            <Route path="/builder/spells" component={SpellbookPage} />
            <Route path="/builder" component={CharacterBuilderPage} />
            <Route path="/classes" component={ClassesPage} />
            <Route path="/classes/:id">{(p: { id: string }) => <ClassDetailPage id={p.id} />}</Route>
            <Route path="/races" component={RacesPage} />
            <Route path="/races/:id">{(p: { id: string }) => <SpeciesDetailPage id={p.id} />}</Route>
            <Route path="/backgrounds" component={BackgroundsPage} />
            <Route path="/backgrounds/:id">{(p: { id: string }) => <BackgroundDetailPage id={p.id} />}</Route>
            <Route path="/feats" component={FeatsPage} />
            <Route path="/feats/:id">{(p: { id: string }) => <FeatDetailPage id={p.id} />}</Route>
            <Route path="/equipment" component={EquipmentPage} />
            <Route path="/equipment/weapons/:id">{(p: { id: string }) => <WeaponDetailPage id={p.id} />}</Route>
            <Route path="/equipment/gear/:id">{(p: { id: string }) => <ItemDetailPage id={p.id} />}</Route>
            <Route path="/equipment/packs/:id">{(p: { id: string }) => <ItemSetDetailPage id={p.id} />}</Route>
            <Route path="/equipment/armor/:id">{(p: { id: string }) => <ArmorDetailPage id={p.id} />}</Route>
            <Route path="/magic-items" component={MagicItemsPage} />
            <Route path="/magic-items/:id">{(p: { id: string }) => <MagicItemDetailPage id={p.id} />}</Route>
            <Route path="/roll-tables" component={RollTablesPage} />
            <Route path="/roll-tables/:id">{(p: { id: string }) => <RollTableDetailPage id={p.id} />}</Route>
            <Route path="/rulebook" component={RulebookPage} />
            <Route path="/rulebook/:id">{(p: { id: string }) => <RuleChapterPage id={p.id} />}</Route>
            <Route path="/reference" component={ReferencePage} />
            <Route path="/rules" component={RuleSectionsPage} />
            <Route path="/rules/:id">{(p: { id: string }) => <RuleSectionDetailPage id={p.id} />}</Route>
            <Route path="/conditions" component={ConditionsPage} />
            <Route path="/credits" component={CreditsPage} />
            <Route path="/admin/books" component={AdminBooksPage} />
            <Route component={NotFound} />
          </Switch>
        </ErrorBoundary>
      </main>
      <Footer />
    </div>
  );
}

export function App() {
  return (
    <PageTitleProvider>
      <Shell />
    </PageTitleProvider>
  );
}
