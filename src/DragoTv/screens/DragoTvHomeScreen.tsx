import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { Image } from "expo-image";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import BrandLogo from "@/components/BrandLogo";
import { useThemeStore } from "@/store/useThemeStore";
import {
  getCachedDragoTv,
  loadAllDragoTv,
  playDragoTvChannel,
  type DragoTvLoadResult,
} from "../api";
import ChannelCard from "../ChannelCard";
import {
  DRAGO_TV_CATEGORIES,
  DRAGO_TV_PROVIDERS,
  providerInfo,
  type TvChannel,
} from "../providers";
import { useDragoTvFilterStore } from "../store";

const RAIL_CARD_W = 168;
const GRID_LIMIT = 240;

export default function DragoTvHomeScreen() {
  const { primaryColor } = useThemeStore();
  const { width } = useWindowDimensions();
  const selectedProvider = useDragoTvFilterStore((s) => s.selectedProvider);
  const selectedCategory = useDragoTvFilterStore((s) => s.selectedCategory);
  const setSelectedProvider = useDragoTvFilterStore((s) => s.setSelectedProvider);
  const setSelectedCategory = useDragoTvFilterStore((s) => s.setSelectedCategory);

  const [data, setData] = useState<DragoTvLoadResult | null>(() => getCachedDragoTv());
  const [loading, setLoading] = useState(!getCachedDragoTv());
  const [refreshing, setRefreshing] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  const fetchChannels = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else if (!getCachedDragoTv()) setLoading(true);
    try {
      const res = await loadAllDragoTv(force);
      setData(res);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchChannels(false);
  }, [fetchChannels]);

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

  const allChannels = data?.channels ?? [];

  const filteredChannels = useMemo(() => {
    return allChannels.filter((ch) => {
      if (selectedProvider !== "all" && ch.providerId !== selectedProvider) {
        return false;
      }
      if (selectedCategory === "All") return true;
      if (selectedCategory === "Tamil") return ch.isTamil;
      if (selectedCategory === "India") return ch.isIndia;
      if (selectedCategory === "Sports") return ch.isSports;
      return ch.category === selectedCategory;
    });
  }, [allChannels, selectedProvider, selectedCategory]);

  const tamilChannels = useMemo(
    () =>
      allChannels
        .filter((c) => c.isTamil && (selectedProvider === "all" || c.providerId === selectedProvider))
        .slice(0, 30),
    [allChannels, selectedProvider],
  );

  const indiaChannels = useMemo(
    () =>
      allChannels
        .filter((c) => c.isIndia && !c.isTamil && (selectedProvider === "all" || c.providerId === selectedProvider))
        .slice(0, 30),
    [allChannels, selectedProvider],
  );

  const sportsChannels = useMemo(
    () =>
      allChannels
        .filter((c) => c.isSports && (selectedProvider === "all" || c.providerId === selectedProvider))
        .slice(0, 30),
    [allChannels, selectedProvider],
  );

  const heroChannel = useMemo(() => {
    return (
      tamilChannels.find((c) => c.image) ||
      tamilChannels[0] ||
      filteredChannels.find((c) => c.image) ||
      filteredChannels[0] ||
      null
    );
  }, [tamilChannels, filteredChannels]);

  const gridData = useMemo(
    () => filteredChannels.slice(0, GRID_LIMIT),
    [filteredChannels],
  );

  const gridPairs = useMemo(() => {
    const pairs: TvChannel[][] = [];
    for (let i = 0; i < gridData.length; i += 2) {
      pairs.push(gridData.slice(i, i + 2));
    }
    return pairs;
  }, [gridData]);

  const showRails = selectedCategory === "All";

  const renderRail = (
    title: string,
    badge: string,
    items: TvChannel[],
    accent: string,
    icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"],
  ) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.railSection}>
        <View style={styles.railHeader}>
          <View style={styles.railTitleRow}>
            <MaterialCommunityIcons name={icon} size={18} color={accent} />
            <Text style={styles.railTitle}>{title}</Text>
            <View style={[styles.countChip, { backgroundColor: `${accent}24` }]}>
              <Text style={[styles.countChipText, { color: accent }]}>{badge}</Text>
            </View>
          </View>
          <Text style={styles.railCount}>{items.length}+</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.railContent}
        >
          {items.map((ch) => (
            <ChannelCard
              key={`rail-${title}-${ch.key}`}
              channel={ch}
              width={RAIL_CARD_W}
              loading={playingKey === ch.key}
              accentColor={primaryColor}
              onPress={handlePlay}
            />
          ))}
        </ScrollView>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      {/* Top Header */}
      <View style={styles.header}>
        <BrandLogo size={32} fontSize={20} />
        <View style={styles.headerRight}>
          {allChannels.length > 0 ? (
            <View style={styles.totalPill}>
              <View style={[styles.pulseDot, { backgroundColor: "#22c55e" }]} />
              <Text style={styles.totalText}>{allChannels.length} Live</Text>
            </View>
          ) : null}
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={() => fetchChannels(true)}
            activeOpacity={0.75}
            accessibilityLabel="Refresh live channels"
          >
            <Ionicons name="refresh" size={19} color="#e5e7eb" />
          </TouchableOpacity>
        </View>
      </View>

      {loading && allChannels.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={primaryColor} />
          <Text style={styles.loadingTitle}>Tuning Drago TV…</Text>
          <Text style={styles.loadingSub}>
            Fetching Tamil, Indian & sports channels from 6 live providers
          </Text>
        </View>
      ) : (
        <FlatList
          data={gridPairs}
          keyExtractor={(_, idx) => `row-${idx}`}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchChannels(true)}
              tintColor={primaryColor}
              colors={[primaryColor]}
            />
          }
          ListHeaderComponent={
            <View>
              {/* Provider Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.pillStrip}
              >
                <TouchableOpacity
                  style={[
                    styles.providerPill,
                    selectedProvider === "all" && {
                      backgroundColor: primaryColor,
                      borderColor: primaryColor,
                    },
                  ]}
                  onPress={() => setSelectedProvider("all")}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[
                      styles.providerPillText,
                      selectedProvider === "all" && styles.providerPillTextActive,
                    ]}
                  >
                    All 6 Sources
                  </Text>
                </TouchableOpacity>

                {DRAGO_TV_PROVIDERS.map((p) => {
                  const active = selectedProvider === p.id;
                  const st = data?.statuses[p.id];
                  const ok = st?.status === "ok" && (st?.count ?? 0) > 0;
                  return (
                    <TouchableOpacity
                      key={p.id}
                      style={[
                        styles.providerPill,
                        active && {
                          backgroundColor: p.accent,
                          borderColor: p.accent,
                        },
                      ]}
                      onPress={() => setSelectedProvider(p.id)}
                      activeOpacity={0.8}
                    >
                      <View
                        style={[
                          styles.statusDot,
                          {
                            backgroundColor: active
                              ? "#fff"
                              : ok
                                ? "#22c55e"
                                : "#ef4444",
                          },
                        ]}
                      />
                      <Text
                        style={[
                          styles.providerPillText,
                          active && styles.providerPillTextActive,
                        ]}
                      >
                        {p.shortName}
                        {st && st.count > 0 ? ` (${st.count})` : ""}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Category Chips */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.catStrip}
              >
                {DRAGO_TV_CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.catChip,
                        active && {
                          borderColor: primaryColor,
                          backgroundColor: `${primaryColor}22`,
                        },
                      ]}
                      onPress={() => setSelectedCategory(cat)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.catText,
                          active && { color: "#fff", fontWeight: "700" },
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* Hero Spotlight */}
              {heroChannel && showRails ? (
                <TouchableOpacity
                  activeOpacity={0.88}
                  onPress={() => handlePlay(heroChannel)}
                  style={[styles.hero, { width: width - 32 }]}
                >
                  <LinearGradient
                    colors={["#1b1f29", "#0c0e14"]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.heroLeft}>
                    <View style={styles.heroBadges}>
                      <View style={styles.heroLive}>
                        <View style={styles.liveDot} />
                        <Text style={styles.heroLiveText}>ON AIR</Text>
                      </View>
                      {heroChannel.isTamil ? (
                        <View
                          style={[styles.heroTag, { backgroundColor: primaryColor }]}
                        >
                          <Text style={styles.heroTagText}>TAMIL PRIORITY</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.heroTitle} numberOfLines={2}>
                      {heroChannel.title}
                    </Text>
                    <Text style={styles.heroSub} numberOfLines={1}>
                      {providerInfo(heroChannel.providerId).name} • {heroChannel.category}
                    </Text>
                    <View style={[styles.heroCta, { backgroundColor: primaryColor }]}>
                      {playingKey === heroChannel.key ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <>
                          <Ionicons name="play" size={14} color="#fff" />
                          <Text style={styles.heroCtaText}>Watch Live</Text>
                        </>
                      )}
                    </View>
                  </View>
                  <View style={styles.heroLogoBox}>
                    {heroChannel.image ? (
                      <Image
                        source={{ uri: heroChannel.image }}
                        style={styles.heroLogo}
                        contentFit="contain"
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name="television-classic"
                        size={42}
                        color="rgba(255,255,255,0.45)"
                      />
                    )}
                  </View>
                </TouchableOpacity>
              ) : null}

              {/* Priority Rails */}
              {showRails ? (
                <>
                  {renderRail(
                    "Tamil Priority",
                    "TOP",
                    tamilChannels,
                    primaryColor,
                    "star-four-points",
                  )}
                  {renderRail(
                    "India Live",
                    "IN",
                    indiaChannels,
                    "#f97316",
                    "television-classic",
                  )}
                  {renderRail(
                    "Live Sports",
                    "LIVE",
                    sportsChannels,
                    "#22c55e",
                    "trophy-outline",
                  )}
                </>
              ) : null}

              {/* Grid Heading */}
              <View style={styles.gridHeader}>
                <Text style={styles.gridTitle}>
                  {selectedCategory === "All"
                    ? "All Channels (Tamil & India First)"
                    : `${selectedCategory} Channels`}
                </Text>
                <Text style={styles.gridCount}>{filteredChannels.length}</Text>
              </View>
            </View>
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
            <View style={styles.emptyBox}>
              <MaterialCommunityIcons name="television-off" size={40} color="#4b5563" />
              <Text style={styles.emptyTitle}>No channels match this filter</Text>
              <TouchableOpacity
                style={[styles.emptyBtn, { backgroundColor: primaryColor }]}
                onPress={() => {
                  setSelectedProvider("all");
                  setSelectedCategory("All");
                }}
              >
                <Text style={styles.emptyBtnText}>Reset Filters</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#08090c" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  headerRight: { flexDirection: "row", alignItems: "center", gap: 10 },
  totalPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(34,197,94,0.14)",
    borderWidth: 1,
    borderColor: "rgba(34,197,94,0.3)",
  },
  pulseDot: { width: 6, height: 6, borderRadius: 3 },
  totalText: { color: "#86efac", fontSize: 11.5, fontWeight: "700" },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#14161c",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
    gap: 10,
  },
  loadingTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginTop: 6 },
  loadingSub: { color: "#8b93a0", fontSize: 13, textAlign: "center", lineHeight: 19 },
  listContent: { paddingBottom: 110 },
  pillStrip: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8, gap: 8 },
  providerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#13161c",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  providerPillText: { color: "#c9d0dc", fontSize: 12, fontWeight: "600" },
  providerPillTextActive: { color: "#fff", fontWeight: "700" },
  catStrip: { paddingHorizontal: 16, paddingBottom: 14, gap: 8 },
  catChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: "#101217",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  catText: { color: "#9aa3b2", fontSize: 12.5, fontWeight: "600" },
  hero: {
    alignSelf: "center",
    borderRadius: 18,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 20,
  },
  heroLeft: { flex: 1, gap: 8 },
  heroBadges: { flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" },
  heroLive: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#e11d48",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  liveDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: "#fff" },
  heroLiveText: { color: "#fff", fontSize: 9.5, fontWeight: "800", letterSpacing: 0.4 },
  heroTag: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6 },
  heroTagText: { color: "#fff", fontSize: 9.5, fontWeight: "800", letterSpacing: 0.4 },
  heroTitle: { color: "#fff", fontSize: 19, fontWeight: "800", lineHeight: 23 },
  heroSub: { color: "#9aa3b2", fontSize: 12.5, fontWeight: "500" },
  heroCta: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 2,
  },
  heroCtaText: { color: "#fff", fontSize: 12.5, fontWeight: "700" },
  heroLogoBox: {
    width: 108,
    height: 108,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.06)",
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
  },
  heroLogo: { width: "100%", height: "100%" },
  railSection: { marginBottom: 22 },
  railHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  railTitleRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  railTitle: { color: "#f5f7fa", fontSize: 16, fontWeight: "800" },
  countChip: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  countChipText: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.4 },
  railCount: { color: "#778195", fontSize: 12, fontWeight: "600" },
  railContent: { paddingHorizontal: 16, gap: 10 },
  gridHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  gridTitle: { color: "#f5f7fa", fontSize: 16, fontWeight: "800" },
  gridCount: { color: "#8b93a0", fontSize: 12.5, fontWeight: "700" },
  gridRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 50,
    gap: 12,
  },
  emptyTitle: { color: "#9aa3b2", fontSize: 14, fontWeight: "600" },
  emptyBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  emptyBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
});
