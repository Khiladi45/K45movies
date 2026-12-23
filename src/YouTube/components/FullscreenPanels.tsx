import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fetchRelated, fetchVideos } from "../api";
import { useYtHistoryStore } from "../history";
import { useYtMix } from "../hooks";
import { useYtPlayerStore, useYtUiStore, type YtQueue } from "../playerStore";
import { interleave } from "../recommend";
import { YT } from "../theme";
import type { YtVideo } from "../types";
import Thumb from "./Thumb";

/** The playlist being played or, without one, YouTube's mix for this video. */
export function useQueueOf(video: YtVideo, queue: YtQueue | undefined, enabled: boolean) {
  const mix = useYtMix(enabled && !queue ? video.id : undefined);
  const made = useMemo<YtQueue | undefined>(() => {
    if (queue || !mix.data) return queue;
    return {
      title: `Mix - ${video.title}`,
      videos: [video, ...mix.data.videos.filter((v) => v.id !== video.id)],
    };
  }, [queue, mix.data, video]);
  return { queue: made, isLoading: mix.isLoading, isError: mix.isError, retry: mix.refetch };
}

/** Rows of a playlist; the one playing is marked. */
export function QueueRows({
  queue,
  currentId,
  onPlay,
  height,
}: {
  queue: YtQueue;
  currentId: string;
  onPlay: (video: YtVideo, queue: YtQueue) => void;
  height?: number;
}) {
  const openMenu = useYtUiStore((s) => s.openMenu);
  const start = Math.max(0, queue.videos.findIndex((v) => v.id === currentId));
  return (
    <FlatList
      data={queue.videos}
      keyExtractor={(v) => v.id}
      style={height ? { maxHeight: height } : { flex: 1 }}
      nestedScrollEnabled
      showsVerticalScrollIndicator={false}
      getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
      initialScrollIndex={start}
      initialNumToRender={8}
      renderItem={({ item }) => {
        const on = item.id === currentId;
        return (
          <TouchableOpacity
            style={[styles.row, on && styles.rowOn]}
            onPress={() => onPlay(item, queue)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={item.title}
          >
            <View>
              <Thumb uri={item.image} style={styles.rowThumb} />
              {on ? (
                <View style={styles.rowPlaying}>
                  <Ionicons name="stats-chart" size={18} color="#fff" />
                </View>
              ) : item.duration ? (
                <Text style={styles.time}>{item.duration}</Text>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {item.channelName}
              </Text>
            </View>
            <TouchableOpacity onPress={() => openMenu(item)} hitSlop={10} accessibilityLabel="More options">
              <Ionicons name="ellipsis-vertical" size={17} color={YT.text} />
            </TouchableOpacity>
          </TouchableOpacity>
        );
      }}
    />
  );
}

/** The playlist beside the video in fullscreen. */
export function QueueSide({
  video,
  queue: given,
  onPlay,
  onClose,
}: {
  video: YtVideo;
  queue?: YtQueue;
  onPlay: (video: YtVideo, queue: YtQueue) => void;
  onClose: () => void;
}) {
  const { queue, isLoading, isError, retry } = useQueueOf(video, given, true);
  const loop = useYtPlayerStore((s) => s.loop);
  const toggleLoop = useYtPlayerStore((s) => s.toggleLoop);
  const index = queue ? queue.videos.findIndex((v) => v.id === video.id) : -1;
  return (
    <View style={styles.side}>
      <View style={styles.sideHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.sideTitle} numberOfLines={1}>
            {queue?.title ?? "Playlist"}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {queue ? `${index + 1}/${queue.videos.length}` : "A mix made from this video"}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.icon}
          onPress={toggleLoop}
          accessibilityRole="switch"
          accessibilityState={{ checked: loop }}
          accessibilityLabel="Repeat playlist"
        >
          <Ionicons name="repeat" size={23} color={loop ? YT.blue : YT.text} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.icon} onPress={onClose} accessibilityLabel="Close playlist">
          <Ionicons name="close" size={26} color={YT.text} />
        </TouchableOpacity>
      </View>
      {queue && queue.videos.length > 1 ? (
        <QueueRows queue={queue} currentId={video.id} onPlay={onPlay} />
      ) : (
        <View style={styles.centre}>
          {isLoading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.message}>
                {isError ? "Couldn't load a playlist." : "There is no playlist for this video."}
              </Text>
              {isError ? (
                <TouchableOpacity style={styles.chip} onPress={() => retry()}>
                  <Text style={styles.chipText}>Try again</Text>
                </TouchableOpacity>
              ) : null}
            </>
          )}
        </View>
      )}
    </View>
  );
}

type MoreTab = "all" | "channel" | "related" | "you";
const NONE: YtVideo[] = [];

/** "More videos" over the whole picture: large cards side by side. */
export function MoreVideos({
  video,
  related,
  onPlay,
  onClose,
}: {
  video: YtVideo;
  related: YtVideo[];
  onPlay: (video: YtVideo) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const [tab, setTab] = useState<MoreTab>("all");
  const openMenu = useYtUiStore((s) => s.openMenu);
  const channel = video.channelName;
  // Something else the user watched lately, so this differs from "Related".
  const seed = useYtHistoryStore(
    (s) => s.items.find((v) => !v.isShort && v.id !== video.id && v.channelName !== channel)?.id,
  );

  const fromChannel = useQuery({
    queryKey: ["yt", "channel", channel],
    queryFn: async ({ signal }) =>
      (await fetchVideos(channel, 1, signal)).filter((v) => v.channelName === channel),
    enabled: !!channel,
    staleTime: 1000 * 60 * 10,
  });
  const forYou = useQuery({
    queryKey: ["yt", "foryou", seed],
    queryFn: ({ signal }) => fetchRelated(seed!, signal),
    enabled: !!seed,
    staleTime: 1000 * 60 * 10,
  });

  const lists: Record<MoreTab, YtVideo[]> = useMemo(() => {
    const clean = (list: YtVideo[]) => {
      const seen = new Set([video.id]);
      return list.filter((v) => !v.isShort && !seen.has(v.id) && !!seen.add(v.id));
    };
    const mine = clean(fromChannel.data ?? NONE);
    const you = clean(forYou.data ?? NONE);
    return {
      all: clean(interleave([related, mine, you])),
      channel: mine,
      related: clean(related),
      you,
    };
  }, [related, fromChannel.data, forYou.data, video.id]);

  const tabs: { key: MoreTab; label: string }[] = [
    { key: "all", label: "All" },
    ...(lists.channel.length > 0 ? [{ key: "channel" as const, label: `From ${channel}` }] : []),
    { key: "related", label: "Related" },
    ...(lists.you.length > 0 ? [{ key: "you" as const, label: "For you" }] : []),
  ];
  const tall = H > W;
  const cardW = tall ? W - 48 : Math.min(W * 0.42, ((H - 170) * 16) / 9);
  const side = Math.max(insets.left, 24);

  return (
    <View style={[styles.more, { paddingTop: tall ? insets.top + 8 : 10 }]}>
      <View style={[styles.moreHead, { paddingHorizontal: side }]}>
        <Text style={styles.sideTitle}>More videos</Text>
        <TouchableOpacity style={styles.icon} onPress={onClose} accessibilityLabel="Close more videos">
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.chips, { paddingHorizontal: side }]}
        >
          {tabs.map((t) => {
            const on = t.key === tab;
            return (
              <TouchableOpacity
                key={t.key}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => setTab(t.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && { color: YT.bg }]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
      <FlatList
        key={`${tab}-${tall}`}
        horizontal={!tall}
        data={lists[tab]}
        keyExtractor={(v) => v.id}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: side, gap: 16, paddingBottom: 16 }}
        initialNumToRender={3}
        windowSize={5}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={{ width: cardW }}
            activeOpacity={0.85}
            onPress={() => onPlay(item)}
            accessibilityRole="button"
            accessibilityLabel={item.title}
          >
            <View>
              <Thumb uri={item.image} style={[styles.cardThumb, { height: (cardW * 9) / 16 }]} />
              {item.duration ? <Text style={styles.time}>{item.duration}</Text> : null}
            </View>
            <View style={styles.cardFoot}>
              {item.channelAvatar ? (
                <Image source={{ uri: item.channelAvatar }} style={styles.avatar} />
              ) : (
                <View style={styles.avatar} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {[item.channelName, item.views, item.publishedTime].filter(Boolean).join("  ·  ")}
                </Text>
              </View>
              <TouchableOpacity onPress={() => openMenu(item)} hitSlop={10} accessibilityLabel="More options">
                <Ionicons name="ellipsis-horizontal" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<ActivityIndicator color="#fff" style={{ margin: 40 }} />}
      />
    </View>
  );
}

const ROW = 78;
const styles = StyleSheet.create({
  side: { flex: 1, backgroundColor: "#0f0f0f" },
  sideHead: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, paddingVertical: 8 },
  sideTitle: { flexShrink: 1, color: "#fff", fontSize: 18, fontWeight: "700" },
  meta: { color: YT.muted, fontSize: 12.5, marginTop: 2 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: { height: ROW, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12 },
  rowOn: { backgroundColor: "rgba(255,255,255,0.1)" },
  rowThumb: { width: 116, height: 65, borderRadius: 8, backgroundColor: "#222" },
  rowPlaying: { ...StyleSheet.absoluteFill, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.45)" },
  rowTitle: { color: YT.text, fontSize: 14, lineHeight: 18, fontWeight: "500" },
  time: { position: "absolute", right: 5, bottom: 5, overflow: "hidden", borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1, color: "#fff", fontSize: 11.5, fontWeight: "600", backgroundColor: "rgba(0,0,0,0.75)" },
  centre: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, padding: 24 },
  message: { color: YT.muted, fontSize: 14, textAlign: "center" },
  more: { flex: 1, backgroundColor: "rgba(12,10,10,0.86)" },
  moreHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  chips: { gap: 8, paddingTop: 2, paddingBottom: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 9, backgroundColor: "rgba(255,255,255,0.14)", justifyContent: "center" },
  chipOn: { backgroundColor: YT.text },
  chipText: { color: YT.text, fontSize: 14, fontWeight: "600" },
  cardThumb: { width: "100%", borderRadius: 12, backgroundColor: "#222" },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#333" },
});
