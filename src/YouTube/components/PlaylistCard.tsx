import React, { memo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { playPlaylist, type AutoPlaylist } from "../playlists";
import { YT } from "../theme";
import Thumb from "./Thumb";

/** Playlist cover: the first video on a small stack, with its kind or length. */
export const PlaylistCard = memo(function PlaylistCard({
  playlist,
  width,
}: {
  playlist: AutoPlaylist;
  width: number;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <TouchableOpacity
      style={{ width }}
      activeOpacity={0.85}
      disabled={busy}
      onPress={async () => {
        setBusy(true);
        await playPlaylist(playlist);
        setBusy(false);
      }}
      accessibilityRole="button"
      accessibilityLabel={playlist.title}
    >
      <View style={styles.back2} />
      <View style={styles.back1} />
      <View style={[styles.cover, { height: (width * 9) / 16 }]}>
        <Thumb uri={playlist.image} style={StyleSheet.absoluteFill} />
        <View style={styles.badge}>
          <Ionicons name={playlist.mix ? "radio-outline" : "list"} size={13} color="#fff" />
          <Text style={styles.badgeText}>{playlist.mix ? "Mix" : playlist.count}</Text>
        </View>
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color="#fff" />
          </View>
        ) : null}
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {playlist.title}
      </Text>
      <Text style={styles.sub} numberOfLines={1}>
        {playlist.subtitle}
      </Text>
    </TouchableOpacity>
  );
});

/** Mixes made from the watch history, as a row in the Home feed. */
export const MixShelf = memo(function MixShelf({ playlists }: { playlists: AutoPlaylist[] }) {
  if (playlists.length === 0) return null;
  return (
    <View style={styles.shelf}>
      <Text style={styles.heading}>Mixes for you</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {playlists.map((p) => (
          <PlaylistCard key={p.key} playlist={p} width={210} />
        ))}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  shelf: { paddingBottom: 20, paddingTop: 2 },
  heading: { color: YT.text, fontSize: 18, fontWeight: "700", paddingHorizontal: 12, paddingBottom: 12 },
  row: { paddingHorizontal: 12, gap: 12 },
  back2: { alignSelf: "center", width: "84%", height: 4, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: "#3a3a3a" },
  back1: { alignSelf: "center", width: "92%", height: 4, marginTop: 2, borderTopLeftRadius: 6, borderTopRightRadius: 6, backgroundColor: "#5a5a5a" },
  cover: { width: "100%", marginTop: 2, borderRadius: 12, overflow: "hidden", backgroundColor: YT.surface },
  badge: { position: "absolute", right: 8, bottom: 8, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "rgba(0,0,0,0.8)", borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  busy: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" },
  title: { color: YT.text, fontSize: 14, lineHeight: 19, fontWeight: "600", marginTop: 8 },
  sub: { color: YT.muted, fontSize: 12.5, marginTop: 2 },
});
