import React, { useEffect, useState } from "react";
import { StyleSheet, Text } from "react-native";
import Animated, {
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";

/** `text` is "+10" or "-10"; a new `id` replays the animation. */
export type SkipFlash = { side: "left" | "right"; text: string; id: number };

function Chevron({
  index,
  run,
  left,
}: {
  index: number;
  run: SharedValue<number>;
  left: boolean;
}) {
  // The three arrows light up one after another in the skip direction.
  const style = useAnimatedStyle(() => {
    const at = 0.12 + index * 0.17;
    return {
      opacity: interpolate(run.value, [at - 0.12, at, at + 0.4], [0.2, 1, 0.2], "clamp"),
    };
  });
  return (
    <Animated.View style={[styles.chevron, style]}>
      <Ionicons name={left ? "caret-back" : "caret-forward"} size={17} color="#fff" />
    </Animated.View>
  );
}

/** The half-moon glow with "+10" / "-10" after a double tap. */
export default function SkipHud({ flash }: { flash: SkipFlash | null }) {
  const [shown, setShown] = useState<SkipFlash | null>(null);
  const run = useSharedValue(0);
  const opacity = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (!flash) return;
    setShown(flash);
    run.value = 0;
    run.value = withTiming(1, { duration: 620, easing: Easing.linear });
    opacity.value = withSequence(
      withTiming(1, { duration: 90 }),
      withDelay(480, withTiming(0, { duration: 220 })),
    );
    pop.value = 0.8;
    pop.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.back(2.2)) });
  }, [flash, run, opacity, pop]);

  const glow = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const label = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  if (!shown) return null;
  const left = shown.side === "left";

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.moon, left ? styles.left : styles.right, glow]}
      accessibilityLiveRegion="polite"
    >
      <Animated.View style={styles.arrows}>
        {[0, 1, 2].map((i) => (
          <Chevron key={i} index={left ? 2 - i : i} run={run} left={left} />
        ))}
      </Animated.View>
      <Animated.View style={label}>
        <Text style={styles.text}>{shown.text}</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  moon: {
    position: "absolute",
    top: "-20%",
    bottom: "-20%",
    width: "38%",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  left: { left: 0, borderTopRightRadius: 999, borderBottomRightRadius: 999 },
  right: { right: 0, borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
  arrows: { flexDirection: "row" },
  chevron: { marginHorizontal: -2 },
  text: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 0.3,
    fontVariant: ["tabular-nums"],
  },
});
