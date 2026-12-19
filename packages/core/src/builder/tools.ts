import type { ToolCategory } from "@table-forge/shared";

const NOUNS: Record<ToolCategory, { one: string; many: string }> = {
  artisansTools: { one: "artisan's tool", many: "artisan's tools" },
  gamingSet: { one: "gaming set", many: "gaming sets" },
  musicalInstrument: { one: "musical instrument", many: "musical instruments" },
};

/**
 * The one wording of "N tools from these categories", used by the sheet and the "Why?" text.
 * One category: "1 gaming set", "2 types of artisan's tools". Several: the count is written once, then the nouns
 * ("1 artisan's tool or musical instrument", "2 artisan's tools or musical instruments").
 */
export function toolChoicePhrase(count: number, categories: readonly ToolCategory[]): string {
  const [only] = categories;
  if (categories.length === 1 && only === "artisansTools") return `${count} ${count === 1 ? "type of artisan's tools" : "types of artisan's tools"}`;
  const nouns = categories.map((c) => (count === 1 ? NOUNS[c].one : NOUNS[c].many));
  return `${count} ${nouns.join(" or ")}`;
}

/** "A", "A or B", "A, B or C". */
export function joinOr(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}
