import React from "react";
import { Alert, Text, TouchableOpacity, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  cancelDownload,
  deleteDownload,
  retryDownload,
  formatBytes,
  startDownload,
} from "@/services/downloadManager";
import { ProgressRing } from "@/components/DownloadProgress";
import { useThemeStore } from "@/store/useThemeStore";
import {
  isActiveDownload,
  useDownloadsStore,
} from "@/store/useDownloadsStore";
import type { PlayableStream } from "@/lib/streams";

/** `sourceLink`: the page the stream came from, when it is not the job link. */
export type PickedDownload = PlayableStream & { sourceLink?: string };

type Props = {
  link: string;
  title: string;
  providerId: string;
  type?: string;
  image?: string;
  size?: number;
  color?: string;
  label?: string;
  /** When set, new downloads ask this hook to pick a stream first. */
  resolveDownloadStream?: () => Promise<PickedDownload | null>;
};

export default function DownloadButton({
  link,
  title,
  providerId,
  type,
  image,
  size = 22,
  color = "#F2F2F2",
  label,
  resolveDownloadStream,
}: Props) {
  const job = useDownloadsStore((s) => s.jobs.find((j) => j.id === link));
  const active = !!job && isActiveDownload(job.status);
  const pct = Math.round((job?.progress || 0) * 100);
  const { primaryColor } = useThemeStore();

  const begin = async () => {
    let stream: PickedDownload | undefined;
    if (resolveDownloadStream) {
      try {
        const picked = await resolveDownloadStream();
        if (!picked) return;
        stream = picked;
      } catch (error: any) {
        Alert.alert(
          "Download unavailable",
          error?.message || "Could not load the available qualities.",
        );
        return;
      }
    }
    const result = await startDownload({
      link,
      title,
      providerId,
      type,
      image,
      stream,
      sourceLink: stream?.sourceLink,
    });
    if (!result.ok) {
      Alert.alert(
        "Download unavailable",
        result.error || "This title cannot be downloaded right now.",
      );
    }
  };

  const confirmDelete = () => {
    Alert.alert("Delete download", "Remove this file from your device?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deleteDownload(link),
      },
    ]);
  };

  const onPress = () => {
    if (active) {
      cancelDownload(link);
      return;
    }
    if (job?.status === "completed") {
      Alert.alert(
        "Already downloaded",
        "This title is available in your Downloads. Long-press to delete it.",
      );
      return;
    }
    if (job?.status === "error") {
      Alert.alert("Download failed", job.error || "Unknown error", [
        { text: "Close", style: "cancel" },
        {
          text: "Retry",
          onPress: () => {
            void retryDownload(link).then((result) => {
              if (!result.ok) {
                Alert.alert(
                  "Cannot retry",
                  result.error || "Please try again later.",
                );
              }
            });
          },
        },
      ]);
      return;
    }
    void begin();
  };

  const onLongPress = () => {
    if (job?.status === "completed") confirmDelete();
  };

  const status = job?.status;
  const ringSize = label ? size + 4 : size + 10;
  // The server may not say how big the file is; the ring then spins.
  const unknown = status === "queued" || status === "saving" || (active && pct <= 0);
  const labelText = active
    ? status === "queued"
      ? "Queued"
      : status === "saving"
        ? "Saving"
        : pct > 0
          ? `${pct}%`
          : job?.bytesReceived
            ? formatBytes(job.bytesReceived)
            : "Starting"
    : status === "completed"
      ? "Downloaded"
      : status === "error" || status === "cancelled"
        ? "Retry"
        : label;
  const tint = active
    ? primaryColor
    : status === "completed"
      ? "#22c55e"
      : status === "error"
        ? "#f59e0b"
        : color;

  let icon: React.ReactNode;
  if (active) {
    icon = (
      <ProgressRing
        progress={job?.progress || 0}
        size={ringSize}
        color={primaryColor}
        indeterminate={unknown}
      >
        {!label && !unknown ? (
          <Text style={styles.percent}>{pct}</Text>
        ) : (
          <View style={[styles.stop, { backgroundColor: "#fff" }]} />
        )}
      </ProgressRing>
    );
  } else if (label) {
    icon = (
      <Ionicons
        name={
          status === "completed"
            ? "checkmark-circle"
            : status === "error" || status === "cancelled"
              ? "refresh"
              : "download-outline"
        }
        size={size}
        color={tint}
      />
    );
  } else {
    icon = (
      <View
        style={[
          styles.circle,
          { width: ringSize, height: ringSize, borderRadius: ringSize / 2 },
          status === "completed" && styles.circleDone,
          status === "error" && styles.circleRetry,
        ]}
      >
        <Ionicons
          name={
            status === "completed"
              ? "checkmark"
              : status === "error" || status === "cancelled"
                ? "refresh"
                : "arrow-down"
          }
          size={Math.round(ringSize * 0.58)}
          color={status === "completed" ? "#22c55e" : status === "error" ? "#f59e0b" : "#e5e5e5"}
        />
      </View>
    );
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.7}
      hitSlop={label ? undefined : 6}
      accessibilityRole="button"
      accessibilityLabel={active ? `Cancel download, ${pct}%` : labelText || "Download"}
      style={label ? styles.stack : undefined}
    >
      {icon}
      {!!label && !!labelText && (
        <Text style={[styles.label, { color: tint }]}>{labelText}</Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  stack: { alignItems: "center", minWidth: 64 },
  label: { fontSize: 12, marginTop: 6 },
  percent: { color: "#fff", fontSize: 10, fontWeight: "800" },
  stop: { width: 8, height: 8, borderRadius: 2 },
  circle: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  circleDone: { backgroundColor: "rgba(34,197,94,0.16)" },
  circleRetry: { backgroundColor: "rgba(245,158,11,0.16)" },
});
