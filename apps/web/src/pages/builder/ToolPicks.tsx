import { useId } from "react";
import { joinOr, skillName, toolChoicePhrase, type BuilderChoice, type CheckedChoice, type PickProblemReason } from "@table-forge/core";
import type { SkillKey } from "@table-forge/shared";
import { distinctTitles } from "../builderPicks.js";

const REASON_TEXT: Record<PickProblemReason, string> = {
  notAnOption: "is not one of the options",
  alreadyHave: "is already given to you, so pick another",
  pickedTwice: "is picked twice",
  notProficient: "needs proficiency first",
};

/** The label of an option or pick (a skill key reads as its name). */
const label = (c: BuilderChoice, value: string) => (c.kind === "skill" || (c.kind === "expertise" && value !== "thievesTools") ? skillName(value as SkillKey) : value === "thievesTools" ? "Thieves' tools" : value);

/** "choose 1 gaming set" for a category choice; a fixed list is named when it is short ("choose A, B or C"), else "choose 1 tool". */
export function toolPrompt(c: BuilderChoice): string {
  const list = () => (c.options.length <= 4 ? `${c.count > 1 ? `${c.count} of ` : ""}${joinOr(c.options.map((o) => label(c, o)))}` : `${c.count} ${c.count > 1 ? "tools" : "tool"}`);
  return `${c.ownerName}: choose ${c.categories ? toolChoicePhrase(c.count, c.categories) : list()}`;
}

/**
 * The picks for the tool choices of one step, shown inside that step's panel (its colour comes from the panel). Each choice is a
 * group of buttons: click to pick, click again to put back; with a single pick, clicking another swaps. Invalid picks stay on
 * screen, marked, so the player can see and fix them.
 */
export function ToolPicks({ choices, checked, onChange }: { choices: readonly BuilderChoice[]; checked: Readonly<Record<string, CheckedChoice>>; onChange: (choiceId: string, picks: string[]) => void }) {
  const titles = distinctTitles(choices, (c) => c.id, toolPrompt, (c) => `${toolPrompt(c)} (${c.sourceName})`);
  return (
    <>
      {choices.map((c) => (
        <ToolChoice key={c.id} title={titles.get(c.id)!} choice={c} checked={checked[c.id]} onChange={(p) => onChange(c.id, p)} />
      ))}
    </>
  );
}

function ToolChoice({ title, choice: c, checked, onChange }: { title: string; choice: BuilderChoice; checked: CheckedChoice | undefined; onChange: (picks: string[]) => void }) {
  const headId = useId();
  const picks = checked?.picks ?? [];
  const problems = checked?.problems ?? [];
  const bad = new Set(problems.map((p) => p.value));
  const full = picks.length >= c.count;
  const toggle = (v: string) => {
    if (picks.includes(v)) onChange(picks.filter((x) => x !== v));
    else if (!full) onChange([...picks, v]);
    else if (c.count === 1) onChange([v]);
  };
  // A stored pick that is not among the options still shows, so it can be seen and removed.
  const shown = [...c.options, ...picks.filter((p) => !c.options.includes(p))];
  return (
    <div className="tool-pick" role="group" aria-labelledby={headId} data-todo={`tool:${c.id}`} tabIndex={-1}>
      <h3 id={headId} className="b-step-title">
        {title}
      </h3>
      <p className="b-hint tool-count">
        {picks.length} of {c.count} picked{checked?.complete ? " ✓" : ""}
      </p>
      <div className="tool-options">
        {shown.map((v) => {
          const on = picks.includes(v);
          return (
            <button key={v} type="button" className={`b-btn tool-btn${bad.has(v) ? " is-bad" : ""}`} aria-pressed={on} disabled={!on && full && c.count > 1} onClick={() => toggle(v)}>
              {label(c, v)}
            </button>
          );
        })}
      </div>
      {problems.length > 0 && (
        <ul className="tool-problems" role="alert">
          {problems.map((p, i) => (
            <li key={i}>
              {label(c, p.value)} {REASON_TEXT[p.reason]}.
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
