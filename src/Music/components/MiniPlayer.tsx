import React from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import { Ionicons } from "@expo/vector-icons";
import { closePlayer, next, previous, setExpanded, toggle, useCurrentSong, usePlayer, useProgress } from "../engine";
import { bylineOf } from "../queue";
import { MU } from "../theme";
import Cover from "./Cover";

export const MINI_HEIGHT = 62;

function Line() {
  const ratio = useProgress((s) => (s.duration > 0 ? Math.min(1, s.position / s.duration) : 0));
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
    </View>
  );
}

const settle = (x: number, y: number) => {
  if (Math.abs(x) > Math.abs(y)) {
    if (x < -60) next();
    else if (x > 60) previous();
  } else if (y < -30) setExpanded(true);
  else if (y > 40) closePlayer();
};

/** Floats above the footer. Tap or swipe up opens it, down closes it, sideways changes the song. */
export default function MiniPlayer({ bottom }: { bottom: number }) {
  const song = useCurrentSong();
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const place = useAnimatedStyle(() => ({ bottom: withTiming(bottom, { duration: 220 }) }));
  const drag = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }],
    opacity: 1 - Math.min(0.6, Math.abs(x.value) / width),
  }));
  if (!song) return null;

  const pan = Gesture.Pan()
    .minDistance(10)
    .onUpdate((e) => {
      const sideways = Math.abs(e.translationX) > Math.abs(e.translationY);
      x.value = sideways ? e.translationX : 0;
      y.value = sideways ? 0 : Math.max(-24, e.translationY);
    })
    .onEnd((e) => {
      scheduleOnRN(settle, e.translationX, e.translationY);
    })
    .onFinalize(() => {
      x.value = withSpring(0, { damping: 20, stiffness: 240 });
      y.value = withSpring(0, { damping: 20, stiffness: 240 });
    });
  const tap = Gesture.Tap().onEnd((_, ok) => {
    if (ok) scheduleOnRN(setExpanded, true);
  });

  return (
    <Animated.View style={[styles.host, place]} entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(160)}>
      <Animated.View style={[styles.bar, drag]}>
        <GestureDetector gesture={Gesture.Exclusive(pan, tap)}>
          <View style={styles.song} accessible accessibilityRole="button" accessibilityLabel={`Now playing ${song.title}. Open player`} onAccessibilityTap={() => setExpanded(true)}>
            <Cover uri={song.image} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
              <Text style={styles.by} numberOfLines={1}>{bylineOf(song)}</Text>
            </View>
          </View>
        </GestureDetector>
        <TouchableOpacity onPress={toggle} hitSlop={8} style={styles.button} accessibilityRole="button" accessibilityLabel={playing ? "Pause" : "Play"}>
          {loading && playing ? <ActivityIndicator color="#fff" /> : <Ionicons name={playing ? "pause" : "play"} size={26} color="#fff" />}
        </TouchableOpacity>
        <TouchableOpacity onPress={next} hitSlop={8} style={styles.button} accessibilityRole="button" accessibilityLabel="Next song">
          <Ionicons name="play-skip-forward" size={22} color="#fff" />
        </TouchableOpacity>
        <Line />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: 8, right: 8 },
  bar: { height: MINI_HEIGHT, borderRadius: 12, backgroundColor: "#2a1a18", flexDirection: "row", alignItems: "center", paddingHorizontal: 9, overflow: "hidden", elevation: 8 },
  song: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, height: "100%" },
  title: { color: MU.text, fontSize: 14, fontWeight: "700" },
  by: { color: "#c9b9b6", fontSize: 12.5, marginTop: 2 },
  button: { width: 42, height: 44, alignItems: "center", justifyContent: "center" },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2, backgroundColor: "rgba(255,255,255,0.15)" },
  fill: { height: 2, backgroundColor: "#fff" },
});
