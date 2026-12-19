import type { ToolCategory } from "@table-forge/shared";

/**
 * Names only, from the SRD 5.1 (CC-BY-4.0): the tools a player may pick from when a class, race or background says
 * "one type of artisan's tools", "one gaming set" or "one musical instrument". No descriptions or prices.
 * The SRD lists only two gaming sets; a book may have more, but the builder offers only what the SRD names.
 */
export const TOOLS_BY_CATEGORY: Record<ToolCategory, readonly string[]> = {
  artisansTools: [
    "Alchemist's supplies",
    "Brewer's supplies",
    "Calligrapher's supplies",
    "Carpenter's tools",
    "Cartographer's tools",
    "Cobbler's tools",
    "Cook's utensils",
    "Glassblower's tools",
    "Jeweler's tools",
    "Leatherworker's tools",
    "Mason's tools",
    "Painter's supplies",
    "Potter's tools",
    "Smith's tools",
    "Tinker's tools",
    "Weaver's tools",
    "Woodcarver's tools",
  ],
  gamingSet: ["Dice set", "Playing card set"],
  musicalInstrument: ["Bagpipes", "Drum", "Dulcimer", "Flute", "Lute", "Lyre", "Horn", "Pan flute", "Shawm", "Viol"],
};

/** The SRD 5.1 languages (CC-BY-4.0), names only. */
export const LANGUAGES: readonly { name: string; kind: "standard" | "exotic" }[] = [
  ...["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc"].map((name) => ({ name, kind: "standard" as const })),
  ...["Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"].map((name) => ({ name, kind: "exotic" as const })),
];
