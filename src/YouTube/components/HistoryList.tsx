import React, { useCallback, useMemo, useState } from "react";
import { Alert, SectionList, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import { useYtHistoryStore, watchedRatio, type WatchedVideo } from "../history";
import { YT } from "../theme";
import type { YtVideo } from "../types";
import { notify } from "../utils";
import VideoRow from "./VideoRow";

export type HistoryFilter = "all" | "videos" | "shorts";

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "videos", label: "Videos" },
  { key: "shorts", label: "Shorts" },
];

const dayOf = (time: number): string => {
  const day = new Date(time);
  const today = new Date();
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((start(today) - start(day)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return day.toLocaleDateString(undefined, { weekday: "long" });
  return day.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
};

/** Watched videos and Shorts, grouped by day. */
export default function HistoryList({
  initialFilter = "all",
  onPlay,
  header,
}: {
  initialFilter?: HistoryFilter;
  /** Scrolls away with the list. */
  header?: React.ReactElement;
  onPlay: (video: YtVideo) => void;
}) {
  const items = useYtHistoryStore((s) => s.items);
  const paused = useYtHistoryStore((s) => s.paused);
  const remove = useYtHistoryStore((s) => s.remove);
  const clear = useYtHistoryStore((s) => s.clear);
  const setPaused = useYtHistoryStore((s) => s.setPaused);
  const [filter, setFilter] = useState<HistoryFilter>(initialFilter);

  const footerScroll = useFooterScroll();
  const footerSpace = useFooterSpace();
  const sections = useMemo(() => {
    const out: { title: string; data: WatchedVideo[] }[] = [];
    for (const item of items) {
      if (filter === "shorts" ? !item.isShort : filter === "videos" && item.isShort) continue;
      const title = dayOf(item.watchedAt);
      const last = out[out.length - 1];
      if (last?.title === title) last.data.push(item);
      else out.push({ title, data: [item] });
    }
    return out;
  }, [items, filter]);

  const renderItem = useCallback(
    ({ item }: { item: WatchedVideo }) => (
      <VideoRow
        video={item}
        onPress={onPlay}
        progress={watchedRatio(item)}
        right={
          <TouchableOpacity
            style={styles.remove}
            onPress={() => remove(item.id)}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${item.title} from history`}
          >
            <Ionicons name="close" size={21} color={YT.muted} />
          </TouchableOpacity>
        }
      />
    ),
    [onPlay, remove],
  );

  return (
    <SectionList
      sections={sections}
      keyExtractor={(v) => v.id}
      renderItem={renderItem}
      renderSectionHeader={({ section }) => <Text style={styles.day}>{section.title}</Text>}
      stickySectionHeadersEnabled={false}
      showsVerticalScrollIndicator={false}
      initialNumToRender={8}
      windowSize={7}
      {...footerScroll}
      contentContainerStyle={{ paddingBottom: footerSpace }}
      ListHeaderComponent={
        <View>
        {header}
        <View style={styles.tools}>
          {FILTERS.map((f) => {
            const on = f.key === filter;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.chip, on && styles.chipOn]}
                onPress={() => setFilter(f.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Text style={[styles.chipText, on && { color: YT.text }]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
          <View style={{ flex: 1 }} />
          <TouchableOpacity
            style={styles.tool}
            onPress={() => {
              setPaused(!paused);
              notify(paused ? "Watch history is on" : "Watch history is paused");
            }}
            accessibilityRole="button"
            accessibilityLabel={paused ? "Turn on watch history" : "Pause watch history"}
          >
            <Ionicons name={paused ? "play-circle-outline" : "pause-circle-outline"} size={23} color={YT.text} />
          </TouchableOpacity>
          {items.length > 0 ? (
            <TouchableOpacity
              style={styles.tool}
              onPress={() =>
                Alert.alert("Clear watch history?", "Suggestions and mixes start over.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Clear", style: "destructive", onPress: clear },
                ])
              }
              accessibilityRole="button"
              accessibilityLabel="Clear watch history"
            >
              <Ionicons name="trash-outline" size={21} color={YT.text} />
            </TouchableOpacity>
          ) : null}
        </View>
        </View>
      }
      ListEmptyComponent={
        <Text style={styles.empty}>
          {paused ? "Watch history is paused." : "Videos and Shorts you watch appear here."}
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  tools: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingBottom: 4 },
  chip: { height: 30, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1, borderColor: "#333", justifyContent: "center" },
  chipOn: { borderColor: YT.text },
  chipText: { color: YT.muted, fontSize: 13, fontWeight: "600" },
  tool: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  day: { color: YT.text, fontSize: 16, fontWeight: "700", paddingHorizontal: 12, paddingTop: 14, paddingBottom: 6 },
  remove: { width: 40, height: 40, alignItems: "center", justifyContent: "center", alignSelf: "center" },
  empty: { color: YT.muted, fontSize: 14, textAlign: "center", marginTop: 48 },
});
