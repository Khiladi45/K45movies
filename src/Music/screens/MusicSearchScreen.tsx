import React, { useEffect, useMemo, useState } from "react";
import { FlatList, Keyboard, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Chips from "../components/Chips";
import Cover from "../components/Cover";
import { MINI_HEIGHT } from "../components/MiniPlayer";
import { keyOf, Trouble } from "../components/Shelves";
import SongRow from "../components/SongRow";
import { playRadio } from "../engine";
import { useMusicSearch, useSuggestions } from "../hooks";
import { openCard } from "../open";
import { useMusicSearches } from "../store";
import { EDGE, MU } from "../theme";
import type { Item, SearchFilter } from "../types";

const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "songs", label: "Songs" },
  { key: "albums", label: "Albums" },
  { key: "artists", label: "Artists" },
  { key: "playlists", label: "Playlists" },
];

type Line = { head: string } | { item: Item };

export default function MusicSearchScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  /** What was searched; empty while typing. */
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [settled, setSettled] = useState("");
  const { recent, add, remove } = useMusicSearches();
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text.trim()), 200);
    return () => clearTimeout(timer);
  }, [text]);
  const suggestions = useSuggestions(query ? "" : settled);
  const results = useMusicSearch(query, filter);

  const run = (term: string) => {
    const t = term.trim();
    if (!t) return;
    Keyboard.dismiss();
    setText(t);
    setQuery(t);
    setFilter("all");
    add(t);
  };
  const lines = useMemo<Line[]>(
    () => (results.data ?? []).flatMap((s) => [...(s.title && filter === "all" ? [{ head: s.title }] : []), ...s.items.map((item) => ({ item }))]),
    [results.data, filter],
  );
  const typed = text.trim();
  const words = typed ? (suggestions.data ?? []) : recent;
  const bottom = insets.bottom + MINI_HEIGHT + 24;

  return (
    <View style={[styles.page, { paddingTop: insets.top + 6 }]}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.icon} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <TextInput
          autoFocus
          value={text}
          onChangeText={(t) => {
            setText(t);
            setQuery("");
          }}
          onSubmitEditing={() => run(text)}
          placeholder="Songs, artists, albums"
          placeholderTextColor={MU.muted}
          returnKeyType="search"
          style={styles.input}
          selectionColor={MU.ember}
        />
        {text ? (
          <TouchableOpacity onPress={() => { setText(""); setQuery(""); }} style={styles.icon} accessibilityRole="button" accessibilityLabel="Clear">
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
        ) : null}
      </View>

      {query ? (
        <>
          <Chips items={FILTERS} value={filter} onChange={setFilter} />
          {results.isError ? (
            <Trouble text="Couldn't search right now." onRetry={() => results.refetch()} />
          ) : (
            <FlatList
              data={lines}
              keyExtractor={(l, i) => ("head" in l ? l.head : keyOf(l.item)) + i}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: bottom }}
              ListEmptyComponent={
                <Text style={styles.empty}>{results.isLoading ? "Searching..." : `Nothing found for "${query}"`}</Text>
              }
              renderItem={({ item: line }) => {
                if ("head" in line) return <Text style={styles.head}>{line.head}</Text>;
                const { item } = line;
                if (item.type === "song") return <SongRow song={item.song} onPress={() => playRadio(item.song)} />;
                const c = item.card;
                return (
                  <TouchableOpacity style={styles.row} onPress={() => openCard(c)} accessibilityRole="button">
                    <Cover uri={c.image} size={50} round={c.kind === "artist"} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.title} numberOfLines={1}>{c.title}</Text>
                      <Text style={styles.under} numberOfLines={1}>{c.subtitle}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={MU.muted} />
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </>
      ) : (
        <FlatList
          data={words}
          keyExtractor={(w) => w}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottom }}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.word} onPress={() => run(item)} accessibilityRole="button">
              <Ionicons name={typed ? "search" : "time-outline"} size={20} color={MU.muted} />
              <Text style={styles.wordText} numberOfLines={1}>{item}</Text>
              <TouchableOpacity
                hitSlop={10}
                onPress={() => (typed ? setText(item) : remove(item))}
                accessibilityRole="button"
                accessibilityLabel={typed ? `Edit ${item}` : `Remove ${item}`}
              >
                <Ionicons name={typed ? "arrow-up" : "close"} size={19} color={MU.muted} style={typed ? { transform: [{ rotate: "-45deg" }] } : null} />
              </TouchableOpacity>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: MU.bg },
  bar: { flexDirection: "row", alignItems: "center", paddingHorizontal: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#333" },
  icon: { width: 44, height: 48, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, color: "#fff", fontSize: 17, height: 48 },
  head: { color: "#fff", fontSize: 19, fontWeight: "800", paddingHorizontal: EDGE, paddingTop: 20, paddingBottom: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: EDGE, paddingVertical: 7 },
  title: { color: "#fff", fontSize: 15, fontWeight: "600" },
  under: { color: MU.muted, fontSize: 13, marginTop: 3 },
  word: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: EDGE + 2, paddingVertical: 13 },
  wordText: { flex: 1, color: "#fff", fontSize: 15.5 },
  empty: { color: MU.muted, textAlign: "center", marginTop: 50, fontSize: 14 },
});
