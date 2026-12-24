import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity } from "react-native";
import { EDGE, MU } from "../theme";

export default function Chips<T extends string>({ items, value, onChange }: { items: { key: T; label: string }[]; value: T; onChange: (key: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={{ flexGrow: 0, flexShrink: 0 }} keyboardShouldPersistTaps="handled">
      {items.map((x) => {
        const on = x.key === value;
        return (
          <TouchableOpacity key={x.key} style={[styles.chip, on && styles.on]} onPress={() => onChange(x.key)} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[styles.text, on && styles.textOn]}>{x.label}</Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  row: { paddingHorizontal: EDGE, gap: 8, paddingVertical: 8 },
  chip: { backgroundColor: MU.chip, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 8 },
  on: { backgroundColor: "#fff" },
  text: { color: MU.text, fontSize: 14, fontWeight: "600" },
  textOn: { color: "#000" },
});
