import type { MaterialCommunityIcons } from "@expo/vector-icons";
import type React from "react";
import type { AppLayout } from "@/store/useLayoutStore";

export type LayoutInfo = {
  value: AppLayout;
  title: string;
  description: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
};

/**
 * All layouts, in the order a swipe on the header goes through them: down is
 * the next one, up the one before, round and round.
 */
export const LAYOUTS: LayoutInfo[] = [
  {
    value: "provider",
    title: "Dragon Realm",
    description: "Your realms, your rules. Fly in and claim endless entertainment!",
    icon: "puzzle-outline",
  },
  {
    value: "youtube",
    title: "YouTube",
    description: "Breathe fire on boredom. Scroll, binge and save what you love!",
    icon: "youtube",
  },
  {
    value: "movie",
    title: "Royal Cinema",
    description: "A screen fit for a king and queen. Find your next obsession!",
    icon: "movie-open-outline",
  },
  {
    value: "music",
    title: "Dragon Music",
    description: "Every song in the kingdom. Press play and let the dragon sing!",
    icon: "music-circle-outline",
  },
  {
    value: "tv",
    title: "Drago TV",
    description: "Live Tamil, Indian & sports channels from 6 dedicated sources!",
    icon: "television-classic",
  },
];

export const layoutInfo = (layout: AppLayout) =>
  LAYOUTS.find((l) => l.value === layout) ?? LAYOUTS[0];

export function layoutAfter(layout: AppLayout, step: 1 | -1): AppLayout {
  const at = LAYOUTS.findIndex((l) => l.value === layout);
  return LAYOUTS[(at + step + LAYOUTS.length) % LAYOUTS.length].value;
}
