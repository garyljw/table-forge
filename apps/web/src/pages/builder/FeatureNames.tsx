import { useEffect, useRef, useState } from "react";
import { FEATURE_NAME_MAX, cleanFeatureName } from "@table-forge/core";
import type { FeatureChoiceKind } from "@table-forge/shared";
import { NUMBER_WORD } from "../builderLogic.js";

/** How long typing has to stop before the names are kept (leaving a box or pressing Enter keeps them at once). */
export const NAME_PAUSE = 1500;

const ORDINAL = ["First", "Second", "Third", "Fourth"] as const;

/**
 * The names an option asks the player to type. What is typed stays here until it is kept, so the sheet does not glow or say what changed
 * at every key.
 */
export function FeatureNames({ choice, option, names, duplicate, onNames }: { choice: FeatureChoiceKind; option: string; names: readonly string[]; duplicate: boolean; onNames: (names: string[]) => void }) {
  const [text, setText] = useState(() => [...names]);
  const sent = useRef(names.join("\n"));
  const stored = names.join("\n");
  // Changed from elsewhere (not by what was sent from here).
  useEffect(() => {
    if (stored === sent.current) return;
    sent.current = stored;
    setText(stored.split("\n"));
  }, [stored]);
  const send = () => {
    const clean = text.map((n) => cleanFeatureName(n.trim()).trim());
    if (clean.join("\n") === sent.current) return;
    sent.current = clean.join("\n");
    onNames(clean);
  };
  const latest = useRef(send);
  latest.current = send;
  useEffect(() => {
    const later = window.setTimeout(() => latest.current(), NAME_PAUSE);
    return () => window.clearTimeout(later);
  }, [text]);
  // Closed or switched away while still typing.
  useEffect(() => () => latest.current(), []);

  // An enemy's names are kinds of creature, asked for in those words.
  const kinds = choice === "favoredEnemy";
  const count = NUMBER_WORD[names.length];
  const one = names.length === 1;
  const legend = kinds ? `Which ${one ? "kind" : `${count} kinds`}? For example, ${one ? "gnolls" : "gnolls and orcs"}.` : `${option}: type ${one ? "its name" : "their names"}`;
  const label = (i: number) => (kinds ? (one ? "Kind" : `${ORDINAL[i]} kind`) : one ? "Name" : `Name ${i + 1}`);

  return (
    <fieldset className="feature-names">
      <legend>{legend}</legend>
      {text.map((value, i) => (
        <label key={i}>
          <span>{label(i)}</span>
          <input
            type="text"
            value={value}
            maxLength={FEATURE_NAME_MAX}
            autoComplete="off"
            onChange={(e) => setText(text.map((t, n) => (n === i ? e.target.value : t)))}
            onBlur={send}
            onKeyDown={(e) => e.key === "Enter" && send()}
          />
        </label>
      ))}
      {duplicate && (
        <p className="tool-problems" role="alert">
          {kinds ? `Choose ${count} different kinds.` : "Each name needs to be different."}
        </p>
      )}
    </fieldset>
  );
}
