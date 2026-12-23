import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { showFooter, useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import {
  cancelDownload,
  deleteDownload,
  formatBytes,
  retryDownload,
} from "@/services/downloadManager";
import { downloadFileExists } from "@/lib/localPlayback";
import {
  isActiveDownload,
  useDownloadsStore,
  type DownloadJob,
} from "@/store/useDownloadsStore";
import { useYtLibraryStore } from "../store";
import { YT } from "../theme";
import type { YtVideo } from "../types";
import { notify } from "../utils";
import { openVideo, useYtUiStore } from "../playerStore";
import { useAutoPlaylists } from "../playlists";
import { ProgressBar } from "@/components/DownloadProgress";
import HistoryList from "../components/HistoryList";
import { PlaylistCard } from "../components/PlaylistCard";
import VideoRow from "../components/VideoRow";

type Tab = "saved" | "history" | "playlists" | "downloads";
const TABS: { key: Tab; label: string }[] = [
  { key: "saved", label: "Saved" },
  { key: "history", label: "History" },
  { key: "playlists", label: "Playlists" },
  { key: "downloads", label: "Downloads" },
];

// Download progress is stored as 0..1.
const percent = (job: DownloadJob) =>
  Math.max(0, Math.min(100, Math.round((job.progress || 0) * 100)));

const jobToVideo = (job: DownloadJob): YtVideo => ({
  id: job.id,
  title: job.title,
  link: job.link,
  image: job.image || "",
  channelName: "",
  views: "",
  publishedTime: "",
  duration: "",
  aspectRatio: 16 / 9,
  isShort: false,
  isLive: false,
});

export default function YtWatchlistScreen() {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>(route.params?.tab ?? "saved");
  const historyFilter = route.params?.filter;
  // Opened from the history buttons on Home and Shorts.
  useEffect(() => {
    if (!route.params?.tab) return;
    setTab(route.params.tab);
    navigation.setParams({ tab: undefined });
  }, [route.params?.tab, navigation]);
  const playlists = useAutoPlaylists();
  const footerScroll = useFooterScroll();
  const footerSpace = useFooterSpace();
  // The new list starts at its top, where the footer belongs.
  useEffect(showFooter, [tab]);

  const saved = useYtLibraryStore((s) => s.saved);
  const removeSaved = useYtLibraryStore((s) => s.removeSaved);
  const jobs = useDownloadsStore((s) => s.jobs);

  const ytJobs = useMemo(
    () =>
      jobs
        .filter((j) => j.providerId === "youtube")
        .sort((a, b) => b.createdAt - a.createdAt),
    [jobs],
  );
  const jobFor = useCallback(
    (link: string) => ytJobs.find((j) => j.link === link),
    [ytJobs],
  );

  const play = useCallback(
    (video: YtVideo) => {
      const job = jobFor(video.link);
      if (job?.status === "completed" && downloadFileExists(job) && job.fileUri) {
        openVideo(video, { localUri: job.fileUri });
      } else if (video.isShort) {
        navigation.navigate("Shorts", { items: [video], startIndex: 0 });
      } else {
        openVideo(video);
      }
    },
    [jobFor, navigation],
  );

  const playJob = useCallback(
    (job: DownloadJob) => {
      if (job.status !== "completed") return;
      if (!downloadFileExists(job) || !job.fileUri) {
        notify("The downloaded file is no longer on this device.");
        return;
      }
      openVideo(jobToVideo(job), { localUri: job.fileUri });
    },
    [],
  );

  // Opens the quality picker; the sheet starts the download.
  const download = (video: YtVideo) => useYtUiStore.getState().openDownload(video);

  const confirmDelete = (job: DownloadJob) =>
    Alert.alert("Delete download?", job.title, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => deleteDownload(job.id) },
    ]);

  const statusFor = (job?: DownloadJob) => {
    if (!job) return { text: "Saved", color: YT.muted };
    if (job.status === "completed") {
      return { text: `Downloaded${job.bytesTotal ? ` · ${formatBytes(job.bytesTotal)}` : ""}`, color: YT.green };
    }
    if (isActiveDownload(job.status)) {
      return { text: `Downloading · ${percent(job)}%`, color: YT.blue };
    }
    if (job.status === "error") return { text: "Download failed", color: YT.red };
    return { text: "Saved", color: YT.muted };
  };

  // Title and tabs scroll away with every list, under the status bar.
  const head = (
    <View style={{ paddingTop: insets.top }}>
      <View style={styles.header}>
        <Text style={styles.title}>Watchlist</Text>
      </View>

      <View style={styles.tabs}>
        {TABS.map(({ key: t, label }) => {
          const active = tab === t;
          return (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      {tab === "history" ? (
        <HistoryList key={historyFilter ?? "all"} initialFilter={historyFilter} onPlay={play} header={head} />
      ) : tab === "playlists" ? (
        <FlatList
          key="playlists"
          data={playlists}
          keyExtractor={(l) => l.key}
          numColumns={2}
          showsVerticalScrollIndicator={false}
          columnWrapperStyle={styles.columns}
          {...footerScroll}
          ListHeaderComponent={head}
          contentContainerStyle={{ paddingBottom: footerSpace, gap: 20 }}
          renderItem={({ item }) => <PlaylistCard playlist={item} width={(width - 36) / 2} />}
          ListEmptyComponent={
            <Text style={styles.empty}>Playlists made from what you watch, like and save appear here.</Text>
          }
        />
      ) : tab === "saved" ? (
        <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          data={saved}
          keyExtractor={(v) => v.id}
          ListEmptyComponent={
            <Text style={styles.empty}>Videos you save appear here.</Text>
          }
          renderItem={({ item }) => {
            const job = jobFor(item.link);
            const status = statusFor(job);
            const downloaded = job?.status === "completed";
            const busy = !!job && isActiveDownload(job.status);
            return (
              <VideoRow
                video={item}
                onPress={play}
                statusLine={
                  <Text style={{ color: status.color, fontSize: 12, lineHeight: 16 }}>
                    {status.text}
                  </Text>
                }
                right={
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      accessibilityLabel={downloaded ? "Downloaded" : "Download"}
                      disabled={downloaded || busy}
                      onPress={() => download(item)}
                    >
                      <Ionicons
                        name={downloaded ? "checkmark-circle" : "download-outline"}
                        size={22}
                        color={downloaded ? YT.green : busy ? YT.muted : YT.text}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.iconBtn}
                      accessibilityLabel="Remove from Watchlist"
                      onPress={() => removeSaved(item.id)}
                    >
                      <Ionicons name="close" size={22} color={YT.muted} />
                    </TouchableOpacity>
                  </View>
                }
              />
            );
          }}
          {...footerScroll}
          ListHeaderComponent={head}
          contentContainerStyle={{ paddingBottom: footerSpace }}
        />
      ) : (
        <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          data={ytJobs}
          keyExtractor={(j) => j.id}
          ListEmptyComponent={
            <Text style={styles.empty}>Downloaded videos appear here.</Text>
          }
          renderItem={({ item: job }) => {
            const status = statusFor(job);
            const active = isActiveDownload(job.status);
            return (
              <View>
                <VideoRow
                  video={jobToVideo(job)}
                  onPress={() => playJob(job)}
                  statusLine={
                    <Text style={{ color: status.color, fontSize: 12, lineHeight: 16 }}>
                      {status.text}
                    </Text>
                  }
                  right={
                    <View style={styles.actions}>
                      {job.status === "error" || job.status === "cancelled" ? (
                        <TouchableOpacity
                          style={styles.iconBtn}
                          accessibilityLabel="Retry download"
                          onPress={() => retryDownload(job.id)}
                        >
                          <Ionicons name="refresh" size={22} color={YT.text} />
                        </TouchableOpacity>
                      ) : null}
                      <TouchableOpacity
                        style={styles.iconBtn}
                        accessibilityLabel={active ? "Cancel download" : "Delete download"}
                        onPress={() => (active ? cancelDownload(job.id) : confirmDelete(job))}
                      >
                        <Ionicons name={active ? "close" : "trash-outline"} size={22} color={YT.text} />
                      </TouchableOpacity>
                    </View>
                  }
                />
                {active ? (
                  <View style={styles.track}>
                    <ProgressBar progress={job.progress || 0} colors={[YT.red, "#ff8a3d"]} />
                  </View>
                ) : null}
              </View>
            );
          }}
          {...footerScroll}
          ListHeaderComponent={head}
          contentContainerStyle={{ paddingBottom: footerSpace }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: YT.bg },
  header: { height: 56, justifyContent: "center", paddingHorizontal: 16 },
  title: { color: YT.text, fontSize: 20, fontWeight: "700" },
  tabs: { height: 48, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12 },
  chip: { height: 32, paddingHorizontal: 13, borderRadius: 8, backgroundColor: YT.surface, justifyContent: "center" },
  chipActive: { backgroundColor: YT.text },
  chipText: { color: YT.text, fontSize: 14, fontWeight: "500" },
  chipTextActive: { color: YT.bg },
  empty: { color: YT.muted, fontSize: 14, textAlign: "center", marginTop: 48 },
  actions: { justifyContent: "center" },
  iconBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  track: { marginHorizontal: 12, marginBottom: 8 },
  columns: { gap: 12, paddingHorizontal: 12 },
});
