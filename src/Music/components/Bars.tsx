import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from "react-native-reanimated";

function Bar({ on, delay }: { on: boolean; delay: number }) {
  const h = useSharedValue(0.35);
  useEffect(() => {
    if (on) h.value = withDelay(delay, withRepeat(withTiming(1, { duration: 380 }), -1, true));
    else {
      cancelAnimation(h);
      h.value = withTiming(0.35);
    }
    return () => cancelAnimation(h);
  }, [on, delay, h]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: h.value }] }));
  return <Animated.View style={[styles.bar, style]} />;
}

/** The small moving bars over the song that plays. */
export default function Bars({ playing }: { playing: boolean }) {
  return (
    <View style={styles.box} pointerEvents="none">
      <Bar on={playing} delay={0} />
      <Bar on={playing} delay={160} />
      <Bar on={playing} delay={80} />
    </View>
  );
}
const styles = StyleSheet.create({
  box: { ...StyleSheet.absoluteFill, flexDirection: "row", gap: 3, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(0,0,0,0.55)", borderRadius: 6 },
  bar: { width: 3, height: 16, borderRadius: 2, backgroundColor: "#fff" },
});
