import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";

const HEIGHT = 130;

/** The bar shown while brightness (left) or volume (right) is being swiped. */
export default function LevelHud({
  side,
  level,
  shown,
}: {
  /** 0 = brightness on the left, 1 = volume on the right. */
  side: SharedValue<number>;
  level: SharedValue<number>;
  shown: SharedValue<number>;
}) {
  return (
    <View style={styles.row} pointerEvents="none">
      <Bar icon="sunny" at={0} side={side} level={level} shown={shown} />
      <Bar icon="volume-high" at={1} side={side} level={level} shown={shown} />
    </View>
  );
}

function Bar({
  icon,
  at,
  side,
  level,
  shown,
}: {
  icon: "sunny" | "volume-high";
  at: number;
  side: SharedValue<number>;
  level: SharedValue<number>;
  shown: SharedValue<number>;
}) {
  const box = useAnimatedStyle(() => ({
    opacity: side.value === at ? shown.value : 0,
    transform: [{ scale: 0.92 + 0.08 * shown.value }],
  }));
  const fill = useAnimatedStyle(() => ({ height: level.value * HEIGHT }));
  return (
    <Animated.View style={[styles.box, box]}>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, fill]} />
      </View>
      <Ionicons name={icon} size={20} color="#fff" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 44,
  },
  box: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 14,
    width: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  track: {
    width: 5,
    height: HEIGHT,
    borderRadius: 3,
    overflow: "hidden",
    justifyContent: "flex-end",
    backgroundColor: "rgba(255,255,255,0.28)",
  },
  fill: { width: 5, borderRadius: 3, backgroundColor: "#fff" },
});
