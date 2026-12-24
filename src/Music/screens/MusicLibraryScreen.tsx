import React, { useMemo, useState } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import Chips from "../components/Chips";
import Cover from "../components/Cover";
import { MINI_HEIGHT } from "../components/MiniPlayer";
import MusicHeader from "../components/MusicHeader";
import NameSheet from "../components/NameSheet";
import { localCard, useLocalList } from "../hooks";
import { openCard } from "../open";
import { DOWNLOADED, LATER, LIKED, RECENT, useMusicLibrary } from "../store";
import { EDGE, MU } from "../theme";
import type { Card } from "../types";

type Filter = "all" | "playlist" | "album" | "artist";
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "playlist", label: "Playlists" },
  { key: "album", label: "Albums" },
  { key: "artist", label: "Artists" },
];
type IconName = React.ComponentProps<typeof Ionicons>["name"];
const FIXED: { id: string; title: string; icon: IconName; colors: [string, string] }[] = [
  { id: LIKED, title: "Liked songs", icon: "heart", colors: ["#ff5a36", "#7a1420"] },
  { id: LATER, title: "Listen later", icon: "bookmark", colors: ["#5b6cff", "#241a66"] },
  { id: DOWNLOADED, title: "Downloads", icon: "arrow-down-circle", colors: ["#1fae7a", "#0b4634"] },
  { id: RECENT, title: "Recently played", icon: "time", colors: ["#d08a2a", "#523209"] },
];

function FixedTile({ id, title, icon, colors }: (typeof FIXED)[number]) {
  const list = useLocalList(id);
  return (
    <TouchableOpacity style={styles.tile} onPress={() => openCard(localCard(id, title))} accessibilityRole="button" accessibilityLabel={`${title}, ${list?.subtitle}`}>
      <LinearGradient colors={colors} style={styles.tileArt}>
        <Ionicons name={icon} size={22} color="#fff" />
      </LinearGradient>
      <View style={{ flex: 1 }}>
        <Text style={styles.tileTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.under}>{list?.subtitle}</Text>
      </View>
    </TouchableOpacity>
  );
}

export default function MusicLibraryScreen() {
  const playlists = useMusicLibrary((s) => s.playlists);
  const saved = useMusicLibrary((s) => s.saved);
  const create = useMusicLibrary((s) => s.createPlaylist);
  const [filter, setFilter] = useState<Filter>("all");
  const [naming, setNaming] = useState(false);
  const scroll = useFooterScroll();
  const space = useFooterSpace();
  const cards = useMemo<Card[]>(() => {
    const own = playlists.map((p) => localCard(`playlist:${p.id}`, p.title, `Your playlist • ${p.songs.length} ${p.songs.length === 1 ? "song" : "songs"}`, p.songs[0]?.image));
    return filter === "all" ? [...own, ...saved] : [...(filter === "playlist" ? own : []), ...saved.filter((c) => c.kind === filter)];
  }, [playlists, saved, filter]);
  return (
    <View style={styles.page}>
      <MusicHeader title="Library" />
      <Chips items={FILTERS} value={filter} onChange={setFilter} />
      <FlatList
        {...scroll}
        data={cards}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingBottom: space + MINI_HEIGHT + 16 }}
        ListHeaderComponent={
          <>
            {filter === "all" ? <View style={styles.tiles}>{FIXED.map((f) => <FixedTile key={f.id} {...f} />)}</View> : null}
            {filter === "all" || filter === "playlist" ? (
              <TouchableOpacity style={styles.row} onPress={() => setNaming(true)} accessibilityRole="button">
                <View style={styles.plus}><Ionicons name="add" size={28} color="#fff" /></View>
                <Text style={styles.title}>New playlist</Text>
              </TouchableOpacity>
            ) : null}
          </>
        }
        ListEmptyComponent={
          <Text style={styles.empty}>
            {filter === "all" || filter === "playlist"
              ? "Playlists you make and albums or artists you save appear here."
              : `Open an ${filter} and tap Save to keep it here.`}
          </Text>
        }
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.row} onPress={() => openCard(item)} accessibilityRole="button">
            <Cover uri={item.image} size={56} round={item.kind === "artist"} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              <Text style={styles.under} numberOfLines={1}>{item.subtitle || item.kind[0].toUpperCase() + item.kind.slice(1)}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
      <NameSheet
        visible={naming}
        title="New playlist"
        action="Create"
        onClose={() => setNaming(false)}
        onDone={(name) => {
          const id = create(name);
          setNaming(false);
          openCard(localCard(`playlist:${id}`, name.trim()));
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: MU.bg },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: EDGE, paddingVertical: 8 },
  tile: { flexBasis: "47%", flexGrow: 1, flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: MU.raised, borderRadius: 10, overflow: "hidden", paddingRight: 8 },
  tileArt: { width: 58, height: 62, alignItems: "center", justifyContent: "center" },
  tileTitle: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: EDGE, paddingVertical: 8 },
  plus: { width: 56, height: 56, borderRadius: 6, backgroundColor: MU.raised, alignItems: "center", justifyContent: "center" },
  title: { color: "#fff", fontSize: 15.5, fontWeight: "600" },
  under: { color: MU.muted, fontSize: 12.5, marginTop: 2 },
  empty: { color: MU.muted, fontSize: 14, textAlign: "center", paddingHorizontal: 40, paddingTop: 36, lineHeight: 20 },
});
