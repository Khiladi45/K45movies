import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFooterStore } from "@/navigation/footerBar";
import { navigate } from "@/navigation/navigationRef";
import { useThemeStore } from "@/store/useThemeStore";
import LevelHud from "@/YouTube/components/LevelHud";
import YtPlayer, { type YtPlayerHandle } from "@/YouTube/components/YtPlayer";
import YtToast from "@/YouTube/components/YtToast";
import { clearOldManifests } from "@/YouTube/api";
import { releaseBrightness, setBrightness, setVolume, takeLevels } from "@/YouTube/screenLevels";
import { lockOrientation, setImmersive } from "@/YouTube/utils";
import { neighbour, type TvChannel } from "../channels";
import { listTitle, useTvLive, useTvSession, useTvStore, useZapList } from "../store";
import { toggleFavorite } from "./ChannelCard";

const MOVE = { duration: 260, easing: Easing.bezier(0.2, 0, 0, 1) };
export const TV_HEADER = 56;
/** Height of the television on the TV page. */
export const tvHeight = (width: number) => Math.round((width * 9) / 16);

const TAB_ROUTES = ["HomeTab", "Guide", "Watchlist", "Profile", "Providers"];

/**
 * The television of the TV layout. One player above the navigator: large at
 * the top of the TV page, small in the corner of every other page, or
 * fullscreen.
 */
export default function TvHost({ routeName }: { routeName?: string }) {
  const channel = useTvSession((s) => s.channel);
  const stop = useTvSession((s) => s.stop);
  // The film player owns the screen.
  const elsewhere = routeName === "Player";
  useEffect(() => {
    if (elsewhere) stop();
  }, [elsewhere, stop]);
  useEffect(() => {
    clearOldManifests();
    return () => useTvSession.getState().stop();
  }, []);
  return (
    <>
      {channel ? <Television channel={channel} routeName={routeName ?? "HomeTab"} /> : null}
      <YtToast />
    </>
  );
}

function Television({ channel, routeName }: { channel: TvChannel; routeName: string }) {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { primaryColor } = useThemeStore();
  const play = useTvSession((s) => s.play);
  const stop = useTvSession((s) => s.stop);
  const list = useTvSession((s) => s.list);
  const channels = useZapList();
  const favorite = useTvStore((s) => s.favorites.includes(channel.id));
  const footerHidden = useFooterStore((s) => s.hidden);

  const player = useRef<YtPlayerHandle>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [panel, setPanel] = useState(false);
  const [paused, setPaused] = useState(false);
  const [locked, setLocked] = useState(false);

  const live = useTvLive(channel.id);
  const videoId = live.data ?? undefined;
  const mini = routeName !== "HomeTab" && !fullscreen;
  const wide = W > H;

  useEffect(() => setPaused(false), [channel.id]);

  const zap = useCallback(
    (step: number) => {
      const next = neighbour(channels, channel.id, step);
      if (next) play(next, list);
    },
    [channels, channel.id, play, list],
  );

  // ---- places ----
  const portraitW = Math.min(W, H);
  const portraitH = Math.max(W, H);
  const tvH = tvHeight(portraitW);
  const miniW = portraitW * 0.48;
  const scale = miniW / portraitW;
  const above = TAB_ROUTES.includes(routeName) && !footerHidden ? 57 : 0;
  const corner = useSharedValue(mini ? 1 : 0);
  const bottom = useSharedValue(insets.bottom + above + 12);
  useEffect(() => {
    corner.value = withTiming(mini ? 1 : 0, MOVE);
  }, [mini, corner]);
  useEffect(() => {
    bottom.value = withTiming(insets.bottom + above + 12, MOVE);
  }, [insets.bottom, above, bottom]);

  // ---- fullscreen ----
  useEffect(() => {
    if (!fullscreen) return;
    setImmersive(true);
    lockOrientation(true);
    return () => {
      setPanel(false);
      setImmersive(false);
      lockOrientation(false);
    };
  }, [fullscreen]);

  useEffect(() => {
    if (!fullscreen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (panel) setPanel(false);
      else setFullscreen(false);
      return true;
    });
    return () => sub.remove();
  }, [fullscreen, panel]);

  const brightness = useSharedValue(0.5);
  const volume = useSharedValue(0.5);
  const level = useSharedValue(0.5);
  const side = useSharedValue(0);
  const base = useSharedValue(0.5);
  const sent = useSharedValue(-1);
  const shown = useSharedValue(0);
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

  const open = useSharedValue(0);
  const panelW = wide ? Math.max(270, Math.min(360, W * 0.34)) : W * 0.7;
  useEffect(() => {
    open.value = withTiming(panel ? 1 : 0, MOVE);
  }, [panel, open]);

  // Fullscreen: brightness and volume. On the TV page: up = fullscreen.
  const swipe = Gesture.Pan()
    .enabled(!mini && !locked)
    .maxPointers(1)
    .activeOffsetY([-14, 14])
    .failOffsetX([-22, 22])
    .onStart((e) => {
      if (!fullscreen) return;
      side.value = e.x < (W - open.value * panelW) / 2 ? 0 : 1;
      base.value = side.value === 0 ? brightness.value : volume.value;
      level.value = base.value;
      sent.value = -1;
      shown.value = withTiming(1, { duration: 120 });
    })
    .onUpdate((e) => {
      if (!fullscreen) return;
      const next = Math.max(0, Math.min(1, base.value - e.translationY / (H * 0.75)));
      level.value = next;
      if (next === sent.value || (Math.abs(next - sent.value) < 0.01 && next !== 0 && next !== 1)) return;
      sent.value = next;
      if (side.value === 0) {
        brightness.value = next;
        scheduleOnRN(setBrightness, next);
      } else {
        volume.value = next;
        scheduleOnRN(setVolume, next);
      }
    })
    .onEnd((e) => {
      if (!fullscreen && (e.translationY < -40 || e.velocityY < -500)) scheduleOnRN(setFullscreen, true);
    })
    .onFinalize(() => {
      shown.value = withDelay(350, withTiming(0, { duration: 220 }));
    });

  const top = insets.top + TV_HEADER;
  const inline = useAnimatedStyle(() => {
    const x = portraitW - miniW - 12;
    const y = portraitH - bottom.value - miniW * (tvH / portraitW);
    return {
      borderRadius: (corner.value * 14) / scale,
      transform: [
        { translateX: corner.value * x },
        { translateY: top + (y - top) * corner.value },
        { scale: 1 + (scale - 1) * corner.value },
      ],
    };
  });
  const full = useAnimatedStyle(() => ({
    borderRadius: 0,
    right: open.value * panelW,
    transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }],
  }));
  const chrome = useAnimatedStyle(() => ({
    opacity: Math.max(0, corner.value * 2 - 1),
    transform: [{ translateY: -bottom.value }],
  }));
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - open.value) * panelW }] }));

  const offAir = live.isSuccess && !videoId;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {fullscreen ? <View style={[StyleSheet.absoluteFill, styles.black]} /> : null}
      <GestureDetector gesture={swipe}>
        <Animated.View
          collapsable={false}
          pointerEvents={mini ? "none" : "auto"}
          style={[
            styles.surface,
            fullscreen
              ? StyleSheet.absoluteFill
              : { left: 0, top: 0, width: portraitW, height: tvH, transformOrigin: "0% 0%" },
            fullscreen ? full : inline,
          ]}
        >
          {videoId ? (
            <YtPlayer
              ref={player}
              link={`https://www.youtube.com/watch?v=${videoId}`}
              videoId={videoId}
              isLive
              // The broadcaster may have started another stream meanwhile.
              onTrouble={() => live.refetch()}
              controls="full"
              controlsHidden={mini}
              fullscreen={fullscreen}
              zoomable={!mini}
              poster={`${channel.logo}=s400`}
              title={channel.name}
              channel={channel.language}
              style={StyleSheet.absoluteFill}
              onNext={channels.length > 1 ? () => zap(1) : undefined}
              onPrevious={() => zap(-1)}
              onToggleFullscreen={() => setFullscreen((v) => !v)}
              onMinimize={() => (fullscreen ? setFullscreen(false) : navigate("Tabs", { screen: "Guide" }))}
              onPausedChange={setPaused}
              onLockedChange={setLocked}
              extra={
                panel ? null : (
                  <View style={styles.extra}>
                    <TouchableOpacity style={styles.button} onPress={() => toggleFavorite(channel)} accessibilityRole="button">
                      <Ionicons name={favorite ? "heart" : "heart-outline"} size={21} color={favorite ? "#ff4d5e" : "#fff"} />
                      <Text style={styles.buttonText}>Favorite</Text>
                    </TouchableOpacity>
                    <View style={{ flex: 1 }} />
                    <TouchableOpacity style={styles.button} onPress={() => setPanel(true)} accessibilityRole="button">
                      <Ionicons name="list" size={21} color="#fff" />
                      <Text style={styles.buttonText}>Channels</Text>
                    </TouchableOpacity>
                  </View>
                )
              }
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.wait]}>
              <Image source={{ uri: `${channel.logo}=s176` }} style={styles.waitLogo} />
              {offAir || live.isError ? (
                <>
                  <Text style={styles.waitText}>
                    {offAir ? `${channel.name} is off the air right now.` : "Couldn't reach this channel."}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <TouchableOpacity style={styles.button} onPress={() => live.refetch()}>
                      <Text style={styles.buttonText}>Try again</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.button} onPress={() => zap(1)}>
                      <Text style={styles.buttonText}>Next channel</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <ActivityIndicator color="#fff" />
              )}
            </View>
          )}
          {fullscreen ? <LevelHud side={side} level={level} shown={shown} /> : null}
        </Animated.View>
      </GestureDetector>

      {fullscreen ? (
        <Animated.View style={[styles.panel, { width: panelW }, panelStyle]} pointerEvents={panel ? "auto" : "none"}>
          <View style={styles.panelHead}>
            <Text style={styles.panelTitle} numberOfLines={1}>
              {listTitle(list === "recent" ? channel.genre : list)}
            </Text>
            <TouchableOpacity style={styles.icon} onPress={() => setPanel(false)} accessibilityLabel="Close channels">
              <Ionicons name="close" size={25} color="#fff" />
            </TouchableOpacity>
          </View>
          <FlatList
            data={channels}
            keyExtractor={(c) => c.id}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => {
              const on = item.id === channel.id;
              return (
                <TouchableOpacity
                  style={[styles.row, on && { backgroundColor: `${primaryColor}33` }]}
                  onPress={() => play(item, list)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Image source={{ uri: `${item.logo}=s88` }} style={styles.rowLogo} />
                  <Text style={styles.rowText} numberOfLines={1}>
                    {item.name}
                  </Text>
                  {on ? <Ionicons name="stats-chart" size={16} color={primaryColor} /> : null}
                </TouchableOpacity>
              );
            }}
          />
        </Animated.View>
      ) : null}

      <Animated.View
        style={[styles.mini, { width: miniW, height: miniW * (tvH / portraitW) }, chrome]}
        pointerEvents={mini ? "box-none" : "none"}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => navigate("Tabs", { screen: "HomeTab" })}
          accessibilityRole="button"
          accessibilityLabel={`Open ${channel.name}`}
        />
        <TouchableOpacity
          style={[styles.round, { left: 6 }]}
          onPress={() => player.current?.setPaused(!paused)}
          accessibilityLabel={paused ? "Play" : "Pause"}
        >
          <Ionicons name={paused ? "play" : "pause"} size={19} color="#fff" />
        </TouchableOpacity>
        <TouchableOpacity style={[styles.round, { right: 6 }]} onPress={stop} accessibilityLabel="Turn off">
          <Ionicons name="close" size={21} color="#fff" />
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { backgroundColor: "#000" },
  surface: { position: "absolute", overflow: "hidden", backgroundColor: "#000" },
  wait: { alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: "#0b0b0d" },
  waitLogo: { width: 60, height: 60, borderRadius: 30 },
  waitText: { color: "#ddd", fontSize: 14, textAlign: "center", paddingHorizontal: 24 },
  extra: { flexDirection: "row", alignItems: "center" },
  button: { flexDirection: "row", alignItems: "center", gap: 8, height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.15)" },
  buttonText: { color: "#fff", fontSize: 13.5, fontWeight: "600" },
  panel: { position: "absolute", top: 0, bottom: 0, right: 0, backgroundColor: "#101012" },
  panelHead: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 4, paddingVertical: 6 },
  panelTitle: { flex: 1, color: "#fff", fontSize: 17, fontWeight: "700" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  row: { height: 58, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14 },
  rowLogo: { width: 38, height: 38, borderRadius: 19, backgroundColor: "#2a2a2e" },
  rowText: { flex: 1, color: "#eee", fontSize: 14.5, fontWeight: "500" },
  mini: { position: "absolute", right: 12, bottom: 0, borderRadius: 14, overflow: "hidden", borderWidth: StyleSheet.hairlineWidth, borderColor: "rgba(255,255,255,0.22)" },
  round: { position: "absolute", top: 6, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.5)" },
});
