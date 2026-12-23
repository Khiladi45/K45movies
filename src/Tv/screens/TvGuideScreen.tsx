import React, { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeStore } from "@/store/useThemeStore";
import { CHANNELS, GENRES, LANGUAGES } from "../channels";
import ChannelGrid from "../components/ChannelGrid";

const genreLabel = new Map(GENRES.map((g) => [g.key, g.label.toLowerCase()]));

/** Every channel, by name, genre or language. */
export default function TvGuideScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { primaryColor } = useThemeStore();
  const input = useRef<TextInput>(null);
  const [text, setText] = useState("");
  const [language, setLanguage] = useState<string | null>(null);

  // Opened with the search button of the TV page.
  useEffect(() => {
    if (!route.params?.search) return;
    navigation.setParams({ search: undefined });
    const timer = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [route.params?.search, navigation]);

  const channels = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    return CHANNELS.filter((c) => {
      if (language && c.language !== language) return false;
      const about = `${c.name} ${c.language} ${genreLabel.get(c.genre)}`.toLowerCase();
      return words.every((w) => about.includes(w));
    });
  }, [text, language]);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Text style={styles.title}>Channels</Text>
      <View style={styles.box}>
        <Ionicons name="search-outline" size={19} color="#8b8b90" />
        <TextInput
          ref={input}
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={`Search ${CHANNELS.length} channels`}
          placeholderTextColor="#8b8b90"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search channels"
        />
        {text ? (
          <TouchableOpacity onPress={() => setText("")} hitSlop={10} accessibilityLabel="Clear search">
            <Ionicons name="close" size={20} color="#8b8b90" />
          </TouchableOpacity>
        ) : null}
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          keyboardShouldPersistTaps="handled"
        >
          {[null, ...LANGUAGES].map((name) => {
            const on = name === language;
            return (
              <TouchableOpacity
                key={name ?? "all"}
                style={[styles.chip, on && { backgroundColor: primaryColor }]}
                onPress={() => setLanguage(name)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && { color: "#fff" }]}>{name ?? "All languages"}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
      <ChannelGrid channels={channels} empty={<Text style={styles.empty}>No channel by that name.</Text>} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0b0b0d" },
  title: { color: "#fff", fontSize: 24, fontWeight: "800", paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 },
  box: { flexDirection: "row", alignItems: "center", gap: 10, height: 44, marginHorizontal: 14, paddingHorizontal: 14, borderRadius: 14, backgroundColor: "#1a1a1d" },
  input: { flex: 1, color: "#fff", fontSize: 15, padding: 0 },
  chips: { gap: 8, paddingHorizontal: 14, paddingVertical: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: "#1f1f23", justifyContent: "center" },
  chipText: { color: "#cfcfd4", fontSize: 13.5, fontWeight: "600" },
  empty: { color: "#8b8b90", fontSize: 14, textAlign: "center", marginTop: 48 },
});
