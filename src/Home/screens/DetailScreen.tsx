import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  Image,
  Alert,
  Linking,
  Modal,
  Pressable,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Dimensions,
  Animated,
  Share,
  Easing,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePlayerStore, type PlayerMeta } from "@/store/usePlayerStore";
import { episodeLabel, toPlayerEpisodes } from "@/lib/episodes";
import { useMeta, useStream, useEpisodes } from "@/hooks/useProvider";
import { useProviderStore } from "@/store/useProviderStore";
import { useWatchlistStore } from "@/store/useWatchlistStore";
import { useThemeStore } from "@/store/useThemeStore";
import { usePreferencesStore } from "@/store/usePreferencesStore";
import {
  isBrowserDownload,
  normalizeStreams,
  selectPlaybackStreams,
  type PlayableStream,
} from "@/lib/streams";
import { prepareDownloadStreams } from "@/lib/mux";
import { providerApi } from "@/lib/providerApi";
import { currentRouteName, goBack } from "@/navigation/navigationRef";
import SeasonList, { LinkItem, type PlayCtx } from "@/components/SeasonList";
import DownloadButton from "@/components/DownloadButton";
import Skeleton from "@/components/Skeleton";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");
const BACKDROP_HEIGHT = SCREEN_HEIGHT * 0.34; // ✅ slightly smaller

// ===== Skeleton Shimmer Primitive =====
function Shimmer({ style, width, height, borderRadius = 6 }: any) {
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(shimmerAnim, {
        toValue: 1,
        duration: 1200,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [shimmerAnim]);

  const translateX = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-SCREEN_WIDTH, SCREEN_WIDTH],
  });

  return (
    <View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: "#1f1f1f",
          overflow: "hidden",
        },
        style,
      ]}
    >
      <Animated.View
        style={{
          ...StyleSheet.absoluteFill,
          transform: [{ translateX }],
        }}
      >
        <LinearGradient
          colors={["#1f1f1f", "#2a2a2a", "#1f1f1f"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{ width: SCREEN_WIDTH * 1.2, height: "100%" }}
        />
      </Animated.View>
    </View>
  );
}

// ===== Full-page skeleton matching the real layout =====
function DetailSkeleton() {
  return (
    <ScrollView showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      {/* Backdrop skeleton */}
      <View style={styles.backdropWrap}>
        <View
          style={{ width: "100%", height: "100%", backgroundColor: "#1a1a1a" }}
        />
      </View>

      {/* Logo skeleton */}
      <View style={styles.logoWrap}>
        <Shimmer width={SCREEN_WIDTH * 0.55} height={58} borderRadius={6} />
      </View>

      {/* Meta row skeleton */}
      <View style={styles.metaRow}>
        <Shimmer width={44} height={12} borderRadius={4} />
        <View style={{ width: 12 }} />
        <Shimmer width={54} height={16} borderRadius={4} />
        <View style={{ width: 12 }} />
        <Shimmer width={52} height={12} borderRadius={4} />
        <View style={{ width: 12 }} />
        <Shimmer width={86} height={12} borderRadius={4} />
      </View>

      {/* Watch Now button skeleton */}
      <View style={styles.watchNowWrap}>
        <Shimmer width="100%" height={44} borderRadius={10} />
      </View>

      {/* Genre row skeleton */}
      <View style={{ ...styles.genreScroll, justifyContent: "center" }}>
        <Shimmer width={62} height={12} borderRadius={4} />
        <View style={{ width: 18 }} />
        <Shimmer width={72} height={12} borderRadius={4} />
        <View style={{ width: 18 }} />
        <Shimmer width={96} height={12} borderRadius={4} />
      </View>

      {/* Synopsis skeleton */}
      <View style={styles.synopsisWrap}>
        <Shimmer
          width="100%"
          height={11}
          borderRadius={4}
          style={{ marginBottom: 8 }}
        />
        <Shimmer
          width="100%"
          height={11}
          borderRadius={4}
          style={{ marginBottom: 8 }}
        />
        <Shimmer
          width="92%"
          height={11}
          borderRadius={4}
          style={{ marginBottom: 8 }}
        />
        <Shimmer width="70%" height={11} borderRadius={4} />
      </View>

      {/* Action row skeleton */}
      <View style={styles.actionRow}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.actionItem}>
            <Shimmer width={26} height={26} borderRadius={13} />
            <View style={{ height: 6 }} />
            <Shimmer width={52} height={10} borderRadius={4} />
          </View>
        ))}
      </View>

      {/* Episodes heading skeleton */}
      <View style={styles.contentSection}>
        <Shimmer
          width={110}
          height={16}
          borderRadius={6}
          style={{ marginBottom: 16 }}
        />
        <Shimmer
          width="100%"
          height={60}
          borderRadius={12}
          style={{ marginBottom: 10 }}
        />
        <Shimmer
          width="100%"
          height={60}
          borderRadius={12}
          style={{ marginBottom: 10 }}
        />
        <Shimmer width="100%" height={60} borderRadius={12} />
      </View>
    </ScrollView>
  );
}

// Format runtime: "133 min" → "2h 13m"
const formatRuntime = (val?: string | number) => {
  if (!val) return null;
  const mins =
    typeof val === "number"
      ? val
      : parseInt(String(val).match(/\d+/)?.[0] || "", 10);
  if (!mins || isNaN(mins)) return null;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
};

const formatStreamSize = (stream: PlayableStream) => {
  const raw = stream.raw || {};
  const value = raw.size ?? raw.sizeBytes ?? raw.filesize ?? raw.fileSize;
  if (typeof value === "number" && value > 0) {
    return value >= 1024 ** 3
      ? `${(value / 1024 ** 3).toFixed(2)} GB`
      : `${Math.round(value / 1024 ** 2)} MB`;
  }
  if (typeof value === "string" && value.trim()) return value.trim();
  return "";
};

export default function DetailScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const [rated, setRated] = useState(false);

  const slideAnim = useRef(new Animated.Value(40)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  const globalActiveProvider = useProviderStore((s) => s.activeProvider);
  const providerId = route.params?.providerId || globalActiveProvider;
  const { primaryColor } = useThemeStore();
  const { movie } = route.params;
  const setVideo = usePlayerStore((s) => s.setVideo);

  const toggleWatchlist = useWatchlistStore((s) => s.toggleWatchlist);
  const watchlistMovies = useWatchlistStore((s) => s.movies);
  const inWatchlist = watchlistMovies.some((m) => m.link === movie.link);

  const {
    data: meta,
    isLoading: isMetaLoading,
    isError: isMetaError,
    refetch: refetchMeta,
    isRefetching: isMetaRefetching,
  } = useMeta(providerId, movie.link);

  type StartSource = "watch" | "list";
  const [streamLink, setStreamLink] = useState("");
  const [streamType, setStreamType] = useState("movie");
  const [shouldFetchStream, setShouldFetchStream] = useState(false);
  const [starting, setStarting] = useState<null | {
    link: string;
    source: StartSource;
    stage?: string;
  }>(null);
  const [playbackError, setPlaybackError] = useState<{
    message: string;
    browserUrl?: string;
  } | null>(null);
  const startInFlight = useRef(false);
  const playbackAbort = useRef<AbortController | null>(null);
  const launchingRef = useRef(false);
  const playCtxRef = useRef<PlayCtx | null>(null);
  // Assigned after filteredLinkList exists; builds the player's meta
  // (qualities, episodes, "Episode N" label) for a link being played.
  const buildMetaRef = useRef<(link: string, type: string) => PlayerMeta>(
    () => null,
  );
  // Quality/episode info is a bonus: if building it ever fails, playback must
  // still start with the basic title info.
  const safeMeta = (link: string, type: string): PlayerMeta => {
    try {
      return buildMetaRef.current(link, type);
    } catch (error) {
      console.log("[play] meta build failed, using basic meta", error);
      return {
        title: meta?.title || movie.title,
        link,
        providerId,
        type,
        image: meta?.poster || meta?.image || movie.image,
      };
    }
  };
  const safeMetaRef = useRef(safeMeta);
  safeMetaRef.current = safeMeta;
  const mountedRef = useRef(true);
  const lastAttempt = useRef<
    | {
        kind: "stream";
        link: string;
        type: string;
        source: StartSource;
        ctx?: PlayCtx;
      }
    | { kind: "episodes"; link: string }
    | null
  >(null);
  const { refetch: fetchStream } = useStream(
    providerId,
    streamLink,
    streamType,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      playbackAbort.current?.abort();
    };
  }, []);

  const [pendingEpisodesUrl, setPendingEpisodesUrl] = useState("");
  const {
    data: pendingEpisodes,
    error: pendingEpisodesError,
    refetch: refetchPendingEpisodes,
  } = useEpisodes(providerId, pendingEpisodesUrl);

  // When the provider fails after the placeholder player already opened, the
  // spinner would otherwise stay on screen forever with the error hidden
  // behind it. Close the pending player and surface the failure here.
  const failPendingStart = useCallback(
    (message: string, browserUrl?: string) => {
      setStarting(null);
      setPlaybackError({ message, browserUrl });
      const playerState = usePlayerStore.getState();
      if (
        playerState.currentVideoUrl === "pending://stream" &&
        playerState.playerMeta?.link === streamLink
      ) {
        playerState.close();
        if (currentRouteName() === "Player" && !goBack()) {
          navigation.navigate("Home" as never);
        }
      }
    },
    [navigation, streamLink],
  );

  const startPlayback = useCallback(
    (link: string, type: string, source: StartSource, ctx?: PlayCtx) => {
      if (!link || startInFlight.current || launchingRef.current) return;
      launchingRef.current = true;
      playCtxRef.current = ctx ?? null;
      setPlaybackError(null);
      setStarting({ link, source, stage: "Preparing stream…" });
      lastAttempt.current = { kind: "stream", link, type, source, ctx };
      // Open the player immediately with a placeholder; the real stream
      // replaces it when the provider resolves.
      setVideo(
        "pending://stream",
        [],
        0,
        safeMetaRef.current(link, type),
      );
      if (navigation.isFocused()) {
        navigation.navigate("Player");
      }
      setStreamLink(link);
      setStreamType(type);
      setShouldFetchStream(true);
    },
    [meta, movie, navigation, setVideo, providerId],
  );

  useEffect(() => {
    if (!pendingEpisodesError || !pendingEpisodesUrl) return;
    launchingRef.current = false;
    setStarting(null);
    setPlaybackError({ message: "Could not load episodes for this title." });
  }, [pendingEpisodesError, pendingEpisodesUrl]);

  useEffect(() => {
    if (!pendingEpisodesUrl || !pendingEpisodes) return;
    if (pendingEpisodes.length > 0) {
      setPendingEpisodesUrl("");
      launchingRef.current = false;
      startPlayback(pendingEpisodes[0].link, "series", "watch", {
        qualityIndex: 0,
        itemIndex: 0,
        items: pendingEpisodes,
        isEpisode: true,
      });
    } else {
      launchingRef.current = false;
      setStarting(null);
      setPlaybackError({ message: "No episodes were found for this title." });
    }
  }, [pendingEpisodes, pendingEpisodesUrl, startPlayback]);

  const [extra, setExtra] = useState<any>(null);
  useEffect(() => {
    if (!meta) return;
    let cancelled = false;
    const type = (meta.type || movie.type) === "series" ? "series" : "movie";
    const apply = (m: any) => {
      if (!cancelled && m) setExtra(m);
    };
    if (meta.imdbId) {
      fetch(`https://v3-cinemeta.strem.io/meta/${type}/${meta.imdbId}.json`)
        .then((r) => r.json())
        .then((j) => apply(j?.meta))
        .catch(() => {});
    } else {
      fetch(
        `https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(
          meta.title || movie.title,
        )}.json`,
      )
        .then((r) => r.json())
        .then((j) => apply(j?.metas?.[0]))
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [meta?.imdbId, meta?.type, meta?.title]);

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 9,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 450,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slideAnim, fadeAnim]);

  useEffect(() => {
    if (!shouldFetchStream || !streamLink) return;
    if (startInFlight.current) return;
    startInFlight.current = true;
    playbackAbort.current?.abort();
    const controller = new AbortController();
    playbackAbort.current = controller;
    const fetchAndPlay = async () => {
      try {
        const { data, error } = await fetchStream();
        if (!mountedRef.current || controller.signal.aborted) return;
        if (error || !data) {
          failPendingStart(
            error instanceof Error
              ? error.message
              : "Could not get a playable stream from this realm.",
          );
          return;
        }
        const streams: any[] = Array.isArray(data) ? data : [data];
        console.log(`[play] provider returned ${streams.length} stream(s)`);
        setStarting((current) =>
          current ? { ...current, stage: "Checking servers…" } : current,
        );
        const selection = await selectPlaybackStreams(streams, {
          preference: usePreferencesStore.getState().defaultQuality,
          signal: controller.signal,
          budgetMs: 3000,
          probeTimeoutMs: 2600,
        });
        if (!mountedRef.current || controller.signal.aborted) return;
        if (selection.streams.length === 0) {
          const browserUrl = normalizeStreams(streams).find(isBrowserDownload)?.link;
          failPendingStart(
            browserUrl
              ? "This source is available through your browser."
              : selection.skippedDownloadOnly > 0
              ? "This title is only available for download. Use Download to open the available sources."
              : "This realm returned no playable stream.",
            browserUrl,
          );
          return;
        }
        const chosen =
          selection.streams[selection.startIndex] || selection.streams[0];
        const playerState = usePlayerStore.getState();
        if (
          playerState.currentVideoUrl !== "pending://stream" ||
          playerState.playerMeta?.link !== streamLink
        ) {
          // The user closed or replaced the pending player while the provider
          // was resolving; do not hijack whatever is on screen now.
          console.log("[play] player changed while resolving; not opening");
          setStarting(null);
          return;
        }
        setPlaybackError(null);
        console.log(
          `[play] opening player: ${selection.streams.length} playable stream(s), start #${selection.startIndex}`,
        );
        setVideo(
          chosen.link,
          selection.streams,
          selection.startIndex,
          safeMetaRef.current(streamLink, streamType),
        );
        setStarting(null);
        if (navigation.isFocused()) {
          navigation.navigate("Player");
        }
      } catch (err) {
        if (!mountedRef.current || controller.signal.aborted) return;
        failPendingStart(
          err instanceof Error
            ? err.message
            : "Could not start playback for this stream.",
        );
      } finally {
        if (playbackAbort.current === controller) playbackAbort.current = null;
        if (mountedRef.current) {
          setShouldFetchStream(false);
        }
        startInFlight.current = false;
        launchingRef.current = false;
      }
    };
    void fetchAndPlay();
  }, [
    shouldFetchStream,
    streamLink,
    streamType,
    fetchStream,
    navigation,
    setVideo,
    meta,
    movie,
    providerId,
    failPendingStart,
  ]);

  const filteredLinkList: LinkItem[] = useMemo(() => {
    if (!meta?.linkList || meta.linkList.length === 0) {
      return [
        {
          title: "Default",
          directLinks: [
            {
              link: movie.link,
              title: meta?.title || "Play",
              type: meta?.type || "movie",
            },
          ],
        },
      ];
    }
    return meta.linkList;
  }, [meta?.linkList, meta?.title, meta?.type, movie.link]);

  buildMetaRef.current = (link: string, type: string): PlayerMeta => {
    const isSeries = (meta?.type || movie.type) === "series";
    const ctx = playCtxRef.current;
    const items = toPlayerEpisodes(ctx?.items);
    const current = items.find((item) => item.link === link);
    const itemIndex = ctx ? Math.max(0, ctx.itemIndex) : 0;
    return {
      title: meta?.title || movie.title,
      link,
      providerId,
      type,
      image: meta?.poster || meta?.image || movie.image,
      isSeries,
      qualities: filteredLinkList.map((entry) => ({
        label: entry.title || entry.quality || "Quality",
        episodesLink: entry.episodesLink,
        directLinks: toPlayerEpisodes(entry.directLinks),
      })),
      qualityIndex: ctx?.qualityIndex ?? 0,
      episodes: items,
      episodeNumber: isSeries ? (current?.number ?? null) : null,
      linkIndex: isSeries ? undefined : itemIndex,
      // Movies show just the title; series show "Episode N".
      episode: isSeries ? episodeLabel(current, itemIndex) : undefined,
    };
  };

  const handlePlay = (
    link: string,
    type: string,
    _episodeData?: any[],
    ctx?: PlayCtx,
  ) => {
    startPlayback(link, type, "list", ctx);
  };

  const handleWatchNow = () => {
    if (startInFlight.current || launchingRef.current) return;
    const list = meta?.linkList;
    if (!list || list.length === 0) {
      startPlayback(movie.link, meta?.type || "movie", "watch");
      return;
    }
    const first = list[0];
    if (first.directLinks && first.directLinks.length > 0) {
      const item = first.directLinks[0];
      startPlayback(item.link, item.type || "series", "watch", {
        qualityIndex: 0,
        itemIndex: 0,
        items: first.directLinks,
        isEpisode: false,
      });
    } else if (first.episodesLink) {
      launchingRef.current = true;
      setPlaybackError(null);
      setStarting({ link: first.episodesLink, source: "watch" });
      lastAttempt.current = { kind: "episodes", link: first.episodesLink };
      setPendingEpisodesUrl(first.episodesLink);
    }
  };

  const retryLast = () => {
    if (startInFlight.current || launchingRef.current) return;
    const attempt = lastAttempt.current;
    if (!attempt) return;
    if (attempt.kind === "stream") {
      startPlayback(attempt.link, attempt.type, attempt.source, attempt.ctx);
      return;
    }
    launchingRef.current = true;
    setPlaybackError(null);
    setStarting({ link: attempt.link, source: "watch" });
    void refetchPendingEpisodes();
  };

  // ── Download quality picker ───────────────────────────────────────────
  const downloadPickerResolve = useRef<
    ((stream: PlayableStream | null) => void) | null
  >(null);
  const downloadPickerBusy = useRef(false);
  const [downloadStreams, setDownloadStreams] = useState<
    PlayableStream[] | null
  >(null);

  const closeDownloadPicker = (stream: PlayableStream | null) => {
    downloadPickerResolve.current?.(stream);
    downloadPickerResolve.current = null;
    setDownloadStreams(null);
  };

  const pickDownloadStream = useCallback(async () => {
    if (downloadPickerBusy.current) return null;
    downloadPickerBusy.current = true;
    try {
      const type =
        (meta?.type || movie.type) === "series" ? "series" : "movie";
      // Streams come from the first playable entry (what "Watch now" plays);
      // the title page itself resolves only for providers without entries.
      const first = filteredLinkList[0] || meta?.linkList?.[0];
      let sourceLink: string | undefined = first?.directLinks?.[0]?.link;
      if (!sourceLink && first?.episodesLink) {
        const episodes = await providerApi.getEpisodes(
          providerId,
          first.episodesLink,
        );
        sourceLink = (episodes as any[])?.find((entry) => entry?.link)?.link;
      }
      sourceLink = sourceLink || movie.link;
      const data = await providerApi.getStream(
        providerId,
        sourceLink as string,
        first?.directLinks?.[0]?.type || type,
      );
      // Audio-only files are joined to video-only ones rather than offered.
      const normalized = prepareDownloadStreams(
        normalizeStreams(Array.isArray(data) ? data : data ? [data] : []),
      );
      const playable = normalized.filter((stream) => !stream.downloadOnly);
      const list = playable.length > 0 ? playable : normalized;
      if (list.length === 0) {
        Alert.alert(
          "Download unavailable",
          "This realm returned no downloadable stream.",
        );
        return null;
      }
      const picked = list.length === 1
        ? list[0]
        : await new Promise<PlayableStream | null>((resolve) => {
            downloadPickerResolve.current = resolve;
            setDownloadStreams(list);
          });
      if (picked && isBrowserDownload(picked)) {
        await Linking.openURL(picked.link);
        return null;
      }
      return picked ? { ...picked, sourceLink } : null;
    } catch (error: any) {
      Alert.alert(
        "Download unavailable",
        error?.message || "Could not load the available qualities.",
      );
      return null;
    } finally {
      downloadPickerBusy.current = false;
    }
  }, [filteredLinkList, meta, movie.link, movie.type, providerId]);

  const handleToggleWatchlist = () => {
    toggleWatchlist({
      link: movie.link,
      title: movie.title,
      image: movie.image,
      providerId,
      type: movie.type,
    });
  };

  const handleShare = () => {
    Share.share({
      message: `${meta?.title || movie.title} — Watch now on DragoFlix!`,
      title: meta?.title || movie.title,
    }).catch(() => {});
  };

  // ✅ Show SKELETON instead of spinner when loading
  if (isMetaLoading || !meta) {
    return (
      <View style={styles.container}>
        <StatusBar
          barStyle="light-content"
          backgroundColor="transparent"
          translucent
        />
        {isMetaError ? (
          <View style={styles.metaErrorWrap}>
            <Ionicons name="cloud-offline-outline" size={52} color="#666" />
            <Text style={styles.metaErrorText}>
              Couldn't load the details for this title.
            </Text>
            <TouchableOpacity
              style={[styles.metaErrorRetry, { backgroundColor: primaryColor }]}
              onPress={() => refetchMeta()}
              disabled={isMetaRefetching}
            >
              <Text style={styles.metaErrorRetryText}>
                {isMetaRefetching ? "Retrying…" : "Retry"}
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <DetailSkeleton />
        )}
        {/* Close button still visible during skeleton */}
        <View
          style={[styles.topBar, { paddingTop: insets.top + 10 }]}
          pointerEvents="box-none"
        >
          <View style={{ flex: 1 }} />
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            activeOpacity={0.7}
            style={styles.closeBtn}
          >
            <Ionicons
              name="close"
              size={26}
              color="#fff"
              style={{
                textShadowColor: "rgba(0,0,0,0.8)",
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 4,
              }}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  const backdrop =
    extra?.background || meta.backdrop || meta.image || movie.image;
  const logo = extra?.logo;
  const poster = meta.image || movie.image;

  const metaItems: { text?: string; badge?: string }[] = [];
  if (meta.year) metaItems.push({ text: String(meta.year) });
  const cert = extra?.certification || meta.certification;
  if (cert) metaItems.push({ badge: cert });
  const runtime = formatRuntime(
    extra?.runtime || meta.runtime || meta.duration,
  );
  if (runtime) metaItems.push({ text: runtime });
  const languages = extra?.languages || meta.languages;
  if (languages) {
    const count = Array.isArray(languages) ? languages.length : null;
    metaItems.push({ text: count ? `${count} Languages` : String(languages) });
  }

  const genreList: string[] = Array.isArray(meta.genre)
    ? meta.genre
    : typeof meta.genre === "string"
      ? meta.genre
          .split(",")
          .map((g: string) => g.trim())
          .filter(Boolean)
      : [];

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="transparent"
        translucent
      />

      <Animated.View
        style={{
          flex: 1,
          opacity: fadeAnim,
          transform: [{ translateY: slideAnim }],
        }}
      >
        <ScrollView showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          {/* 🎬 FULL-WIDTH BACKDROP */}
          <View style={styles.backdropWrap}>
            <Image
              source={{ uri: backdrop }}
              style={styles.backdropImage}
              resizeMode="cover"
            />
          </View>

          {/* 🏷 CENTERED LOGO */}
          <View style={styles.logoWrap}>
            {logo ? (
              <Image
                source={{ uri: logo }}
                style={styles.logoImage}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.logoFallbackTitle} numberOfLines={2}>
                {meta.title}
              </Text>
            )}
          </View>

          {/* 📋 META ROW */}
          {metaItems.length > 0 && (
            <View style={styles.metaRow}>
              {metaItems.map((item, i) => (
                <View key={i} style={styles.metaItemWrap}>
                  {i > 0 && <Text style={styles.metaDot}>·</Text>}
                  {item.badge ? (
                    <View style={styles.certBadge}>
                      <Text style={styles.certBadgeText}>{item.badge}</Text>
                    </View>
                  ) : (
                    <Text style={styles.metaText}>{item.text}</Text>
                  )}
                </View>
              ))}
            </View>
          )}

          {/* ▶ WATCH NOW */}
          <View style={styles.watchNowWrap}>
            <TouchableOpacity
              style={[
                styles.watchNowButton,
                !!starting && styles.watchNowButtonDisabled,
              ]}
              onPress={handleWatchNow}
              disabled={!!starting}
              activeOpacity={0.85}
            >
              {starting?.source === "watch" ? (
                <View style={styles.startingRow}>
                  <ActivityIndicator size="small" color="#0B0B0F" />
                  <Text style={styles.watchNowText}>
                    {starting.stage || "Preparing…"}
                  </Text>
                </View>
              ) : (
                <>
                  <Ionicons name="play" size={16} color="#0B0B0F" />
                  <Text style={styles.watchNowText}>Watch Now</Text>
                </>
              )}
            </TouchableOpacity>

            {playbackError && (
              <View style={styles.errorBanner}>
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color="#F87171"
                />
                <Text style={styles.errorBannerText} numberOfLines={3}>
                  {playbackError.message}
                </Text>
                {playbackError.browserUrl ? (
                  <TouchableOpacity
                    onPress={() => void Linking.openURL(playbackError.browserUrl!).catch(() =>
                      Alert.alert("Download unavailable", "Could not open the download page."),
                    )}
                    style={styles.retryBtn}
                  >
                    <Text style={styles.retryBtnText}>Open</Text>
                  </TouchableOpacity>
                ) : lastAttempt.current && (
                  <TouchableOpacity
                    onPress={retryLast}
                    style={styles.retryBtn}
                    disabled={!!starting}
                  >
                    <Text style={styles.retryBtnText}>Retry</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setPlaybackError(null)}>
                  <Ionicons name="close" size={18} color="#9A9A9A" />
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* 🎭 GENRES */}
          {genreList.length > 0 && (
            <ScrollView showsVerticalScrollIndicator={false}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.genreScroll}
            >
              {genreList.map((g, i) => (
                <View key={i} style={styles.genreItemWrap}>
                  {i > 0 && <View style={styles.genreDivider} />}
                  <Text style={styles.genreText}>{g}</Text>
                </View>
              ))}
            </ScrollView>
          )}

          {/* 📖 SYNOPSIS */}
          <View style={styles.synopsisWrap}>
            <Text style={styles.synopsisText}>
              {meta.synopsis ||
                meta.description ||
                "No description available for this title."}
            </Text>
          </View>

          {/* 🔧 ACTION ROW */}
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={handleToggleWatchlist}
            >
              <Ionicons
                name={inWatchlist ? "checkmark" : "add"}
                size={22}
                color={inWatchlist ? "#10b981" : "#F2F2F2"}
              />
              <Text style={styles.actionLabel}>Vault</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.actionItem} onPress={handleShare}>
              <Ionicons name="arrow-redo-outline" size={22} color="#F2F2F2" />
              <Text style={styles.actionLabel}>Share</Text>
            </TouchableOpacity>
            <View style={styles.actionItem}>
              <DownloadButton
                link={movie.link}
                title={meta.title || movie.title}
                providerId={providerId}
                type={meta.type || movie.type}
                image={poster}
                label="Download"
                resolveDownloadStream={pickDownloadStream}
              />
            </View>
            <TouchableOpacity
              style={styles.actionItem}
              onPress={() => setRated(!rated)}
            >
              <Ionicons
                name={rated ? "heart" : "heart-outline"}
                size={22}
                color={rated ? primaryColor : "#F2F2F2"}
              />
              <Text style={styles.actionLabel}>Rate</Text>
            </TouchableOpacity>
          </View>

          {/* 🎬 EPISODES / SERVERS */}
          <View style={styles.contentSection}>
            <SeasonList
              key={`${providerId}-${movie.link}`}
              linkList={filteredLinkList}
              providerValue={providerId}
              metaTitle={meta.title}
              sortKey={movie.link}
              poster={poster}
              onPlay={handlePlay}
              fetchingLink={
                starting?.source === "list" ? starting.link : null
              }
            />
          </View>
        </ScrollView>
      </Animated.View>

      {/* ✕ CLOSE */}
      <View
        style={[styles.topBar, { paddingTop: insets.top + 10 }]}
        pointerEvents="box-none"
      >
        <View style={{ flex: 1 }} />
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
          style={styles.closeBtn}
        >
          <Ionicons
            name="close"
            size={26}
            color="#fff"
            style={{
              textShadowColor: "rgba(0,0,0,0.8)",
              textShadowOffset: { width: 0, height: 1 },
              textShadowRadius: 4,
            }}
          />
        </TouchableOpacity>
      </View>

      <Modal
        visible={downloadStreams !== null}
        transparent
        animationType="fade"
        onRequestClose={() => closeDownloadPicker(null)}
      >
        <Pressable
          style={modalStyles.backdrop}
          onPress={() => closeDownloadPicker(null)}
        >
          <Pressable style={modalStyles.sheet} onPress={() => {}}>
            <Text style={modalStyles.title}>Choose download quality</Text>
            <Text style={modalStyles.subtitle} numberOfLines={1}>
              {meta.title || movie.title}
            </Text>
            <ScrollView showsHorizontalScrollIndicator={false}
              style={modalStyles.list}
              showsVerticalScrollIndicator={false}
            >
              {(downloadStreams || []).map((stream, index) => (
                <TouchableOpacity
                  key={`${stream.link}-${index}`}
                  style={modalStyles.row}
                  activeOpacity={0.75}
                  onPress={() => closeDownloadPicker(stream)}
                >
                  <View
                    style={[modalStyles.badge, { borderColor: primaryColor }]}
                  >
                    <Text
                      style={[modalStyles.badgeText, { color: primaryColor }]}
                    >
                      {stream.qualityLabel ||
                        (stream.height ? `${stream.height}p` : "Source")}
                    </Text>
                  </View>
                  <View style={modalStyles.rowText}>
                    <Text style={modalStyles.rowTitle} numberOfLines={1}>
                      {stream.server || "Server"}
                    </Text>
                    <Text style={modalStyles.rowDetail} numberOfLines={1}>
                      {[stream.formatLabel, formatStreamSize(stream)]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Ionicons
                    name="download-outline"
                    size={20}
                    color={primaryColor}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              style={modalStyles.cancel}
              onPress={() => closeDownloadPicker(null)}
            >
              <Text style={modalStyles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#141414" },
  metaErrorWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    paddingHorizontal: 40,
  },
  metaErrorText: {
    color: "#aaa",
    fontSize: 14,
    textAlign: "center",
    fontWeight: "500",
  },
  metaErrorRetry: {
    marginTop: 4,
    paddingHorizontal: 30,
    paddingVertical: 11,
    borderRadius: 12,
  },
  metaErrorRetryText: { color: "#fff", fontWeight: "700", fontSize: 14 },

  // ✕ Close
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    paddingHorizontal: 16,
    zIndex: 10,
  },
  closeBtn: { padding: 4 },

  // 🎬 Backdrop (smaller)
  backdropWrap: {
    width: "100%",
    height: BACKDROP_HEIGHT,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    overflow: "hidden",
    backgroundColor: "#1a1a1a",
  },
  backdropImage: { width: "100%", height: "100%" },

  // 🏷 Logo (smaller)
  logoWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
    minHeight: 72,
    paddingHorizontal: 40,
  },
  logoImage: { width: "60%", height: 72 },
  logoFallbackTitle: {
    color: "#fff",
    fontSize: 21,
    fontWeight: "800",
    textAlign: "center",
    letterSpacing: -0.3,
  },

  // 📋 Meta row (smaller)
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    flexWrap: "wrap",
    marginTop: 14,
    paddingHorizontal: 16,
  },
  metaItemWrap: { flexDirection: "row", alignItems: "center" },
  metaDot: {
    color: "#8A8A8A",
    fontSize: 14,
    fontWeight: "700",
    marginHorizontal: 7,
  },
  metaText: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  certBadge: {
    backgroundColor: "#616161",
    borderRadius: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  certBadgeText: { color: "#fff", fontSize: 11.5, fontWeight: "700" },

  // ▶ Watch Now (smaller)
  watchNowWrap: { paddingHorizontal: 16, marginTop: 18 },
  watchNowButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 44,
    borderRadius: 8,
    backgroundColor: "#E6E6F0",
  },
  watchNowText: { color: "#0B0B0F", fontSize: 15, fontWeight: "800" },
  startingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  watchNowButtonDisabled: { opacity: 0.7 },

  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(248,113,113,0.35)",
    backgroundColor: "rgba(248,113,113,0.08)",
  },
  errorBannerText: { flex: 1, color: "#FCA5A5", fontSize: 12.5, lineHeight: 17 },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: "rgba(248,113,113,0.18)",
  },
  retryBtnText: { color: "#FCA5A5", fontSize: 12, fontWeight: "700" },

  // 🎭 Genres (smaller)
  genreScroll: { paddingHorizontal: 16, marginTop: 22, alignItems: "center" },
  genreItemWrap: { flexDirection: "row", alignItems: "center" },
  genreDivider: {
    width: 1.2,
    height: 16,
    backgroundColor: "#3D3D3D",
    marginHorizontal: 11,
  },
  genreText: { color: "#fff", fontSize: 14, fontWeight: "700" },

  // 📖 Synopsis (smaller)
  synopsisWrap: { paddingHorizontal: 16, marginTop: 12 },
  synopsisText: { color: "#9E9E9E", fontSize: 13.5, lineHeight: 21 },

  // 🔧 Action row (smaller)
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    marginTop: 28,
    marginBottom: 24,
    paddingHorizontal: 16,
  },
  actionItem: { alignItems: "center", minWidth: 56 },
  actionLabel: { color: "#B3B3B3", fontSize: 12, marginTop: 6 },

  contentSection: { paddingHorizontal: 16 },
});

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.66)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#1b1b1b",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 26,
    borderTopWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  title: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "800",
    textAlign: "center",
  },
  subtitle: {
    color: "#8a8a8a",
    fontSize: 12,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 12,
  },
  list: { maxHeight: 360 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  badge: {
    minWidth: 62,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    alignItems: "center",
  },
  badgeText: { fontSize: 12, fontWeight: "800" },
  rowText: { flex: 1 },
  rowTitle: { color: "#f0f0f0", fontSize: 14, fontWeight: "700" },
  rowDetail: { color: "#8a8a8a", fontSize: 11.5, marginTop: 2 },
  cancel: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  cancelText: { color: "#ddd", fontSize: 14, fontWeight: "700" },
});
