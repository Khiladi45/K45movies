import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useThemeStore } from "@/store/useThemeStore";
import { notify } from "@/YouTube/utils";
import type { TvChannel } from "../channels";
import { useTvSession, useTvStore, type TvList } from "../store";

export const toggleFavorite = (channel: TvChannel) =>
  notify(
    useTvStore.getState().toggleFavorite(channel.id)
      ? `${channel.name} added to Favorites`
      : `${channel.name} removed from Favorites`,
  );

/** One channel. A tap plays it; the heart, or a long press, keeps it. */
function ChannelCard({ channel, width, list }: { channel: TvChannel; width: number; list?: TvList }) {
  const { primaryColor } = useThemeStore();
  const playing = useTvSession((s) => s.channel?.id === channel.id);
  const play = useTvSession((s) => s.play);
  const favorite = useTvStore((s) => s.favorites.includes(channel.id));
  return (
    <TouchableOpacity
      style={{ width }}
      activeOpacity={0.8}
      onPress={() => play(channel, list)}
      onLongPress={() => toggleFavorite(channel)}
      accessibilityRole="button"
      accessibilityLabel={`${channel.name}, ${channel.language}`}
      accessibilityState={{ selected: playing }}
    >
      <View style={[styles.tile, { height: width * 0.72 }, playing && { borderColor: primaryColor }]}>
        <Image source={{ uri: `${channel.logo}=s176` }} style={styles.logo} contentFit="cover" transition={120} />
        <TouchableOpacity
          style={styles.heart}
          hitSlop={8}
          onPress={() => toggleFavorite(channel)}
          accessibilityRole="button"
          accessibilityLabel={favorite ? `Remove ${channel.name} from Favorites` : `Add ${channel.name} to Favorites`}
        >
          <Ionicons name={favorite ? "heart" : "heart-outline"} size={17} color={favorite ? "#ff4d5e" : "#9a9a9a"} />
        </TouchableOpacity>
        {playing ? (
          <View style={[styles.on, { backgroundColor: primaryColor }]}>
            <Text style={styles.onText}>ON AIR</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.name, playing && { color: "#fff" }]} numberOfLines={1}>
        {channel.name}
      </Text>
      <Text style={styles.meta} numberOfLines={1}>
        {channel.language}
      </Text>
    </TouchableOpacity>
  );
}

export default memo(ChannelCard);

const styles = StyleSheet.create({
  tile: { borderRadius: 14, backgroundColor: "#1a1a1d", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.07)", alignItems: "center", justifyContent: "center", overflow: "hidden" },
  logo: { width: 54, height: 54, borderRadius: 27, backgroundColor: "#2a2a2e" },
  heart: { position: "absolute", right: 6, top: 6 },
  on: { position: "absolute", left: 7, top: 7, borderRadius: 5, paddingHorizontal: 5, paddingVertical: 1.5 },
  onText: { color: "#fff", fontSize: 8.5, fontWeight: "800", letterSpacing: 0.3 },
  name: { color: "#e8e8e8", fontSize: 13, fontWeight: "600", marginTop: 7 },
  meta: { color: "#8b8b90", fontSize: 11.5, marginTop: 1 },
});
