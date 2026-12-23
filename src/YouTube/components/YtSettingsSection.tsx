import React, { useState } from "react";
import { LayoutAnimation, ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useThemeStore } from "@/store/useThemeStore";
import { useYtHistoryStore } from "../history";
import { useYtPrefsStore, YT_QUALITIES } from "../prefs";
import CaptionStyleEditor from "./CaptionStyleEditor";
import YtSheet from "./YtSheet";

/** Settings of the YouTube layout: default quality, captions, watch history. */
export default function YtSettingsSection() {
  const { primaryColor } = useThemeStore();
  const quality = useYtPrefsStore((s) => s.quality);
  const setQuality = useYtPrefsStore((s) => s.setQuality);
  const historyPaused = useYtHistoryStore((s) => s.paused);
  const setHistoryPaused = useYtHistoryStore((s) => s.setPaused);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState(false);
  const current = YT_QUALITIES.find((q) => q.value === quality) ?? YT_QUALITIES[4];

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((v) => !v);
  };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={[styles.accent, { backgroundColor: primaryColor }]} />
        <Text style={styles.heading}>YOUTUBE</Text>
      </View>
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={toggle}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel="Default video quality"
        >
          <Icon name="options-outline" color="#ff3d3d" />
          <View style={styles.texts}>
            <Text style={styles.title}>Default video quality</Text>
            <Text style={styles.sub}>
              {current.label} · uses the next lower one if a video lacks it
            </Text>
          </View>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={20} color="#8b93a0" />
        </TouchableOpacity>
        {open ? (
          <View style={styles.list}>
            {YT_QUALITIES.map((q, i) => {
              const on = q.value === quality;
              return (
                <TouchableOpacity
                  key={q.value}
                  style={[styles.option, i > 0 && styles.line, on && { backgroundColor: `${primaryColor}1A` }]}
                  onPress={() => {
                    setQuality(q.value);
                    toggle();
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.optionText, on && styles.optionOn]}>{q.label}</Text>
                  <Text style={styles.hint}>{q.hint}</Text>
                  <View style={styles.tick}>
                    {on ? <Ionicons name="checkmark" size={20} color={primaryColor} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <TouchableOpacity
          style={[styles.row, styles.next]}
          onPress={() => setStyle(true)}
          activeOpacity={0.8}
          accessibilityRole="button"
        >
          <Icon name="text-outline" color="#38bdf8" />
          <View style={styles.texts}>
            <Text style={styles.title}>Caption style</Text>
            <Text style={styles.sub}>Size, font, colours and position</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#8b93a0" />
        </TouchableOpacity>

        <View style={[styles.row, styles.next]}>
          <Icon name="time-outline" color="#a78bfa" />
          <View style={styles.texts}>
            <Text style={styles.title}>Save watch history</Text>
            <Text style={styles.sub}>Used for suggestions. It stays on this phone</Text>
          </View>
          <Switch
            value={!historyPaused}
            onValueChange={(on) => setHistoryPaused(!on)}
            trackColor={{ true: primaryColor, false: "#333" }}
            thumbColor="#fff"
            accessibilityLabel="Save watch history"
          />
        </View>
      </View>
      <YtSheet visible={style} onClose={() => setStyle(false)} title="Caption style">
        <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
          <CaptionStyleEditor />
        </ScrollView>
      </YtSheet>
    </View>
  );
}

function Icon({ name, color }: { name: React.ComponentProps<typeof Ionicons>["name"]; color: string }) {
  return (
    <View style={[styles.icon, { backgroundColor: `${color}1A` }]}>
      <Ionicons name={name} size={23} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, paddingHorizontal: 16 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 12, paddingLeft: 4 },
  accent: { width: 3, height: 14, borderRadius: 2, marginRight: 8 },
  heading: { fontSize: 12, color: "#888", fontWeight: "700", letterSpacing: 1 },
  card: { backgroundColor: "#0a0a0a", borderRadius: 20, borderWidth: 1, borderColor: "#1a1a1a", padding: 16 },
  row: { flexDirection: "row", alignItems: "center" },
  next: { marginTop: 18 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center", marginRight: 14 },
  texts: { flex: 1, marginRight: 8 },
  title: { color: "#fff", fontSize: 16, fontWeight: "600", marginBottom: 2 },
  sub: { color: "#888", fontSize: 13 },
  list: { marginTop: 14, borderRadius: 14, borderWidth: 1, borderColor: "#1f1f1f", backgroundColor: "#0f0f0f", overflow: "hidden" },
  option: { flexDirection: "row", alignItems: "center", height: 48, paddingHorizontal: 16 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#1f1f1f" },
  optionText: { flex: 1, color: "#cfd3da", fontSize: 15 },
  optionOn: { color: "#fff", fontWeight: "700" },
  hint: { color: "#777", fontSize: 13 },
  tick: { width: 28, alignItems: "flex-end" },
});
