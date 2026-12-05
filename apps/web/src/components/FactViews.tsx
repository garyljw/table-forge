import type { ClassFact, SpeciesFact } from "@table-forge/shared";
import { analyseClassAbilities, describeClassFact, describeSpeciesFact } from "@table-forge/core";

const MAX_LEVEL = 3;

/** Class facts for levels 1-3, and (for a base class) the abilities the analysis says it relies on. Renders nothing without facts. */
export function ClassFacts({ facts, savingThrows, isSubclass }: { facts: readonly ClassFact[] | undefined; savingThrows: readonly string[]; isSubclass: boolean }) {
  if (!facts || facts.length === 0) return null;
  const shown = facts.filter((f) => f.level <= MAX_LEVEL);
  const top = isSubclass ? [] : analyseClassAbilities({ facts, savingThrows, maxLevel: MAX_LEVEL }).slice(0, 3);
  return (
    <>
      {top.length > 0 && (
        <>
          <h2>Abilities this class relies on</h2>
          <ol className="fact-list">
            {top.map((e) => (
              <li key={e.ability}>
                <strong>{e.ability.charAt(0).toUpperCase() + e.ability.slice(1)}</strong> ({e.weight})
                <ul>
                  {e.reasons.map((r, i) => (
                    <li key={i} className="muted">
                      {r.label} ({r.weight})
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </>
      )}
      {shown.length > 0 && (
        <>
          <h2>Facts (levels 1–{MAX_LEVEL})</h2>
          <ul className="fact-list">
            {shown.map((f, i) => (
              <li key={i}>
                {describeClassFact(f)} <span className="muted">level {f.level}, {f.source.name}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

/** A species' ability score increase facts. Renders nothing without facts. */
export function SpeciesFacts({ facts }: { facts: readonly SpeciesFact[] | undefined }) {
  if (!facts || facts.length === 0) return null;
  return (
    <>
      <h2>Ability score increases</h2>
      <ul className="fact-list">
        {facts.map((f, i) => (
          <li key={i}>
            {describeSpeciesFact(f)} <span className="muted">{f.source.name}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
