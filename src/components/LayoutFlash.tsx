import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { layoutInfo } from "@/lib/layouts";
import { useLayoutStore, type AppLayout } from "@/store/useLayoutStore";
import { useThemeStore } from "@/store/useThemeStore";

/** Names the layout for a moment after it was switched. */
export default function LayoutFlash() {
  const layout = useLayoutStore((s) => s.layout);
  const { primaryColor } = useThemeStore();
  const before = useRef(layout);
  const [shown, setShown] = useState<AppLayout | null>(null);
  useEffect(() => {
    if (before.current === layout) return;
    before.current = layout;
    setShown(layout);
    const timer = setTimeout(() => setShown(null), 850);
    return () => clearTimeout(timer);
  }, [layout]);
  if (!shown) return null;
  const info = layoutInfo(shown);
  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(260)} style={styles.pill}>
        <MaterialCommunityIcons name={info.icon} size={24} color={primaryColor} />
        <Text style={styles.text}>{info.title}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  pill: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 28, backgroundColor: "rgba(16,16,18,0.94)" },
  text: { color: "#fff", fontSize: 17, fontWeight: "700" },
});
