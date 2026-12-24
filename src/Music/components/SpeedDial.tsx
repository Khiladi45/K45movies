import React, { memo, useMemo } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { localCard } from "../hooks";
import { playRadio } from "../engine";
import { openCard } from "../open";
import { LATER, LIKED, useMusicLibrary, useMusicSheets } from "../store";
import { EDGE, MU } from "../theme";
import type { Item } from "../types";
import Cover from "./Cover";
import { keyOf, ShelfHead } from "./Shelves";

const PER_PAGE = 9;
const GAP = 8;

/** Everything loved, nine tiles a page: lists, saved albums and artists, top songs. */
function SpeedDial() {
  const { width } = useWindowDimensions();
  const { liked, later, playlists, saved, played } = useMusicLibrary();
  const openMenu = useMusicSheets((s) => s.openMenu);
  const pages = useMemo(() => {
    const items: Item[] = [];
    if (liked.length) items.push({ type: "card", card: localCard(LIKED, "Liked songs", "", "") });
    if (later.length) items.push({ type: "card", card: localCard(LATER, "Listen later", "", "") });
    for (const p of playlists.slice(0, 4)) {
      items.push({ type: "card", card: localCard(`playlist:${p.id}`, p.title, "", p.songs[0]?.image) });
    }
    // Most played first, then what was liked last.
    const songs = [...played].filter((p) => p.count > 1).sort((a, b) => b.count - a.count).slice(0, 9).map((p) => p.song);
    for (const s of liked) if (songs.length < 18 && !songs.some((x) => x.id === s.id)) songs.push(s);
    const cards = saved.slice(0, 9);
    for (let i = 0; i < Math.max(songs.length, cards.length); i++) {
      if (songs[i]) items.push({ type: "song", song: songs[i] });
      if (cards[i]) items.push({ type: "card", card: cards[i] });
    }
    const out: Item[][] = [];
    for (let i = 0; i < Math.min(items.length, 27); i += PER_PAGE) out.push(items.slice(i, i + PER_PAGE));
    return out;
  }, [liked, later, playlists, saved, played]);
  if (pages.length === 0) return null;
  const size = Math.floor((width - EDGE * 2 - GAP * 2) / 3);
  return (
    <View style={{ marginTop: 18 }}>
      <ShelfHead title="Your favourites" />
      <FlatList
        horizontal
        data={pages}
        keyExtractor={(p) => keyOf(p[0])}
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        renderItem={({ item: page }) => (
          <View style={{ width, paddingHorizontal: EDGE, flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
            {page.map((item) => {
              const song = item.type === "song" ? item.song : null;
              const card = item.type === "card" ? item.card : null;
              const special = card?.id === LIKED || card?.id === LATER;
              const title = song?.title ?? card!.title;
              return (
                <TouchableOpacity
                  key={keyOf(item)}
                  style={{ width: size, height: size }}
                  activeOpacity={0.8}
                  onPress={() => (song ? playRadio(song) : openCard(card!))}
                  onLongPress={song ? () => openMenu(song) : undefined}
                  accessibilityRole="button"
                  accessibilityLabel={title}
                >
                  {special ? (
                    <LinearGradient colors={card!.id === LIKED ? ["#ff5a36", "#7a1420"] : ["#5b6cff", "#241a66"]} style={styles.special}>
                      {card!.id === LIKED ? <Ionicons name="heart" size={34} color="#fff" /> : <MaterialCommunityIcons name="bookmark-music" size={34} color="#fff" />}
                    </LinearGradient>
                  ) : (
                    <Cover uri={song?.image ?? card!.image} size={size} radius={8} round={card?.kind === "artist"} />
                  )}
                  <LinearGradient colors={["transparent", "rgba(0,0,0,0.85)"]} style={styles.shade}>
                    <Text style={styles.label} numberOfLines={2}>{title}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      />
      {pages.length > 1 ? <Text style={styles.hint}>Swipe for more</Text> : null}
    </View>
  );
}
export default memo(SpeedDial);

const styles = StyleSheet.create({
  special: { flex: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, borderBottomLeftRadius: 8, borderBottomRightRadius: 8, paddingHorizontal: 8, paddingTop: 26, paddingBottom: 7 },
  label: { color: "#fff", fontSize: 12.5, fontWeight: "700", lineHeight: 15.5 },
  hint: { color: MU.muted, fontSize: 11, textAlign: "center", marginTop: 8 },
});
