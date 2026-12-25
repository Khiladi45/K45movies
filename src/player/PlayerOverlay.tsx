import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Easing,
  Linking,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  findNodeHandle,
  useWindowDimensions,
} from "react-native";
import Video, {
  BufferingStrategyType,
  ResizeMode,
  SelectedTrackType,
  SelectedVideoTrackType,
  TextTrackType,
  ViewType,
} from "react-native-video";
import { buildClearKeyDrmProp } from "@/lib/drm";
import { LinearGradient } from "expo-linear-gradient";
import {
  Ionicons,
  MaterialCommunityIcons,
  MaterialIcons,
} from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { createMMKV } from "react-native-mmkv";
import {
  usePlayerStore,
  type PlayerMeta,
  type ResumeSnapshot,
} from "@/store/usePlayerStore";
import {
  getNextEpisode,
  markQualityFailed,
  pickFallbackQuality,
  playEpisode,
  playerQualityOptions,
  qualityRisk,
  switchQuality,
} from "@/lib/playerSwitch";
import { BUFFER_AHEAD } from "@/lib/playbackBuffer";
import * as Network from "expo-network";
import { createReconnect, whenOnline, type Reconnect } from "./reconnect";
import { usePreferencesStore } from "@/store/usePreferencesStore";
import { useThemeStore } from "@/store/useThemeStore";
import { useContinueWatchingStore } from "@/store/useContinueWatchingStore";
import {
  continueKey as tmdbContinueKey,
  useTmdbContinueWatchingStore,
} from "@/store/useTmdbContinueWatchingStore";
import { normalizeLangCode } from "@/lib/languages";
import {
  prepareSubtitles,
  PreparedSubtitle,
  languageCodeFor,
} from "@/services/subtitleService";
import { PERF_LOGS } from "@/lib/perf";
import {
  cueAt,
  nativeSubtitleStyle as buildNativeSubtitleStyle,
  subtitleTextStyle,
} from "@/lib/subtitles";
import { currentRouteName, goBack, navigate } from "@/navigation/navigationRef";
import {
  groupStreams,
  isBrowserDownload,
  normalizeStreams,
  orderGroupEntries,
  preferredEntry,
  PlayableStream,
  ensureHttpUrl,
  QualityPreference,
} from "@/lib/streams";

const mmkv = createMMKV();
import { orderEpisodes } from "@/lib/episodes";
import { playNextQueueSource, switchToOption } from "@/lib/tmdbPlayback";
import { ensureBackgroundPermissions } from "@/lib/backgroundPermissions";
import {
  nextQueueOption,
  useSourceQueueStore,
} from "@/store/useSourceQueueStore";
import {
  EpisodesPanel,
  SourcesPanel,
  SubtitleSettingsPanel,
} from "./PlayerSidePanels";

const SIDE_PANELS = ["subtitleSettings", "episodes", "sources"];
const ICON = "rgba(255,255,255,0.8)";
const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const ASPECTS: { key: any; label: string }[] = [
  { key: ResizeMode.CONTAIN, label: "Fit" },
  { key: ResizeMode.COVER, label: "Cover" },
  { key: ResizeMode.STRETCH, label: "Stretch" },
  { key: ResizeMode.NONE, label: "100%" },
];

let VolumeManager: any = null;
try {
  VolumeManager = require("react-native-volume-manager").VolumeManager;
} catch {}
let Brightness: any = null;
try {
  Brightness = require("expo-brightness");
} catch {}
let ScreenOrientation: any = null;
try {
  ScreenOrientation = require("expo-screen-orientation");
} catch {}
let NavigationBar: any = null;
try {
  NavigationBar = require("expo-navigation-bar");
} catch {}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

// Brightness bookkeeping lives outside the component: switching quality or
// episode remounts the player, and that must not reset the user's brightness.
const brightnessState: { touched: boolean; original: number | null } = {
  touched: false,
  original: null,
};

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 5;

const fmtTime = (t: number) => {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
};

/**
 * A plain white spinner. `text` is only read out by screen readers; the
 * spinner alone says the video is loading.
 */
function LoadingIndicator({ text, size = 56 }: { text: string; size?: number }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 850,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const diameter = Math.round(size * 0.5);
  const rotate = useMemo(
    () => spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }),
    [spin],
  );
  return (
    <View
      style={loaderStyles.wrap}
      pointerEvents="none"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={text}
    >
      <Animated.View
        style={[
          loaderStyles.ring,
          {
            width: diameter,
            height: diameter,
            borderRadius: diameter / 2,
            borderWidth: Math.max(3, Math.round(diameter / 14)),
            transform: [{ rotate }],
          },
        ]}
      />
    </View>
  );
}

const loaderStyles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  ring: {
    borderColor: 'rgba(255,255,255,0.18)',
    borderTopColor: '#fff',
  },
});

const formatQuality = (quality?: string | number, height?: number) => {
  const numericHeight =
    Number(height) || Number(String(quality || "").match(/\d+/)?.[0]) || 0;
  if (numericHeight >= 2000) return "4K";
  if (numericHeight >= 1000) return "1080p";
  if (numericHeight >= 700) return "720p";
  if (numericHeight >= 400) return "480p";
  if (numericHeight > 0) return `${numericHeight}p`;
  if (quality == null || quality === "") return "Auto";
  return String(quality).toUpperCase();
};

const inferHls = (stream: any) =>
  stream?.type === "m3u8" ||
  stream?.type === "hls" ||
  /\.m3u8($|\?)/i.test(stream?.link || "");

const subtitleSources = (stream: any) =>
  stream?.subtitles || stream?.subtitle || stream?.captions || [];

type SeekBarProps = {
  current: number;
  duration: number;
  buffered: number;
  color: string;
  onSeek: (time: number) => void;
};

function SeekBar({ current, duration, buffered, color, onSeek }: SeekBarProps) {
  const [drag, setDrag] = useState<number | null>(null);
  const dragRef = useRef(0);
  const trackRef = useRef<View>(null);
  const layoutRef = useRef({ x: 0, width: 1 });
  const durationRef = useRef(duration);
  const onSeekRef = useRef(onSeek);
  durationRef.current = duration;
  onSeekRef.current = onSeek;

  const updateFromEvent = (pageX: number) => {
    const ratio = clamp(
      (pageX - layoutRef.current.x) / Math.max(1, layoutRef.current.width),
      0,
      1,
    );
    dragRef.current = ratio;
    setDrag(ratio);
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) =>
        updateFromEvent(event.nativeEvent.pageX),
      onPanResponderMove: (event) => updateFromEvent(event.nativeEvent.pageX),
      onPanResponderRelease: () => {
        onSeekRef.current(dragRef.current * durationRef.current);
        setDrag(null);
      },
      onPanResponderTerminate: () => setDrag(null),
    }),
  ).current;

  const shown = drag !== null ? drag * duration : current;
  const progress = duration > 0 ? clamp(shown / duration, 0, 1) : 0;
  const buffer = duration > 0 ? clamp(buffered / duration, 0, 1) : 0;

  return (
    <View
      {...responder.panHandlers}
      ref={trackRef}
      onLayout={(event) => {
        const { x, width } = event.nativeEvent.layout;
        trackRef.current?.measure?.((_x, _y, measuredWidth, _h, pageX) => {
          layoutRef.current = {
            x: pageX ?? x,
            width: measuredWidth || width || 1,
          };
        });
      }}
      style={seekStyles.wrap}
    >
      <View style={seekStyles.track}>
        <View style={[seekStyles.buffered, { width: `${buffer * 100}%` }]} />
        <View
          style={[
            seekStyles.progress,
            { width: `${progress * 100}%`, backgroundColor: color },
          ]}
        />
      </View>
      <View
        style={[
          seekStyles.thumb,
          { left: `${progress * 100}%`, backgroundColor: color },
        ]}
      />
    </View>
  );
}

const seekStyles = StyleSheet.create({
  wrap: { height: 32, justifyContent: "center", width: "100%", flex: 1 },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.22)",
    overflow: "hidden",
  },
  buffered: {
    position: "absolute",
    height: "100%",
    backgroundColor: "rgba(255,255,255,0.35)",
  },
  progress: { position: "absolute", height: "100%" },
  thumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    top: 9,
  },
});

type PanelRowProps = {
  icon: string;
  title: string;
  detail?: string;
  selected?: boolean;
  accent: string;
  onPress: () => void;
};

function PanelRow({
  icon,
  title,
  detail,
  selected,
  accent,
  onPress,
}: PanelRowProps) {
  return (
    <TouchableOpacity
      style={[
        panelStyles.row,
        selected && { backgroundColor: "rgba(255,255,255,0.08)" },
      ]}
      onPress={onPress}
    >
      <MaterialCommunityIcons
        name={icon as any}
        size={20}
        color={selected ? accent : "#999"}
      />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text
          numberOfLines={1}
          style={[
            panelStyles.title,
            selected && { color: accent, fontWeight: "800" },
          ]}
        >
          {title}
        </Text>
        {detail ? (
          <Text numberOfLines={2} style={panelStyles.detail}>
            {detail}
          </Text>
        ) : null}
      </View>
      {selected ? (
        <Ionicons name="checkmark-circle" size={20} color={accent} />
      ) : null}
    </TouchableOpacity>
  );
}

const panelStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 10,
    marginBottom: 4,
  },
  title: { color: "#eee", fontSize: 14, fontWeight: "600" },
  detail: { color: "#777", fontSize: 11, marginTop: 2 },
});

type SubtitleSelection =
  | { kind: "off" }
  | { kind: "external"; title: string; label: string }
  | { kind: "embedded"; index: number; label: string; language?: string };

type PlaybackError = { message: string } | null;

/** The user's current stream / audio / subtitle / resolution choices. */
function buildResumeSnapshot(
  meta: NonNullable<PlayerMeta>,
  live: any,
): ResumeSnapshot {
  const audioTracks: any[] = live.audioTracks || [];
  const audio =
    live.selectedAudioIndex != null
      ? audioTracks.find(
          (track) => Number(track.index) === live.selectedAudioIndex,
        )
      : audioTracks.find((track) => track.selected);
  const stream = live.currentStream as PlayableStream | undefined;
  const sub = live.subtitle as SubtitleSelection | undefined;
  const { restore: _restore, resumeAt: _resumeAt, notice: _notice, ...base } = meta;
  return {
    meta: base,
    restore: {
      stream: stream
        ? {
            serverKey: stream.serverKey,
            qualityLabel: stream.qualityLabel,
            height: stream.height,
            link: stream.link,
          }
        : undefined,
      videoHeight:
        live.selectedVideo?.type === SelectedVideoTrackType.RESOLUTION
          ? Number(live.selectedVideo.value) || null
          : null,
      audio: audio
        ? {
            language: audio.language,
            title: audio.title,
            index: audio.index != null ? Number(audio.index) : undefined,
          }
        : undefined,
      subtitle: sub,
    },
  };
}

const PANEL_TITLES: Record<string, string> = {
  subtitle: "Subtitles",
  audio: "Audio",
  server: "Servers",
  quality: "Quality",
  speed: "Playback Speed",
  aspect: "Screen Size",
};

const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T) =>
  Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);

export default function PlayerOverlay() {
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { primaryColor } = useThemeStore();

  const currentVideoUrl = usePlayerStore((s) => s.currentVideoUrl);
  const streams = usePlayerStore((s) => s.streams);
  const initialStreamIndex = usePlayerStore((s) => s.initialStreamIndex);
  const playerMeta = usePlayerStore((s) => s.playerMeta);
  const expanded = usePlayerStore((s) => s.expanded);
  const minimize = usePlayerStore((s) => s.minimize);
  const closePlayer = usePlayerStore((s) => s.close);

  const prefs = usePreferencesStore();
  const nativeSubtitleStyle = useMemo(
    () => buildNativeSubtitleStyle(prefs),
    [
      prefs.subtitleSize,
      prefs.subtitleBottom,
      prefs.subtitleColor,
      prefs.subtitleBackground,
      prefs.subtitleBackgroundOpacity,
      prefs.subtitleFont,
      prefs.subtitleWeight,
      prefs.subtitleAlign,
      prefs.subtitleShadow,
    ],
  );
  const upsertContinueWatching = useContinueWatchingStore((s) => s.upsert);
  const removeContinueWatching = useContinueWatchingStore((s) => s.remove);

  const normalizedStreams = useMemo(() => {
    const normalized = normalizeStreams(streams);
    if (normalized.length > 0) return normalized;
    return currentVideoUrl
      ? normalizeStreams([{ link: currentVideoUrl, server: "Source" }])
      : [];
  }, [streams, currentVideoUrl]);

  // Watch Now navigates with a placeholder URL so the player can open before
  // the provider resolves; the real stream replaces it via setVideo.
  const pendingStream = currentVideoUrl.startsWith("pending://");

  const [streamIndex, setStreamIndex] = useState(() =>
    clamp(initialStreamIndex, 0, Math.max(0, normalizedStreams.length - 1)),
  );
  const currentStream: PlayableStream | undefined =
    normalizedStreams[streamIndex] || normalizedStreams[0];
  const browserDownload = currentStream && isBrowserDownload(currentStream) ? currentStream : undefined;
  const streamGroups = useMemo(
    () => groupStreams(normalizedStreams),
    [normalizedStreams],
  );
  const currentGroup = useMemo(
    () =>
      streamGroups.find((group) =>
        group.entries.some((entry) => entry.stream.index === streamIndex),
      ) ||
      streamGroups[0] ||
      null,
    [streamGroups, streamIndex],
  );

  const [preparedSubs, setPreparedSubs] = useState<PreparedSubtitle[] | null>(
    null,
  );
  const [loadNonce, setLoadNonce] = useState(0);
  // TextureView keeps pinch-zoom working, but some devices cannot init a 4K /
  // HDR / Dolby Vision decoder on it. Streams that fail that way are retried on
  // a SurfaceView (native HDR/4K path) and remembered for this session.
  const [surfaceStreams, setSurfaceStreams] = useState<Record<number, boolean>>({});
  const [switching, setSwitching] = useState(false);
  const [buffering, setBuffering] = useState(true);
  // A loaded stream can still show nothing: ExoPlayer reports buffering=false
  // while the first decoder output never arrives, which used to leave a silent
  // black 0:00 screen. Track whether a frame actually reached the surface.
  const [hasRendered, setHasRendered] = useState(false);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [rate, setRate] = useState(1);
  const [aspectIdx, setAspectIdx] = useState(0);
  const [locked, setLocked] = useState(false);
  const [panel, setPanel] = useState<null | string>(null);
  const [showControls, setShowControls] = useState(true);
  const [toast, setToast] = useState("");
  const [gesture, setGesture] = useState<{
    side: "left" | "right";
    value: number;
  } | null>(null);
  const [showRemaining, setShowRemaining] = useState(
    prefs.showRemainingTime,
  );
  const [error, setError] = useState<PlaybackError>(null);
  const [failedStreams, setFailedStreams] = useState<Record<number, boolean>>(
    {},
  );
  const [orientationLocked, setOrientationLocked] = useState(false);
  const [seekHint, setSeekHint] = useState<null | {
    side: "left" | "right";
    amount: number;
    total: number;
    target: number;
  }>(null);

  const [embeddedTextTracks, setEmbeddedTextTracks] = useState<any[]>([]);
  const [audioTracks, setAudioTracks] = useState<any[]>([]);
  const [videoTracks, setVideoTracks] = useState<any[]>([]);
  const [subtitle, setSubtitle] = useState<SubtitleSelection>({ kind: "off" });
  const [selectedAudioIndex, setSelectedAudioIndex] = useState<number | null>(
    null,
  );
  const [selectedVideo, setSelectedVideo] = useState<any>({
    type: SelectedVideoTrackType.AUTO,
  });

  const playerRef = useRef<any>(null);
  const autoRetriedRef = useRef(false);
  const reconnect = useRef<Reconnect>(null as any);
  if (!reconnect.current) reconnect.current = createReconnect();
  /** Which attempt is waiting to reconnect; 0 when none is. */
  const reconnecting = useRef(0);
  const hasRenderedRef = useRef(false);
  const handlePlaybackFailureRef = useRef<(event: any) => void>(() => {});
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef(0);
  const tapStreak = useRef(0);
  const tapSide = useRef<"left" | "right" | null>(null);
  const seekTotal = useRef(0);
  const seekHideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekAnim = useRef(new Animated.Value(0)).current;
  const lastPanEnd = useRef(0);
  const lastPinchEnd = useRef(0);

  // ── Pinch-to-zoom state (MX Player style) ─────────────────────────────
  // The transform is applied to the <Video> wrapper only, so controls,
  // subtitles, and overlays stay put and readable.
  const zoomScale = useRef(new Animated.Value(1)).current;
  const zoomTranslate = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const zoomRef = useRef({ scale: 1, x: 0, y: 0 });
  const pinchState = useRef<{
    active: boolean;
    startDist: number;
    startScale: number;
    startMidX: number;
    startMidY: number;
    startTx: number;
    startTy: number;
    didPinch: boolean;
  }>({
    active: false,
    startDist: 0,
    startScale: 1,
    startMidX: 0,
    startMidY: 0,
    startTx: 0,
    startTy: 0,
    didPinch: false,
  });
  const zoomLabelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [zoomLabel, setZoomLabel] = useState<string | null>(null);
  const currentTimeRef = useRef(0);
  const durationRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const subtitleTouched = useRef(false);
  const qualityTouched = useRef(false);
  const panState = useRef<{
    side: "left" | "right";
    base: number;
    mode: "adjust" | "video";
    startTx: number;
    startTy: number;
  } | null>(null);
  const brightnessRef = useRef(0.5);
  const volumeRef = useRef(0.5);
  const mountedRef = useRef(true);
  // Dev-only: time from player open to subtitles ready / video loaded.
  const perfStartRef = useRef(Date.now());
  const perfLog = (label: string) => {
    if (PERF_LOGS) console.log(`[perf] player ${label} at +${Date.now() - perfStartRef.current}ms`);
  };
  const expandedRef = useRef(expanded);
  const lockedRef = useRef(locked);
  const pausedRef = useRef(paused);
  const prefsRef = useRef(prefs);
  const lastProgressSave = useRef(0);
  const lastUiTick = useRef(0);
  const dimensionsRef = useRef({ width: screenWidth, height: screenHeight });
  const showControlsRef = useRef(showControls);
  // Controls fade and slide instead of popping: they stay mounted while the
  // fade-out runs, then unmount.
  const controlsAnim = useRef(new Animated.Value(1)).current;
  const [controlsMounted, setControlsMounted] = useState(true);
  useEffect(() => {
    if (showControls) setControlsMounted(true);
    const animation = Animated.timing(controlsAnim, {
      toValue: showControls ? 1 : 0,
      duration: showControls ? 200 : 320,
      easing: showControls ? Easing.out(Easing.cubic) : Easing.inOut(Easing.quad),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !showControls) setControlsMounted(false);
    });
    return () => animation.stop();
  }, [showControls, controlsAnim]);
  // Built once: new interpolation nodes on every render (the player
  // re-renders several times a second) would keep re-wiring native animations.
  const topBarFade = useMemo(
    () => ({
      opacity: controlsAnim,
      transform: [
        {
          translateY: controlsAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [-14, 0],
          }),
        },
      ],
    }),
    [controlsAnim],
  );
  const bottomBarFade = useMemo(
    () => ({
      opacity: controlsAnim,
      transform: [
        {
          translateY: controlsAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [14, 0],
          }),
        },
      ],
    }),
    [controlsAnim],
  );
  const subtitleRef = useRef<SubtitleSelection>({ kind: "off" });
  const pendingEmbeddedSubtitle = useRef<
    Extract<SubtitleSelection, { kind: "embedded" }> | null
  >(null);
  // External subtitles are downloaded while the video already plays. When the
  // video loads first, the subtitle choice it would have made is parked here
  // and applied as soon as the files are ready.
  const deferredExternalChoice = useRef<{
    restore?: Extract<SubtitleSelection, { kind: "external" }>;
    match?: { title: string; label: string };
    embeddedDefaults: any[];
  } | null>(null);
  // Bumped on every stream switch so a slow subtitle download for an older
  // stream never overwrites the current stream's tracks.
  const subtitleGeneration = useRef(0);

  expandedRef.current = expanded;
  lockedRef.current = locked;
  pausedRef.current = paused;
  prefsRef.current = prefs;
  dimensionsRef.current = { width: screenWidth, height: screenHeight };
  showControlsRef.current = showControls;
  subtitleRef.current = subtitle;

  const progressKey =
    !pendingStream && (playerMeta?.link || currentVideoUrl)
      ? `playerProgress:${playerMeta?.link || currentVideoUrl}`
      : "";
  const progressKeyRef = useRef(progressKey);
  progressKeyRef.current = progressKey;
  // Latest player choices, read by saveProgress for "Continue Watching".
  const liveRef = useRef<any>({});
  liveRef.current = {
    subtitle,
    selectedAudioIndex,
    audioTracks,
    currentStream,
    selectedVideo,
  };

  // Backstop for the placeholder player: if nothing resolves the stream (or
  // the screen that owns the fetch unmounts), do not strand the user on the
  // "Starting stream…" spinner forever.
  useEffect(() => {
    if (!pendingStream) return;
    const timer = setTimeout(() => {
      if (!mountedRef.current) return;
      const store = usePlayerStore.getState();
      if (!store.currentVideoUrl.startsWith("pending://")) return;
      store.close();
      if (currentRouteName() === "Player" && !goBack()) {
        navigate("Home");
      }
      // Longer than the provider's own 30s limit, so a slow provider reports
      // its real error on the detail screen instead of the player vanishing.
    }, 45000);
    return () => clearTimeout(timer);
  }, [pendingStream, currentVideoUrl]);

  const subtitleTitles = useMemo(
    () => new Set((preparedSubs || []).map((track) => track.title)),
    [preparedSubs],
  );

  const filteredEmbeddedTracks = useMemo(
    () =>
      embeddedTextTracks.filter(
        (track) => !track.title || !subtitleTitles.has(track.title),
      ),
    [embeddedTextTracks, subtitleTitles],
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => {
      if (mountedRef.current) setToast("");
    }, 2800);
  }, []);

  // expo-navigation-bar 57 exposes only setVisibilityAsync/setHidden; the
  // older setBehaviorAsync/setPositionAsync helpers no longer exist. The
  // native module still applies immersive-sticky while hidden.
  const setNavBarVisibility = useCallback((hidden: boolean) => {
    if (Platform.OS !== "android" || !NavigationBar) return;
    try {
      if (typeof NavigationBar.setVisibilityAsync === "function") {
        Promise.resolve(
          NavigationBar.setVisibilityAsync(hidden ? "hidden" : "visible"),
        ).catch(() => {});
      } else if (typeof NavigationBar.setHidden === "function") {
        NavigationBar.setHidden(hidden);
      }
    } catch {}
  }, []);

  const hideNavBarSoon = useCallback(() => {
    if (Platform.OS !== "android") return;
    setTimeout(() => {
      if (mountedRef.current && expandedRef.current) setNavBarVisibility(true);
    }, 100);
  }, [setNavBarVisibility]);

  // The native decoder patch swaps to a software decoder when the hardware
  // one rejects a codec (e.g. 4K HEVC). Tell the user the stream will resume.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = DeviceEventEmitter.addListener(
      "VegaVideoDecoderFallback",
      (event: any) => {
        const tags: number[] = Array.isArray(event?.viewTags)
          ? event.viewTags
          : [];
        // react-native-video's ref is not a host component under Fabric, so
        // findNodeHandle throws; without a tag the event still belongs to the
        // only active player, so fall through and show the toast.
        let handle: number | null = null;
        try {
          handle = findNodeHandle(playerRef.current);
        } catch {}
        if (tags.length > 0 && handle != null && !tags.includes(handle)) return;
        showToast("Hardware decoder unavailable — switched to software");
      },
    );
    return () => subscription.remove();
  }, [showToast]);

  // ── Pinch-to-zoom helpers ─────────────────────────────────────────────
  const clampZoomTranslate = useCallback(
    (scale: number, x: number, y: number) => {
      const { width, height } = dimensionsRef.current;
      const maxX = Math.max(0, ((scale - 1) * width) / 2);
      const maxY = Math.max(0, ((scale - 1) * height) / 2);
      return { x: clamp(x, -maxX, maxX), y: clamp(y, -maxY, maxY) };
    },
    [],
  );

  const applyZoom = useCallback(
    (scale: number, x: number, y: number, label: boolean) => {
      const bounded = clampZoomTranslate(scale, x, y);
      zoomRef.current = { scale, x: bounded.x, y: bounded.y };
      zoomScale.setValue(scale);
      zoomTranslate.setValue({ x: bounded.x, y: bounded.y });
      if (label) {
        const text = `${Math.round(scale * 100)}%`;
        setZoomLabel((prev) => (prev === text ? prev : text));
      }
    },
    [clampZoomTranslate, zoomScale, zoomTranslate],
  );

  const flashZoomLabel = useCallback((ms = 1400) => {
    if (zoomLabelTimer.current) clearTimeout(zoomLabelTimer.current);
    zoomLabelTimer.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setZoomLabel(null);
    }, ms);
  }, []);

  const resetZoom = useCallback(
    (animate = true) => {
      if (zoomLabelTimer.current) clearTimeout(zoomLabelTimer.current);
      if (!animate) {
        zoomRef.current = { scale: 1, x: 0, y: 0 };
        zoomScale.setValue(1);
        zoomTranslate.setValue({ x: 0, y: 0 });
        setZoomLabel(null);
        return;
      }
      setZoomLabel("100%");
      const target = { scale: 1, x: 0, y: 0 };
      Animated.parallel([
        Animated.timing(zoomScale, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(zoomTranslate, {
          toValue: target,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        zoomRef.current = target;
      });
      zoomLabelTimer.current = setTimeout(() => {
        if (mountedRef.current) setZoomLabel(null);
      }, 1000);
    },
    [zoomScale, zoomTranslate],
  );

  // Raw two-finger tracking. PanResponder only follows the primary pointer,
  // so pinch lives here on the plain touch events of the gesture layer.
  const handleZoomTouches = useCallback(
    (event: any) => {
      const touches: any[] = event?.nativeEvent?.touches || [];
      const state = pinchState.current;
      if (touches.length >= 2) {
        const t0 = touches[0];
        const t1 = touches[1];
        const dist = Math.hypot(
          (t0.pageX || 0) - (t1.pageX || 0),
          (t0.pageY || 0) - (t1.pageY || 0),
        );
        const midX = ((t0.pageX || 0) + (t1.pageX || 0)) / 2;
        const midY = ((t0.pageY || 0) + (t1.pageY || 0)) / 2;
        if (!state.active) {
          state.active = true;
          state.startDist = Math.max(1, dist);
          state.startScale = zoomRef.current.scale;
          state.startMidX = midX;
          state.startMidY = midY;
          state.startTx = zoomRef.current.x;
          state.startTy = zoomRef.current.y;
          state.didPinch = false;
          if (zoomLabelTimer.current) clearTimeout(zoomLabelTimer.current);
        } else {
          const scale = clamp(
            state.startScale * (dist / state.startDist),
            ZOOM_MIN,
            ZOOM_MAX,
          );
          if (!state.didPinch && Math.abs(scale - state.startScale) > 0.01) {
            state.didPinch = true;
          }
          // Zoom only: the frame always stays centred (no panning).
          applyZoom(scale, 0, 0, true);
        }
        return;
      }
      if (state.active && touches.length < 2) {
        state.active = false;
        if (state.didPinch) {
          lastPinchEnd.current = Date.now();
          flashZoomLabel();
        }
      }
    },
    [applyZoom, flashZoomLabel],
  );

  const wake = useCallback((stay = false) => {
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    if (stay) return;
    const seconds = prefsRef.current.controlsTimeout || 5;
    hideTimer.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setShowControls(false);
      setPanel(null);
    }, seconds * 1000);
  }, []);

  const saveProgress = useCallback(
    (forcePosition?: number) => {
      const key = progressKeyRef.current;
      if (!key) return;
      const position = forcePosition ?? currentTimeRef.current;
      const total = durationRef.current;
      if (!Number.isFinite(position) || position < 0) return;
      try {
        mmkv.set(key, JSON.stringify({ position, duration: total }));
      } catch {}
      const meta = usePlayerStore.getState().playerMeta;
      if (!meta?.link || !meta.title) return;
      if (meta.providerId === "__local") return;
      const resume = buildResumeSnapshot(meta, liveRef.current);
      // Movie Based layout: progress goes to its own continue-watching list.
      if (meta.tmdb) {
        const tmdb = meta.tmdb;
        const key = tmdbContinueKey(tmdb.mediaType, tmdb.id);
        const tmdbStore = useTmdbContinueWatchingStore.getState();
        if (total > 0 && position / total >= 0.9) {
          tmdbStore.remove(key);
          return;
        }
        if (position < 10) return;
        // "Next episode" reuses this meta, so trust the live episode number.
        const episode =
          tmdb.mediaType === "tv"
            ? (meta.episodeNumber ?? tmdb.episode)
            : undefined;
        tmdbStore.upsert({
          id: tmdb.id,
          mediaType: tmdb.mediaType,
          title: meta.title,
          poster: tmdb.poster ?? null,
          backdrop: tmdb.backdrop ?? null,
          season: tmdb.season,
          episode,
          episodeTitle: episode === tmdb.episode ? tmdb.episodeTitle : undefined,
          position,
          duration: total,
          resume,
        });
        return;
      }
      if (total > 0 && position / total >= 0.9) {
        removeContinueWatching(meta.link);
        return;
      }
      if (position < 10) return;
      upsertContinueWatching({
        link: meta.link,
        title: meta.title,
        image: meta.image || meta.poster,
        providerId: meta.providerId || "",
        type: meta.type,
        position,
        duration: total,
        resume,
      });
    },
    [removeContinueWatching, upsertContinueWatching],
  );

  // Pausing also saves the exact state for "Continue Watching".
  useEffect(() => {
    if (paused) saveProgress();
  }, [paused, saveProgress]);

  // Prepare the initial stream's external subtitles before mounting the
  // native player so the tracks exist on the very first load.
  useEffect(() => {
    if (pendingStream) return;
    let cancelled = false;
    const generation = subtitleGeneration.current;
    (async () => {
      const result = await withTimeout(
        prepareSubtitles(
          subtitleSources(currentStream),
          currentStream?.link || currentVideoUrl,
          currentStream?.headers,
        ).catch(() => ({ tracks: [], failed: 0 })),
        6000,
        { tracks: [], failed: 0 },
      );
      if (cancelled || !mountedRef.current) return;
      if (generation !== subtitleGeneration.current) return;
      perfLog(`subtitles ready (${result.tracks.length} tracks)`);
      setPreparedSubs(result.tracks);
      if (result.failed > 0) {
        showToast("Some subtitles could not be loaded");
      }
    })();
    return () => {
      cancelled = true;
    };
    // The overlay is remounted for each playback session; stream changes are
    // handled explicitly by switchStream.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The video loaded before its subtitle files were ready: apply the subtitle
  // choice it parked (a restored track, the track kept across a server
  // switch, or the automatic pick) now that the tracks exist.
  useEffect(() => {
    if (preparedSubs === null) return;
    const deferred = deferredExternalChoice.current;
    if (!deferred) return;
    deferredExternalChoice.current = null;
    if (deferred.restore) {
      const saved = deferred.restore;
      if (preparedSubs.some((track) => track.title === saved.title)) {
        setSubtitle(saved);
      }
      return;
    }
    if (deferred.match) {
      const wanted = deferred.match;
      const match = preparedSubs.find(
        (track) => track.label === wanted.label || track.title === wanted.title,
      );
      if (match) {
        setSubtitle({ kind: "external", title: match.title, label: match.label });
      } else {
        setSubtitle({ kind: "off" });
      }
      return;
    }
    if (subtitleTouched.current || !prefsRef.current.autoSubtitles) return;
    const preferred = prefsRef.current.subtitleLanguage;
    const externalMatch =
      preferred === "auto"
        ? preparedSubs[0]
        : preparedSubs.find((track) => track.languageCode === preferred) ||
          preparedSubs[0];
    if (externalMatch) {
      setSubtitle({
        kind: "external",
        title: externalMatch.title,
        label: externalMatch.label,
      });
      return;
    }
    const embedded = deferred.embeddedDefaults;
    if (embedded.length > 0) {
      const track =
        (preferred !== "auto" &&
          embedded.find(
            (item: any) => languageCodeFor(item.language) === preferred,
          )) ||
        embedded[0];
      setSubtitle({
        kind: "embedded",
        index: track.index,
        label: track.language || track.title || "Embedded",
        language: track.language,
      });
    }
  }, [preparedSubs]);

  // Brightness is only changed while the player is on screen. It is handed
  // back to the phone's own setting when the player closes or is minimized;
  // the overlay stays mounted after close, so unmount alone is not enough.
  const restoreSystemBrightness = useCallback(() => {
    if (Platform.OS === "android") {
      Brightness?.restoreSystemBrightnessAsync?.().catch(() => {});
    } else if (brightnessState.touched && brightnessState.original != null) {
      Brightness?.setBrightnessAsync?.(brightnessState.original).catch(
        () => {},
      );
    }
    brightnessState.touched = false;
    brightnessState.original = null;
  }, []);
  const playerVisible = expanded && !!currentVideoUrl;
  useEffect(() => {
    if (playerVisible) {
      if (brightnessState.touched) {
        Brightness?.setBrightnessAsync?.(brightnessRef.current).catch(() => {});
      }
      return;
    }
    restoreSystemBrightness();
  }, [playerVisible, restoreSystemBrightness]);

  useEffect(() => {
    mountedRef.current = true;
    Brightness?.getBrightnessAsync?.()
      .then((value: number) => {
        if (typeof value === "number") {
          brightnessRef.current = value;
          if (!brightnessState.touched && brightnessState.original == null) {
            brightnessState.original = value;
          }
        }
      })
      .catch(() => {});
    VolumeManager?.getVolume?.()
      .then((value: any) => {
        const volume =
          typeof value === "number" ? value : (value?.volume ?? 0.5);
        if (typeof volume === "number") volumeRef.current = volume;
      })
      .catch(() => {});

    return () => {
      mountedRef.current = false;
      // A new playback session (quality / next episode) also unmounts this
      // instance; only hand brightness back when the player is really gone.
      const store = usePlayerStore.getState();
      if (!store.currentVideoUrl || !store.expanded) restoreSystemBrightness();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (stallTimer.current) clearTimeout(stallTimer.current);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (tapTimer.current) clearTimeout(tapTimer.current);
      if (seekHideTimer.current) clearTimeout(seekHideTimer.current);
    };
  }, []);

  useEffect(() => {
    wake();
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [wake]);

  useEffect(() => {
    if (!panel) return;
    if (SIDE_PANELS.includes(panel)) {
      // Side panels slide over the video: clear the control bar so the
      // subtitles/video stay visible while the panel is open.
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setShowControls(false);
      return;
    }
    wake(true);
  }, [panel, wake]);

  // Episodes are landscape-only; rotating to portrait closes the panel.
  useEffect(() => {
    if (screenWidth <= screenHeight && panel === "episodes") setPanel(null);
  }, [screenWidth, screenHeight, panel]);

  useEffect(() => {
    if (stallTimer.current) clearTimeout(stallTimer.current);
    if (pendingStream || paused || ended || error || switching) {
      return;
    }
    const startedAt = currentTimeRef.current;
    // Before the first frame the server gets a shorter window; mid-playback a
    // stall is retried later so a short rebuffer is not treated as a failure.
    const timeout = hasRenderedRef.current ? 30000 : 20000;
    stallTimer.current = setTimeout(() => {
      if (!mountedRef.current || pausedRef.current) return;
      if (Math.abs(currentTimeRef.current - startedAt) > 1) return;
      handlePlaybackFailureRef.current({
        __k45Stall: true,
        error: {
          errorString: hasRenderedRef.current
            ? "This stream stopped responding."
            : "This server did not start the video.",
        },
      });
    }, timeout);
    return () => {
      if (stallTimer.current) clearTimeout(stallTimer.current);
    };
  }, [
    buffering,
    paused,
    ended,
    error,
    switching,
    currentTime,
    streamIndex,
    pendingStream,
    hasRendered,
    loadNonce,
  ]);

  useEffect(() => {
    setShowRemaining(prefs.showRemainingTime);
  }, [prefs.showRemainingTime]);

  useEffect(() => {
    if (!expanded) {
      setPanel(null);
      setShowControls(false);
      setGesture(null);
      resetZoom(false);
      if (ScreenOrientation?.lockAsync && ScreenOrientation?.OrientationLock) {
        ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP,
        ).catch(() => {});
      }
      if (Platform.OS === "android") {
        setNavBarVisibility(false);
      }
      return;
    }
    setShowControls(true);
    wake();
    // Fullscreen playback is landscape-first: lock it so opening the player
    // never briefly sits in portrait. The rotate button unlocks/toggles.
    if (ScreenOrientation?.lockAsync && ScreenOrientation?.OrientationLock) {
      ScreenOrientation.lockAsync(
        ScreenOrientation.OrientationLock.LANDSCAPE,
      ).catch(() => {});
    } else if (ScreenOrientation?.unlockAsync) {
      ScreenOrientation.unlockAsync().catch(() => {});
    }
    setOrientationLocked(true);
    setNavBarVisibility(true);
    return () => {
      setNavBarVisibility(false);
    };
  }, [expanded, wake, setNavBarVisibility]);

  // Re-hide the navigation bar when the app returns from background while
  // the fullscreen player is still up (Android restores system bars).
  useEffect(() => {
    if (Platform.OS !== "android") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (mountedRef.current && expandedRef.current) {
          setNavBarVisibility(true);
        }
      }, 100);
    });
    return () => {
      if (timer) clearTimeout(timer);
      subscription.remove();
    };
  }, [setNavBarVisibility]);

  // Keep the zoomed frame inside the screen when the dimensions change
  // (rotation), clamping to the new bounds without dropping the zoom level.
  useEffect(() => {
    const { scale, x, y } = zoomRef.current;
    if (scale <= 1) return;
    const next = clampZoomTranslate(scale, x, y);
    if (next.x !== x || next.y !== y) {
      zoomRef.current = { scale, ...next };
      zoomTranslate.setValue(next);
    }
  }, [screenWidth, screenHeight, clampZoomTranslate, zoomTranslate]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        saveProgress();
        // Background playback on: the video keeps going in a PiP window (or as
        // audio with a notification). Off: pause as before.
        if (!pausedRef.current && !prefsRef.current.backgroundPlayback) {
          setPaused(true);
        }
      }
    });
    return () => subscription.remove();
  }, [saveProgress]);

  useEffect(
    () => () => {
      saveProgress();
    },
    [saveProgress],
  );

  const onLoad = (data: any) => {
    perfLog("video loaded");
    const total = Number(data?.duration) || 0;
    const incomingAudio = Array.isArray(data?.audioTracks)
      ? data.audioTracks
      : [];
    const incomingVideo = Array.isArray(data?.videoTracks)
      ? data.videoTracks
      : [];
    const incomingText = Array.isArray(data?.textTracks)
      ? data.textTracks
      : [];

    durationRef.current = total;
    setDuration(total);
    setBuffering(false);
    setEnded(false);
    hasRenderedRef.current = false;
    setHasRendered(false);
    if (incomingAudio.length) setAudioTracks(incomingAudio);
    if (incomingVideo.length) setVideoTracks(incomingVideo);
    if (incomingText.length) setEmbeddedTextTracks(incomingText);
    // Resumed from Continue Watching: re-apply the saved audio / subtitle /
    // resolution once, on the first load only.
    const restore = hasLoadedOnceRef.current
      ? undefined
      : usePlayerStore.getState().playerMeta?.restore;
    // Movie Based layout: start on the user's preferred audio track when the
    // stream offers it. Without a preference this is exactly `null` as before.
    const preferredAudio =
      usePlayerStore.getState().playerMeta?.preferredAudioLanguage;
    let autoAudio: number | null = null;
    if (preferredAudio && incomingAudio.length > 1) {
      const hit = incomingAudio.find(
        (track: any) =>
          normalizeLangCode(track?.language) === preferredAudio ||
          normalizeLangCode(track?.title) === preferredAudio,
      );
      if (hit && !hit.selected && hit.index != null) {
        autoAudio = Number(hit.index);
      }
    }
    if (restore?.audio && incomingAudio.length > 1) {
      const saved = restore.audio;
      const sameLang = (track: any) =>
        !!saved.language &&
        normalizeLangCode(track?.language) === normalizeLangCode(saved.language);
      const sameTitle = (track: any) =>
        !!saved.title && track?.title === saved.title;
      const hit =
        incomingAudio.find((t: any) => sameLang(t) && sameTitle(t)) ||
        incomingAudio.find(sameTitle) ||
        incomingAudio.find(sameLang) ||
        incomingAudio.find(
          (t: any) => saved.index != null && Number(t.index) === saved.index,
        );
      if (hit) autoAudio = hit.selected ? null : Number(hit.index);
    }
    setSelectedAudioIndex(autoAudio);

    if (restore?.subtitle) {
      subtitleTouched.current = true;
      const savedSub = restore.subtitle;
      if (savedSub.kind === "external") {
        if (preparedSubs === null) {
          deferredExternalChoice.current = {
            restore: savedSub,
            embeddedDefaults: [],
          };
        } else {
          const exists = preparedSubs.some(
            (track) => track.title === savedSub.title,
          );
          setSubtitle(exists ? savedSub : { kind: "off" });
        }
      } else if (savedSub.kind === "embedded") {
        // Matched below against the tracks this stream reports.
        pendingEmbeddedSubtitle.current = savedSub;
      } else {
        setSubtitle({ kind: "off" });
      }
    }

    const pendingEmbedded = pendingEmbeddedSubtitle.current;
    if (pendingEmbedded) {
      pendingEmbeddedSubtitle.current = null;
      const language = pendingEmbedded.language?.toLowerCase();
      const match =
        incomingText.find(
          (track: any) =>
            (language &&
              String(track.language || "")
                .toLowerCase()
                .startsWith(language)) ||
            (!!pendingEmbedded.label &&
              String(track.language || track.title || "").toLowerCase() ===
                pendingEmbedded.label.toLowerCase()),
        ) ||
        incomingText.find(
          (track: any) => Number(track.index) === pendingEmbedded.index,
        );
      if (match) {
        setSubtitle({
          kind: "embedded",
          index: Number(match.index),
          label:
            match.language || match.title || pendingEmbedded.label || "Embedded",
          language: match.language,
        });
      } else {
        setSubtitle({ kind: "off" });
      }
    }

    if (!subtitleTouched.current && preparedSubs === null) {
      // Subtitle files are still downloading: decide once they arrive.
      deferredExternalChoice.current = {
        embeddedDefaults: incomingText.filter(
          (track: any) => !track.title || !subtitleTitles.has(track.title),
        ),
      };
    } else if (!subtitleTouched.current) {
      const external = preparedSubs || [];
      const embeddedDefaults = incomingText.filter(
        (track: any) => !track.title || !subtitleTitles.has(track.title),
      );
      const preferred = prefsRef.current.subtitleLanguage;
      if (prefsRef.current.autoSubtitles) {
        const externalMatch =
          preferred === "auto"
            ? external[0]
            : external.find((track) => track.languageCode === preferred) ||
              external[0];
        if (externalMatch) {
          setSubtitle({
            kind: "external",
            title: externalMatch.title,
            label: externalMatch.label,
          });
        } else if (embeddedDefaults.length > 0) {
          const track =
            (preferred !== "auto" &&
              embeddedDefaults.find(
                (item: any) =>
                  languageCodeFor(item.language) === preferred,
              )) ||
            embeddedDefaults[0];
          setSubtitle({
            kind: "embedded",
            index: track.index,
            label: track.language || track.title || "Embedded",
            language: track.language,
          });
        }
      }
    }

    if (restore?.videoHeight) {
      const track = incomingVideo.find(
        (item: any) => Number(item?.height) === restore.videoHeight,
      );
      if (track) {
        qualityTouched.current = true;
        setSelectedVideo({
          type: SelectedVideoTrackType.RESOLUTION,
          value: track.height,
        });
      }
    }

    if (!qualityTouched.current && prefsRef.current.defaultQuality !== "auto") {
      const heights = incomingVideo
        .filter((track: any) => Number(track?.height) > 0)
        .sort((a: any, b: any) => a.height - b.height);
      if (heights.length > 1) {
        const target =
          prefsRef.current.defaultQuality === "highest"
            ? heights[heights.length - 1]
            : heights[0];
        setSelectedVideo({
          type: SelectedVideoTrackType.RESOLUTION,
          value: target.height,
        });
      }
    }

    let target = pendingSeekRef.current;
    pendingSeekRef.current = null;
    if (
      target == null &&
      !hasLoadedOnceRef.current &&
      playerMeta?.resumeAt != null
    ) {
      target = playerMeta.resumeAt;
    }
    if (target == null && !hasLoadedOnceRef.current && prefsRef.current.resumePlayback) {
      try {
        const cached = JSON.parse(
          mmkv.getString(`playerProgress:${playerMeta?.link || currentVideoUrl}`) ||
            "null",
        );
        target = Number(cached?.position) || null;
      } catch {}
    }
    hasLoadedOnceRef.current = true;

    if (target != null && target > 2) {
      if (total <= 0 || target / total < 0.95) {
        playerRef.current?.seek(target);
        currentTimeRef.current = target;
        setCurrentTime(target);
      }
    }
  };

  const onProgress = (data: any) => {
    const time = Number(data?.currentTime) || 0;
    const total =
      Number(data?.seekableDuration) || durationRef.current || 0;
    currentTimeRef.current = time;
    durationRef.current = total;
    if (time > 0.2 && !hasRenderedRef.current) {
      hasRenderedRef.current = true;
      setHasRendered(true);
    }

    if (reconnect.current.progress(time)) {
      // Healthy again: the next dropout gets its tries back, and servers that
      // failed earlier may be used again.
      autoRetriedRef.current = false;
      setFailedStreams((previous) => (Object.keys(previous).length > 0 ? {} : previous));
    }

    const now = Date.now();
    if (now - lastUiTick.current > 400) {
      lastUiTick.current = now;
      setCurrentTime(time);
      setBuffered(Number(data?.playableDuration) || 0);
    }
    if (now - lastProgressSave.current < 5000) return;
    lastProgressSave.current = now;
    saveProgress(time);
  };

  // Movie Based layout: when every server of the current provider row failed,
  // silently load the next row of the stream queue ("Stream failed,
  // switching…") instead of showing a dead end. Falls back to `showError`
  // once the queue is exhausted (or outside the Movie Based layout).
  const failOrFallback = (showError: () => void) => {
    const queueState = useSourceQueueStore.getState();
    if (!playerMeta?.tmdb || !queueState.currentId) {
      showError();
      return;
    }
    queueState.markFailed(queueState.currentId);
    if (!nextQueueOption()) {
      showError();
      return;
    }
    showToast("Stream failed, switching…");
    setBuffering(true);
    wake(true);
    void playNextQueueSource(currentTimeRef.current).then((started) => {
      if (!started && mountedRef.current) showError();
    });
  };

  /**
   * The stream broke off after it had been playing: load it again where it
   * stopped. False when this server should be given up.
   */
  const reconnectHere = () => {
    if (reconnecting.current) return true;
    const wait = reconnect.current.next();
    if (wait == null) return false;
    const attempt = Date.now();
    reconnecting.current = attempt;
    const stopped = () => !mountedRef.current || reconnecting.current !== attempt;
    hasRenderedRef.current = false;
    setHasRendered(false);
    setBuffering(true);
    showToast("Connection dropped. Reconnecting…");
    void (async () => {
      await new Promise((resolve) => setTimeout(resolve, wait));
      await whenOnline(async () => {
        const state = await Network.getNetworkStateAsync();
        return state.isConnected !== false && state.isInternetReachable !== false;
      }, stopped);
      if (stopped()) return;
      reconnecting.current = 0;
      pendingSeekRef.current = reconnect.current.position();
      setLoadNonce((value) => value + 1);
    })();
    return true;
  };

  const handleError = (event: any) => {
    // Late reports of the player that is about to be replaced.
    if (reconnecting.current) return;
    setBuffering(false);
    const message = String(
      event?.error?.errorString ||
        event?.error?.localizedDescription ||
        event?.error?.errorException ||
        "Playback failed",
    ).slice(0, 220);

    // Watchdog: the stream loaded but is not sending video. Reloading the same
    // dead URL only wastes another timeout, so jump to the next server.
    if (event?.__k45Stall) {
      if (!switching && reconnectHere()) return;
      const positions = [
        ...normalizedStreams.map((_, index) => index).filter(
          (index) => index > streamIndex,
        ),
        ...normalizedStreams.map((_, index) => index).filter(
          (index) => index < streamIndex,
        ),
      ];
      const nextIndex = positions.find(
        (index) => !failedStreams[index] && normalizedStreams[index]?.link,
      );
      if (!switching && nextIndex != null) {
        setFailedStreams((previous) => ({ ...previous, [streamIndex]: true }));
        showToast("This server is not sending video — switching to another…");
        wake(true);
        void switchStream(nextIndex);
        return;
      }
      if (!autoRetriedRef.current) {
        autoRetriedRef.current = true;
        hasRenderedRef.current = false;
        setHasRendered(false);
        setBuffering(true);
        setLoadNonce((value) => value + 1);
        wake(true);
        showToast("Retrying this server…");
        return;
      }
      setFailedStreams((previous) => ({ ...previous, [streamIndex]: true }));
      failOrFallback(() => {
        setError({
          message:
            "This video did not start. Try another server or pick a different quality.",
        });
        wake(true);
      });
      return;
    }

    // Codec fallback: this device cannot decode the file (HEVC 10-bit, HDR,
    // 4K...). Retrying the same file is pointless, so jump to another quality.
    const rawError = [
      message,
      event?.error?.errorException,
      event?.error?.errorStackTrace,
    ]
      .filter(Boolean)
      .join(" ");
    const codecFail =
      /DECODER_INIT_FAILED|DECODING_FAILED|DECODING_FORMAT|EXCEEDS_CAPABILITIES|FORMAT_UNSUPPORTED/i.test(
        rawError,
      );
    if (
      codecFail &&
      (/EXCEEDS_CAPABILITIES|FORMAT_UNSUPPORTED/i.test(rawError) ||
        surfaceStreams[streamIndex])
    ) {
      const meta = usePlayerStore.getState().playerMeta;
      if (meta) {
        markQualityFailed(meta);
        const alt = pickFallbackQuality(meta);
        if (alt != null && !switchBusy.current) {
          showToast("This device can't play this format — trying another quality…");
          wake(true);
          void changeQuality(alt);
          return;
        }
      }
      setFailedStreams((previous) => ({ ...previous, [streamIndex]: true }));
      failOrFallback(() => {
        setError({
          message:
            "This device can't decode this video (HEVC 10-bit / HDR / 4K). Pick a lower quality such as 1080p x264, or try on a real phone if you're using an emulator.",
        });
        wake(true);
      });
      return;
    }

    // Stage 0: decoder rejected the stream on TextureView -> retry the SAME
    // server on SurfaceView, resuming from the current position.
    if (
      Platform.OS === "android" &&
      !surfaceStreams[streamIndex] &&
      /DECODER_INIT_FAILED|DECODING_FAILED|DECODING_FORMAT/i.test(message)
    ) {
      pendingSeekRef.current =
        currentTimeRef.current > 2 ? currentTimeRef.current : null;
      setSurfaceStreams((previous) => ({ ...previous, [streamIndex]: true }));
      hasRenderedRef.current = false;
      setHasRendered(false);
      setBuffering(true);
      setLoadNonce((value) => value + 1);
      showToast("Switching video output for this stream…");
      return;
    }

    // Errors that retrying cannot fix: a malformed HLS key ("Unsupported key
    // size: 45 bytes" — the provider's key URL returned junk instead of 16
    // bytes) and a host name that can never resolve (scheme-less link such as
    // "files/..."). Skip the same-server retry and go straight to the next
    // server / provider.
    const keyFail =
      /InvalidKeyException|Unsupported key size|BadPaddingException|IllegalBlockSizeException/i.test(
        rawError,
      );
    const hostFail = /Unable to resolve host "[^".]+"/i.test(rawError);
    const deterministic = keyFail || hostFail;

    if (!deterministic && !codecFail && !switching && reconnectHere()) return;

    // Stage 1: one silent retry, which covers transient decoder/network
    // failures without bothering the user.
    if (!autoRetriedRef.current && !deterministic) {
      autoRetriedRef.current = true;
      hasRenderedRef.current = false;
      setHasRendered(false);
      setBuffering(true);
      setLoadNonce((value) => value + 1);
      wake(true);
      showToast("Stream hiccup — retrying this server…");
      return;
    }

    // Stage 2: move to the next server that has not failed yet.
    const positions = [
      ...normalizedStreams.map((_, index) => index).filter(
        (index) => index > streamIndex,
      ),
      ...normalizedStreams.map((_, index) => index).filter(
        (index) => index < streamIndex,
      ),
    ];
    const nextIndex = positions.find((index) => !failedStreams[index]);
    if (!switching && nextIndex != null && normalizedStreams[nextIndex]?.link) {
      setFailedStreams((previous) => ({ ...previous, [streamIndex]: true }));
      showToast(
        keyFail
          ? "Stream encryption error — switching server…"
          : "This server failed — switching to another…",
      );
      wake(true);
      void switchStream(nextIndex);
      return;
    }

    // Stage 3: this provider row has no server left. Movie Based layout: load
    // the next row of the stream queue; otherwise surface the error.
    const showFinal = () => {
      // Diagnostics: the native error carries the failing renderer/decoder in
      // errorException / errorStackTrace. Show it so the real cause is visible.
      const detail = [
        event?.error?.errorCode != null ? `code ${event.error.errorCode}` : "",
        event?.error?.errorException,
        String(event?.error?.errorStackTrace || "")
          .split("\n")
          .filter((line: string) =>
            /Decoder|Codec|Renderer|ffmpeg|Ffmpeg|Format|Caused by/i.test(line),
          )
          .slice(0, 4)
          .join("\n"),
      ]
        .filter(Boolean)
        .join("\n")
        .slice(0, 600);
      console.log("[player] error", JSON.stringify(event?.error || event));
      setError({ message: detail ? `${message}\n${detail}` : message });
      setFailedStreams((previous) => ({ ...previous, [streamIndex]: true }));
      wake(true);
      if (normalizedStreams.length > 1) {
        showToast("All servers failed — choose one manually");
      }
    };
    failOrFallback(showFinal);
  };
  handlePlaybackFailureRef.current = handleError;

  const prepareForStream = async (index: number) => {
    const targetStream = normalizedStreams[index];
    return withTimeout(
      prepareSubtitles(
        subtitleSources(targetStream),
        targetStream?.link || currentVideoUrl,
        targetStream?.headers,
      ).catch(() => ({ tracks: [], failed: 0 })),
      6000,
      { tracks: [], failed: 0 },
    );
  };

  const switchStream = async (index: number) => {
    if (switching || index === streamIndex) {
      setPanel(null);
      return;
    }
    const target = normalizedStreams[index];
    if (!target?.link) return;
    setPanel(null);
    setSwitching(true);
    setError(null);
    autoRetriedRef.current = false;
    reconnecting.current = 0;
    const position = Math.max(currentTimeRef.current, reconnect.current.position());
    reconnect.current.reset();
    const previousSubtitle = subtitleRef.current;
    try {
      // The new server starts at once; its subtitle files download alongside
      // and the previous external choice is re-applied when they are ready.
      const generation = ++subtitleGeneration.current;
      deferredExternalChoice.current =
        previousSubtitle.kind === "external"
          ? {
              match: {
                title: previousSubtitle.title,
                label: previousSubtitle.label,
              },
              embeddedDefaults: [],
            }
          : null;
      prepareForStream(index).then((result) => {
        if (!mountedRef.current || generation !== subtitleGeneration.current) {
          return;
        }
        setPreparedSubs(result.tracks);
        if (result.failed > 0) showToast("Some subtitles could not be loaded");
      });
      pendingSeekRef.current = position > 2 ? position : null;
      qualityTouched.current = false;

      let nextSubtitle: SubtitleSelection = { kind: "off" };
      pendingEmbeddedSubtitle.current = null;
      if (previousSubtitle.kind === "embedded") {
        // The new container may expose different track indices; reconcile once
        // the player reports its embedded tracks.
        pendingEmbeddedSubtitle.current = previousSubtitle;
        nextSubtitle = previousSubtitle;
      }
      subtitleTouched.current = previousSubtitle.kind !== "off";

      setSelectedVideo({ type: SelectedVideoTrackType.AUTO });
      setPreparedSubs(null);
      setSubtitle(nextSubtitle);
      setEmbeddedTextTracks([]);
      setAudioTracks([]);
      setVideoTracks([]);
      setSelectedAudioIndex(null);
      setStreamIndex(index);
      setLoadNonce((value) => value + 1);
      hasRenderedRef.current = false;
      setHasRendered(false);
      setBuffering(true);
      setEnded(false);
    } finally {
      if (mountedRef.current) setSwitching(false);
    }
  };

  const qualityOptions = useMemo(
    () => playerQualityOptions(playerMeta),
    [playerMeta],
  );
  const nextEpisode = useMemo(() => getNextEpisode(playerMeta), [playerMeta]);
  const switchBusy = useRef(false);

  const changeQuality = async (index: number) => {
    if (switchBusy.current || index === playerMeta?.qualityIndex) return;
    switchBusy.current = true;
    saveProgress();
    showToast("Switching quality…");
    try {
      await switchQuality(index, currentTimeRef.current);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not switch quality",
      );
    } finally {
      switchBusy.current = false;
    }
  };

  const playNextEpisode = async () => {
    if (!nextEpisode || switchBusy.current) return;
    switchBusy.current = true;
    saveProgress();
    showToast("Loading next episode…");
    try {
      await playEpisode(nextEpisode);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load next episode",
      );
    } finally {
      switchBusy.current = false;
    }
  };

  // ---- Picture-in-Picture / background playback -------------------------
  const [inPip, setInPip] = useState(false);
  const enterPip = () => {
    try {
      const native = playerRef.current as any;
      if (native?.enterPictureInPicture) {
        native.enterPictureInPicture();
        return;
      }
    } catch {}
    showToast("Picture-in-Picture isn't available on this device");
  };
  useEffect(() => {
    if (prefs.backgroundPlayback) void ensureBackgroundPermissions();
  }, [prefs.backgroundPlayback]);
  useEffect(() => {
    if (inPip) {
      setShowControls(false);
      setPanel(null);
    }
  }, [inPip]);

  // ---- Resizable mini-player ---------------------------------------------
  // Pinch with two fingers, or double-tap and drag (toward the top-left to
  // grow, toward the bottom-right to shrink). A plain double-tap toggles
  // between the small and large size. The size is remembered.
  const MINI_MIN = 160;
  const MINI_KEY = "k45-mini-player-width";
  const [miniSaved, setMiniSaved] = useState<number | null>(() => {
    try {
      const value = Number(mmkv.getString(MINI_KEY));
      return Number.isFinite(value) && value >= MINI_MIN ? value : null;
    } catch {
      return null;
    }
  });
  const miniMax = Math.max(MINI_MIN, screenWidth - 24);
  const miniWidth = Math.min(
    miniMax,
    Math.max(
      MINI_MIN,
      miniSaved ?? Math.min(240, Math.max(190, screenWidth * 0.52)),
    ),
  );
  const miniWidthRef = useRef(miniWidth);
  miniWidthRef.current = miniWidth;
  const miniMaxRef = useRef(miniMax);
  miniMaxRef.current = miniMax;
  const miniGesture = useRef<{
    mode: null | "pinch" | "drag";
    startDist: number;
    startX: number;
    startY: number;
    startW: number;
    moved: boolean;
    lastTapAt: number;
  }>({
    mode: null,
    startDist: 0,
    startX: 0,
    startY: 0,
    startW: 0,
    moved: false,
    lastTapAt: 0,
  });
  const miniExpandTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyMiniWidth = (width: number, persist: boolean) => {
    const next = Math.round(
      Math.min(miniMaxRef.current, Math.max(MINI_MIN, width)),
    );
    setMiniSaved(next);
    if (persist) {
      try {
        mmkv.set(MINI_KEY, String(next));
      } catch {}
    }
  };
  const touchDistance = (touches: any[]) =>
    Math.hypot(
      touches[0].pageX - touches[1].pageX,
      touches[0].pageY - touches[1].pageY,
    );
  const onMiniTouchStart = (event: any) => {
    const touches = event.nativeEvent.touches || [];
    const g = miniGesture.current;
    if (touches.length >= 2) {
      g.mode = "pinch";
      g.startDist = touchDistance(touches) || 1;
      g.startW = miniWidthRef.current;
      g.moved = true;
      if (miniExpandTimer.current) clearTimeout(miniExpandTimer.current);
      return;
    }
    if (Date.now() - g.lastTapAt < 320) {
      g.mode = "drag";
      g.startX = touches[0].pageX;
      g.startY = touches[0].pageY;
      g.startW = miniWidthRef.current;
      g.moved = false;
      if (miniExpandTimer.current) clearTimeout(miniExpandTimer.current);
    }
  };
  const onMiniTouchMove = (event: any) => {
    const touches = event.nativeEvent.touches || [];
    const g = miniGesture.current;
    if (g.mode === "pinch" && touches.length >= 2) {
      applyMiniWidth(
        (g.startW * touchDistance(touches)) / g.startDist,
        false,
      );
    } else if (g.mode === "drag" && touches.length === 1) {
      const dx = g.startX - touches[0].pageX;
      const dy = g.startY - touches[0].pageY;
      if (Math.abs(dx) + Math.abs(dy) > 8) g.moved = true;
      if (g.moved) applyMiniWidth(g.startW + (dx + dy * (16 / 9)) / 1.5, false);
    }
  };
  const onMiniTouchEnd = (event: any) => {
    const touches = event.nativeEvent.touches || [];
    const g = miniGesture.current;
    if (touches.length > 0) return;
    if (g.mode && g.moved) {
      applyMiniWidth(miniWidthRef.current, true);
      g.lastTapAt = 0;
    }
    g.mode = null;
  };
  // Single tap expands after a short wait; a second tap inside that window is
  // a double-tap and toggles the size instead.
  const onMiniPress = () => {
    const g = miniGesture.current;
    const now = Date.now();
    if (now - g.lastTapAt < 320) {
      g.lastTapAt = 0;
      if (miniExpandTimer.current) clearTimeout(miniExpandTimer.current);
      const large = Math.min(miniMaxRef.current, Math.round(screenWidth * 0.8));
      applyMiniWidth(miniWidthRef.current >= large - 8 ? 240 : large, true);
      return;
    }
    g.lastTapAt = now;
    if (miniExpandTimer.current) clearTimeout(miniExpandTimer.current);
    miniExpandTimer.current = setTimeout(() => {
      if (mountedRef.current) expandFromMini();
    }, 330);
  };

  const isLandscape = screenWidth > screenHeight;
  const sideEpisodes = useMemo(
    () => orderEpisodes(playerMeta?.episodes || []),
    [playerMeta?.episodes],
  );
  const showEpisodesButton =
    isLandscape && !!playerMeta?.isSeries && sideEpisodes.length > 0;

  // Movie Based layout: every provider row known when playback started.
  const queueOptions = useSourceQueueStore((q) => q.options);
  const queueCurrentId = useSourceQueueStore((q) => q.currentId);
  const queueFailed = useSourceQueueStore((q) => q.failed);
  const queueNames = useSourceQueueStore((q) => q.providerNames);
  const queueUnchecked = useSourceQueueStore((q) => q.unchecked);
  const showSourcesButton = !!playerMeta?.tmdb && queueOptions.length > 1;

  const pickSource = async (option: any) => {
    setPanel(null);
    if (option.id === queueCurrentId || switchBusy.current) return;
    switchBusy.current = true;
    saveProgress();
    showToast(`Switching to ${queueNames[option.providerId] || option.providerId}…`);
    setBuffering(true);
    try {
      const result = await switchToOption(option, currentTimeRef.current);
      if (result === "failed") {
        setBuffering(false);
        showToast("That source didn't load — try another");
      }
    } finally {
      switchBusy.current = false;
    }
  };

  // One-shot message from an automatic provider switch.
  useEffect(() => {
    if (playerMeta?.notice) showToast(playerMeta.notice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const playEpisodeFromPanel = async (episode: any) => {
    if (switchBusy.current) return;
    switchBusy.current = true;
    saveProgress();
    setPanel(null);
    showToast(`Loading ${episode.title || "episode"}…`);
    try {
      await playEpisode(episode);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load that episode",
      );
    } finally {
      switchBusy.current = false;
    }
  };

  const retryStream = () => {
    setError(null);
    autoRetriedRef.current = false;
    hasRenderedRef.current = false;
    setHasRendered(false);
    pendingSeekRef.current = Math.max(currentTimeRef.current, reconnect.current.position());
    reconnecting.current = 0;
    setBuffering(true);
    setFailedStreams((previous) => {
      const next = { ...previous };
      delete next[streamIndex];
      return next;
    });
    setLoadNonce((value) => value + 1);
    wake();
  };

  const togglePlay = () => {
    if (ended) {
      playerRef.current?.seek(0);
      currentTimeRef.current = 0;
      setCurrentTime(0);
      setEnded(false);
      setPaused(false);
    } else {
      setPaused((value) => !value);
    }
    wake();
  };

  const seekTo = (time: number) => {
    const target = clamp(time, 0, durationRef.current || 0);
    playerRef.current?.seek(target);
    currentTimeRef.current = target;
    setCurrentTime(target);
    setEnded(false);
    wake();
  };

  const expandFromMini = () => {
    usePlayerStore.getState().expand();
    if (currentRouteName() !== "Player") {
      navigate("Player");
    }
  };

  const minimizeAndBack = () => {
    saveProgress();
    closePlayer();
    if (currentRouteName() !== "Player" || !goBack()) {
      navigate("Home");
    }
  };

  // Shrink to the floating mini-player and reveal the screen underneath.
  const minimizePlayer = () => {
    saveProgress();
    minimize();
    if (currentRouteName() === "Player" && !goBack()) {
      navigate("Home");
    }
  };

  const stopPlayback = () => {
    saveProgress();
    if (currentRouteName() === "Player") {
      goBack();
    }
    minimize();
    closePlayer();
  };

  // Android back now stops playback instead of minimizing; the dedicated mini
  // button in the bottom bar is the way into mini-player mode.
  const stopPlaybackRef = useRef(stopPlayback);
  stopPlaybackRef.current = stopPlayback;
  useEffect(() => {
    if (!expanded) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        stopPlaybackRef.current();
        return true;
      },
    );
    return () => subscription.remove();
  }, [expanded]);

  const handleLock = () => {
    const next = !locked;
    setLocked(next);
    setShowControls(!next);
    if (!next) wake();
  };

  const toggleOrientation = async () => {
    if (!ScreenOrientation?.lockAsync) return;
    const next = !orientationLocked;
    try {
      if (next) {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.LANDSCAPE,
        );
      } else {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.PORTRAIT_UP,
        );
      }
      setOrientationLocked(next);
      wake();
    } catch {
      showToast("Orientation lock is not available on this device");
    }
  };

const renderSeekButton = (side: "left" | "right") => {
  const active = seekHint?.side === side;
  const dir = side === "left" ? -1 : 1;
  // The parent fades the buttons; while a seek hint shows with controls
  // hidden, only the side being seeked stays visible.
  const visible = !seekHint || showControls || active;

  return (
    <TouchableOpacity
      style={[styles.centerSideButton, { opacity: visible ? 1 : 0 }]}
      disabled={!showControls}
      onPress={() => seekTo(currentTime + dir * 10)}
      accessibilityLabel={side === "left" ? "Back 10 seconds" : "Forward 10 seconds"}
      activeOpacity={0.8}
    >
      <Animated.View
        style={
          active
            ? {
                transform: [
                  {
                    scale: seekAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [1, 1.25],
                    }),
                  },
                  {
                    translateX: seekAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, dir * 6],
                    }),
                  },
                ],
              }
            : undefined
        }
      >
        <MaterialIcons
          name={side === "left" ? "fast-rewind" : "fast-forward"}
          size={30}
          color={active ? primaryColor : "#fff"}
        />
      </Animated.View>
    </TouchableOpacity>
  );
};

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event, gestureState) => {
        if (lockedRef.current || !expandedRef.current) return false;
        if (pinchState.current.active) return false;
        const vertical = Math.abs(gestureState.dy);
        const horizontal = Math.abs(gestureState.dx);
        return vertical > 16 && vertical > horizontal * 1.25;
      },
      onPanResponderGrant: (event) => {
        const { width } = dimensionsRef.current;
        const side: "left" | "right" =
          event.nativeEvent.locationX < width / 2 ? "left" : "right";
        const mode: "adjust" | "video" = "adjust";
        const base =
          side === "left" ? brightnessRef.current : volumeRef.current;
        panState.current = {
          side,
          base,
          mode,
          startTx: zoomRef.current.x,
          startTy: zoomRef.current.y,
        };
        setGesture({ side, value: base });
      },
      onPanResponderMove: (_event, gestureState) => {
        const state = panState.current;
        if (!state) return;
        const height = Math.max(1, dimensionsRef.current.height);
        const value = clamp(state.base - gestureState.dy / (height * 0.6), 0, 1);
        setGesture({ side: state.side, value });
        if (state.side === "left") {
          brightnessRef.current = value;
          brightnessState.touched = true;
          Brightness?.setBrightnessAsync?.(value).catch(() => {});
        } else {
          volumeRef.current = value;
          VolumeManager?.setVolume?.(value);
        }
      },
      onPanResponderRelease: () => {
        panState.current = null;
        lastPanEnd.current = Date.now();
        setGesture(null);
        // Swiping adjusts brightness/volume silently: never reveal controls.
        // If they are already visible, just restart their hide timer.
        if (showControlsRef.current) wake();
      },
      onPanResponderTerminate: () => {
        panState.current = null;
        lastPanEnd.current = Date.now();
        setGesture(null);
      },
    }),
  ).current;

  const applySeekDelta = (side: "left" | "right", amount: number) => {
    const total = seekTotal.current + amount;
    seekTotal.current = total;
    const base = currentTimeRef.current;
    const max =
      durationRef.current > 0 ? durationRef.current : Math.max(0, base + total);
    const target = clamp(base + (side === "right" ? amount : -amount), 0, max);
    playerRef.current?.seek(target);
    currentTimeRef.current = target;
    setCurrentTime(target);
    setEnded(false);
    if (showControlsRef.current) wake();

    setSeekHint({ side, amount, total, target });
    seekAnim.stopAnimation();
    seekAnim.setValue(0);
    Animated.sequence([
      Animated.timing(seekAnim, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(seekAnim, {
        toValue: 0.94,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.timing(seekAnim, {
        toValue: 1,
        duration: 90,
        useNativeDriver: true,
      }),
    ]).start();

    if (seekHideTimer.current) clearTimeout(seekHideTimer.current);
    seekHideTimer.current = setTimeout(() => {
      if (!mountedRef.current) return;
      setSeekHint(null);
      seekTotal.current = 0;
    }, 900);
  };

  // Single tap toggles controls; repeated taps on one side seek by an
  // increasing amount (10s, then +20s, then +30s…) without touching the
  // timeline or the control buttons.
  const handleTap = (event?: any) => {
    if (lockedRef.current || panel || !expandedRef.current) return;
    if (panState.current) return;
    if (Date.now() - lastPanEnd.current < 280) return;
    if (pinchState.current.active) return;
    if (Date.now() - lastPinchEnd.current < 350) return;
    const now = Date.now();
    const width = dimensionsRef.current.width;
    const rawX = Number(event?.nativeEvent?.locationX);
    const side: "left" | "right" =
      Number.isFinite(rawX) && width > 0
        ? rawX < width / 2
          ? "left"
          : "right"
        : tapSide.current || "right";
    const continuing = now - lastTap.current < 420 && tapSide.current === side;
    tapStreak.current = continuing ? tapStreak.current + 1 : 1;
    tapSide.current = side;
    lastTap.current = now;

    if (tapStreak.current === 1) {
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = setTimeout(() => {
        if (!mountedRef.current) return;
        if (tapStreak.current !== 1) return;
        tapStreak.current = 0;
        setShowControls((visible) => {
          if (visible) {
            setPanel(null);
            return false;
          }
          wake();
          return true;
        });
      }, 280);
      return;
    }

    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
    applySeekDelta(side, 10 * (tapStreak.current - 1));
  };

  const selectSubtitle = (selection: SubtitleSelection) => {
    subtitleTouched.current = true;
    setSubtitle(selection);
    setPanel(null);
  };

  const selectAudio = (track: any) => {
    if (track?.index != null) {
      setSelectedAudioIndex(Number(track.index));
    }
    setPanel(null);
  };

  const qualityRows = () => {
    const rows: PanelRowProps[] = [];
    // Every quality from the details-page dropdown.
    qualityOptions.forEach((option) => {
      rows.push({
        icon: "video-high-definition",
        title: option.label,
        detail:
          qualityRisk(option.label) >= 3
            ? "May not play on this device"
            : playerMeta?.isSeries
              ? `Keeps ${playerMeta.episode || "this episode"}`
              : "Switch quality",
        selected: option.index === playerMeta?.qualityIndex,
        accent: primaryColor,
        onPress: () => {
          setPanel(null);
          void changeQuality(option.index);
        },
      });
    });
    const adaptive = !!currentStream?.adaptive;
    const resolutionTracks = videoTracks
      .filter((track: any) => Number(track?.height) > 0)
      .sort((a: any, b: any) => a.height - b.height);

    if (adaptive) {
      rows.push({
        icon: "video-switch",
        title: "Auto",
        detail: resolutionTracks.length
          ? "Adaptive bitrate"
          : "Adaptive bitrate handled by the player",
        selected: selectedVideo?.type === SelectedVideoTrackType.AUTO,
        accent: primaryColor,
        onPress: () => {
          qualityTouched.current = true;
          setSelectedVideo({ type: SelectedVideoTrackType.AUTO });
          setPanel(null);
        },
      });
      resolutionTracks.forEach((track: any) => {
        const selected =
          selectedVideo?.type === SelectedVideoTrackType.RESOLUTION &&
          String(selectedVideo?.value) === String(track.height);
        rows.push({
          icon: "video-high-definition",
          title: `${track.height}p`,
          detail: [
            track.width && track.height
              ? `${track.width}×${track.height}`
              : null,
            track.bitrate
              ? `${Math.round(Number(track.bitrate) / 1000)} kbps`
              : null,
            "Adaptive track",
          ]
            .filter(Boolean)
            .join(" · "),
          selected,
          accent: primaryColor,
          onPress: () => {
            qualityTouched.current = true;
            setSelectedVideo({
              type: SelectedVideoTrackType.RESOLUTION,
              value: track.height,
            });
            setPanel(null);
          },
        });
      });
    }

    const entries = currentGroup?.entries || [];
    if (entries.length > 1) {
      entries.forEach((entry) => {
        const failed =
          failedStreams[entry.stream.index] ||
          entry.stream.probe?.status === "failed";
        const selected =
          entry.stream.index === streamIndex &&
          selectedVideo?.type === SelectedVideoTrackType.AUTO;
        rows.push({
          icon: failed ? "alert-circle-outline" : "video-high-definition",
          title: entry.label,
          detail: [
            "Separate URL",
            entry.stream.formatLabel,
            failed
              ? "Unavailable"
              : entry.stream.probe?.status === "ok"
                ? "Verified"
                : null,
          ]
            .filter(Boolean)
            .join(" · "),
          selected,
          accent: primaryColor,
          onPress: () => {
            void switchStream(entry.stream.index);
          },
        });
      });
    } else if (!adaptive && entries.length === 1) {
      const entry = entries[0];
      rows.push({
        icon: "video-high-definition",
        title: entry.label,
        detail: `${entry.stream.formatLabel} · Single fixed stream from this server`,
        selected: true,
        accent: primaryColor,
        onPress: () => {
          setPanel(null);
          showToast("This server provides one fixed quality");
        },
      });
    }

    if (rows.length === 0) {
      rows.push({
        icon: "information-outline",
        title: currentStream?.qualityLabel || "Source quality",
        detail: "This stream does not expose quality metadata",
        selected: true,
        accent: primaryColor,
        onPress: () => setPanel(null),
      });
    }
    return rows;
  };

  const panelRows = (): PanelRowProps[] => {
    const accent = primaryColor;
    if (panel === "subtitle") {
      return [
        {
          icon: "closed-caption-outline",
          title: "Off",
          selected: subtitle.kind === "off",
          accent,
          onPress: () => selectSubtitle({ kind: "off" }),
        },
        ...(preparedSubs || []).map((track) => ({
          icon: "subtitles-outline",
          title: track.label,
          detail: "External subtitle",
          selected:
            subtitle.kind === "external" && subtitle.title === track.title,
          accent,
          onPress: () =>
            selectSubtitle({
              kind: "external",
              title: track.title,
              label: track.label,
            }),
        })),
        ...filteredEmbeddedTracks.map((track: any) => ({
          icon: "subtitles-outline",
          title: track.title || track.language || `Track ${track.index + 1}`,
          detail: [track.language, "Embedded"]
            .filter(Boolean)
            .join(" · "),
          selected:
            subtitle.kind === "embedded" && subtitle.index === track.index,
          accent,
          onPress: () =>
            selectSubtitle({
              kind: "embedded",
              index: track.index,
              label: track.title || track.language || "Embedded",
              language: track.language,
            }),
        })),
      ];
    }
    if (panel === "audio") {
      const seen = new Set<string>();
      return audioTracks
        .filter((track: any, index: number) => {
          const key = String(track.index ?? index);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .map((track: any, index: number) => ({
          icon: "waveform",
          title: track.language || track.title || `Audio ${index + 1}`,
          detail: [track.title, track.type].filter(Boolean).join(" · "),
          selected:
            selectedAudioIndex != null
              ? Number(track.index) === selectedAudioIndex
              : !!track.selected,
          accent,
          onPress: () => selectAudio(track),
        }));
    }
    if (panel === "server") {
      const preference = (prefs.defaultQuality || "auto") as QualityPreference;
      return streamGroups.map((group) => {
        const inGroup = group.entries.some(
          (entry) => entry.stream.index === streamIndex,
        );
        const ordered = orderGroupEntries(group.entries, preference);
        const pick =
          ordered.find(
            (entry) =>
              !failedStreams[entry.stream.index] &&
              entry.stream.probe?.status !== "failed",
          ) || ordered[0];
        const allFailed = group.entries.every(
          (entry) =>
            failedStreams[entry.stream.index] ||
            entry.stream.probe?.status === "failed",
        );
        return {
          icon: allFailed ? "alert-circle-outline" : "dns",
          title: group.label,
          detail: [
            group.entries.length > 1
              ? `${group.entries.length} qualities`
              : group.entries[0]?.label,
            group.formats.join(" / "),
            allFailed ? "Unavailable" : null,
          ]
            .filter(Boolean)
            .join(" · "),
          selected: inGroup,
          accent,
          onPress: () => {
            if (inGroup) {
              setPanel(null);
              return;
            }
            void switchStream(pick.stream.index);
          },
        };
      });
    }
    if (panel === "quality") return qualityRows();
    if (panel === "speed") {
      return RATES.map((value) => ({
        icon: "speedometer",
        title: `${value}x`,
        selected: rate === value,
        accent,
        onPress: () => {
          setRate(value);
          setPanel(null);
        },
      }));
    }
    if (panel === "aspect") {
      return ASPECTS.map((aspect, index) => ({
        icon: "fit-to-screen-outline",
        title: aspect.label,
        selected: aspectIdx === index,
        accent,
        onPress: () => {
          setAspectIdx(index);
          resetZoom(true);
          setPanel(null);
        },
      }));
    }
    return [];
  };

  const activeExternalTrack = useMemo(() => {
    if (subtitle.kind !== "external") return null;
    return (
      (preparedSubs || []).find((track) => track.title === subtitle.title) ||
      null
    );
  }, [subtitle, preparedSubs]);

  const usesCustomSubtitleOverlay =
    !!activeExternalTrack && activeExternalTrack.cues.length > 0;

  const activeCue = useMemo(
    () =>
      activeExternalTrack
        ? cueAt(activeExternalTrack.cues, currentTime)
        : null,
    [activeExternalTrack, currentTime],
  );

  const selectedTextTrack = useMemo(() => {
    if (subtitle.kind === "external") {
      // External cues are rendered by our styled overlay; keep the native
      // renderer off so the same text is not drawn twice.
      if (usesCustomSubtitleOverlay) return { type: SelectedTrackType.DISABLED };
      return { type: SelectedTrackType.TITLE, value: subtitle.title };
    }
    if (subtitle.kind === "embedded") {
      return {
        type: SelectedTrackType.INDEX,
        value: subtitle.index,
      };
    }
    return { type: SelectedTrackType.DISABLED };
  }, [subtitle, usesCustomSubtitleOverlay]);

  const selectedAudioTrack = useMemo(() => {
    if (selectedAudioIndex == null) {
      return { type: SelectedTrackType.SYSTEM };
    }
    return {
      type: SelectedTrackType.INDEX,
      value: selectedAudioIndex,
    };
  }, [selectedAudioIndex]);

  const videoSource = useMemo(() => {
    // Last line of defence against scheme-less links (see ensureHttpUrl).
    const uri = ensureHttpUrl(currentStream?.link || currentVideoUrl);
    const hls =
      currentStream?.format === "hls" || inferHls(currentStream);
    const mpd =
      currentStream?.format === "dash" ||
      currentStream?.raw?.type === "mpd" ||
      /\.mpd($|\?)/i.test(uri || "");
    const headers = currentStream?.headers || {};
    const drm = buildClearKeyDrmProp(currentStream?.raw?.drm);
    // External subtitles are drawn by our own overlay from their parsed cues
    // (subtitleService drops any file without cues), so the native player
    // never needs them. Keeping them out of the source means the video can
    // start before they finish downloading, and their arrival never reloads it.
    return {
      uri,
      ...(hls ? { type: "m3u8" } : {}),
      ...(mpd ? { type: "mpd" } : {}),
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      ...(drm ? { drm } : {}),
      // Film servers answer less evenly than YouTube: start on a little more.
      bufferConfig: { ...BUFFER_AHEAD, bufferForPlaybackMs: 800, bufferForPlaybackAfterRebufferMs: 2500 },
    };
  }, [currentStream, currentVideoUrl]);

  if (!currentVideoUrl) return null;

  const remaining = Math.max(0, duration - currentTime);
  const qualityLabel =
    selectedVideo?.type === SelectedVideoTrackType.RESOLUTION &&
    Number(selectedVideo.value) > 0
      ? `${selectedVideo.value}p`
      : currentStream?.adaptive
        ? videoTracks.length > 0
          ? "Auto"
          : currentStream.qualityLabel
        : currentStream?.qualityLabel ||
          formatQuality(currentStream?.raw?.quality);
  const subtitleLabel =
    subtitle.kind === "off"
      ? "Subtitles"
      : subtitle.kind === "external"
        ? subtitle.label
        : subtitle.label;
  const serverLabel = currentStream?.server || "Server";
  const selectedAudioLabel =
    (selectedAudioIndex != null
      ? audioTracks.find(
          (track: any) => Number(track.index) === selectedAudioIndex,
        )
      : audioTracks.find((track: any) => track.selected))?.language ||
    audioTracks.find((track: any) => track.selected)?.title ||
    "Audio";

  const miniBottom = Math.max(insets.bottom + 82, 88);
  // The full-screen loader owns the screen while the stream placeholder or
  // subtitles resolve; the buffering indicator must not stack on top of it.
  const startupLoading = pendingStream;

  const rootStyle = expanded
    ? styles.fullscreen
    : [
        styles.mini,
        {
          width: miniWidth,
          height: (miniWidth * 9) / 16,
          right: 12,
          bottom: miniBottom,
        },
      ];

  return (
    <View
      style={rootStyle as any}
      pointerEvents="auto"
      {...(expanded
        ? {}
        : {
            onTouchStart: onMiniTouchStart,
            onTouchMove: onMiniTouchMove,
            onTouchEnd: onMiniTouchEnd,
          })}
    >
      <StatusBar hidden={expanded} />
      <View style={StyleSheet.absoluteFill}>
        {browserDownload ? null : startupLoading ? (
          <View style={styles.loadingScreen}>
            <LoadingIndicator
              text={pendingStream ? "Starting stream" : "Preparing stream"}
            />
          </View>
        ) : (
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  { translateX: zoomTranslate.x },
                  { translateY: zoomTranslate.y },
                  { scale: zoomScale },
                ],
              },
            ]}
          >
            <Video
              key={`${streamIndex}-${loadNonce}`}
              ref={playerRef}
              style={StyleSheet.absoluteFill}
              // TextureView by default so pinch-zoom/pan transforms reach the
              // video; falls back to SurfaceView per stream if the decoder
              // cannot start (see handleError).
              viewType={
                Platform.OS === "android"
                  ? surfaceStreams[streamIndex]
                    ? ViewType.SURFACE
                    : ViewType.TEXTURE
                  : undefined
              }
              source={videoSource}
            resizeMode={
              expanded ? ASPECTS[aspectIdx].key : ResizeMode.COVER
            }
            paused={paused}
            rate={rate}
            onLoad={onLoad}
            onProgress={onProgress}
            onBuffer={(event) => setBuffering(event.isBuffering)}
            onAudioTracks={(event: any) =>
              setAudioTracks(event.audioTracks || [])
            }
            onTextTracks={(event: any) =>
              setEmbeddedTextTracks(event.textTracks || [])
            }
            onVideoTracks={(event: any) =>
              setVideoTracks(event.videoTracks || [])
            }
            selectedAudioTrack={selectedAudioTrack}
            selectedTextTrack={selectedTextTrack}
            selectedVideoTrack={selectedVideo}
            subtitleStyle={nativeSubtitleStyle}
            bufferingStrategy={BufferingStrategyType.DEPENDING_ON_MEMORY}
            playWhenInactive
            playInBackground={prefs.backgroundPlayback}
            showNotificationControls={prefs.backgroundPlayback}
            enterPictureInPictureOnLeave={prefs.backgroundPlayback && expanded}
            onPictureInPictureStatusChanged={(event: any) =>
              setInPip(!!event?.isActive)
            }
            progressUpdateInterval={400}
            onError={handleError}
            onEnd={() => {
              setEnded(true);
              setPaused(true);
              setBuffering(false);
              saveProgress(durationRef.current);
              wake(true);
            }}
            />
          </Animated.View>
        )}
      </View>

      {expanded ? (
        <>
          <View
            style={styles.gestureLayer}
            pointerEvents={locked ? "none" : "auto"}
            {...(locked ? {} : panResponder.panHandlers)}
            onTouchStart={
              locked
                ? undefined
                : (e) => {
                    handleZoomTouches(e);
                    hideNavBarSoon();
                  }
            }
            onTouchMove={locked ? undefined : handleZoomTouches}
            onTouchEnd={(e) => {
              handleZoomTouches(e);
              handleTap(e);
            }}
          />

          {activeCue ? (
            <View
              pointerEvents="none"
              style={[
                styles.subtitleLayer,
                {
                  bottom: Math.max(insets.bottom + prefs.subtitleBottom, 20),
                  alignItems:
                    prefs.subtitleAlign === "left"
                      ? "flex-start"
                      : prefs.subtitleAlign === "right"
                        ? "flex-end"
                        : "center",
                  paddingLeft: Math.max(insets.left, 16) + 6,
                  paddingRight: Math.max(insets.right, 16) + 6,
                },
              ]}
            >
              <Text
                style={[
                  subtitleTextStyle(prefs),
                  { maxWidth: "94%" },
                ]}
              >
                {activeCue.text}
              </Text>
            </View>
          ) : null}

          {zoomLabel ? (
            <TouchableOpacity
              style={styles.zoomBadge}
              onPress={() => resetZoom(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="scan-outline" size={14} color="#fff" />
              <Text style={styles.zoomBadgeText}>{zoomLabel}</Text>
            </TouchableOpacity>
          ) : null}

    

          {switching && (
            <View style={styles.centerOverlay} pointerEvents="none">
              <LoadingIndicator
                text="Switching server"
              />
            </View>
          )}

          {!switching &&
            !startupLoading &&
            !paused &&
            !ended &&
            !error &&
            (buffering || !hasRendered) && (
              <View style={styles.centerOverlay} pointerEvents="none">
                <LoadingIndicator
                  text={!hasRendered ? "Starting stream" : "Buffering"}
                />
              </View>
            )}

          {ended && !switching && (
            <View style={styles.centerOverlay} pointerEvents="box-none">
              <TouchableOpacity
                style={styles.replayButton}
                onPress={togglePlay}
                activeOpacity={0.8}
              >
                <Ionicons name="refresh" size={30} color="#fff" />
                <Text style={styles.replayText}>Replay</Text>
              </TouchableOpacity>
            </View>
          )}

          {(error || browserDownload) && !switching && (
            <View style={styles.errorBackdrop}>
              <View style={styles.errorCard}>
                <MaterialCommunityIcons
                  name="alert-circle-outline"
                  size={34}
                  color="#f87171"
                />
                <Text style={styles.errorTitle}>{browserDownload ? "Browser download" : "Playback failed"}</Text>
                <Text style={styles.errorMessage}>
                  {browserDownload ? "Open this source in your browser." : error?.message}
                </Text>
                <View style={styles.errorActions}>
                  <TouchableOpacity
                    style={[
                      styles.errorButton,
                      { borderColor: primaryColor },
                    ]}
                    onPress={browserDownload
                      ? () => void Linking.openURL(browserDownload.link).catch(() => setToast("Could not open the download page."))
                      : retryStream}
                  >
                    <Ionicons
                      name={browserDownload ? "open-outline" : "refresh"}
                      size={16}
                      color={primaryColor}
                    />
                    <Text
                      style={[
                        styles.errorButtonText,
                        { color: primaryColor },
                      ]}
                    >
                      {browserDownload ? "Open" : "Retry"}
                    </Text>
                  </TouchableOpacity>
                  {normalizedStreams.length > 1 && (
                    <TouchableOpacity
                      style={styles.errorButton}
                      onPress={() => setPanel("server")}
                    >
                      <MaterialCommunityIcons
                        name="dns"
                        size={16}
                        color="#ddd"
                      />
                      <Text style={styles.errorButtonText}>Choose server</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          )}

          {controlsMounted && !locked && (
            <Animated.View
              pointerEvents={showControls ? "auto" : "none"}
              style={[
                topBarFade,
                styles.topBar,
                {
                  paddingTop: Math.max(insets.top, 10) + 4,
                  paddingLeft: Math.max(insets.left, 10),
                  paddingRight: Math.max(insets.right, 10),
                },
              ]}
            >
              <TouchableOpacity
                style={styles.iconButton}
                onPress={minimizeAndBack}
                accessibilityLabel="Close player"
              >
                <Ionicons name="arrow-back" size={20} color="#fff" />
              </TouchableOpacity>
              <View style={styles.titleWrap}>
                <Text numberOfLines={1} style={styles.title}>
                  {playerMeta?.title || "Playing"}
                </Text>
                {playerMeta?.episode ? (
                  <Text numberOfLines={1} style={styles.episodeTitle}>
                    {playerMeta.episode}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.pill}
                onPress={() => setPanel("subtitle")}
              >
                <MaterialCommunityIcons
                  name="subtitles-outline"
                  size={17}
                  color={subtitle.kind === "off" ? ICON : primaryColor}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.pillText,
                    subtitle.kind !== "off" && { color: primaryColor },
                  ]}
                >
                  {subtitleLabel}
                </Text>
              </TouchableOpacity>
              {showSourcesButton ? (
                <TouchableOpacity
                  style={styles.pill}
                  onPress={() => setPanel("sources")}
                  accessibilityLabel="Realms and qualities"
                >
                  <MaterialCommunityIcons
                    name="server-network"
                    size={17}
                    color={ICON}
                  />
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                style={styles.pill}
                onPress={() => setPanel("subtitleSettings")}
                accessibilityLabel="Subtitle settings"
              >
                <MaterialCommunityIcons
                  name="format-letter-case"
                  size={17}
                  color={ICON}
                />
              </TouchableOpacity>
              {audioTracks.length > 1 && (
                <TouchableOpacity
                  style={styles.pill}
                  onPress={() => setPanel("audio")}
                >
                  <MaterialCommunityIcons
                    name="waveform"
                    size={17}
                    color={ICON}
                  />
                  <Text numberOfLines={1} style={styles.pillText}>
                    {selectedAudioLabel}
                  </Text>
                </TouchableOpacity>
              )}
              <View style={styles.comboPill}>
                <TouchableOpacity
                  style={styles.comboHalf}
                  onPress={() => setPanel("server")}
                  accessibilityLabel="Choose server"
                >
                  <MaterialCommunityIcons name="dns" size={16} color={ICON} />
                  <Text numberOfLines={1} style={styles.comboLabel}>
                    {serverLabel}
                  </Text>
                </TouchableOpacity>
                <View style={styles.comboDivider} />
                <TouchableOpacity
                  style={styles.comboHalf}
                  onPress={() => setPanel("quality")}
                  accessibilityLabel="Choose quality"
                >
                  <MaterialIcons name="high-quality" size={16} color={ICON} />
                  <Text numberOfLines={1} style={styles.comboLabel}>
                    {qualityLabel}
                  </Text>
                </TouchableOpacity>
              </View>
            </Animated.View>
          )}

          {controlsMounted && !locked && (
            <Animated.View
              pointerEvents={showControls ? "auto" : "none"}
              style={[
                bottomBarFade,
                styles.bottomBar,
                {
                  paddingBottom: Math.max(insets.bottom, 10),
                  paddingLeft: Math.max(insets.left, 12),
                  paddingRight: Math.max(insets.right, 12),
                },
              ]}
            >
              <View style={styles.seekRow}>
                <Text style={styles.time}>{fmtTime(currentTime)}</Text>
                <SeekBar
                  current={currentTime}
                  duration={duration}
                  buffered={buffered}
                  color={primaryColor}
                  onSeek={seekTo}
                />
                <TouchableOpacity
                  onPress={() => setShowRemaining((value) => !value)}
                >
                  <Text style={styles.time}>
                    {showRemaining
                      ? `-${fmtTime(remaining)}`
                      : fmtTime(duration)}
                  </Text>
                </TouchableOpacity>
              </View>     

              <View style={styles.bottomRow}>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={handleLock}
                  accessibilityLabel="Lock controls"
                >
                  <MaterialCommunityIcons
                    name="lock-open-outline"
                    size={22}
                    color={ICON}
                  />
                </TouchableOpacity>

                <View style={{ flex: 1 }} />

                <TouchableOpacity
                  style={styles.smallPill}
                  onPress={() => setPanel("speed")}
                >
                  <Text style={styles.pillText}>
                    {rate === 1 ? "1.0x" : `${rate}x`}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => {
                    setAspectIdx((value) => (value + 1) % ASPECTS.length);
                    resetZoom(true);
                  }}
                  onLongPress={() => setPanel("aspect")}
                  accessibilityLabel="Change screen size"
                >
                  <MaterialCommunityIcons
                    name="fit-to-screen-outline"
                    size={25}
                    color={ICON}
                  />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={toggleOrientation}
                  accessibilityLabel="Rotate screen"
                >
                  <MaterialCommunityIcons
                    name="screen-rotation"
                    size={19}
                    color={ICON}
                  />
                </TouchableOpacity>
                {Platform.OS !== "web" ? (
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={enterPip}
                    accessibilityLabel="Picture in picture"
                  >
                    <MaterialCommunityIcons
                      name="picture-in-picture-top-right"
                      size={21}
                      color={ICON}
                    />
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={minimizePlayer}
                  accessibilityLabel="Minimize to mini-player"
                >
                  <MaterialCommunityIcons
                    name="headphones"
                    size={21}
                    color={ICON}
                  />
                </TouchableOpacity>
              {showEpisodesButton ? (
                <TouchableOpacity
                  style={styles.nextEpisodeButton}
                  onPress={() => setPanel("episodes")}
                  accessibilityLabel="Show episodes"
                >
                  <Ionicons name="list" size={13} color="#fff" />
                  <Text style={styles.nextEpisodeText}>Episodes</Text>
                </TouchableOpacity>
              ) : null}
              {nextEpisode && isLandscape ? (
                <TouchableOpacity
                  style={styles.nextEpisodeButton}
                  onPress={playNextEpisode}
                  accessibilityLabel="Play next episode"
                >
                  <Text style={styles.nextEpisodeText}>Next Episode</Text>
                  <Ionicons name="play-skip-forward" size={12} color="#fff" />
                </TouchableOpacity>
              ) : null}
                
              </View>
            </Animated.View>
          )}

          {/* Centered over the video area, independent of the bottom row's
              button widths, so the play button sits at true center. */}
      {!locked && !startupLoading && hasRendered && (controlsMounted || seekHint) ? (
       <Animated.View
         style={[styles.centerPlayback, { opacity: seekHint ? 1 : controlsAnim }]}
         pointerEvents="box-none"
       >
          {renderSeekButton("left")}
         <TouchableOpacity
            style={[
               styles.playButtonCenter,
               seekHint && { opacity: 0 },
             ]}
            onPress={togglePlay}
            disabled={!!seekHint || !showControls}
            accessibilityLabel={paused ? "Play" : "Pause"}
         >
        <Ionicons
            name={paused ? "play" : "pause"}
            size={40}
            color="#fff"
            style={paused ? { marginLeft: 4 } : undefined}
        />
        </TouchableOpacity>
       {renderSeekButton("right")}
      </Animated.View>
      ) : null}

          {locked && (
            <Pressable
              style={styles.lockedTapCatcher}
              onPress={() => {
                if (showControlsRef.current) {
                  if (hideTimer.current) clearTimeout(hideTimer.current);
                  setShowControls(false);
                } else {
                  wake();
                }
              }}
            />
          )}

          {locked && showControls && (
            <TouchableOpacity
              style={[styles.unlockButton, { top: insets.top + 16 }]}
              onPress={handleLock}
            >
              <MaterialCommunityIcons
                name="lock-outline"
                size={22}
                color="#fff"
              />
            </TouchableOpacity>
          )}

          {gesture && (
            <View style={styles.gestureBubble} pointerEvents="none">
              <MaterialCommunityIcons
                name={
                  gesture.side === "right"
                    ? "volume-high"
                    : "brightness-5"
                }
                size={22}
                color="#fff"
              />
              <Text style={styles.gestureText}>
                {Math.round(gesture.value * 100)}%
              </Text>
            </View>
          )}

          {toast ? (
            <View style={styles.toast} pointerEvents="none">
              <Text style={styles.toastText}>{toast}</Text>
            </View>
          ) : null}

          {panel === "subtitleSettings" && (
            <SubtitleSettingsPanel
              width={Math.min(360, Math.round(screenWidth * 0.5))}
              onClose={() => setPanel(null)}
            />
          )}

          {panel === "sources" && (
            <SourcesPanel
              width={Math.min(380, Math.round(screenWidth * (isLandscape ? 0.5 : 0.92)))}
              options={queueOptions}
              names={queueNames}
              currentId={queueCurrentId}
              failed={queueFailed}
              unchecked={queueUnchecked}
              onSelect={pickSource}
              onClose={() => setPanel(null)}
            />
          )}

          {panel === "episodes" && isLandscape && (
            <EpisodesPanel
              width={Math.min(360, Math.round(screenWidth * 0.5))}
              episodes={sideEpisodes}
              currentLink={playerMeta?.link}
              currentNumber={playerMeta?.episodeNumber}
              onSelect={playEpisodeFromPanel}
              onClose={() => setPanel(null)}
            />
          )}

          {panel && !SIDE_PANELS.includes(panel) && (
            <View style={styles.panelBackdrop}>
              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={() => {
                  setPanel(null);
                  wake();
                }}
              />
              <View style={styles.panel}>
                <Text style={styles.panelTitle}>{PANEL_TITLES[panel]}</Text>
                <ScrollView showsHorizontalScrollIndicator={false}
                  showsVerticalScrollIndicator={false}
                  bounces={false}
                >
                  {panelRows().length === 0 ? (
                    <Text style={styles.panelEmpty}>
                      {panel === "subtitle"
                        ? "No subtitles available for this stream."
                        : panel === "audio"
                          ? "This stream exposes a single audio track."
                          : panel === "quality"
                            ? "This stream does not expose quality options."
                            : "No options available."}
                    </Text>
                  ) : (
                    panelRows().map((row, index) => (
                      <PanelRow key={`${panel}-${index}`} {...row} />
                    ))
                  )}
                </ScrollView>
              </View>
            </View>
          )}
        </>
      ) : (
        <>
          <Pressable style={StyleSheet.absoluteFill} onPress={onMiniPress}>
            <LinearGradient
              colors={["rgba(0,0,0,0.05)", "rgba(0,0,0,0.82)"]}
              style={styles.miniGradient}
              pointerEvents="none"
            />
          </Pressable>
          <View style={styles.miniTopRow} pointerEvents="box-none">
            <View style={styles.miniTitlePill}>
              <Text numberOfLines={1} style={styles.miniTitle}>
                {playerMeta?.title || "Playing"}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.miniClose}
              onPress={stopPlayback}
              accessibilityLabel="Close mini player"
            >
              <Ionicons name="close" size={18} color="#fff" />
            </TouchableOpacity>
          </View>
          <View style={styles.miniCenter} pointerEvents="box-none">
            <TouchableOpacity
              style={styles.miniPlayButton}
              onPress={togglePlay}
              accessibilityLabel={paused ? "Play" : "Pause"}
            >
              <Ionicons
                name={paused ? "play" : "pause"}
                size={22}
                color="#fff"
              />
            </TouchableOpacity>
          </View>
          {activeCue ? (
            <View
              pointerEvents="none"
              style={[
                styles.miniSubtitleLayer,
                {
                  alignItems:
                    prefs.subtitleAlign === "left"
                      ? "flex-start"
                      : prefs.subtitleAlign === "right"
                        ? "flex-end"
                        : "center",
                },
              ]}
            >
              <Text
                numberOfLines={2}
                style={[
                  subtitleTextStyle(prefs, 0.55),
                  { maxWidth: "96%" },
                ]}
              >
                {activeCue.text}
              </Text>
            </View>
          ) : null}
          <View style={styles.miniProgressTrack} pointerEvents="none">
            <View
              style={[
                styles.miniProgressFill,
                {
                  width:
                    duration > 0
                      ? `${clamp((currentTime / duration) * 100, 0, 100)}%`
                      : "0%",
                  backgroundColor: primaryColor,
                },
              ]}
            />
          </View>
        </>
      )}
    </View>
  );
}

const absoluteFillStyle = {
  position: "absolute" as const,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
};

const styles = StyleSheet.create({
  fullscreen: {
    ...absoluteFillStyle,
    backgroundColor: "#000",
    zIndex: 1000,
    elevation: 1000,
  },
  mini: {
    position: "absolute",
    backgroundColor: "#000",
    borderRadius: 12,
    overflow: "hidden",
    zIndex: 999,
    elevation: 24,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.55,
    shadowRadius: 10,
  },
  loadingScreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    backgroundColor: "#000",
  },
  gestureLayer: { ...absoluteFillStyle },
  lockedTapCatcher: { ...absoluteFillStyle, zIndex: 30 },
  subtitleLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 12,
  },
  miniSubtitleLayer: {
    position: "absolute",
    left: 4,
    right: 4,
    bottom: 7,
    zIndex: 5,
  },
  seekHintWrap: {
    position: "absolute",
    top: "43%",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 14,
  },
  seekHintLeft: { left: "8%", right: "54%" },
  seekHintRight: { left: "54%", right: "8%" },
  seekHintCircle: {
    width: 54,
    height: 54,
    borderRadius: 52,
    borderWidth: 1.5,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  seekHintAmount: { color: "#fff", fontSize: 9, fontWeight: "800" },
  seekHintTime: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 8,
    fontWeight: "600",
    marginTop: 8,
  },
  seekHintTotal: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 10.5,
    marginTop: 2,
  },
  centerOverlay: {
    ...absoluteFillStyle,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 15,
    gap: 10,
  },
  replayButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  replayText: { color: "#fff", fontSize: 14, fontWeight: "700" },
  errorBackdrop: {
    ...absoluteFillStyle,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.72)",
    zIndex: 45,
    padding: 24,
  },
  errorCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "rgba(18,18,18,0.97)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 20,
    alignItems: "center",
    gap: 8,
  },
  errorTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  errorMessage: {
    color: "#aaa",
    fontSize: 12.5,
    textAlign: "center",
    lineHeight: 18,
  },
  errorActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 10,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  errorButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  errorButtonText: { color: "#ddd", fontSize: 13, fontWeight: "700" },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingBottom: 12,
    zIndex: 30,
  },
  titleWrap: { flex: 1, marginHorizontal: 8 },
  title: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  episodeTitle: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 11,
    marginTop: 1,
  },
  iconButton: { padding: 7 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(0,0,0,0.48)",
    borderRadius: 16,
    paddingHorizontal: 9,
    paddingVertical: 6,
    marginLeft: 5,
  },
  nextEpisodeButton: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.48)",
    borderRadius: 16,
    paddingHorizontal: 9,
    paddingVertical: 6,
    marginLeft: 5,
    marginBottom: 5,
  },
  nextEpisodeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
  },
  smallPill: {
    backgroundColor: "rgba(0,0,0,0.48)",
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pillText: {
    color: ICON,
    fontSize: 11,
    fontWeight: "600",
    maxWidth: 74,
  },
  comboPill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.48)",
    borderRadius: 16,
    marginLeft: 5,
    overflow: "hidden",
  },
  comboHalf: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    maxWidth: 108,
  },
  comboDivider: {
    width: StyleSheet.hairlineWidth,
    height: 16,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  comboLabel: {
    color: ICON,
    fontSize: 11,
    fontWeight: "600",
    maxWidth: 64,
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    paddingTop: 8,
  },
  seekRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  time: {
    color: "rgba(255,255,255,0.9)",
    fontSize: 12,
    fontWeight: "600",
    minWidth: 52,
    textAlign: "center",
    textShadowColor: "rgba(0,0,0,0.8)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
    width: "100%",
    gap: 5,
  },
  centerPlayback: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 100,
    zIndex: 28,
    overflow: "visible",
  },
  centerSideButton: {
    borderRadius: 2,
    overflow: "visible",
  },
  playButtonCenter: {
    alignItems: "center",
    justifyContent: "center",
  },
  zoomBadge: {
    position: "absolute",
    top: 56,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.7)",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    zIndex: 46,
  },
  zoomBadgeText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  unlockButton: {
    position: "absolute",
    left: 16,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 20,
    padding: 8,
    zIndex: 40,
  },
  gestureBubble: {
    position: "absolute",
    alignSelf: "center",
    top: "42%",
    backgroundColor: "rgba(0,0,0,0.68)",
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
    zIndex: 20,
  },
  gestureText: { color: "#fff", fontSize: 13, fontWeight: "700", marginTop: 4 },
  toast: {
    position: "absolute",
    top: 62,
    alignSelf: "center",
    backgroundColor: "rgba(0,0,0,0.68)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    zIndex: 60,
    maxWidth: "80%",
  },
  toastText: { color: "#fff", fontSize: 12.5, textAlign: "center" },
  panelBackdrop: {
    ...absoluteFillStyle,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 50,
    padding: 20,
  },
  panel: {
    width: 360,
    maxWidth: "92%",
    maxHeight: "78%",
    backgroundColor: "rgba(13,13,13,0.97)",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 12,
    elevation: 20,
  },
  panelTitle: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 10,
  },
  panelEmpty: {
    color: "#888",
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 24,
  },
  miniGradient: { ...absoluteFillStyle },
  miniTopRow: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: 7,
  },
  miniTitlePill: {
    flex: 1,
    marginRight: 6,
  },
  miniTitle: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    textShadowColor: "rgba(0,0,0,0.9)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  miniClose: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(0,0,0,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  miniCenter: {
    ...absoluteFillStyle,
    alignItems: "center",
    justifyContent: "center",
  },
  miniPlayButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  miniProgressTrack: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  miniProgressFill: { height: "100%" },
});
