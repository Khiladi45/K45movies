import { navigate } from "@/navigation/navigationRef";
import { setExpanded } from "./engine";
import type { Card } from "./types";

/** Opens an album, playlist, artist, mood or a list of this phone. */
export function openCard(card: Card) {
  setExpanded(false);
  navigate("MusicPage", { card });
}
