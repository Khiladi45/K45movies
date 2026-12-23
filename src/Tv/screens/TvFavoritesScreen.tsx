import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeStore } from "@/store/useThemeStore";
import ChannelGrid from "../components/ChannelGrid";
import { channelsOf, useTvStore } from "../store";

export default function TvFavoritesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const { primaryColor } = useThemeStore();
  const channels = channelsOf(useTvStore((s) => s.favorites));
  return (
    <View style={styles.root}>
      <ChannelGrid
        channels={channels}
        list="favorites"
        header={
          <Text style={[styles.title, { paddingTop: insets.top + 14 }]}>
            Favorites{channels.length ? <Text style={styles.count}>  {channels.length}</Text> : null}
          </Text>
        }
        empty={
          <View style={styles.empty}>
            <Ionicons name="heart-outline" size={56} color="#4a4a50" />
            <Text style={styles.emptyTitle}>No favorite channels yet</Text>
            <Text style={styles.emptyText}>Tap the heart on a channel to keep it here.</Text>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: primaryColor }]}
              onPress={() => navigation.navigate("Guide")}
              accessibilityRole="button"
            >
              <Text style={styles.buttonText}>Browse channels</Text>
            </TouchableOpacity>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b0d" },
  title: { color: "#fff", fontSize: 24, fontWeight: "800", paddingHorizontal: 14, paddingBottom: 2 },
  count: { color: "#7d7d83", fontSize: 16, fontWeight: "600" },
  empty: { alignItems: "center", gap: 8, paddingTop: 120, paddingHorizontal: 32 },
  emptyTitle: { color: "#fff", fontSize: 17, fontWeight: "700", marginTop: 6 },
  emptyText: { color: "#8b8b90", fontSize: 14, textAlign: "center" },
  button: { height: 42, paddingHorizontal: 20, borderRadius: 21, justifyContent: "center", marginTop: 14 },
  buttonText: { color: "#fff", fontSize: 14, fontWeight: "700" },
});
