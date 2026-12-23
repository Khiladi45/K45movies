import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef } from "react";
import {
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  makeMutable,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import { BlurTargetView, BlurView } from "expo-blur";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { create } from "zustand";

// The footer of every layout floats over the page: frosted glass that slides
// away while scrolling down and comes back while scrolling up.

/** 0 = in place, 1 = below the screen. */
const away = makeMutable(0);

/** For what sits on top of the footer, like YouTube's floating player. */
export const useFooterStore = create<{ hidden: boolean }>(() => ({ hidden: false }));

function setFooterHidden(hidden: boolean) {
  if (useFooterStore.getState().hidden === hidden) return;
  useFooterStore.setState({ hidden });
  away.value = withTiming(hidden ? 1 : 0, {
    duration: hidden ? 220 : 260,
    easing: Easing.bezier(0.2, 0, 0, 1),
  });
}

export const showFooter = () => setFooterHidden(false);

/** Room a page leaves at its end, so its last row can clear the footer. */
export const useFooterSpace = () => useSafeAreaInsets().bottom + 96;

/** Finger travel before the footer reacts, so it never flickers. */
const TRAVEL = 14;

/** Spread on the vertical list of a page with the footer. */
export function useFooterScroll(also?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void) {
  const last = useRef(0);
  const turned = useRef(0);
  const extra = useRef(also);
  extra.current = also;
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    extra.current?.(event);
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const y = contentOffset.y;
    const end = contentSize.height - layoutMeasurement.height;
    if (y < 40) {
      last.current = turned.current = y;
      showFooter();
      return;
    }
    // Content that got shorter moves the page without a finger on it.
    if (y >= end - 2) {
      last.current = turned.current = y;
      return;
    }
    const down = y > last.current;
    const { hidden } = useFooterStore.getState();
    // Measure from where the direction last turned.
    if (down === hidden) turned.current = y;
    last.current = y;
    if (Math.abs(y - turned.current) > TRAVEL) {
      setFooterHidden(down);
      turned.current = y;
    }
  }, []);
  return useMemo(() => ({ onScroll, scrollEventThrottle: 16 }), [onScroll]);
}

// ---- glass ----

type Targets = Map<string, React.RefObject<View | null>>;
const GlassContext = createContext<Targets | null>(null);

/** Around a tab navigator whose bar is a <FooterBar>. */
export function FooterProvider({ children }: { children: React.ReactNode }) {
  const targets = useRef<Targets>(new Map()).current;
  useEffect(() => showFooter, []);
  return <GlassContext.Provider value={targets}>{children}</GlassContext.Provider>;
}

const targetOf = (targets: Targets, key: string) => {
  let ref = targets.get(key);
  if (!ref) {
    ref = { current: null };
    targets.set(key, ref);
  }
  return ref;
};

/** `screenLayout` of the navigator: what the glass shows blurred. */
export function FooterScreen({ routeKey, children }: { routeKey: string; children: React.ReactNode }) {
  const targets = useContext(GlassContext)!;
  return (
    <BlurTargetView ref={targetOf(targets, routeKey)} style={styles.fill}>
      {children}
    </BlurTargetView>
  );
}

/** Frosted glass over the page of `routeKey`. Phones before Android 12 get plain tinted glass. */
export function Glass({ routeKey, style }: { routeKey: string; style?: StyleProp<ViewStyle> }) {
  const targets = useContext(GlassContext)!;
  return (
    <BlurView
      blurTarget={targetOf(targets, routeKey)}
      blurMethod="dimezisBlurViewSdk31Plus"
      intensity={60}
      tint="dark"
      style={[styles.glass, style]}
    />
  );
}

/** Positions the footer over the page and slides it out of the way. */
export function FooterBar({
  routeKey,
  height,
  children,
}: {
  routeKey: string;
  height: number;
  children: React.ReactNode;
}) {
  // Another page starts with its footer in view.
  useEffect(showFooter, [routeKey]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: away.value * height }] }));
  return (
    <Animated.View style={[styles.bar, move]} pointerEvents="box-none">
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  glass: { overflow: "hidden" },
});
