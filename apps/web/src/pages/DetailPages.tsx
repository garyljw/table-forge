import { useEffect } from "react";
import {
  getArmor,
  getBackground,
  getClass,
  getFeat,
  getItem,
  getItemSet,
  getMagicItem,
  getMonster,
  getRollTable,
  getRuleChapter,
  getRuleSection,
  getSpecies,
  getSpell,
  getWeapon,
} from "../api/rules.js";
import { ErrorNote, Loading } from "../components/States.js";
import { SourceLine } from "../components/SourceLine.js";
import { SpellCard } from "../components/SpellCard.js";
import { StatBlock } from "../components/StatBlock.js";
import { ClassView } from "../components/ClassView.js";
import { ArmorView, BackgroundView, FeatView, MagicItemView, SpeciesView, WeaponView } from "../components/OptionViews.js";
import { ItemSetView, ItemView } from "../components/ItemViews.js";
import { RuleChapterView } from "../components/RulebookViews.js";
import { RuleSectionView } from "../components/RuleSectionView.js";
import { RollTableView } from "../components/RollTableView.js";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { useApi, type ApiState } from "../hooks/useApi.js";

function DetailFrame<T extends { data: { name: string } }>({
  state,
  render,
}: {
  state: ApiState<T>;
  render: (data: T) => React.ReactNode;
}) {
  usePageTitle(state.status === "ok" ? state.data.data.name : null);
  return (
    <section>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && <ErrorNote message={state.notFound ? "That entry does not exist." : state.message} />}
      {state.status === "ok" && render(state.data)}
    </section>
  );
}

export { DetailFrame };

export function SpellDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getSpell(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <SpellCard spell={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function MonsterDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getMonster(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <StatBlock monster={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function ClassDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getClass(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <ClassView detail={r} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}


export function SpeciesDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getSpecies(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <SpeciesView detail={r} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function BackgroundDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getBackground(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <BackgroundView background={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function FeatDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getFeat(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <FeatView feat={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function WeaponDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getWeapon(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <WeaponView weapon={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function ArmorDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getArmor(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <ArmorView armor={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function MagicItemDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getMagicItem(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <MagicItemView item={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function RollTableDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getRollTable(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <RollTableView table={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function RuleSectionDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getRuleSection(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <RuleSectionView section={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function ItemDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getItem(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <ItemView item={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function ItemSetDetailPage({ id }: { id: string }) {
  const state = useApi((s) => getItemSet(id, s), id);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <ItemSetView set={r.data} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}

export function RuleChapterPage({ id }: { id: string }) {
  const state = useApi((s) => getRuleChapter(id, s), id);
  // A link from the rules search lands on `#<rule id>`; scroll there once the chapter has rendered,
  // and again whenever the hash changes while the chapter stays open.
  const loaded = state.status === "ok";
  useEffect(() => {
    if (!loaded) return;
    const scrollToHash = () => {
      const hash = window.location.hash.slice(1);
      if (!hash) return;
      let target = hash;
      try {
        target = decodeURIComponent(hash);
      } catch {
        // A malformed escape: use the text as written.
      }
      document.getElementById(target)?.scrollIntoView();
    };
    scrollToHash();
    window.addEventListener("hashchange", scrollToHash);
    return () => window.removeEventListener("hashchange", scrollToHash);
  }, [loaded, id]);
  return (
    <DetailFrame
      state={state}
      render={(r) => (
        <>
          <RuleChapterView detail={r} />
          <SourceLine document={r.document} />
        </>
      )}
    />
  );
}
