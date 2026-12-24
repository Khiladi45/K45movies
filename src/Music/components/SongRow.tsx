import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { usePlayer } from "../engine";
import { bylineOf } from "../queue";
import { useSongJob } from "../sources";
import { useMusicLibrary, useMusicSheets } from "../store";
import { EDGE, MU } from "../theme";
import type { Song } from "../types";
import Bars from "./Bars";
import Cover from "./Cover";

type Props = {
  song: Song;
  onPress: () => void;
  /** Track number instead of a cover (albums). */
  number?: number;
  width?: number;
  /** Own playlist this row belongs to. */
  within?: string;
  /** Replaces the menu button (queue). */
  right?: React.ReactNode;
};

function SongRow({ song, onPress, number, width, within, right }: Props) {
  const current = usePlayer((s) => s.songs[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const liked = useMusicLibrary((s) => s.liked.some((x) => x.id === song.id));
  const saved = useSongJob(song.id)?.status === "completed";
  const openMenu = useMusicSheets((s) => s.openMenu);
  const menu = () => openMenu(song, within);
  return (
    <TouchableOpacity
      style={[styles.row, width ? { width } : null]}
      onPress={onPress}
      onLongPress={menu}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${song.title}, ${bylineOf(song)}`}
    >
      <View style={styles.cover}>
        {number ? <Text style={styles.number}>{current ? "" : number}</Text> : <Cover uri={song.image} size={50} />}
        {current ? <Bars playing={playing} /> : null}
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, current && styles.on]} numberOfLines={1}>{song.title}</Text>
        <View style={styles.under}>
          {liked ? <Ionicons name="heart" size={12} color={MU.ember} /> : null}
          {saved ? <Ionicons name="checkmark-circle" size={13} color={MU.muted} /> : null}
          <Text style={styles.by} numberOfLines={1}>
            {[bylineOf(song), song.duration].filter(Boolean).join(" • ")}
          </Text>
        </View>
      </View>
      {right ?? (
        <TouchableOpacity onPress={menu} hitSlop={10} style={styles.more} accessibilityRole="button" accessibilityLabel={`More for ${song.title}`}>
          <Ionicons name="ellipsis-vertical" size={18} color={MU.muted} />
        </TouchableOpacity>
      )}
    </TouchableOpacity>
  );
}
export default memo(SongRow);

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: EDGE, paddingVertical: 7, gap: 14 },
  cover: { width: 50, height: 50, alignItems: "center", justifyContent: "center" },
  number: { color: MU.muted, fontSize: 15, fontVariant: ["tabular-nums"] },
  text: { flex: 1, gap: 3 },
  title: { color: MU.text, fontSize: 15, fontWeight: "600" },
  on: { color: "#ff9a7a" },
  under: { flexDirection: "row", alignItems: "center", gap: 5 },
  by: { color: MU.muted, fontSize: 13, flexShrink: 1 },
  more: { padding: 6 },
});
