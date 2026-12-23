import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BrandLogo from "@/components/BrandLogo";
import { showFooter, useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import { useThemeStore } from "@/store/useThemeStore";
import { CHANNELS, GENRES, channelOf, type TvChannel, type TvGenre } from "../channels";
import { channelsOf, useTvSession, useTvStore, type TvList } from "../store";
import ChannelCard, { toggleFavorite } from "../components/ChannelCard";
import { TV_HEADER, tvHeight } from "../components/TvHost";

type Row = { key: TvList; title: string; channels: TvChannel[] };

/** The TV: the channel being watched on top, all catalogs under it. */
export default function TvHomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { primaryColor } = useThemeStore();
  const channel = useTvSession((s) => s.channel);
  const play = useTvSession((s) => s.play);
  const favorites = useTvStore((s) => s.favorites);
  const recent = useTvStore((s) => s.recent);
  const [genre, setGenre] = useState<TvGenre | null>(null);
  const footerScroll = useFooterScroll();
  const footerSpace = useFooterSpace();
  const list = useRef<FlatList<Row>>(null);
  const top = insets.top + TV_HEADER;
  const tv = tvHeight(width);

  const rows = useMemo<Row[]>(() => {
    const genres = GENRES.filter((g) => !genre || g.key === genre).map((g) => ({
      key: g.key as TvList,
      title: g.label,
      channels: CHANNELS.filter((c) => c.genre === g.key),
    }));
    if (genre) return genres;
    return [
      ...(favorites.length ? [{ key: "favorites" as const, title: "Favorites", channels: channelsOf(favorites) }] : []),
      ...(recent.length > 1 ? [{ key: "recent" as const, title: "Recently watched", channels: channelsOf(recent) }] : []),
      ...genres,
    ];
  }, [genre, favorites, recent]);

  useEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false });
    showFooter();
  }, [genre]);

  const favorite = !!channel && favorites.includes(channel.id);
  const suggestion = channelOf(recent[0] ?? favorites[0] ?? "") ?? CHANNELS[0];
  const cardW = Math.min(150, width * 0.31);

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top, height: top }]}>
        <BrandLogo />
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          style={styles.icon}
          onPress={() => navigation.navigate("Guide", { search: true })}
          accessibilityLabel="Search channels"
        >
          <Ionicons name="search-outline" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      {/* The player itself floats above the navigator, exactly over this box. */}
      {channel ? (
        <View style={{ height: tv, backgroundColor: "#000" }} />
      ) : (
        <TouchableOpacity
          style={[styles.off, { height: tv }]}
          activeOpacity={0.85}
          onPress={() => play(suggestion)}
          accessibilityRole="button"
          accessibilityLabel={`Watch ${suggestion.name}`}
        >
          <Image source={{ uri: `${suggestion.logo}=s400` }} style={styles.offBack} contentFit="cover" blurRadius={40} />
          <View style={styles.offShade} />
          <Image source={{ uri: `${suggestion.logo}=s176` }} style={styles.offLogo} />
          <Text style={styles.offTitle}>{suggestion.name}</Text>
          <View style={[styles.watch, { backgroundColor: primaryColor }]}>
            <Ionicons name="play" size={16} color="#fff" />
            <Text style={styles.watchText}>Watch live</Text>
          </View>
        </TouchableOpacity>
      )}

      {channel ? (
        <View style={styles.now}>
          <Image source={{ uri: `${channel.logo}=s88` }} style={styles.nowLogo} />
          <View style={{ flex: 1 }}>
            <Text style={styles.nowName} numberOfLines={1}>
              {channel.name}
            </Text>
            <Text style={styles.nowMeta} numberOfLines={1}>
              Live · {channel.language}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.icon}
            onPress={() => toggleFavorite(channel)}
            accessibilityLabel={favorite ? "Remove from Favorites" : "Add to Favorites"}
          >
            <Ionicons name={favorite ? "heart" : "heart-outline"} size={25} color={favorite ? "#ff4d5e" : "#fff"} />
          </TouchableOpacity>
        </View>
      ) : null}

      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[{ key: null, label: "All" }, ...GENRES].map((g) => {
            const on = g.key === genre;
            return (
              <TouchableOpacity
                key={g.key ?? "all"}
                style={[styles.chip, on && { backgroundColor: primaryColor }]}
                onPress={() => setGenre(g.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && { color: "#fff" }]}>{g.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        ref={list}
        {...footerScroll}
        data={rows}
        keyExtractor={(row) => row.key}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: footerSpace }}
        initialNumToRender={4}
        windowSize={7}
        renderItem={({ item: row }) => (
          <View style={styles.section}>
            <View style={styles.sectionHead}>
              <View style={[styles.accent, { backgroundColor: primaryColor }]} />
              <Text style={styles.sectionTitle}>{row.title}</Text>
              <Text style={styles.count}>{row.channels.length}</Text>
            </View>
            {genre ? (
              <View style={styles.wrap}>
                {row.channels.map((c) => (
                  <ChannelCard key={c.id} channel={c} list={row.key} width={Math.floor((width - 28 - 24) / 3)} />
                ))}
              </View>
            ) : (
              <FlatList
                horizontal
                data={row.channels}
                keyExtractor={(c) => c.id}
                renderItem={({ item }) => <ChannelCard channel={item} width={cardW} list={row.key} />}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 14, gap: 12 }}
                initialNumToRender={4}
                windowSize={3}
              />
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b0d" },
  header: { flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 4, backgroundColor: "#0b0b0d" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  off: { alignItems: "center", justifyContent: "center", gap: 10, overflow: "hidden", backgroundColor: "#151517" },
  offBack: { ...StyleSheet.absoluteFill, opacity: 0.5 },
  offShade: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.45)" },
  offLogo: { width: 66, height: 66, borderRadius: 33 },
  offTitle: { color: "#fff", fontSize: 18, fontWeight: "700" },
  watch: { flexDirection: "row", alignItems: "center", gap: 7, height: 38, paddingHorizontal: 18, borderRadius: 19 },
  watchText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  now: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 14, paddingRight: 4, paddingVertical: 8 },
  nowLogo: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#2a2a2e" },
  nowName: { color: "#fff", fontSize: 16, fontWeight: "700" },
  nowMeta: { color: "#9a9aa0", fontSize: 12.5, marginTop: 1 },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: "#1f1f23", justifyContent: "center" },
  chipText: { color: "#cfcfd4", fontSize: 13.5, fontWeight: "600" },
  section: { paddingTop: 8, paddingBottom: 14 },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 9, paddingHorizontal: 14, paddingBottom: 11 },
  accent: { width: 4, height: 17, borderRadius: 2 },
  sectionTitle: { color: "#fff", fontSize: 17, fontWeight: "700" },
  count: { color: "#7d7d83", fontSize: 13, fontWeight: "600" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 12, rowGap: 16, paddingHorizontal: 14 },
});
