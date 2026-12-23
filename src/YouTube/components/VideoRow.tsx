import React, { memo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { YT } from "../theme";
import Thumb from "./Thumb";
import type { YtVideo } from "../types";

export const ROW_THUMB_W = 168;
export const ROW_THUMB_H = 94;

type Props = {
  video: YtVideo;
  onPress: (video: YtVideo) => void;
  /** Optional trailing control, e.g. a download or remove button. */
  right?: React.ReactNode;
  /** Replaces the "views · time" line, e.g. with a download status. */
  statusLine?: React.ReactNode;
  /** 0..1 watched, drawn as a red line on the thumbnail. */
  progress?: number;
};

/** Thumbnail 16:9 on the left, title / channel / views on the right. */
function VideoRow({ video, onPress, right, statusLine, progress = 0 }: Props) {
  const meta = [video.views, video.publishedTime].filter(Boolean).join(" · ");
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onPress(video)}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={video.title}
    >
      <View style={styles.thumbWrap}>
        <Thumb uri={video.image} style={styles.thumb} />
        {video.isLive ? (
          <View style={[styles.badge, styles.live]}>
            <Text style={styles.badgeText}>LIVE</Text>
          </View>
        ) : video.duration ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{video.duration}</Text>
          </View>
        ) : null}
        {video.isShort ? (
          <View style={styles.short}>
            <Ionicons name="film" size={12} color="#fff" />
          </View>
        ) : null}
        {progress > 0.01 ? (
          <View style={styles.watched}>
            <View style={[styles.watchedFill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
        ) : null}
      </View>
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        {video.channelName ? (
          <Text style={styles.sub} numberOfLines={1}>
            {video.channelName}
          </Text>
        ) : null}
        {statusLine ??
          (meta ? (
            <Text style={styles.sub} numberOfLines={1}>
              {meta}
            </Text>
          ) : null)}
      </View>
      {right}
    </TouchableOpacity>
  );
}

export default memo(VideoRow);

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingVertical: 8 },
  thumbWrap: {
    width: ROW_THUMB_W,
    height: ROW_THUMB_H,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: YT.surface,
  },
  thumb: { width: "100%", height: "100%" },
  badge: {
    position: "absolute",
    right: 4,
    bottom: 4,
    backgroundColor: "rgba(0,0,0,0.8)",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  live: { backgroundColor: YT.red },
  short: { position: "absolute", left: 5, top: 5, borderRadius: 4, padding: 3, backgroundColor: "rgba(0,0,0,0.7)" },
  watched: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, backgroundColor: "rgba(255,255,255,0.35)" },
  watchedFill: { height: 3, backgroundColor: "#ff0033" },
  badgeText: { color: "#fff", fontSize: 11, fontWeight: "600" },
  info: { flex: 1, minWidth: 0, gap: 2 },
  title: { color: YT.text, fontSize: 14, fontWeight: "500", lineHeight: 18 },
  sub: { color: YT.muted, fontSize: 12, lineHeight: 16 },
});
