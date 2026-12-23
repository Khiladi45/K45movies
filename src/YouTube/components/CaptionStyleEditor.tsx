import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  hexToRgba,
  SUBTITLE_BACKGROUNDS,
  SUBTITLE_FONTS,
  SUBTITLE_TEXT_COLORS,
  SUBTITLE_WEIGHTS,
  subtitleFontFamily,
} from "@/lib/subtitles";
import { useYtPrefsStore, type YtCaptionStyle } from "../prefs";
import { YT } from "../theme";

/** Text style of captions; `scale` grows them with a larger player. */
export const captionTextStyle = (style: YtCaptionStyle, scale = 1) => {
  const size = Math.round(style.size * scale);
  return {
    color: style.color,
    fontSize: size,
    lineHeight: Math.round(size * 1.34),
    fontWeight: style.weight,
    fontFamily: subtitleFontFamily(style.font),
    textAlign: "center" as const,
    backgroundColor: hexToRgba(style.background, style.opacity),
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden" as const,
    ...(style.shadow > 0
      ? {
          textShadowColor: "rgba(0,0,0,0.95)",
          textShadowOffset: { width: 0, height: 1 },
          textShadowRadius: style.shadow,
        }
      : {}),
  };
};

function Stepper({
  label,
  value,
  onLess,
  onMore,
}: {
  label: string;
  value: string;
  onLess: () => void;
  onMore: () => void;
}) {
  return (
    <View style={styles.line}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.step} onPress={onLess} accessibilityLabel={`Less ${label}`}>
        <Ionicons name="remove" size={18} color={YT.text} />
      </TouchableOpacity>
      <Text style={styles.value}>{value}</Text>
      <TouchableOpacity style={styles.step} onPress={onMore} accessibilityLabel={`More ${label}`}>
        <Ionicons name="add" size={18} color={YT.text} />
      </TouchableOpacity>
    </View>
  );
}

function Swatches({
  label,
  colors,
  value,
  onPick,
}: {
  label: string;
  colors: string[];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {colors.map((color) => (
          <TouchableOpacity
            key={color}
            onPress={() => onPick(color)}
            accessibilityRole="radio"
            accessibilityState={{ selected: color === value }}
            accessibilityLabel={`${label} ${color}`}
            style={[styles.swatch, { backgroundColor: color }, color === value && styles.swatchOn]}
          />
        ))}
      </View>
    </View>
  );
}

function Pills<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { label: string; value: T }[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {options.map((o) => (
          <TouchableOpacity
            key={o.value}
            onPress={() => onPick(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: o.value === value }}
            style={[styles.pill, o.value === value && styles.pillOn]}
          >
            <Text style={[styles.pillText, o.value === value && { color: YT.bg }]}>{o.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Size, font, colours and position of captions, with a live preview. */
export default function CaptionStyleEditor() {
  const style = useYtPrefsStore((s) => s.captionStyle);
  const set = useYtPrefsStore((s) => s.setCaptionStyle);
  const reset = useYtPrefsStore((s) => s.resetCaptionStyle);
  return (
    <View style={styles.wrap}>
      <View style={styles.preview}>
        <Text style={captionTextStyle(style)}>Captions will look like this</Text>
      </View>
      <Stepper
        label="Text size"
        value={`${style.size}`}
        onLess={() => set({ size: clamp(style.size - 1, 10, 32) })}
        onMore={() => set({ size: clamp(style.size + 1, 10, 32) })}
      />
      <Pills label="Font" options={SUBTITLE_FONTS} value={style.font} onPick={(font) => set({ font })} />
      <Pills
        label="Weight"
        options={SUBTITLE_WEIGHTS}
        value={style.weight}
        onPick={(weight) => set({ weight })}
      />
      <Swatches
        label="Text colour"
        colors={SUBTITLE_TEXT_COLORS}
        value={style.color}
        onPick={(color) => set({ color })}
      />
      <Swatches
        label="Background"
        colors={SUBTITLE_BACKGROUNDS}
        value={style.background}
        onPick={(background) => set({ background })}
      />
      <Stepper
        label="Background opacity"
        value={`${Math.round(style.opacity * 100)}%`}
        onLess={() => set({ opacity: clamp(Math.round(style.opacity * 10 - 1) / 10, 0, 1) })}
        onMore={() => set({ opacity: clamp(Math.round(style.opacity * 10 + 1) / 10, 0, 1) })}
      />
      <Stepper
        label="Shadow"
        value={style.shadow === 0 ? "Off" : `${style.shadow}`}
        onLess={() => set({ shadow: clamp(style.shadow - 1, 0, 8) })}
        onMore={() => set({ shadow: clamp(style.shadow + 1, 0, 8) })}
      />
      <Stepper
        label="Height from bottom"
        value={`${style.bottom}`}
        onLess={() => set({ bottom: clamp(style.bottom - 6, 6, 120) })}
        onMore={() => set({ bottom: clamp(style.bottom + 6, 6, 120) })}
      />
      <TouchableOpacity style={styles.reset} onPress={reset} accessibilityRole="button">
        <Text style={styles.resetText}>Reset to default</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 14 },
  preview: {
    height: 84,
    borderRadius: 12,
    backgroundColor: "#3b4a5a",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  line: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { flex: 1, color: YT.text, fontSize: 14, fontWeight: "500" },
  value: { width: 48, textAlign: "center", color: YT.text, fontSize: 14, fontVariant: ["tabular-nums"] },
  step: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#3a3a3a", alignItems: "center", justifyContent: "center" },
  group: { gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: "#555" },
  swatchOn: { borderWidth: 3, borderColor: YT.blue },
  pill: { paddingHorizontal: 14, height: 34, borderRadius: 17, backgroundColor: "#3a3a3a", justifyContent: "center" },
  pillOn: { backgroundColor: YT.text },
  pillText: { color: YT.text, fontSize: 13, fontWeight: "600" },
  reset: { alignSelf: "center", paddingHorizontal: 18, paddingVertical: 10 },
  resetText: { color: YT.blue, fontSize: 14, fontWeight: "600" },
});
