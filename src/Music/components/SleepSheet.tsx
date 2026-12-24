import React from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import YtSheet from "@/YouTube/components/YtSheet";
import { notify } from "@/YouTube/utils";
import { setSleep, usePlayer } from "../engine";

const CHOICES: { label: string; value: number | "end" }[] = [
  { label: "15 minutes", value: 15 },
  { label: "30 minutes", value: 30 },
  { label: "45 minutes", value: 45 },
  { label: "1 hour", value: 60 },
  { label: "End of this song", value: "end" },
];

export default function SleepSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const sleep = usePlayer((s) => s.sleep);
  const left = typeof sleep === "number" ? Math.max(1, Math.round((sleep - Date.now()) / 60000)) : 0;
  const pick = (value: number | "end" | null, text: string) => {
    setSleep(value);
    onClose();
    notify(text);
  };
  return (
    <YtSheet visible={visible} onClose={onClose} title={left ? `Sleep timer: ${left} min left` : "Sleep timer"}>
      {CHOICES.map((c) => (
        <TouchableOpacity key={c.label} style={styles.row} accessibilityRole="button" onPress={() => pick(c.value, c.value === "end" ? "Music stops after this song" : `Music stops in ${c.label}`)}>
          <Ionicons name={c.value === "end" ? "musical-note-outline" : "time-outline"} size={22} color="#fff" />
          <Text style={styles.text}>{c.label}</Text>
        </TouchableOpacity>
      ))}
      {sleep ? (
        <TouchableOpacity style={styles.row} accessibilityRole="button" onPress={() => pick(null, "Sleep timer off")}>
          <Ionicons name="close-circle-outline" size={22} color="#ff9a7a" />
          <Text style={[styles.text, { color: "#ff9a7a" }]}>Turn off</Text>
        </TouchableOpacity>
      ) : null}
    </YtSheet>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 20, paddingVertical: 14 },
  text: { color: "#fff", fontSize: 15 },
});
