import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewToken,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import BrandLogo from "@/components/BrandLogo";
import { HOME_TABS, prefetchStreams } from "../api";
import { prepareShorts, useYtHome, useYtShortsFeed } from "../hooks";
import { useAutoPlaylists } from "../playlists";
import { useYtHiddenStore } from "../store";
import { openVideo, useYtFeedStore, useYtPlayerStore, useYtUiStore } from "../playerStore";
import { YT } from "../theme";
import type { YtVideo } from "../types";
import VideoCard from "../components/VideoCard";
import { MixShelf } from "../components/PlaylistCard";
import ShortsShelf from "../components/ShortsShelf";
import { FeedSkeleton } from "../components/Skeletons";

export type Row =
  | { kind: "video"; key: string; video: YtVideo }
  | { kind: "mixes"; key: string }
  | { kind: "shelf"; key: string; shorts: YtVideo[]; startIndex: number };

/** The mixes follow the third video. */
const MIXES_AFTER = 3;
const SHELF_SIZE = 2;
const NONE: YtVideo[] = [];

/** Stable pseudo-random 5-8 so the shelf positions don't jump on re-render. */
const gapFor = (n: number) => 5 + ((n * 2654435761) >>> 0) % 4;

/** Videos with a 2-column Shorts shelf after every 5-8 of them. */
export function buildRows(
  videos: YtVideo[],
  shorts: YtVideo[],
  mixes: boolean,
  firstShelf = gapFor(0),
): Row[] {
  const rows: Row[] = [];
  let shelf = 0;
  let untilShelf = firstShelf;
  videos.forEach((video, i) => {
    if (mixes && i === MIXES_AFTER) rows.push({ kind: "mixes", key: "mixes" });
    rows.push({ kind: "video", key: video.id, video });
    untilShelf -= 1;
    const start = shelf * SHELF_SIZE;
    if (untilShelf <= 0 && start + SHELF_SIZE <= shorts.length) {
      rows.push({
        kind: "shelf",
        key: `shelf-${shelf}`,
        shorts: shorts.slice(start, start + SHELF_SIZE),
        startIndex: start,
      });
      shelf += 1;
      untilShelf = gapFor(shelf);
    }
  });
  return rows;
}

/** A card counts as looked at after a moment, not while it flies by. */
const VIEWABLE = { itemVisiblePercentThreshold: 70, minimumViewTime: 700 };

/** Resolves the videos on screen, so a tap starts them at once. */
const onViewable = ({ viewableItems }: { viewableItems: ViewToken[] }) => {
  if (useYtPlayerStore.getState().session) return;
  for (const { item } of viewableItems.slice(0, 2)) {
    if (item?.kind === "video") prefetchStreams(item.video.link);
  }
};

export default function YtHomeScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const openMenu = useYtUiStore((s) => s.openMenu);
  const hiddenVideos = useYtHiddenStore((s) => s.videos);
  const hiddenChannels = useYtHiddenStore((s) => s.channels);
  const [tabKey, setTabKey] = useState(HOME_TABS[0].key);
  const tab = HOME_TABS.find((t) => t.key === tabKey) ?? HOME_TABS[0];
  const session = useYtFeedStore((s) => s.home);
  const refreshHome = useYtFeedStore((s) => s.refreshHome);
  const list = useRef<FlatList<Row>>(null);
  const offset = useRef(0);

  const feed = useYtHome(tab, session);
  const refreshing = feed.isPlaceholderData;
  const shorts = useYtShortsFeed(session, undefined, feed.isSuccess);
  const shortsList = shorts.data ?? NONE;
  const mixes = useAutoPlaylists().filter((l) => l.mix);
  const showMixes = !!tab.personal && mixes.length > 0;

  const rows = useMemo<Row[]>(() => {
    const videos = (feed.data ?? []).filter(
      (v) => !hiddenVideos.includes(v.id) && !(v.channelName && hiddenChannels.includes(v.channelName)),
    );
    return buildRows(videos, shortsList, showMixes);
  }, [feed.data, shortsList, hiddenVideos, hiddenChannels, showMixes]);

  // The Shorts tab opens on a feed that is already there.
  const ready = feed.isSuccess;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => prepareShorts(useYtFeedStore.getState().shorts), 2500);
    return () => clearTimeout(timer);
  }, [ready]);

  const toTop = useCallback((animated: boolean) => {
    list.current?.scrollToOffset({ offset: 0, animated });
  }, []);

  // A refreshed feed is read from its start.
  const wasRefreshing = useRef(false);
  useEffect(() => {
    if (wasRefreshing.current && !refreshing) toTop(false);
    wasRefreshing.current = refreshing;
  }, [refreshing, toTop]);

  // Home pressed on Home: back to the top, and from there a new feed.
  useEffect(
    () =>
      navigation.addListener("tabPress", () => {
        if (!navigation.isFocused()) return;
        if (offset.current > 40) toTop(true);
        else refreshHome();
      }),
    [navigation, toTop, refreshHome],
  );

  const openShort = useCallback(
    (index: number) => navigation.navigate("Shorts", { items: shortsList, startIndex: index }),
    [navigation, shortsList],
  );
  const play = useCallback((video: YtVideo) => openVideo(video), []);

  const loadMore = useCallback(() => {
    const needed = Math.ceil(rows.length / 6) * SHELF_SIZE + SHELF_SIZE * 2;
    if (shortsList.length < needed && shorts.hasNextPage && !shorts.isFetchingNextPage) {
      shorts.fetchNextPage();
    }
    if (feed.hasNextPage && !feed.isFetchingNextPage && !refreshing) feed.fetchNextPage();
  }, [feed, shorts, rows.length, shortsList.length, refreshing]);

  // A page can turn out short once watched and hidden videos are gone.
  const count = feed.data?.length ?? 0;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    if (ready && !refreshing && count < 6 && hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [ready, refreshing, count, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const footerSpace = useFooterSpace();
  const footerScroll = useFooterScroll((e) => {
    offset.current = e.nativeEvent.contentOffset.y;
  });

  // The page runs under the status bar, so nothing covers it while scrolling.
  const header = (
    <View style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <BrandLogo />
        </View>
        <TouchableOpacity
          style={styles.iconBtn}
          accessibilityLabel="Watch history"
          onPress={() => navigation.navigate("Watchlist", { tab: "history" })}
        >
          <Ionicons name="time-outline" size={25} color={YT.text} />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.iconBtn}
          accessibilityLabel="Search"
          onPress={() => navigation.navigate("YtSearch")}
        >
          <Ionicons name="search-outline" size={24} color={YT.text} />
        </TouchableOpacity>
      </View>
      <View style={styles.tabsWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {HOME_TABS.map((t) => {
            const active = t.key === tabKey;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => {
                  setTabKey(t.key);
                  toTop(false);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        ref={list}
        data={rows}
        keyExtractor={(row) => row.key}
        renderItem={({ item }) =>
          item.kind === "shelf" ? (
            <ShortsShelf shorts={item.shorts} startIndex={item.startIndex} onPress={openShort} />
          ) : item.kind === "mixes" ? (
            <MixShelf playlists={mixes} />
          ) : (
            <VideoCard video={item.video} onPress={play} onMenu={openMenu} />
          )
        }
        ListHeaderComponent={header}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={VIEWABLE}
        showsVerticalScrollIndicator={false}
        initialNumToRender={3}
        maxToRenderPerBatch={4}
        windowSize={9}
        updateCellsBatchingPeriod={50}
        {...footerScroll}
        contentContainerStyle={{ paddingBottom: footerSpace }}
        onEndReached={loadMore}
        onEndReachedThreshold={2.5}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshHome}
            progressViewOffset={insets.top}
            colors={[YT.red]}
            progressBackgroundColor={YT.surface}
            tintColor={YT.red}
          />
        }
        ListEmptyComponent={
          feed.isError ? (
            <View style={styles.center}>
              <Text style={styles.message}>Couldn't load videos.</Text>
              <TouchableOpacity style={styles.retry} onPress={() => feed.refetch()}>
                <Text style={styles.retryText}>Try again</Text>
              </TouchableOpacity>
            </View>
          ) : feed.isLoading || feed.isFetchingNextPage ? (
            <FeedSkeleton />
          ) : (
            <Text style={[styles.message, styles.empty]}>No videos found.</Text>
          )
        }
        ListFooterComponent={
          feed.isFetchingNextPage && rows.length > 0 ? (
            <View style={{ paddingVertical: 20 }}>
              <ActivityIndicator color={YT.red} />
            </View>
          ) : (
            <View style={{ height: 16 }} />
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: YT.bg },
  header: { height: 56, flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 4 },
  brand: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8 },
  iconBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tabsWrap: { height: 48 },
  tabs: { paddingHorizontal: 12, gap: 8, alignItems: "center" },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 8, backgroundColor: YT.surface, justifyContent: "center" },
  chipActive: { backgroundColor: YT.text },
  chipText: { color: YT.text, fontSize: 14, fontWeight: "500" },
  chipTextActive: { color: YT.bg },
  center: { alignItems: "center", gap: 12, paddingTop: 80 },
  message: { color: YT.muted, fontSize: 14 },
  empty: { textAlign: "center", marginTop: 40 },
  retry: { backgroundColor: YT.surface, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 18 },
  retryText: { color: YT.text, fontWeight: "600" },
});
