import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import { prefetchStreams } from "../api";
import { useYtHistoryStore, useYtLikesStore } from "../history";
import { prepareShorts, useYtPlayback, useYtShortsFeed, useYtWatch } from "../hooks";
import { useYtFeedStore, useYtPlayerStore, useYtUiStore } from "../playerStore";
import { markShortWatched, saveShortsReserve } from "../recommend";
import { useYtHiddenStore, useYtLibraryStore, useYtSubsStore } from "../store";
import type { YtVideo } from "../types";
import { notify, shareVideo } from "../utils";
import CommentsPanel from "../components/CommentsPanel";
import Thumb from "../components/Thumb";
import YtPlayer, { type YtPlayerHandle } from "../components/YtPlayer";

type ItemProps = {
  video: YtVideo;
  height: number;
  /** The Short on screen, while the screen is focused. */
  playing: boolean;
  /** Close to the one on screen: its player is loaded and holds its first picture. */
  loaded: boolean;
  /** 0 = full screen, 1 = shrunk above the comments. */
  shrink: SharedValue<number>;
  /** Room above the comments panel. */
  topInset: number;
  stageHeight: number;
  onComments: () => void;
  onStarted: () => void;
};

const ShortItem = memo(function ShortItem({
  video,
  height,
  playing,
  loaded,
  shrink,
  topInset,
  stageHeight,
  onComments,
  onStarted,
}: ItemProps) {
  const player = useRef<YtPlayerHandle>(null);
  const [userPaused, setUserPaused] = useState(false);
  const [wide, setWide] = useState(false);
  const [settled, setSettled] = useState(false);
  const liked = useYtLikesStore((s) => s.liked.some((v) => v.id === video.id));
  const toggleLiked = useYtLikesStore((s) => s.toggle);
  const saved = useYtLibraryStore((s) => s.saved.some((v) => v.id === video.id));
  const toggleSaved = useYtLibraryStore((s) => s.toggleSaved);
  const openDownload = useYtUiStore((s) => s.openDownload);
  const record = useYtHistoryStore((s) => s.record);

  // Title and channel arrive with the stream. Likes and the avatar need the
  // page, which is only asked for once the user stays on a Short.
  const info = useYtPlayback(video.link, loaded).data?.info;
  const watch = useYtWatch(video, video.link, playing && settled);
  const title = (video.title !== "Short" && video.title) || info?.title || "";
  const channel = watch.data?.video.channelName || video.channelName || info?.channelName || "";
  const avatar = watch.data?.video.channelAvatar || video.channelAvatar;
  const subscribed = useYtSubsStore((s) => !!channel && s.channels.includes(channel));
  const toggleSub = useYtSubsStore((s) => s.toggle);

  const full: YtVideo = useMemo(
    () => ({
      ...video,
      title: title || video.title,
      channelName: channel,
      channelAvatar: avatar,
      views: video.views || info?.views || "",
      isShort: true,
    }),
    [video, title, channel, avatar, info?.views],
  );
  const latest = useRef(full);
  latest.current = full;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!loaded) setReady(false);
  }, [loaded]);
  // The swipe is over and this one plays: time to prepare another.
  useEffect(() => {
    if (!playing || !ready) return;
    const timer = setTimeout(onStarted, 350);
    return () => clearTimeout(timer);
  }, [playing, ready, onStarted]);
  const at = useRef({ position: 0, length: 0 });
  const played = useSharedValue(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setSettled(true);
      markShortWatched(video.id);
    }, 900);
    return () => {
      clearTimeout(timer);
      const { position, length } = at.current;
      if (position > 1) record(latest.current, position, length);
      setUserPaused(false);
      // Coming back to a Short starts it again.
      player.current?.seek(0);
      at.current = { position: 0, length };
    };
  }, [playing, video.id, record]);

  // ---- double tap to like ----
  const heart = useSharedValue(0);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      lastTap.current = 0;
      if (!liked) toggleLiked(full);
      heart.value = withSequence(
        withSpring(1, { damping: 9, stiffness: 260 }),
        withDelay(260, withTiming(0, { duration: 200 })),
      );
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => setUserPaused((v) => !v), 280);
  };
  const heartStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, heart.value * 1.4),
    transform: [{ scale: heart.value }],
  }));
  const playedStyle = useAnimatedStyle(() => ({ width: `${played.value * 100}%` }));

  const stage = useAnimatedStyle(() => {
    const room = stageHeight - topInset - 12;
    const scale = 1 + (room / height - 1) * shrink.value;
    return {
      borderRadius: (shrink.value * 14) / scale,
      transform: [{ translateY: (topInset + 4) * shrink.value }, { scale }],
    };
  });
  const chrome = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, shrink.value * 2) }));

  return (
    <View style={{ height, backgroundColor: "#000" }}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.stage, stage]}>
        {loaded ? (
          <YtPlayer
            ref={player}
            link={video.link}
            videoId={video.id}
            paused={!playing || userPaused}
            waiting={!playing}
            repeat
            short
            poster={video.image}
            resizeMode={wide ? "contain" : "cover"}
            style={StyleSheet.absoluteFill}
            onReady={() => setReady(true)}
            onAspect={(aspect) => setWide(aspect > 1)}
            onProgress={(position, duration) => {
              at.current = { position: Math.max(position, at.current.position), length: duration };
              played.value = duration > 0 ? position / duration : 0;
            }}
          />
        ) : (
          <Thumb uri={video.image} style={StyleSheet.absoluteFill} />
        )}
        <Pressable
          style={[StyleSheet.absoluteFill, styles.centre]}
          onPress={onTap}
          accessibilityRole="button"
          accessibilityLabel={userPaused ? "Play" : "Pause"}
        >
          {userPaused && playing ? (
            <View style={styles.playBadge}>
              <Ionicons name="play" size={34} color="#fff" style={{ marginLeft: 4 }} />
            </View>
          ) : null}
          <Animated.View style={[styles.heart, heartStyle]} pointerEvents="none">
            <Ionicons name="thumbs-up" size={92} color="#fff" />
          </Animated.View>
        </Pressable>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, chrome]} pointerEvents="box-none">
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.65)"]}
          style={styles.shade}
          pointerEvents="none"
        />
        <View style={styles.rail} pointerEvents="box-none">
          <RailButton
            icon={liked ? "thumbs-up" : "thumbs-up-outline"}
            label={watch.data?.likes || "Like"}
            name="Like"
            active={liked}
            onPress={() => toggleLiked(full)}
          />
          <RailButton icon="chatbubble-ellipses-outline" label="Comments" onPress={onComments} />
          <RailButton
            icon={saved ? "bookmark" : "bookmark-outline"}
            label={saved ? "Saved" : "Save"}
            onPress={() => notify(toggleSaved(full) ? "Saved to Watchlist" : "Removed from Watchlist")}
          />
          <RailButton icon="arrow-redo-outline" label="Share" onPress={() => shareVideo(full)} />
          <RailButton icon="download-outline" label="Download" onPress={() => openDownload(full)} />
        </View>

        <View style={styles.bottom} pointerEvents="box-none">
          {channel ? (
            <View style={styles.channelRow}>
              {avatar ? (
                <Image source={{ uri: avatar }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.centre]}>
                  <Text style={styles.avatarText}>{channel.replace("@", "")[0]?.toUpperCase()}</Text>
                </View>
              )}
              <Text style={styles.channel} numberOfLines={1}>
                {channel}
              </Text>
              <TouchableOpacity
                style={[styles.sub, subscribed && styles.subOn]}
                onPress={() => toggleSub(channel)}
                accessibilityRole="button"
              >
                <Text style={[styles.subText, subscribed && { color: "#fff" }]}>
                  {subscribed ? "Subscribed" : "Subscribe"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <Text style={styles.desc} numberOfLines={2}>
            {title}
          </Text>
        </View>
        <View style={styles.track} pointerEvents="none">
          <Animated.View style={[styles.played, playedStyle]} />
        </View>
      </Animated.View>
    </View>
  );
});

function RailButton({
  icon,
  label,
  name,
  onPress,
  active,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  name?: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.railBtn}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={name ?? label}
    >
      <View style={styles.railIcon}>
        <Ionicons name={icon} size={26} color={active ? "#3ea6ff" : "#fff"} />
      </View>
      <Text style={styles.railLabel} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const NONE: YtVideo[] = [];

export default function YtShortsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const given: YtVideo[] = route.params?.items ?? NONE;
  const startIndex: number = given.length > 0 ? (route.params?.startIndex ?? 0) : 0;

  const session = useYtFeedStore((s) => s.shorts);
  const nextShorts = useYtFeedStore((s) => s.nextShorts);
  // Opened from a shelf or search: go on from that Short.
  const seed = given[startIndex]?.id;
  const feed = useYtShortsFeed(session, seed, focused);
  const hiddenVideos = useYtHiddenStore((s) => s.videos);

  const items = useMemo(() => {
    const seen = new Set<string>(hiddenVideos);
    return [...given, ...(feed.data ?? [])].filter((v) => !seen.has(v.id) && !!seen.add(v.id));
  }, [given, feed.data, hiddenVideos]);

  // A floating video gives up its surface when Shorts opens. Players created in
  // that same moment can stay without a picture, so they wait for it to go.
  const [clear, setClear] = useState(false);
  useEffect(() => {
    if (!focused) {
      setClear(false);
      return;
    }
    const timer = setTimeout(() => setClear(true), useYtPlayerStore.getState().session ? 450 : 0);
    return () => clearTimeout(timer);
  }, [focused]);

  const [height, setHeight] = useState(0);
  const [active, setActive] = useState(startIndex);
  const [started, setStarted] = useState(false);
  const [comments, setComments] = useState(false);
  const shrink = useSharedValue(0);
  const list = useRef<FlatList<YtVideo>>(null);
  const activeRef = useRef(active);

  const go = useCallback((index: number) => {
    activeRef.current = index;
    setStarted(false);
    setActive(index);
  }, []);

  // Another Short was opened, or a new feed began.
  const feedKey = `${session}:${seed ?? ""}:${startIndex}`;
  const lastKey = useRef(feedKey);
  useEffect(() => {
    if (lastKey.current === feedKey) return;
    lastKey.current = feedKey;
    go(startIndex);
    setComments(false);
    list.current?.scrollToOffset({ offset: startIndex * height, animated: false });
  }, [feedKey, startIndex, height, go]);

  useEffect(() => {
    shrink.value = withTiming(comments ? 1 : 0, {
      duration: comments ? 300 : 240,
      easing: Easing.bezier(0.2, 0, 0, 1),
    });
  }, [comments, shrink]);

  useEffect(() => {
    if (!focused || !comments) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setComments(false);
      return true;
    });
    return () => sub.remove();
  }, [focused, comments]);

  // Links and pictures of the next Shorts are ready before they are swiped to.
  useEffect(() => {
    if (!focused) return;
    for (let i = active; i <= active + 4; i++) if (items[i]) prefetchStreams(items[i].link);
    const pictures = items.slice(active + 1, active + 7).map((v) => v.image);
    if (pictures.length > 0) Image.prefetch(pictures).catch(() => {});
  }, [active, items, focused]);

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    if (focused && items.length - active < 8 && hasNextPage && !isFetchingNextPage) fetchNextPage();
  }, [focused, items.length, active, hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Leaving for another tab: the next visit gets a new feed, loaded meanwhile.
  // What was not watched yet is kept for the next start of the app.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(
    () =>
      navigation.addListener("blur", () => {
        setComments(false);
        saveShortsReserve(itemsRef.current.slice(activeRef.current + 1));
        const tabs = navigation.getState();
        if (tabs?.routes?.[tabs.index]?.name === "Shorts") return;
        setTimeout(() => {
          navigation.setParams({ items: undefined, startIndex: undefined });
          prepareShorts(nextShorts());
        }, 400);
      }),
    [navigation, nextShorts],
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (height <= 0) return;
      const index = Math.max(
        0,
        Math.min(itemsRef.current.length - 1, Math.round(e.nativeEvent.contentOffset.y / height)),
      );
      if (index !== activeRef.current) go(index);
    },
    [height, go],
  );

  const onStarted = useCallback(() => setStarted(true), []);
  const openComments = useCallback(() => setComments(true), []);
  const stageHeight = Math.round(height * 0.4);
  const current = items[active];
  const topStyle = useAnimatedStyle(() => ({ opacity: 1 - Math.min(1, shrink.value * 2) }));

  return (
    <View style={styles.root} onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}>
      {height > 0 && items.length > 0 ? (
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(v) => v.id}
          pagingEnabled
          scrollEnabled={!comments}
          showsVerticalScrollIndicator={false}
          initialScrollIndex={Math.min(startIndex, items.length - 1)}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          windowSize={7}
          // Clipping detaches the waiting players, which then lose their picture.
          removeClippedSubviews={false}
          maxToRenderPerBatch={3}
          initialNumToRender={2}
          onScroll={onScroll}
          scrollEventThrottle={16}
          extraData={`${active}:${started}:${focused}:${clear}`}
          renderItem={({ item, index }) => {
            const ahead = index - active;
            return (
              <ShortItem
                video={item}
                height={height}
                playing={focused && ahead === 0}
                // Three players at most. The one just left keeps its picture
                // until the current one plays, then its place goes to the one
                // after next.
                loaded={focused && clear && (ahead === 0 || ahead === 1 || ahead === (started ? 2 : -1))}
                shrink={shrink}
                topInset={insets.top}
                stageHeight={stageHeight}
                onComments={openComments}
                onStarted={onStarted}
              />
            );
          }}
        />
      ) : feed.isLoading || height === 0 ? (
        <View style={styles.message}>
          <ActivityIndicator color="#fff" />
        </View>
      ) : (
        <View style={styles.message}>
          <Text style={styles.messageText}>Couldn't load Shorts.</Text>
          <TouchableOpacity style={styles.retry} onPress={() => feed.refetch()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      )}

      <Animated.View
        style={[styles.top, { paddingTop: insets.top }, topStyle]}
        pointerEvents={comments ? "none" : "box-none"}
      >
        <TouchableOpacity
          style={styles.topBtn}
          accessibilityLabel="Back"
          onPress={() => navigation.navigate("HomeTab")}
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Shorts</Text>
        <TouchableOpacity
          style={styles.topBtn}
          accessibilityLabel="Shorts history"
          onPress={() => navigation.navigate("Watchlist", { tab: "history", filter: "shorts" })}
        >
          <Ionicons name="time-outline" size={25} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.topBtn}
          accessibilityLabel="Search"
          onPress={() => navigation.navigate("YtSearch")}
        >
          <Ionicons name="search-outline" size={24} color="#fff" />
        </TouchableOpacity>
      </Animated.View>

      {current ? (
        <View style={[styles.sheet, { top: stageHeight }]} pointerEvents="box-none">
          <CommentsPanel
            key={current.id}
            visible={comments}
            onClose={() => setComments(false)}
            link={current.link}
            videoId={current.id}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000" },
  stage: { overflow: "hidden", backgroundColor: "#000", transformOrigin: "50% 0%" },
  centre: { alignItems: "center", justifyContent: "center" },
  message: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  messageText: { color: "#fff", fontSize: 14 },
  retry: { backgroundColor: "#272727", paddingHorizontal: 18, paddingVertical: 10, borderRadius: 18 },
  retryText: { color: "#fff", fontWeight: "600" },
  top: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", paddingHorizontal: 4 },
  topTitle: { flex: 1, color: "#fff", fontSize: 20, fontWeight: "700", paddingVertical: 12 },
  topBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  playBadge: { width: 76, height: 76, borderRadius: 38, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center" },
  heart: { position: "absolute" },
  shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: 260 },
  rail: { position: "absolute", right: 6, bottom: 28, width: 64, alignItems: "center", gap: 16 },
  railBtn: { width: 64, alignItems: "center", gap: 3 },
  railIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(0,0,0,0.32)", alignItems: "center", justifyContent: "center" },
  railLabel: { color: "#fff", fontSize: 12, fontWeight: "600" },
  bottom: { position: "absolute", left: 14, right: 84, bottom: 28, gap: 10 },
  channelRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: "#3a3a3a" },
  avatarText: { color: "#fff", fontWeight: "700" },
  channel: { flexShrink: 1, color: "#fff", fontSize: 15, fontWeight: "700" },
  sub: { height: 32, paddingHorizontal: 13, borderRadius: 16, backgroundColor: "#fff", justifyContent: "center" },
  subOn: { backgroundColor: "rgba(255,255,255,0.2)" },
  subText: { color: "#0f0f0f", fontSize: 13, fontWeight: "700" },
  desc: { color: "#fff", fontSize: 14, lineHeight: 19 },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2.5, backgroundColor: "rgba(255,255,255,0.25)" },
  played: { height: 2.5, backgroundColor: "#ff0033" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
