import React, { useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Animated, {
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Image } from "expo-image";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LAYOUTS, layoutAfter } from "@/lib/layouts";
import { useLayoutStore } from "@/store/useLayoutStore";
import { useThemeStore } from "@/store/useThemeStore";

const MENU_WIDTH = 196;
/** Finger travel that switches the layout. */
const SWITCH_AT = 26;

/**
 * The dragon and the app's name, for the headers of all layouts. A tap opens a
 * small menu with the layouts; a swipe down or up goes to the next or previous
 * one.
 */
export default function BrandLogo({ size = 34, fontSize = 20 }: { size?: number; fontSize?: number }) {
  const layout = useLayoutStore((s) => s.layout);
  const setLayout = useLayoutStore((s) => s.setLayout);
  const { primaryColor } = useThemeStore();
  const { width } = useWindowDimensions();
  const box = useRef<View>(null);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const pull = useSharedValue(0);

  const openMenu = () =>
    box.current?.measureInWindow((x, y, _w, h) =>
      setMenu({ x: Math.max(10, Math.min(x, width - MENU_WIDTH - 10)), y: y + h + 6 }),
    );
  const move = (step: 1 | -1) => setLayout(layoutAfter(useLayoutStore.getState().layout, step));

  const swipe = Gesture.Pan()
    .maxPointers(1)
    // Sooner than the list under it starts to scroll.
    .activeOffsetY([-5, 5])
    .failOffsetX([-18, 18])
    .onUpdate((e) => {
      pull.value = Math.max(-16, Math.min(16, e.translationY * 0.4));
    })
    .onEnd((e) => {
      const y = e.translationY;
      if (Math.abs(y) > SWITCH_AT || Math.abs(e.velocityY) > 700) scheduleOnRN(move, y > 0 ? 1 : -1);
    })
    .onFinalize(() => {
      pull.value = withSpring(0, { damping: 18, stiffness: 260 });
    });
  const tap = Gesture.Tap()
    .maxDistance(8)
    .onEnd((_, success) => {
      if (success) scheduleOnRN(openMenu);
    });
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateY: pull.value }],
    opacity: 1 - Math.abs(pull.value) / 40,
  }));

  return (
    <>
      <GestureDetector gesture={Gesture.Exclusive(swipe, tap)}>
        <View
          ref={box}
          collapsable={false}
          style={styles.touch}
          accessible
          accessibilityRole="button"
          accessibilityLabel="DragoFlix, change layout"
          accessibilityActions={[{ name: "activate" }, { name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) => {
            const name = e.nativeEvent.actionName;
            if (name === "activate") openMenu();
            else move(name === "increment" ? 1 : -1);
          }}
        >
          <Animated.View style={[styles.row, moved]}>
            <Image
              source={require("../../assets/headericon.png")}
              style={{ width: size, height: size }}
              contentFit="contain"
            />
            <Text style={[styles.name, { fontSize }]}>DragoFlix</Text>
            <Ionicons name="chevron-down" size={16} color="#cfcfcf" style={styles.arrow} />
          </Animated.View>
        </View>
      </GestureDetector>

      <Modal
        visible={!!menu}
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        animationType="none"
        onRequestClose={() => setMenu(null)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} accessibilityLabel="Close menu" />
        {menu ? (
          <Animated.View entering={FadeInUp.duration(160)} style={[styles.menu, { left: menu.x, top: menu.y }]}>
            {LAYOUTS.map((option) => {
              const on = option.value === layout;
              return (
                <TouchableOpacity
                  key={option.value}
                  style={[styles.option, on && { backgroundColor: `${primaryColor}26` }]}
                  onPress={() => {
                    setMenu(null);
                    if (!on) setLayout(option.value);
                  }}
                  accessibilityRole="menuitem"
                  accessibilityState={{ selected: on }}
                >
                  <MaterialCommunityIcons name={option.icon} size={20} color={on ? primaryColor : "#cfcfcf"} />
                  <Text style={[styles.optionText, on && styles.optionOn]}>{option.title}</Text>
                  {on ? <Ionicons name="checkmark" size={17} color={primaryColor} /> : null}
                </TouchableOpacity>
              );
            })}
          </Animated.View>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // A taller target than it looks, so the swipe is easy to hit.
  touch: { paddingVertical: 8, marginVertical: -8, paddingRight: 8, marginRight: -8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { color: "#fff", fontWeight: "800", letterSpacing: -0.4 },
  arrow: { marginLeft: -3, marginTop: 3 },
  menu: {
    position: "absolute",
    width: MENU_WIDTH,
    padding: 6,
    borderRadius: 16,
    backgroundColor: "#1b1b1e",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.16)",
    elevation: 12,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  option: { height: 44, flexDirection: "row", alignItems: "center", gap: 11, paddingHorizontal: 11, borderRadius: 11 },
  optionText: { flex: 1, color: "#d6d6d6", fontSize: 14.5, fontWeight: "500" },
  optionOn: { color: "#fff", fontWeight: "700" },
});
