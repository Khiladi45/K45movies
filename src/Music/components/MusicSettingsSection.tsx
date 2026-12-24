import React from "react";
import { Alert, StyleSheet, Switch, Text, TouchableOpacity, View } from "react-native";
import { useThemeStore } from "@/store/useThemeStore";
import { AUDIO_QUALITIES, useMusicLibrary, useMusicPrefs } from "../store";

function Toggle({ title, hint, value, onChange, color }: { title: string; hint: string; value: boolean; onChange: (on: boolean) => void; color: string }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: color, false: "#444" }} thumbColor="#fff" accessibilityLabel={title} />
    </View>
  );
}

/** Settings of Dragon Music: sound quality, autoplay, history. */
export default function MusicSettingsSection() {
  const { primaryColor } = useThemeStore();
  const prefs = useMusicPrefs();
  const played = useMusicLibrary((s) => s.played.length);
  const clear = useMusicLibrary((s) => s.clearPlayed);
  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={[styles.accent, { backgroundColor: primaryColor }]} />
        <Text style={styles.heading}>DRAGON MUSIC</Text>
      </View>
      <View style={styles.card}>
        <View style={{ padding: 16, paddingBottom: 12 }}>
          <Text style={styles.title}>Sound quality</Text>
          <Text style={styles.hint}>{AUDIO_QUALITIES.find((q) => q.value === prefs.quality)?.hint}. Used from the next song.</Text>
          <View style={styles.choices}>
            {AUDIO_QUALITIES.map((q) => {
              const on = q.value === prefs.quality;
              return (
                <TouchableOpacity key={q.value} style={[styles.choice, on && { backgroundColor: primaryColor }]} onPress={() => prefs.setQuality(q.value)} accessibilityRole="radio" accessibilityState={{ checked: on }}>
                  <Text style={styles.choiceText}>{q.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        <Toggle title="Autoplay" hint="Similar songs follow when the queue ends" value={prefs.autoplay} onChange={prefs.setAutoplay} color={primaryColor} />
        <Toggle title="Listening history" hint="Used for Quick picks and Listen again" value={prefs.history} onChange={prefs.setHistory} color={primaryColor} />
        {played ? (
          <TouchableOpacity
            style={styles.row}
            accessibilityRole="button"
            onPress={() =>
              Alert.alert("Clear history?", "Recently played songs are removed.", [
                { text: "Cancel", style: "cancel" },
                { text: "Clear", style: "destructive", onPress: clear },
              ])
            }
          >
            <Text style={[styles.title, { color: "#ff7a6b" }]}>Clear listening history</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 28, paddingHorizontal: 16 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: 12, paddingLeft: 4 },
  accent: { width: 3, height: 14, borderRadius: 2, marginRight: 8 },
  heading: { fontSize: 12, color: "#888", fontWeight: "700", letterSpacing: 1 },
  card: { backgroundColor: "#0a0a0a", borderRadius: 20, borderWidth: 1, borderColor: "#1a1a1a", overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderTopWidth: 1, borderTopColor: "#1a1a1a" },
  title: { color: "#fff", fontSize: 16, fontWeight: "600" },
  hint: { color: "#888", fontSize: 13, marginTop: 2 },
  choices: { flexDirection: "row", gap: 8, marginTop: 12 },
  choice: { flex: 1, alignItems: "center", backgroundColor: "#1b1b1b", borderRadius: 10, paddingVertical: 10 },
  choiceText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});
