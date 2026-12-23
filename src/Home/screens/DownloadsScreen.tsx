import React, { memo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import {
  ProgressBar,
  progressDetail,
  useDownloadSpeed,
} from "@/components/DownloadProgress";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useThemeStore } from "@/store/useThemeStore";
import {
  DownloadJob,
  isActiveDownload,
  useDownloadsStore,
} from "@/store/useDownloadsStore";
import { playDownloadedJob } from "@/lib/localPlayback";
import {
  cancelDownload,
  deleteDownload,
  formatBytes,
  retryDownload,
} from "@/services/downloadManager";

const badgeOf = (job: DownloadJob): { text: string; color: string } => {
  switch (job.status) {
    case "queued":
      return { text: "Queued", color: "#fbbf24" };
    case "downloading":
      return { text: "Downloading", color: "#fb7185" };
    case "merging":
      return { text: "Building video", color: "#38bdf8" };
    case "saving":
      return { text: "Saving", color: "#38bdf8" };
    case "completed":
      return { text: "Ready offline", color: "#22c55e" };
    case "cancelled":
      return { text: "Cancelled", color: "#9ca3af" };
    default:
      return { text: "Failed", color: "#f59e0b" };
  }
};

const JobRow = memo(function JobRow({
  job,
  onPlay,
}: {
  job: DownloadJob;
  onPlay: (job: DownloadJob) => void;
}) {
  const { primaryColor } = useThemeStore();
  const active = isActiveDownload(job.status);
  const badge = badgeOf(job);
  const speed = useDownloadSpeed(active ? job : undefined);
  const pct = Math.round(Math.max(0, Math.min(1, job.progress)) * 100);
  const canPlay = job.status === "completed" && !!job.fileUri;
  const canRetry =
    job.status === "error" || job.status === "cancelled" || active;
  const detail = active
    ? progressDetail(job, speed)
    : job.status === "completed"
      ? `${formatBytes(job.bytesTotal)} · ${job.storage === "custom" ? "Selected folder" : "App storage"}`
      : job.status === "error"
        ? job.error || "Tap retry to download it again."
        : "Tap retry to download it again.";

  const confirmDelete = () => {
    Alert.alert("Delete download", "Remove this file from your device?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deleteDownload(job.id),
      },
    ]);
  };

  const retry = async () => {
    const result = await retryDownload(job.id);
    if (!result.ok) {
      Alert.alert(
        "Cannot download",
        result.error || "Please try again later.",
      );
    }
  };

  return (
    <Animated.View
      layout={LinearTransition.duration(220)}
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(160)}
      style={[styles.row, active && { borderColor: `${primaryColor}55` }]}
    >
      <TouchableOpacity
        style={styles.thumb}
        activeOpacity={canPlay ? 0.75 : 1}
        onPress={() => canPlay && onPlay(job)}
      >
        {job.image ? (
          <Image
            source={{ uri: job.image }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={200}
          />
        ) : (
          <Ionicons name="film-outline" size={22} color="#555" />
        )}
        {canPlay && (
          <View style={styles.thumbPlay}>
            <Ionicons name="play" size={18} color="#fff" />
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {job.title}
        </Text>
        <View style={styles.badgeRow}>
          <View style={[styles.badgeDot, { backgroundColor: badge.color }]} />
          <Text style={[styles.badge, { color: badge.color }]}>{badge.text}</Text>
          {active && job.status !== "queued" && (
            <Text style={styles.pct}>{pct}%</Text>
          )}
        </View>
        {active && (
          <ProgressBar
            progress={job.progress}
            colors={[primaryColor, "#fbbf24"]}
            active={job.status !== "queued"}
          />
        )}
        <Text style={styles.detail} numberOfLines={2}>
          {detail}
        </Text>
      </View>

      <View style={styles.actions}>
        {canPlay && (
          <TouchableOpacity
            onPress={() => onPlay(job)}
            hitSlop={8}
            style={styles.actionBtn}
          >
            <Ionicons name="play-circle" size={26} color={primaryColor} />
          </TouchableOpacity>
        )}
        {canRetry && (
          <TouchableOpacity
            onPress={active ? () => cancelDownload(job.id) : retry}
            hitSlop={8}
            style={styles.actionBtn}
          >
            <Ionicons
              name={active ? "close" : "refresh"}
              size={22}
              color={active ? "#d4d4d4" : "#fbbf24"}
            />
          </TouchableOpacity>
        )}
        {!active && (
          <TouchableOpacity
            onPress={confirmDelete}
            hitSlop={8}
            style={styles.actionBtn}
          >
            <Ionicons name="trash-outline" size={20} color="#888" />
          </TouchableOpacity>
        )}
      </View>
    </Animated.View>
  );
});

export default function DownloadsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const jobs = useDownloadsStore((s) => s.jobs);
  const { primaryColor } = useThemeStore();

  const completed = jobs.filter((job) => job.status === "completed");
  const usedBytes = completed.reduce(
    (sum, job) => sum + (job.bytesTotal || 0),
    0,
  );

  const play = (job: DownloadJob) => {
    const result = playDownloadedJob(job);
    if (result.ok) {
      navigation.navigate("Player");
      return;
    }
    Alert.alert("File missing", result.error, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove entry",
        style: "destructive",
        onPress: () => void deleteDownload(job.id),
      },
    ]);
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 10 }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={10}
          style={styles.backBtn}
        >
          <Ionicons name="chevron-back" size={26} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Downloads</Text>
        <TouchableOpacity
          onPress={() => navigation.navigate("Preferences")}
          hitSlop={10}
          style={styles.backBtn}
        >
          <Ionicons name="options-outline" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      {jobs.length > 0 && (
        <View style={styles.summary}>
          <View>
            <Text style={styles.summaryValue}>{completed.length}</Text>
            <Text style={styles.summaryLabel}>
              {completed.length === 1 ? "downloaded title" : "downloaded titles"}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View>
            <Text style={styles.summaryValue}>{formatBytes(usedBytes)}</Text>
            <Text style={styles.summaryLabel}>used by downloads</Text>
          </View>
          <TouchableOpacity
            style={[styles.folderBtn, { borderColor: `${primaryColor}55` }]}
            onPress={() => navigation.navigate("Preferences")}
          >
            <Ionicons name="folder-outline" size={16} color={primaryColor} />
            <Text style={[styles.folderBtnText, { color: primaryColor }]}>
              Folder
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList showsHorizontalScrollIndicator={false}
        data={jobs}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <JobRow job={item} onPlay={play} />}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={
          jobs.length === 0 ? styles.emptyContainer : styles.list
        }
        ListHeaderComponent={
          jobs.length > 0 ? (
            <View style={styles.limitNote}>
              <Ionicons
                name="information-circle-outline"
                size={16}
                color="#777"
              />
              <Text style={styles.limitText}>
                Protected (DRM/AES) and live streams cannot be saved. Up to two
                downloads run at the same time.
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          <View style={styles.emptyWrap}>
            <Ionicons name="download-outline" size={48} color="#333" />
            <Text style={styles.emptyText}>The lair is empty</Text>
            <Text style={styles.emptyHint}>
              Tap the download icon on a movie or episode to bring it home for offline
              playback.
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  backBtn: { padding: 4, width: 34 },
  headerTitle: { color: "#fff", fontSize: 18, fontWeight: "800" },

  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#222",
    backgroundColor: "#0c0c0c",
  },
  summaryValue: { color: "#fff", fontSize: 16, fontWeight: "800" },
  summaryLabel: { color: "#777", fontSize: 11, marginTop: 2 },
  summaryDivider: { width: 1, height: 28, backgroundColor: "#222" },
  folderBtn: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  folderBtnText: { fontSize: 12, fontWeight: "700" },

  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  emptyContainer: { flexGrow: 1, justifyContent: "center" },
  emptyWrap: { alignItems: "center", paddingHorizontal: 40, gap: 10 },
  emptyText: { color: "#888", fontSize: 16, fontWeight: "700" },
  emptyHint: { color: "#555", fontSize: 13, textAlign: "center", lineHeight: 19 },

  limitNote: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    paddingHorizontal: 4,
    marginBottom: 4,
  },
  limitText: { flex: 1, color: "#777", fontSize: 11.5, lineHeight: 16 },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#0a0a0a",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#1a1a1a",
    padding: 10,
  },
  thumb: {
    width: 84,
    height: 52,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#1a1a1a",
    alignItems: "center",
    justifyContent: "center",
  },
  thumbPlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, gap: 4 },
  title: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badge: { fontSize: 11.5, fontWeight: "800" },
  pct: { marginLeft: "auto", color: "#fff", fontSize: 13, fontWeight: "800" },
  detail: { color: "#8a8a8a", fontSize: 11.5, lineHeight: 16 },
  actions: { flexDirection: "row", alignItems: "center", gap: 2 },
  actionBtn: { padding: 6 },
});
