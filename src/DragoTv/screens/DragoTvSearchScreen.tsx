import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useThemeStore } from "@/store/useThemeStore";
import {
  getCachedDragoTv,
  loadAllDragoTv,
  playDragoTvChannel,
  type DragoTvLoadResult,
} from "../api";
import ChannelCard from "../ChannelCard";
import type { TvChannel } from "../providers";

const QUICK_FILTERS = ["All", "Tamil", "India", "Sports", "News", "Movies"] as const;

export default function DragoTvSearchScreen() {
  const { primaryColor } = useThemeStore();
  const [query, setQuery] = useState("");
  const [quick, setQuick] = useState<(typeof QUICK_FILTERS)[number]>("All");
  const [data, setData] = useState<DragoTvLoadResult | null>(() => getCachedDragoTv());
  const [loading, setLoading] = useState(!getCachedDragoTv());
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!getCachedDragoTv()) setLoading(true);
    loadAllDragoTv(false)
      .then((res) => {
        if (alive) setData(res);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handlePlay = useCallback(async (channel: TvChannel) => {
    setPlayingKey(channel.key);
    try {
      const res = await playDragoTvChannel(channel);
      if (!res.ok) {
        Alert.alert(channel.title, res.error || "Could not start this stream.");
      }
    } finally {
      setPlayingKey(null);
    }
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = data?.channels ?? [];
    return list
      .filter((ch) => {
        if (quick === "Tamil" && !ch.isTamil) return false;
        if (quick === "India" && !ch.isIndia) return false;
        if (quick === "Sports" && !ch.isSports) return false;
        if (quick === "News" && ch.category !== "News") return false;
        if (quick === "Movies" && ch.category !== "Movies") return false;
        if (!q) return true;
        return (
          ch.title.toLowerCase().includes(q) ||
          ch.tag.toLowerCase().includes(q) ||
          ch.providerName.toLowerCase().includes(q) ||
          ch.category.toLowerCase().includes(q)
        );
      })
      .slice(0, 160);
  }, [data, query, quick]);

  const pairs = useMemo(() => {
    const out: TvChannel[][] = [];
    for (let i = 0; i < results.length; i += 2) {
      out.push(results.slice(i, i + 2));
    }
    return out;
  }, [results]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Text style={styles.title}>Search Live TV</Text>
      </View>

      <View style={styles.searchWrap}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color="#8b93a0" />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search Tamil, Sun TV, Vijay, Sony, Sports…"
            placeholderTextColor="#667085"
            style={styles.input}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#667085" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipContent}
      >
        {QUICK_FILTERS.map((label) => {
          const active = quick === label;
          return (
            <TouchableOpacity
              key={label}
              onPress={() => setQuick(label)}
              activeOpacity={0.8}
              style={[
                styles.chip,
                active && {
                  borderColor: primaryColor,
                  backgroundColor: `${primaryColor}22`,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  active && { color: "#fff", fontWeight: "700" },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={styles.loadingText}>Loading live channel directory…</Text>
        </View>
      ) : (
        <FlatList
          data={pairs}
          keyExtractor={(_, idx) => `srow-${idx}`}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <Text style={styles.resultCount}>
              {results.length} channel{results.length === 1 ? "" : "s"} found
            </Text>
          }
          renderItem={({ item: pair }) => (
            <View style={styles.gridRow}>
              <ChannelCard
                channel={pair[0]}
                loading={playingKey === pair[0].key}
                accentColor={primaryColor}
                onPress={handlePlay}
              />
              {pair[1] ? (
                <ChannelCard
                  channel={pair[1]}
                  loading={playingKey === pair[1].key}
                  accentColor={primaryColor}
                  onPress={handlePlay}
                />
              ) : (
                <View style={{ flex: 1 }} />
              )}
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <MaterialCommunityIcons name="television-off" size={38} color="#4b5563" />
              <Text style={styles.emptyText}>No matching live channels found</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#08090c" },
  header: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  title: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  searchWrap: { paddingHorizontal: 16, marginBottom: 10 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#13161c",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 14,
    height: 46,
  },
  input: { flex: 1, color: "#fff", fontSize: 14.5 },
  chipScroll: { flexGrow: 0, marginBottom: 8 },
  chipContent: { paddingHorizontal: 16, gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#101217",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  chipText: { color: "#9aa3b2", fontSize: 12.5, fontWeight: "600" },
  listContent: { paddingHorizontal: 16, paddingBottom: 110 },
  resultCount: { color: "#778195", fontSize: 12, fontWeight: "600", marginVertical: 8 },
  gridRow: { flexDirection: "row", gap: 10, marginBottom: 10 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { color: "#8b93a0", fontSize: 13.5 },
  empty: { alignItems: "center", justifyContent: "center", paddingVertical: 60, gap: 10 },
  emptyText: { color: "#8b93a0", fontSize: 14, fontWeight: "600" },
});
