import type { AbilityKey, SkillKey } from "@table-forge/shared";

/** One plain sentence per skill for a complete beginner: what it is used for at the table. */
export const SKILL_HINTS: Record<SkillKey, string> = {
  acrobatics: "Staying on your feet: balancing on a ledge, tumbling past an enemy, or swinging across a gap.",
  animalHandling: "Calming a spooked horse, befriending a wild animal, or guessing what a beast is about to do.",
  arcana: "Knowing about magic: spotting a spell's effect, magic items, glowing runes and other planes.",
  athletics: "Raw muscle: climbing a wall, swimming a river, jumping a pit or shoving a door open.",
  deception: "Lying convincingly: bluffing a guard, wearing a disguise or keeping a straight face.",
  history: "Remembering the past: old wars, famous kings, ancient ruins and who built what.",
  insight: "Reading people: telling when someone is lying or hiding something.",
  intimidation: "Scaring people into doing what you want with threats, a glare or a show of force.",
  investigation: "Searching carefully: finding a hidden lever, working out how a trap works or piecing clues together.",
  medicine: "Patching up the dying: stabilising a friend at zero hit points or working out what killed someone.",
  nature: "Knowing the wild: plants, weather, animals and the lay of the land.",
  perception: "Noticing things: spotting an ambush, hearing a whisper behind a door or seeing something hidden.",
  performance: "Entertaining a crowd with song, a story, a joke, a dance or a trick on an instrument.",
  persuasion: "Winning people over politely: haggling, asking a favour or talking your way past a gate.",
  religion: "Knowing about gods and faith: holy symbols, rituals, undead and what temples believe.",
  sleightOfHand: "Nimble fingers: picking a pocket, palming a coin or planting something on someone.",
  stealth: "Sneaking past guards or hiding without being noticed.",
  survival: "Getting by in the wilderness: following tracks, finding food and water, and not getting lost.",
};

/** One plain sentence per saving throw: what you are resisting. */
export const SAVE_HINTS: Record<AbilityKey, string> = {
  strength: "Holding firm against brute force: not being shoved, knocked flat or crushed by something huge.",
  dexterity: "Diving out of the way of a fireball, a trap or a falling rock.",
  constitution: "Toughing out poison, disease, or keeping your focus on a spell when you're hurt.",
  intelligence: "Seeing through a clever illusion or shrugging off a spell that scrambles your thinking.",
  wisdom: "Resisting mind tricks: staying calm against fear, charm or a spell that tries to control you.",
  charisma: "Holding on to who you are when something tries to banish you, possess you or twist your will.",
};

/** One plain sentence for the vitals boxes, by sheet entry key. */
export const VITAL_HINTS: Record<string, string> = {
  armorClass: "How hard you are to hit: an attack hits you if its roll is at least your Armour Class.",
  attacks: "Roll a d20 and add the attack bonus; if the total meets or beats the target's Armour Class it hits, and you roll the damage.",
  fightingStyle: "A fighting specialty you pick once. It gives a small, permanent bonus.",
  initiative: "When a fight starts everyone rolls a d20 and adds this. Highest goes first.",
  profBonus: "You add this to everything you are trained in. It grows as you level up.",
  hp: "How much damage you can take before you fall unconscious.",
  hitDice: "Dice you can spend during a short rest to heal some hit points.",
  speed: "How many feet you can move on your turn.",
  armor: "Armour you are trained in. Wearing armour you are not trained in makes you worse at many things.",
  weapons: "Weapons you are trained in. With these you add your proficiency bonus to your attacks.",
  passivePerception: "How well you notice things without trying: the DM compares it to what is hidden when you are not actively looking.",
};

/** The beginner hint for a sheet row key such as "skill.stealth" or "save.dexterity", or undefined for anything else. */
export function hintForKey(key: string): { name: string; text: string } | undefined {
  if (Object.hasOwn(VITAL_HINTS, key)) return { name: key, text: VITAL_HINTS[key]! };
  const [kind, id] = key.split(".");
  if (kind === "skill" && id && Object.hasOwn(SKILL_HINTS, id)) return { name: id, text: SKILL_HINTS[id as SkillKey] };
  if (kind === "save" && id && Object.hasOwn(SAVE_HINTS, id)) return { name: id, text: SAVE_HINTS[id as AbilityKey] };
  return undefined;
}

/** What each ability is about, in a few words. */
export const ABILITY_HINTS: Record<AbilityKey, string> = {
  strength: "Lifting, climbing and hitting hard.",
  dexterity: "Dodging, sneaking and aiming.",
  constitution: "Toughness and staying power.",
  intelligence: "Memory, reasoning and book learning.",
  wisdom: "Noticing things and reading people.",
  charisma: "Charm, nerve and force of personality.",
};

/** A plain rules note under some ability columns. */
export const ABILITY_NOTES: Partial<Record<AbilityKey, string>> = {
  strength: "Also used for most melee attacks.",
  dexterity: "Also adds to your initiative.",
  constitution: "No skills, but it adds to your hit points.",
};
