import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  Animated,
  Linking,
  PanResponder,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from "react-native";
import Video, { ResizeMode, SelectedVideoTrackType, ViewType } from "react-native-video";
import * as Network from "expo-network";
import { cueAt } from "@/lib/subtitles";
import { whenOnline } from "@/player/reconnect";
import { useYtCaptions, useYtPlayback } from "../hooks";
import { forgetStreams, qualityName, sourcesFor, type YtSource } from "../api";
import { BUFFER_AHEAD } from "@/lib/playbackBuffer";
import { nearestLabel } from "../manifest";
import { useYtPrefsStore } from "../prefs";
import { YT } from "../theme";
import { notify } from "../utils";
import Thumb from "./Thumb";
import YtControls from "./YtControls";
import { captionTextStyle } from "./CaptionStyleEditor";
import PlayerSettings, { type SettingsPage } from "./PlayerSettings";
import { useYtPlayerStore } from "../playerStore";

export type YtPlayerHandle = {
  position: () => number;
  duration: () => number;
  seek: (seconds: number) => void;
  setPaused: (paused: boolean) => void;
};

type Props = {
  /** YouTube watch / shorts URL. Resolved through the provider's stream(). */
  link: string;
  videoId: string;
  /** A downloaded file. When set, no provider call is made (works offline). */
  localUri?: string;
  paused?: boolean;
  repeat?: boolean;
  /** "full" = YouTube-style overlay; "none" = bare video (Shorts, mini player). */
  controls?: "full" | "none";
  /** Hides the overlay without unmounting it (while the player floats). */
  controlsHidden?: boolean;
  /** Shown over the video until its first picture, so there is no black box. */
  poster?: string;
  title?: string;
  channel?: string;
  /** Fullscreen only: the like / comments / save / share row. */
  extra?: React.ReactNode;
  /** Shorts: a fixed, lighter height and small buffers. */
  short?: boolean;
  /** A Short waiting its turn: no spinner. */
  waiting?: boolean;
  /** A live channel: no seek bar, and it finds its way back by itself. */
  isLive?: boolean;
  /** Called before each try to come back after a break. */
  onTrouble?: () => void;
  /** Out of sight for now: gives up its decoder and keeps the position. */
  released?: boolean;
  resizeMode?: "contain" | "cover";
  /** Start here (seconds). */
  startAt?: number;
  fullscreen?: boolean;
  /** Pinch to scale the picture between 25% and 400% (no panning). */
  zoomable?: boolean;
  style?: StyleProp<ViewStyle>;
  onEnd?: () => void;
  onNext?: () => void;
  /** The previous video of a playlist; without it "previous" restarts. */
  onPrevious?: () => void;
  onLockedChange?: (locked: boolean) => void;
  onToggleFullscreen?: () => void;
  onMinimize?: () => void;
  onProgress?: (position: number, duration: number) => void;
  /** The first picture is on screen. */
  onReady?: () => void;
  /** Width / height of the picture. */
  onAspect?: (aspect: number) => void;
  /** Reports play / pause taps, so the floating player can show them. */
  onPausedChange?: (paused: boolean) => void;
};

/** Tries to come back once the internet is there; playing on refills them. */
const COMEBACKS = 5;
const isOnline = async () => {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected !== false && state.isInternetReachable !== false;
};
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const SHORTS_LABEL = 720;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * One video surface for the video page, the floating player and Shorts. Plays
 * the preferred height (or the next lower one), falls back to the next source
 * on error, draws the captions, and owns the gear menu.
 *
 * Another video, height or fallback goes to the same native view. A new view
 * would need a new surface while the old one is still being taken down, and
 * Android then sometimes shows no picture at all.
 */
const Player = forwardRef<YtPlayerHandle, Props>(function Player(
  {
    link,
    videoId,
    localUri,
    paused = false,
    repeat = false,
    controls = "none",
    controlsHidden = false,
    poster,
    title,
    channel,
    extra,
    short = false,
    waiting = false,
    released = false,
    isLive = false,
    resizeMode = "contain",
    startAt = 0,
    fullscreen = false,
    zoomable = false,
    style,
    onEnd,
    onNext,
    onPrevious,
    onLockedChange,
    onToggleFullscreen,
    onMinimize,
    onProgress,
    onReady,
    onAspect,
    onPausedChange,
    onTrouble,
  },
  ref,
) {
  const videoRef = useRef<any>(null);
  const playback = useYtPlayback(link, !localUri);
  const preferred = useYtPrefsStore((s) => s.quality);
  const captionsOn = useYtPrefsStore((s) => s.captionsOn);
  const captionTrack = useYtPrefsStore((s) => s.captionTrack);
  const captionStyle = useYtPrefsStore((s) => s.captionStyle);
  const setCaptions = useYtPrefsStore((s) => s.setCaptions);

  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  /** The first picture of the current source is on screen. */
  const [picture, setPicture] = useState(false);
  const [everShown, setEverShown] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [position, setPosition] = useState(startAt);
  const [duration, setDuration] = useState(0);
  /** Height picked in the gear menu; null follows the default in Settings. */
  const [picked, setPicked] = useState<number | null>(null);
  /** The connection could not keep up with the default height. */
  const [eased, setEased] = useState(false);
  const [settings, setSettings] = useState<{ visible: boolean; page: SettingsPage }>({
    visible: false,
    page: "root",
  });
  const [speed, setSpeed] = useState(1);
  const [locked, setLocked] = useState(false);
  const [playingHeight, setPlayingHeight] = useState(0);
  const [trackHeights, setTrackHeights] = useState<number[]>([]);
  const [boxHeight, setBoxHeight] = useState(0);
  const autoplay = useYtPlayerStore((st) => st.autoplay);
  const toggleAutoplay = useYtPlayerStore((st) => st.toggleAutoplay);
  const posRef = useRef(startAt);
  const durationRef = useRef(0);

  /** The native player works on the current source, not on the one before. */
  const live = useRef(false);

  // Another video: everything about the last one is forgotten at once.
  const identity = localUri || link;
  const [shownIdentity, setShownIdentity] = useState(identity);
  if (shownIdentity !== identity) {
    setShownIdentity(identity);
    setIndex(0);
    setFailed(false);
    setPicture(false);
    setEverShown(false);
    setBuffering(false);
    setUserPaused(false);
    setPosition(startAt);
    setDuration(0);
    setPicked(null);
    setEased(false);
    setSettings({ visible: false, page: "root" });
    setSpeed(1);
    setLocked(false);
    setPlayingHeight(0);
    setTrackHeights([]);
    posRef.current = startAt;
    durationRef.current = 0;
    live.current = false;
  }

  const wanted = short ? SHORTS_LABEL : picked !== null ? picked : eased ? 0 : preferred;

  const sources = useMemo<YtSource[]>(() => {
    if (localUri) return [{ uri: localUri, label: 0 }];
    return playback.data ? sourcesFor(playback.data, videoId, wanted) : [];
  }, [localUri, playback.data, videoId, wanted]);
  const current = sources[index];

  // A different source (quality change, fallback) continues where it was.
  const source = useMemo(() => {
    if (!current) return undefined;
    return {
      uri: current.uri,
      ...(current.type ? { type: current.type } : {}),
      ...(current.headers && Object.keys(current.headers).length > 0
        ? { headers: current.headers }
        : {}),
      ...(posRef.current > 1 && !isLive ? { startPosition: Math.round(posRef.current * 1000) } : {}),
    };
    // Taken up again after a release, it starts where it was.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, released]);

  useEffect(() => {
    setIndex(0);
  }, [wanted]);
  // While the next video's links are looked up the last source stays loaded,
  // paused and behind the new poster.
  const held = useRef(source);
  if (source) held.current = source;
  const loadedSource = source ?? held.current;
  const [pictureOf, setPictureOf] = useState(source?.uri);
  const showing = released ? undefined : source?.uri;
  if (pictureOf !== showing) {
    setPictureOf(showing);
    // The poster stands in until the picture is back.
    if (released) setEverShown(false);
    setPicture(false);
    live.current = false;
  }

  // Only YouTube's own playlist needs a track picked; a manifest already holds
  // exactly the wanted height.
  const selectedVideoTrack = useMemo(() => {
    const label =
      current?.type === "m3u8" && !current.label && wanted > 0 && trackHeights.length > 0
        ? nearestLabel(trackHeights, wanted)
        : 0;
    return label > 0
      ? { type: SelectedVideoTrackType.RESOLUTION, value: label }
      : { type: SelectedVideoTrackType.AUTO };
  }, [current?.type, current?.label, wanted, trackHeights]);

  const bufferConfig = useMemo(
    () =>
      short
        ? {
            // The same while waiting and while playing: the player reloads the
            // video when these change, which would undo the preloading.
            minBufferMs: 4000,
            maxBufferMs: 10000,
            bufferForPlaybackMs: 250,
            bufferForPlaybackAfterRebufferMs: 800,
          }
        : BUFFER_AHEAD,
    [short],
  );

  // ---- captions ----
  const captions = useMemo(() => playback.data?.captions ?? [], [playback.data]);
  const captionIndex = useMemo(() => {
    if (short || !captionsOn || captions.length === 0) return -1;
    const [language, name] = captionTrack.split("|");
    const exact = captions.findIndex((c) => c.language === language && c.title === name);
    if (exact >= 0) return exact;
    const same = captions.findIndex((c) => c.language === language);
    return same >= 0 ? same : 0;
  }, [short, captionsOn, captions, captionTrack]);
  const cues = useYtCaptions(captionIndex >= 0 ? captions[captionIndex].uri : undefined);
  const cue = captionIndex >= 0 && cues.data ? cueAt(cues.data, position) : null;
  const cueText = typeof cue === "string" ? cue : (cue as any)?.text;

  const pickCaption = (i: number) => {
    if (i < 0) setCaptions(false);
    else setCaptions(true, `${captions[i].language}|${captions[i].title}`);
  };

  // ---- errors and slow connections ----
  const onError = () => {
    // When one indexed file fails the others do too; go on with the playlist.
    const other = sources.findIndex((x, i) => i > index && (x.type !== "mpd" || current?.type !== "mpd"));
    if (other > index) setIndex(other);
    else setFailed(true);
  };

  const retry = () => {
    setFailed(false);
    setIndex(0);
    if (localUri) return;
    forgetStreams(link);
    playback.refetch();
  };

  // A video that was playing, or a live channel, comes back by itself after a
  // break: it waits for the internet and goes on where it was.
  const noStream =
    !localUri && !playback.isLoading && (playback.isError || (!!playback.data && sources.length === 0));
  const comebacks = useRef(0);
  const [recovering, setRecovering] = useState(false);
  const pausedAt = useRef(0);
  const retryRef = useRef(retry);
  retryRef.current = retry;
  const troubleRef = useRef(onTrouble);
  troubleRef.current = onTrouble;
  const trouble = !released && (failed || noStream);
  const worthIt = !localUri && (isLive || posRef.current > 5);
  useEffect(() => {
    if (!trouble || !worthIt || comebacks.current >= COMEBACKS) {
      setRecovering(false);
      return;
    }
    let over = false;
    setRecovering(true);
    const timer = setTimeout(async () => {
      await whenOnline(isOnline, () => over, 15 * 60_000);
      if (over) return;
      comebacks.current += 1;
      troubleRef.current?.();
      retryRef.current();
    }, 1200 * (comebacks.current + 1));
    return () => {
      over = true;
      clearTimeout(timer);
    };
    // Every failed lookup is a new try, also when nothing else changed.
  }, [trouble, worthIt, playback.errorUpdateCount]);
  useEffect(() => {
    if (!picture) return;
    const timer = setTimeout(() => {
      comebacks.current = 0;
    }, 15000);
    return () => clearTimeout(timer);
  }, [picture]);
  const stopped = paused || userPaused;
  useEffect(() => {
    if (!isLive) return;
    if (stopped) pausedAt.current = Date.now();
    else if (pausedAt.current && Date.now() - pausedAt.current > 25000) retryRef.current();
    if (!stopped) pausedAt.current = 0;
  }, [isLive, stopped]);

  useEffect(() => {
    // The default height is a wish: when it keeps stalling, let the player
    // adapt. A height picked by hand is left alone.
    if (!buffering || !picture || short || picked !== null || eased || preferred === 0) return;
    const timer = setTimeout(() => {
      if (!current?.label) return;
      setEased(true);
      notify("Slow connection. Quality set to Auto");
    }, 6000);
    return () => clearTimeout(timer);
  }, [buffering, picture, short, picked, eased, preferred, current?.label]);

  const seek = useCallback((t: number) => {
    const target = clamp(t, 0, Math.max(0, durationRef.current || t));
    try {
      videoRef.current?.seek(target);
    } catch {}
    posRef.current = target;
    setPosition(target);
  }, []);

  useImperativeHandle(ref, () => ({
    position: () => posRef.current,
    duration: () => durationRef.current,
    seek,
    setPaused: setPausedByUser,
  }));

  // Sound waits for the picture: the player prepares both while paused and
  // starts them together once the first frame is drawn.
  const isPlaying = !paused && !userPaused;
  const showPicture = () => {
    if (picture || !live.current) return;
    setPicture(true);
    if (!everShown) {
      setEverShown(true);
      onReady?.();
    }
  };
  const pictureTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (pictureTimer.current) clearTimeout(pictureTimer.current);
    },
    [],
  );

  const setPausedByUser = (next: boolean) => {
    setUserPaused(next);
    onPausedChange?.(next);
  };

  const changeLocked = (next: boolean) => {
    setLocked(next);
    onLockedChange?.(next);
  };

  // ---- pinch to scale (two fingers, scale only) ----
  const scale = useRef(new Animated.Value(1)).current;
  const baseScale = useRef(1);
  const startDist = useRef(0);
  const [zoomLabel, setZoomLabel] = useState("");
  const zoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dist = (t: any[]) => Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);

  const pinch = useMemo(() => {
    const settle = () => {
      scale.stopAnimation((v) => {
        baseScale.current = v;
      });
      startDist.current = 0;
    };
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: () => false,
      onMoveShouldSetPanResponderCapture: (e) => zoomable && e.nativeEvent.touches.length === 2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (e) => {
        const touches = e.nativeEvent.touches;
        if (touches.length !== 2) return;
        if (!startDist.current) {
          startDist.current = dist(touches as any);
          return;
        }
        const next = clamp(
          baseScale.current * (dist(touches as any) / startDist.current),
          MIN_ZOOM,
          MAX_ZOOM,
        );
        scale.setValue(next);
        setZoomLabel(`${Math.round(next * 100)}%`);
      },
      onPanResponderRelease: () => {
        settle();
        if (zoomTimer.current) clearTimeout(zoomTimer.current);
        zoomTimer.current = setTimeout(() => setZoomLabel(""), 900);
      },
      onPanResponderTerminate: settle,
    });
  }, [zoomable, scale]);

  const loading = recovering || (!failed && !noStream && (!picture || buffering));

  const qualities = useMemo(() => {
    const labels = playback.data?.labels.length ? playback.data.labels : trackHeights;
    return labels.map((h) => ({ height: h, label: qualityName(h), muxed: true }));
  }, [playback.data, trackHeights]);
  const playingLabel = current?.label || playingHeight;
  const captionScale = boxHeight > 0 ? clamp(boxHeight / 230, 0.85, 1.5) : 1;

  return (
    <View
      style={[styles.box, style]}
      onLayout={(e) => setBoxHeight(e.nativeEvent.layout.height)}
      {...(zoomable ? pinch.panHandlers : {})}
    >
      {loadedSource && !failed && !noStream && !released ? (
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale }] }]}>
          <Video
            ref={videoRef}
            style={StyleSheet.absoluteFill}
            source={loadedSource as any}
            onLoadStart={() => {
              live.current = !!source;
            }}
            paused={!isPlaying || !picture}
            repeat={repeat}
            controls={false}
            // TextureView, not SurfaceView: a SurfaceView draws nothing (sound
            // only) inside a clipped, scaled or floating view.
            viewType={ViewType.TEXTURE}
            rate={speed}
            bufferConfig={bufferConfig as any}
            onVideoTracks={(d: any) => {
              if (!live.current) return;
              const hs = (d?.videoTracks || []).map((t: any) => Number(t.height) || 0).filter(Boolean);
              setTrackHeights([...new Set<number>(hs)].sort((x, y) => y - x));
            }}
            resizeMode={resizeMode === "cover" ? ResizeMode.COVER : ResizeMode.CONTAIN}
            selectedVideoTrack={selectedVideoTrack as any}
            progressUpdateInterval={captionIndex >= 0 ? 200 : 400}
            onLoad={(d: any) => {
              if (!live.current) return;
              const length = Number(d?.duration) || 0;
              durationRef.current = length;
              setDuration(length);
              const w = Number(d?.naturalSize?.width) || 0;
              const h = Number(d?.naturalSize?.height) || 0;
              setPlayingHeight(h);
              if (w > 0 && h > 0) onAspect?.(w / h);
              // A source without a picture must still start.
              if (pictureTimer.current) clearTimeout(pictureTimer.current);
              pictureTimer.current = setTimeout(showPicture, 5000);
            }}
            onReadyForDisplay={showPicture}
            onProgress={(d: any) => {
              const t = Number(d?.currentTime) || 0;
              if (!live.current) return;
              if (!picture && t < posRef.current) return;
              posRef.current = t;
              setPosition(t);
              onProgress?.(t, durationRef.current);
            }}
            onBuffer={(d: any) => live.current && setBuffering(!!d?.isBuffering)}
            onError={() => live.current && onError()}
            onEnd={() => live.current && onEnd?.()}
            playWhenInactive
          />
        </Animated.View>
      ) : null}

      {poster && !everShown && !failed ? (
        <Thumb uri={poster} style={StyleSheet.absoluteFill} contentFit={resizeMode === "cover" ? "cover" : "contain"} />
      ) : null}

      {cueText && !controlsHidden ? (
        <View
          style={[styles.captions, { bottom: captionStyle.bottom * captionScale }]}
          pointerEvents="none"
        >
          <Text style={captionTextStyle(captionStyle, captionScale)}>{cueText}</Text>
        </View>
      ) : null}

      {controls === "full" && !failed && !noStream && !controlsHidden ? (
        <YtControls
          playing={isPlaying}
          buffering={loading}
          position={position}
          duration={duration}
          fullscreen={fullscreen}
          locked={locked}
          captionsOn={captionIndex >= 0}
          title={title}
          channel={channel}
          autoplay={autoplay}
          isLive={isLive}
          extra={extra}
          onToggle={() => setPausedByUser(!userPaused)}
          onSeek={seek}
          onSkip={(d) => seek(posRef.current + d)}
          onPrev={() => (onPrevious && posRef.current < 4 ? onPrevious() : seek(0))}
          onNext={onNext}
          onFullscreen={() => onToggleFullscreen?.()}
          onMinimize={() => onMinimize?.()}
          onSettings={() => setSettings({ visible: true, page: "root" })}
          onCaptions={() => {
            if (captions.length === 0) notify("No captions for this video");
            else if (captionIndex >= 0) setCaptions(false);
            else if (captionTrack) setCaptions(true);
            else setSettings({ visible: true, page: "captions" });
          }}
          onAutoplay={toggleAutoplay}
          onUnlock={() => changeLocked(false)}
        />
      ) : null}

      {zoomLabel ? (
        <View style={styles.zoomBadge} pointerEvents="none">
          <Text style={styles.zoomText}>{zoomLabel}</Text>
        </View>
      ) : null}

      {loading && !waiting && !released ? (
        <View style={styles.overlay} pointerEvents="none">
          <ActivityIndicator color="#fff" />
        </View>
      ) : null}

      {(noStream || failed) && !recovering ? (
        <View style={styles.overlay}>
          <Text style={styles.error}>
            {noStream
              ? "YouTube didn't offer this video to the app. Some videos, like those made for kids, only play in YouTube."
              : "This video couldn't be played."}
          </Text>
          <View style={styles.choices}>
            <TouchableOpacity style={styles.retry} onPress={retry}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
            {localUri ? null : (
              <TouchableOpacity
                style={styles.retry}
                onPress={() => Linking.openURL(link).catch(() => notify("Couldn't open YouTube"))}
              >
                <Text style={styles.retryText}>Open in YouTube</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      ) : null}

      {controls === "full" ? (
        <PlayerSettings
          visible={settings.visible}
          page={settings.page}
          onClose={() => setSettings((v) => ({ ...v, visible: false }))}
          qualities={qualities}
          height={wanted > 0 ? nearestLabel(qualities.map((q) => q.height), wanted) : 0}
          playingHeight={playingLabel}
          canPickQuality={!localUri && qualities.length > 0}
          onHeight={setPicked}
          speed={speed}
          onSpeed={setSpeed}
          captions={captions}
          caption={captionIndex}
          onCaption={pickCaption}
          onLock={() => changeLocked(true)}
        />
      ) : null}
    </View>
  );
});

export default Player;

const styles = StyleSheet.create({
  box: { backgroundColor: "#000", overflow: "hidden" },
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  captions: { position: "absolute", left: 16, right: 16, alignItems: "center" },
  error: { color: "#fff", fontSize: 13, textAlign: "center", marginHorizontal: 32 },
  choices: { flexDirection: "row", gap: 10 },
  retry: { backgroundColor: YT.surface, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16 },
  retryText: { color: "#fff", fontWeight: "600", fontSize: 13 },
  zoomBadge: { position: "absolute", top: 12, alignSelf: "center", backgroundColor: "rgba(0,0,0,0.7)", borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  zoomText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});
