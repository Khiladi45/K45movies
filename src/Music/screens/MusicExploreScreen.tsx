import React from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import { MINI_HEIGHT } from "../components/MiniPlayer";
import MusicHeader from "../components/MusicHeader";
import { ShelfHead, ShelfSkeleton, ShelfView, Trouble } from "../components/Shelves";
import { moodCard, useCharts, useExplore, useMoods } from "../hooks";
import { openCard } from "../open";
import { EDGE, MU } from "../theme";

/** What is new, what is loved, and every mood and genre. */
export default function MusicExploreScreen() {
  const explore = useExplore();
  const charts = useCharts();
  const moods = useMoods();
  const scroll = useFooterScroll();
  const space = useFooterSpace();
  const { width } = useWindowDimensions();
  const tile = (width - EDGE * 2 - 10) / 2;
  const failed = explore.isError && moods.isError;
  return (
    <View style={styles.page}>
      <MusicHeader title="Explore" />
      <ScrollView {...scroll} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: space + MINI_HEIGHT + 16 }}>
        {failed ? (
          <Trouble text="Couldn't reach YouTube Music." onRetry={() => { explore.refetch(); charts.refetch(); moods.refetch(); }} />
        ) : null}
        {explore.isLoading ? <><ShelfSkeleton /><ShelfSkeleton /></> : null}
        {(explore.data ?? []).map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
        {(charts.data ?? []).filter((s) => s.title !== "Languages").map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
        {(moods.data ?? []).map((group) => (
          <View key={group.title} style={{ marginTop: 26 }}>
            <ShelfHead title={group.title} />
            <View style={styles.grid}>
              {group.moods.map((m) => (
                <TouchableOpacity key={m.title} style={[styles.mood, { width: tile, borderLeftColor: m.color }]} onPress={() => openCard(moodCard(m))} accessibilityRole="button">
                  <Text style={styles.moodText} numberOfLines={1}>{m.title}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: MU.bg },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingHorizontal: EDGE },
  mood: { height: 50, borderRadius: 7, borderLeftWidth: 6, backgroundColor: "#242424", justifyContent: "center", paddingHorizontal: 13 },
  moodText: { color: "#fff", fontSize: 14, fontWeight: "700" },
});
