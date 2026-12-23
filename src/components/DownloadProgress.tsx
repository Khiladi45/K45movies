import React, { memo, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { formatBytes } from "@/services/downloadManager";
import type { DownloadJob } from "@/store/useDownloadsStore";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const clamp01 = (value: number) => Math.max(0, Math.min(1, value || 0));

/**
 * A ring that fills smoothly. Without a known progress (queued, or a server
 * that hides the file size) a short arc spins instead.
 */
export const ProgressRing = memo(function ProgressRing({
  progress,
  size,
  color,
  strokeWidth = 2.6,
  indeterminate = false,
  children,
}: {
  progress: number;
  size: number;
  color: string;
  strokeWidth?: number;
  indeterminate?: boolean;
  children?: React.ReactNode;
}) {
  const radius = (size - strokeWidth) / 2;
  const length = 2 * Math.PI * radius;
  const value = useSharedValue(clamp01(progress));
  const turn = useSharedValue(0);

  useEffect(() => {
    value.value = withTiming(indeterminate ? 0.22 : clamp01(progress), {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, indeterminate, value]);

  useEffect(() => {
    if (indeterminate) {
      turn.value = 0;
      turn.value = withRepeat(
        withTiming(360, { duration: 1000, easing: Easing.linear }),
        -1,
        false,
      );
      return () => cancelAnimation(turn);
    }
    turn.value = 0;
  }, [indeterminate, turn]);

  const arc = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - value.value),
  }));
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.value - 90}deg` }],
  }));

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, spin]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(255,255,255,0.14)"
            strokeWidth={strokeWidth}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${length} ${length}`}
            animatedProps={arc}
            fill="none"
          />
        </Svg>
      </Animated.View>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
});

/** A gradient bar with a light sweeping over the finished part. */
export const ProgressBar = memo(function ProgressBar({
  progress,
  colors,
  active = true,
  height = 7,
}: {
  progress: number;
  colors: readonly [string, string];
  active?: boolean;
  height?: number;
}) {
  const [width, setWidth] = useState(0);
  const value = useSharedValue(clamp01(progress));
  const sweep = useSharedValue(0);

  useEffect(() => {
    value.value = withTiming(clamp01(progress), {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }, [progress, value]);

  useEffect(() => {
    if (!active) return;
    sweep.value = 0;
    sweep.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    return () => cancelAnimation(sweep);
  }, [active, sweep]);

  const fill = useAnimatedStyle(() => ({ width: value.value * width }));
  const light = useAnimatedStyle(() => ({
    transform: [{ translateX: -60 + sweep.value * (width + 60) }],
  }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { height, borderRadius: height / 2 }]}
    >
      <Animated.View style={[styles.fill, { borderRadius: height / 2 }, fill]}>
        <LinearGradient
          colors={colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        {active && (
          <Animated.View style={[styles.light, light]}>
            <LinearGradient
              colors={["rgba(255,255,255,0)", "rgba(255,255,255,0.55)", "rgba(255,255,255,0)"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
});

/** Smoothed download speed in bytes per second (0 until it is known). */
export function useDownloadSpeed(job?: DownloadJob): number {
  const last = useRef<{ bytes: number; at: number } | null>(null);
  const [speed, setSpeed] = useState(0);
  const bytes = job?.bytesReceived || 0;
  const running = job?.status === "downloading" || job?.status === "merging";
  useEffect(() => {
    if (!running) {
      last.current = null;
      setSpeed(0);
      return;
    }
    const now = Date.now();
    const previous = last.current;
    if (!previous || bytes < previous.bytes) {
      last.current = { bytes, at: now };
      return;
    }
    const elapsed = now - previous.at;
    if (elapsed < 900) return;
    const current = ((bytes - previous.bytes) * 1000) / elapsed;
    last.current = { bytes, at: now };
    setSpeed((old) => (old > 0 ? old * 0.6 + current * 0.4 : current));
  }, [bytes, running]);
  return speed;
}

const timeLeft = (seconds: number) => {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s left`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min left`;
  return `${Math.floor(seconds / 3600)}h ${Math.round((seconds % 3600) / 60)}m left`;
};

/** "34 MB of 120 MB · 2.1 MB/s · 40s left", as far as each part is known. */
export function progressDetail(job: DownloadJob, speed: number): string {
  if (job.status === "queued") return "Waiting for a free slot";
  if (job.status === "saving") return "Saving the file…";
  const parts: string[] = [];
  if (job.bytesReceived > 0) {
    parts.push(
      job.bytesTotal > job.bytesReceived
        ? `${formatBytes(job.bytesReceived)} of ${formatBytes(job.bytesTotal)}`
        : formatBytes(job.bytesReceived),
    );
  }
  if (speed > 0) {
    parts.push(`${formatBytes(speed)}/s`);
    const seconds = (job.bytesTotal - job.bytesReceived) / speed;
    // More than a day is a stalled server, not an estimate.
    if (seconds > 0 && seconds < 86400) {
      parts.push(timeLeft(seconds));
    }
  }
  return parts.join(" · ") || "Starting…";
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  track: { overflow: "hidden", backgroundColor: "rgba(255,255,255,0.1)" },
  fill: { height: "100%", overflow: "hidden" },
  light: { position: "absolute", top: 0, bottom: 0, width: 60 },
});
