import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BrandLogo from "@/components/BrandLogo";
import { navigate } from "@/navigation/navigationRef";
import { EDGE } from "../theme";

/** Logo (Home) or page title, with Recent and Search on the right. */
export default function MusicHeader({ title }: { title?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: insets.top + 6 }]}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {title ? <Text style={styles.title} accessibilityRole="header">{title}</Text> : <BrandLogo />}
      </View>
      <TouchableOpacity
        style={styles.icon}
        onPress={() => navigate("MusicPage", { card: { kind: "local", id: "recent", title: "Recently played", subtitle: "", image: "" } })}
        accessibilityRole="button"
        accessibilityLabel="Recently played"
      >
        <Ionicons name="time-outline" size={25} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity style={styles.icon} onPress={() => navigate("MusicSearch")} accessibilityRole="button" accessibilityLabel="Search music">
        <Ionicons name="search" size={23} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: EDGE, paddingBottom: 6, minHeight: 52 },
  title: { color: "#fff", fontSize: 25, fontWeight: "800" },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
