import type { ReactNode } from "react";

export const Prompt = ({ children }: { children: ReactNode }) => <span className="b-quiet">{children}</span>;

export const Meaning = ({ meaning, from }: { meaning: string; from?: string }) => (
  <>
    <p>{meaning}</p>
    {from && <p className="b-quiet">From: {from}</p>}
  </>
);
