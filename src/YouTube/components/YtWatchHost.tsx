import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, StyleSheet, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { navigate } from "@/navigation/navigationRef";
import { prefetchStreams } from "../api";
import { useYtHistoryStore } from "../history";
import { useYtWatch } from "../hooks";
import { useYtPlayerStore, type YtQueue, type YtSession } from "../playerStore";
import { useYtPrefsStore } from "../prefs";
import { releaseBrightness, setBrightness, setVolume, takeLevels } from "../screenLevels";
import type { YtVideo } from "../types";
import { lockOrientation, setImmersive } from "../utils";
import CommentsPanel from "./CommentsPanel";
import { MoreVideos, QueueSide } from "./FullscreenPanels";
import LevelHud from "./LevelHud";
import WatchPage, { FullscreenRow } from "./WatchPage";
import YtPlayer, { type YtPlayerHandle } from "./YtPlayer";

const EASE = Easing.bezier(0.2, 0, 0, 1);
const MOVE = { duration: 300, easing: EASE };
const SPRING = { damping: 24, stiffness: 240, mass: 0.8 };
const MARGIN = 12;
const RECORD_EVERY = 15;

type Props = {
  /** Height kept free under the floating player (footer, gesture bar). */
  bottom: number;
  /** Another player owns the screen (Shorts, the movie player). */
  suspended: boolean;
};

type Panel = "comments" | "queue" | "more";

/**
 * The video page and the floating player of the YouTube layout. Lives above
 * the navigator and holds one player for both looks, so Back shrinks the video
 * into the corner without a pause and a tap brings it back.
 *
 * Swipes on the video: down = floating player, up = fullscreen. In fullscreen
 * the left half sets the brightness and the right half the volume.
 */
export default function YtWatchHost(props: Props) {
  const session = useYtPlayerStore((s) => s.session);
  return session ? <Host session={session} {...props} /> : null;
}

function Host({ session, bottom, suspended }: Props & { session: YtSession }) {
  const insets = useSafeAreaInsets();
  const windowSize = useWindowDimensions();
  const [size, setSize] = useState({ w: windowSize.width, h: windowSize.height });
  const { w: W, h: H } = size;
  const top = insets.top;

  const mode = useYtPlayerStore((s) => s.mode);
  const open = useYtPlayerStore((s) => s.open);
  const minimize = useYtPlayerStore((s) => s.minimize);
  const expand = useYtPlayerStore((s) => s.expand);
  const close = useYtPlayerStore((s) => s.close);
  const autoplay = useYtPlayerStore((s) => s.autoplay);
  const loop = useYtPlayerStore((s) => s.loop);
  const savedWidth = useYtPrefsStore((s) => s.miniWidth);
  const setMiniWidth = useYtPrefsStore((s) => s.setMiniWidth);

  const { video: current, localUri, queue } = session;
  const player = useRef<YtPlayerHandle>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [comments, setComments] = useState(false);
  /** What is open beside, or over, the fullscreen picture. */
  const [panel, setPanel] = useState<Panel | null>(null);
  /** Still drawn while it slides away. */
  const [shownPanel, setShownPanel] = useState<Panel | null>(null);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);
  const [settled, setSettled] = useState(false);
  const aspect = useRef(16 / 9);
  const pictureAspect = useSharedValue(16 / 9);

  const mini = mode === "mini";
  // Leaving fullscreen waits for the window to turn back to portrait.
  const expanded = fullscreen || (leaving && W > H);
  const portraitW = Math.min(W, H);
  const portraitH = Math.max(W, H);
  const inlineH = Math.round(Math.min((portraitW * 9) / 16, portraitH * 0.45));
  const ratio = inlineH / portraitW;

  // ---- details of the video; they wait until the video plays ----
  const watch = useYtWatch(current, current.link, !localUri && settled);
  const video: YtVideo = watch.data?.video ?? current;
  const related = useMemo(
    () => (watch.data?.related ?? []).filter((v) => !v.isShort),
    [watch.data],
  );
  const queueIndex = queue ? queue.videos.findIndex((v) => v.id === current.id) : -1;
  const nextVideo =
    queue && queueIndex >= 0 && queueIndex + 1 < queue.videos.length
      ? queue.videos[queueIndex + 1]
      : queue && loop && queue.videos.length > 1
        ? queue.videos[0]
        : related[0];
  const previousVideo = queue && queueIndex > 0 ? queue.videos[queueIndex - 1] : undefined;

  useEffect(() => {
    setSettled(false);
    setComments(false);
    setPanel((open) => (open === "queue" ? open : null));
    setPaused(false);
    // Even when the video is slow, its page must appear.
    const timer = setTimeout(() => setSettled(true), 1800);
    return () => clearTimeout(timer);
  }, [current.id]);

  useEffect(() => {
    if (!settled || !nextVideo || localUri) return;
    const timer = setTimeout(() => prefetchStreams(nextVideo.link), 6000);
    return () => clearTimeout(timer);
  }, [settled, nextVideo, localUri]);

  // ---- history ----
  const record = useYtHistoryStore((s) => s.record);
  const latest = useRef(video);
  latest.current = video;
  const at = useRef({ id: current.id, position: 0, length: 0, saved: -RECORD_EVERY });
  const save = useCallback(() => {
    const now = at.current;
    // A downloaded file's id belongs to the download, not to YouTube.
    if (now.position > 1 && latest.current.id === now.id && now.id.length === 11) {
      record(latest.current, now.position, now.length);
    }
  }, [record]);
  useEffect(() => {
    at.current = { id: current.id, position: 0, length: 0, saved: -RECORD_EVERY };
    return save;
  }, [current.id, save]);

  // ---- motion ----
  /** 0 = page, 1 = floating. */
  const p = useSharedValue(mini ? 1 : 0);
  /** 1 = below the screen, 0 = in place. */
  const enter = useSharedValue(1);
  const minW = W * 0.36;
  const maxW = W - MARGIN * 2;
  const firstW = Math.min(maxW, Math.max(minW, savedWidth || W * 0.5));
  const mw = useSharedValue(firstW);
  const mx = useSharedValue(W - MARGIN - firstW);
  const my = useSharedValue(H - bottom - firstW * ratio);
  const pull = useSharedValue(0);
  /** 1 = the side panel is open and the picture makes room for it. */
  const side = useSharedValue(0);
  const brightness = useSharedValue(0.5);
  const volume = useSharedValue(0.5);
  const level = useSharedValue(0.5);
  const levelSide = useSharedValue(0);
  const levelBase = useSharedValue(0.5);
  const levelSent = useSharedValue(-1);
  const levelShown = useSharedValue(0);
  /** 0..1 while the picture travels into, or out of, fullscreen. */
  const fsIn = useSharedValue(1);
  const fsOut = useSharedValue(1);
  const played = useSharedValue(0);
  const gone = useSharedValue(0);

  useEffect(() => {
    enter.value = withTiming(0, MOVE);
  }, [enter]);
  useEffect(() => {
    p.value = withTiming(mini ? 1 : 0, MOVE);
    if (mini) setComments(false);
  }, [mini, p]);

  // Follow the footer when it appears or disappears under the player.
  const docked = useRef(true);
  useEffect(() => {
    if (W > H) return;
    const lowest = H - bottom - mw.value * ratio;
    if (docked.current || my.value > lowest) my.value = withTiming(lowest, { duration: 200 });
    mx.value = withTiming(Math.min(mx.value, W - MARGIN - mw.value), { duration: 200 });
    // Two moves in quick succession must not leave it on top of the footer.
    const check = setTimeout(() => {
      const target = H - bottom - mw.value * ratio;
      if (docked.current && Math.abs(my.value - target) > 2) {
        my.value = withTiming(target, { duration: 160 });
      }
    }, 450);
    return () => clearTimeout(check);
  }, [bottom, W, H, ratio, mx, my, mw]);
  const setDocked = useCallback((value: boolean) => {
    docked.current = value;
  }, []);

  // ---- fullscreen ----
  const enterFullscreen = useCallback(() => {
    fsIn.value = 0;
    setComments(false);
    setFullscreen(true);
  }, [fsIn]);
  const exitFullscreen = useCallback(() => {
    fsOut.value = 0;
    setPanel(null);
    setLeaving(true);
    setFullscreen(false);
  }, [fsOut]);

  useEffect(() => {
    if (!fullscreen) return;
    fsIn.value = withTiming(1, { duration: 240, easing: EASE });
    setImmersive(true);
    // Tall videos stay upright. Others turn once the picture is on its way.
    const timer = aspect.current > 1 ? setTimeout(() => lockOrientation(true), 170) : null;
    return () => {
      if (timer) clearTimeout(timer);
      setImmersive(false);
      lockOrientation(false);
    };
  }, [fullscreen, fsIn]);
  useEffect(() => {
    if (!fullscreen) return;
    let active = true;
    takeLevels().then((now) => {
      if (!active) return;
      brightness.value = now.brightness;
      volume.value = now.volume;
    });
    return () => {
      active = false;
      releaseBrightness();
    };
  }, [fullscreen, brightness, volume]);

  // ---- comments, playlist and more videos in fullscreen ----
  const wide = W > H;
  const panelSize = wide ? Math.max(290, Math.min(400, W * 0.36)) : H * 0.6;
  useEffect(() => {
    if (panel) setShownPanel(panel);
    side.value = withTiming(panel ? 1 : 0, { duration: panel ? 260 : 200, easing: EASE }, (done) => {
      if (done && !panel) scheduleOnRN(setShownPanel, null);
    });
  }, [panel, side]);
  const beside = shownPanel === "comments" || shownPanel === "queue";
  useEffect(() => {
    if (!leaving) return;
    if (W <= H) {
      setLeaving(false);
      return;
    }
    // Screens that ignore the orientation request still leave fullscreen.
    const timer = setTimeout(() => setLeaving(false), 900);
    return () => clearTimeout(timer);
  }, [leaving, W, H]);
  useEffect(() => {
    if (!expanded) {
      fsOut.value = withTiming(1, { duration: 280, easing: EASE });
    }
  }, [expanded, fsOut]);

  useEffect(() => {
    if (mini) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (panel) setPanel(null);
      else if (fullscreen) exitFullscreen();
      else if (comments) setComments(false);
      else minimize();
      return true;
    });
    return () => sub.remove();
  }, [mini, fullscreen, panel, comments, exitFullscreen, minimize]);

  // Shorts or the movie player took over: stay quiet until asked to play.
  useEffect(() => {
    if (!suspended) return;
    player.current?.setPaused(true);
    minimize();
  }, [suspended, minimize]);

  // It gave its decoder away; there is no need to load again just to stay
  // paused, so that waits until the video is played or opened.
  const [parked, setParked] = useState(false);
  if (suspended && !parked) setParked(true);
  if (parked && !suspended && (!paused || !mini)) setParked(false);

  // ---- gestures ----
  const pagePan = Gesture.Pan()
    .enabled(!mini && !locked)
    .maxPointers(1)
    .activeOffsetY([-14, 14])
    .failOffsetX([-22, 22])
    .onStart((e) => {
      if (!expanded) return;
      const room = wide && beside ? W - panelSize : W;
      levelSide.value = e.x < room / 2 ? 0 : 1;
      levelBase.value = levelSide.value === 0 ? brightness.value : volume.value;
      level.value = levelBase.value;
      levelSent.value = -1;
      levelShown.value = withTiming(1, { duration: 120 });
    })
    .onUpdate((e) => {
      const y = e.translationY;
      if (expanded) {
        const next = Math.max(0, Math.min(1, levelBase.value - y / (H * 0.75)));
        level.value = next;
        if (Math.abs(next - levelSent.value) < 0.01 && next !== 0 && next !== 1) return;
        if (next === levelSent.value) return;
        levelSent.value = next;
        if (levelSide.value === 0) {
          brightness.value = next;
          scheduleOnRN(setBrightness, next);
        } else {
          volume.value = next;
          scheduleOnRN(setVolume, next);
        }
      } else if (y > 0) {
        pull.value = 0;
        p.value = Math.min(1, y / Math.max(1, my.value - top));
      } else {
        p.value = 0;
        pull.value = Math.min(1, -y / 150);
      }
    })
    .onEnd((e) => {
      const y = e.translationY;
      if (expanded) return;
      if (y > 0) {
        if (p.value > 0.28 || e.velocityY > 700) {
          p.value = withTiming(1, { duration: 220, easing: EASE });
          scheduleOnRN(minimize);
        } else p.value = withSpring(0, SPRING);
      } else if (y < -40 || e.velocityY < -500) {
        scheduleOnRN(enterFullscreen);
      }
      pull.value = withTiming(0, { duration: 180 });
    })
    .onFinalize((_, success) => {
      levelShown.value = withDelay(350, withTiming(0, { duration: 220 }));
      if (success || expanded) return;
      pull.value = withTiming(0, { duration: 180 });
      if (p.value < 1) p.value = withTiming(0, { duration: 180 });
    });

  const startX = useSharedValue(0);
  const startY = useSharedValue(0);
  const startW = useSharedValue(0);
  const pinching = useSharedValue(false);

  const settle = () => {
    "worklet";
    const w = mw.value;
    const h = w * ratio;
    const lowest = H - bottom - h;
    const x = mx.value + w / 2 < W / 2 ? MARGIN : W - MARGIN - w;
    const y = Math.max(top + 8, Math.min(lowest, my.value));
    mx.value = withSpring(x, SPRING);
    my.value = withSpring(y, SPRING);
    scheduleOnRN(setDocked, y > lowest - 24);
  };

  const miniPan = Gesture.Pan()
    .enabled(mini)
    .maxPointers(1)
    .minDistance(8)
    .onStart(() => {
      startX.value = mx.value;
      startY.value = my.value;
    })
    .onUpdate((e) => {
      if (pinching.value) return;
      mx.value = startX.value + e.translationX;
      my.value = startY.value + e.translationY;
    })
    .onEnd((e) => {
      if (pinching.value) return;
      const h = mw.value * ratio;
      const lowest = H - bottom - h;
      if (my.value > lowest + h * 0.45 || (e.velocityY > 1100 && my.value > lowest - 40)) {
        gone.value = withTiming(1, { duration: 160 });
        my.value = withTiming(H + 20, { duration: 200 }, () => scheduleOnRN(close));
        return;
      }
      settle();
    });

  const pinch = Gesture.Pinch()
    .enabled(mini)
    .onStart(() => {
      pinching.value = true;
      startW.value = mw.value;
      startX.value = mx.value;
      startY.value = my.value;
    })
    .onUpdate((e) => {
      const w = Math.max(minW, Math.min(maxW, startW.value * e.scale));
      const grown = w - startW.value;
      mw.value = w;
      mx.value = startX.value - grown / 2;
      my.value = startY.value - (grown * ratio) / 2;
    })
    .onFinalize(() => {
      if (!pinching.value) return;
      pinching.value = false;
      settle();
      scheduleOnRN(setMiniWidth, mw.value);
    });

  const miniTap = Gesture.Tap()
    .enabled(mini)
    .maxDistance(10)
    .onEnd((_, success) => {
      if (success) scheduleOnRN(expand);
    });
  const miniGesture = Gesture.Exclusive(Gesture.Simultaneous(miniPan, pinch), miniTap);

  // ---- styles ----
  // The surface keeps its size and is only scaled, so shrinking, dragging and
  // resizing never lay the video out again.
  const inlineStyle = useAnimatedStyle(() => {
    const travel = 1 - fsOut.value;
    const zoom = (1 + 0.1 * pull.value) * interpolate(p.value, [0, 1], [1, mw.value / portraitW]);
    const spare = (1 + 0.1 * pull.value - 1) / 2;
    const centre = portraitH / 2 - (top + inlineH / 2);
    return {
      opacity: 1 - gone.value,
      borderRadius: interpolate(p.value, [0, 1], [0, 14 / zoom]),
      transform: [
        { translateX: p.value * mx.value - spare * portraitW },
        {
          translateY:
            top + (my.value - top) * p.value - spare * inlineH + travel * centre + enter.value * portraitH,
        },
        { scale: zoom },
      ],
    };
  });
  const fullStyle = useAnimatedStyle(() => {
    const tall = pictureAspect.value < 1;
    const picture = Math.min(H, W / pictureAspect.value);
    const from = W > H ? 1 : Math.min(1, inlineH / picture);
    const centre = top + inlineH / 2 - H / 2;
    const travel = W > H ? 0 : 1 - fsIn.value;
    const room = beside ? side.value * panelSize : 0;
    return {
      opacity: 1,
      borderRadius: 0,
      right: wide ? room : 0,
      bottom: wide ? 0 : room,
      transform: [
        { translateX: 0 },
        { translateY: travel * centre },
        {
          scale: tall ? from + (1 - from) * fsIn.value : 1,
        },
      ],
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: expanded ? 1 : Math.max(0, 1 - p.value * 1.15) * (1 - enter.value),
  }));
  const contentStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - p.value * 1.7) * (1 - pull.value * 0.7) * fsOut.value,
    transform: [
      { translateY: p.value * portraitH * 0.55 + pull.value * 40 + (1 - fsOut.value) * 60 + enter.value * portraitH },
    ],
  }));
  const chromeStyle = useAnimatedStyle(() => ({
    width: mw.value,
    height: mw.value * ratio,
    opacity: interpolate(p.value, [0.8, 1], [0, 1], "clamp") * (1 - gone.value),
    transform: [{ translateX: mx.value }, { translateY: my.value }],
  }));
  const panelStyle = useAnimatedStyle(() => ({
    opacity: beside ? 1 : side.value,
    transform: [
      { translateX: beside && wide ? (1 - side.value) * panelSize : 0 },
      { translateY: beside && !wide ? (1 - side.value) * panelSize : 0 },
    ],
  }));
  const playedStyle = useAnimatedStyle(() => ({ width: `${played.value * 100}%` }));

  // ---- actions ----
  const play = useCallback(
    (item: YtVideo, from?: YtQueue) => {
      if (item.isShort) {
        minimize();
        navigate("Tabs", { screen: "Shorts", params: { items: [item], startIndex: 0 } });
        return;
      }
      const inQueue = queue?.videos.some((v) => v.id === item.id);
      const keepMini = useYtPlayerStore.getState().mode === "mini";
      open(item, { queue: from ?? (inQueue ? queue : undefined) });
      if (keepMini) minimize();
    },
    [open, minimize, queue],
  );

  const hidden = suspended;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents={hidden ? "none" : "box-none"}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width !== W || height !== H) setSize({ w: width, h: height });
      }}
    >
      <View style={[StyleSheet.absoluteFill, hidden && styles.hidden]} pointerEvents="box-none">
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.backdrop, expanded && styles.black, backdropStyle]}
          pointerEvents={mini ? "none" : "auto"}
        />

        <Animated.View
          pointerEvents={mini || expanded ? "none" : "auto"}
          style={[
            styles.content,
            { top: top + inlineH, width: portraitW, height: portraitH - top - inlineH },
            contentStyle,
            expanded && styles.hidden,
          ]}
        >
          <WatchPage
            key={current.id}
            video={video}
            localUri={localUri}
            details={watch.data}
            loading={!localUri && (!settled || watch.isLoading)}
            ready={settled}
            related={related}
            queue={queue}
            onPlay={play}
            onComments={() => setComments(true)}
          />
          {!localUri ? (
            <CommentsPanel
              visible={comments}
              onClose={() => setComments(false)}
              link={current.link}
              videoId={current.id}
              onSeek={(seconds) => player.current?.seek(seconds)}
            />
          ) : null}
        </Animated.View>

        {/* The status bar area above the video stays black. */}
        {!mini && !expanded ? <View style={[styles.statusBar, { height: top }]} /> : null}

        <GestureDetector gesture={pagePan}>
          <Animated.View
            collapsable={false}
            pointerEvents={mini ? "none" : "auto"}
            style={[
              styles.surface,
              expanded
                ? [StyleSheet.absoluteFill, styles.centred]
                : { left: 0, top: 0, width: portraitW, height: inlineH, transformOrigin: "0% 0%" },
              expanded ? fullStyle : inlineStyle,
            ]}
          >
            <YtPlayer
              ref={player}
              link={current.link}
              videoId={current.id}
              localUri={localUri}
              controls="full"
              controlsHidden={mini}
              released={suspended || parked}
              zoomable={!mini}
              fullscreen={expanded}
              startAt={session.startAt}
              poster={current.image}
              title={beside ? "" : video.title}
              channel={beside ? "" : video.channelName}
              style={StyleSheet.absoluteFill}
              extra={
                panel || localUri ? null : (
                  <FullscreenRow
                    video={video}
                    next={nextVideo}
                    onComments={() => setPanel("comments")}
                    onQueue={() => setPanel("queue")}
                    onMore={() => setPanel("more")}
                  />
                )
              }
              onReady={() => setSettled(true)}
              onAspect={(value) => {
                aspect.current = value;
                pictureAspect.value = value;
              }}
              onProgress={(position, duration) => {
                played.value = duration > 0 ? Math.min(1, position / duration) : 0;
                const now = at.current;
                now.position = position;
                now.length = duration;
                if (Math.abs(position - now.saved) >= RECORD_EVERY) {
                  now.saved = position;
                  save();
                }
              }}
              onEnd={() => {
                if (autoplay && nextVideo) play(nextVideo);
              }}
              onNext={nextVideo ? () => play(nextVideo) : undefined}
              onPrevious={previousVideo ? () => play(previousVideo) : undefined}
              onToggleFullscreen={expanded ? exitFullscreen : enterFullscreen}
              onMinimize={expanded ? exitFullscreen : minimize}
              onPausedChange={setPaused}
              onLockedChange={setLocked}
            />
            {expanded ? <LevelHud side={levelSide} level={level} shown={levelShown} /> : null}
          </Animated.View>
        </GestureDetector>

        {expanded && shownPanel ? (
          <Animated.View
            style={[
              styles.panel,
              !beside
                ? StyleSheet.absoluteFill
                : wide
                  ? { top: 0, bottom: 0, right: 0, width: panelSize }
                  : { left: 0, right: 0, bottom: 0, height: panelSize },
              panelStyle,
            ]}
          >
            {shownPanel === "comments" ? (
              <CommentsPanel
                docked
                visible
                onClose={() => setPanel(null)}
                link={current.link}
                videoId={current.id}
                onSeek={(seconds) => player.current?.seek(seconds)}
              />
            ) : shownPanel === "queue" ? (
              <QueueSide video={video} queue={queue} onPlay={play} onClose={() => setPanel(null)} />
            ) : (
              <MoreVideos
                video={video}
                related={related}
                onPlay={(v) => play(v)}
                onClose={() => setPanel(null)}
              />
            )}
          </Animated.View>
        ) : null}

        <Animated.View
          style={[styles.chrome, chromeStyle]}
          pointerEvents={mini ? "box-none" : "none"}
        >
          <GestureDetector gesture={miniGesture}>
            <View
              collapsable={false}
              style={StyleSheet.absoluteFill}
              accessibilityRole="button"
              accessibilityLabel={`Open ${video.title}`}
            />
          </GestureDetector>
          <TouchableOpacity
            style={[styles.round, { left: 6 }]}
            onPress={() => player.current?.setPaused(!paused)}
            accessibilityRole="button"
            accessibilityLabel={paused ? "Play" : "Pause"}
          >
            <Ionicons name={paused ? "play" : "pause"} size={20} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.round, { right: 6 }]}
            onPress={() => {
              gone.value = withTiming(1, { duration: 140 }, () => scheduleOnRN(close));
            }}
            accessibilityRole="button"
            accessibilityLabel="Close player"
          >
            <Ionicons name="close" size={22} color="#fff" />
          </TouchableOpacity>
          <View style={styles.track} pointerEvents="none">
            <Animated.View style={[styles.played, playedStyle]} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  backdrop: { backgroundColor: "#0f0f0f" },
  black: { backgroundColor: "#000" },
  statusBar: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: "#000" },
  content: { position: "absolute", left: 0, overflow: "hidden" },
  surface: { position: "absolute", overflow: "hidden", backgroundColor: "#000" },
  panel: { position: "absolute", overflow: "hidden" },
  centred: { transformOrigin: "50% 50%" },
  chrome: {
    position: "absolute",
    left: 0,
    top: 0,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.22)",
  },
  round: {
    position: "absolute",
    top: 6,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: "rgba(255,255,255,0.3)",
  },
  played: { height: 3, backgroundColor: "#ff0033" },
});
