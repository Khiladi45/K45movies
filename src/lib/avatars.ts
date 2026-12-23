// Movie-character avatars drawn by the app itself (see ProfileAvatar), so they
// need no network and always show. A profile stores "preset:<id>".

export const AVATAR_IDS = [
  "dragon",
  "hero",
  "ninja",
  "astronaut",
  "wizard",
  "pirate",
  "robot",
  "alien",
  "knight",
  "vampire",
  "detective",
  "cowboy",
  "queen",
  "zombie",
  "spy",
  "ghost",
] as const;

export type AvatarId = (typeof AVATAR_IDS)[number];

export const AVATAR_NAMES: Record<AvatarId, string> = {
  dragon: "Dragon",
  hero: "Superhero",
  ninja: "Ninja",
  astronaut: "Astronaut",
  wizard: "Wizard",
  pirate: "Pirate",
  robot: "Robot",
  alien: "Alien",
  knight: "Knight",
  vampire: "Vampire",
  detective: "Detective",
  cowboy: "Cowboy",
  queen: "Queen",
  zombie: "Zombie",
  spy: "Spy",
  ghost: "Ghost",
};

const PREFIX = "preset:";

export const presetUri = (id: AvatarId) => `${PREFIX}${id}`;

/**
 * The preset behind a saved avatar, or null for a photo. Profiles saved with
 * the old DiceBear links (which never rendered) get a stable preset.
 */
export function presetOf(uri?: string | null): AvatarId | null {
  if (!uri) return "dragon";
  if (uri.startsWith(PREFIX)) {
    const id = uri.slice(PREFIX.length) as AvatarId;
    return AVATAR_IDS.includes(id) ? id : "dragon";
  }
  if (/api\.dicebear\.com/i.test(uri)) {
    let hash = 0;
    for (let i = 0; i < uri.length; i++) hash = (hash * 31 + uri.charCodeAt(i)) >>> 0;
    return AVATAR_IDS[hash % AVATAR_IDS.length];
  }
  return null;
}
