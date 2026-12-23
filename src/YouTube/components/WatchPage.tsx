import React, { memo, useState } from "react";
import { ActivityIndicator, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useYtLikesStore } from "../history";
import { useYtComments } from "../hooks";
import { useYtUiStore, type YtQueue } from "../playerStore";
import { useYtLibraryStore, useYtSubsStore } from "../store";
import { YT } from "../theme";
import type { YtVideo, YtWatch } from "../types";
import { notify, shareVideo } from "../utils";
import { QueueRows, useQueueOf } from "./FullscreenPanels";
import { FeedSkeleton } from "./Skeletons";
import VideoCard from "./VideoCard";
import YtSheet from "./YtSheet";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function Glyph({
  icon,
  label,
  onPress,
  active,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  return (
    <TouchableOpacity
      style={styles.glyph}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
    >
      <Ionicons name={icon} size={24} color={active ? YT.blue : YT.text} />
    </TouchableOpacity>
  );
}

const useLiked = (video: YtVideo) => {
  const liked = useYtLikesStore((s) => s.liked.some((v) => v.id === video.id));
  const toggle = useYtLikesStore((s) => s.toggle);
  return [liked, () => toggle(video)] as const;
};

/** The buttons under the seek bar in fullscreen. */
export function FullscreenRow({
  video,
  next,
  onComments,
  onQueue,
  onMore,
}: {
  video: YtVideo;
  next?: YtVideo;
  onComments: () => void;
  onQueue: () => void;
  onMore: () => void;
}) {
  const [liked, toggleLiked] = useLiked(video);
  const saved = useYtLibraryStore((s) => s.saved.some((v) => v.id === video.id));
  const toggleSaved = useYtLibraryStore((s) => s.toggleSaved);
  return (
    <View style={styles.fsRow}>
      <View style={styles.fsActions}>
        <Glyph icon={liked ? "thumbs-up" : "thumbs-up-outline"} label="Like" onPress={toggleLiked} />
        <Glyph icon="chatbox-ellipses-outline" label="Comments" onPress={onComments} />
        <Glyph icon="list" label="Playlist" onPress={onQueue} />
        <Glyph
          icon={saved ? "bookmark" : "bookmark-outline"}
          label="Save"
          onPress={() => notify(toggleSaved(video) ? "Saved to Watchlist" : "Removed from Watchlist")}
        />
        <Glyph icon="arrow-redo-outline" label="Share" onPress={() => shareVideo(video)} />
      </View>
      {next ? (
        <TouchableOpacity style={styles.more} onPress={onMore} accessibilityLabel="More videos">
          <Text style={styles.moreText}>More videos</Text>
          <Image source={{ uri: next.image }} style={styles.moreThumb} contentFit="cover" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

/** The playlist being played, or a mix for this video. Folded to one line. */
function QueuePanel({
  video,
  queue: given,
  onPlay,
}: {
  video: YtVideo;
  queue?: YtQueue;
  onPlay: (video: YtVideo, queue: YtQueue) => void;
}) {
  const [open, setOpen] = useState(false);
  const { queue, isLoading } = useQueueOf(video, given, open);
  const index = queue ? queue.videos.findIndex((v) => v.id === video.id) : -1;
  const next = queue?.videos[index + 1];
  return (
    <View style={styles.queue}>
      <TouchableOpacity
        style={styles.queueHead}
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Playlist"
      >
        <Ionicons name="list" size={22} color={YT.text} />
        <View style={{ flex: 1 }}>
          <Text style={styles.queueTitle} numberOfLines={1}>
            {given ? given.title : "Playlist"}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {queue
              ? `${index + 1}/${queue.videos.length}${next ? `  ·  Next: ${next.title}` : ""}`
              : "A mix made from this video"}
          </Text>
        </View>
        {open && isLoading ? (
          <ActivityIndicator size="small" color={YT.muted} />
        ) : (
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={22} color={YT.text} />
        )}
      </TouchableOpacity>
      {open && queue ? (
        queue.videos.length > 1 ? (
          <QueueRows queue={queue} currentId={video.id} onPlay={onPlay} height={312} />
        ) : (
          <Text style={[styles.meta, { padding: 14 }]}>There is no playlist for this video.</Text>
        )
      ) : null}
    </View>
  );
}

type Props = {
  video: YtVideo;
  localUri?: string;
  details?: YtWatch;
  loading: boolean;
  /** The video plays, so the network is free for the rest of the page. */
  ready: boolean;
  related: YtVideo[];
  queue?: YtQueue;
  onPlay: (video: YtVideo, queue?: YtQueue) => void;
  onComments: () => void;
};

/** Everything under the video: title, channel, actions, comments, related. */
function WatchPage({ video, localUri, details, loading, ready, related, queue, onPlay, onComments }: Props) {
  const insets = useSafeAreaInsets();
  const openMenu = useYtUiStore((s) => s.openMenu);
  const openDownload = useYtUiStore((s) => s.openDownload);
  const [infoOpen, setInfoOpen] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [liked, toggleLiked] = useLiked(video);
  const subscribed = useYtSubsStore((s) => !!video.channelName && s.channels.includes(video.channelName));
  const toggleSub = useYtSubsStore((s) => s.toggle);
  const comments = useYtComments(video.link, undefined, !localUri && ready && !loading);
  const count = comments.data?.pages[0]?.count;
  const first = comments.data?.pages[0]?.comments[0];
  const likes = details?.likes;

  const header = (
    <View>
      <TouchableOpacity activeOpacity={0.85} onPress={() => setInfoOpen(true)} style={styles.block}>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.meta} numberOfLines={1}>
            {[video.views, video.publishedTime, likes ? `${likes} likes` : ""].filter(Boolean).join("  ")}
          </Text>
          <Text style={styles.moreLink}>  ...more</Text>
        </View>
      </TouchableOpacity>

      {video.channelName ? (
        <View style={styles.channelRow}>
          {video.channelAvatar ? (
            <Image source={{ uri: video.channelAvatar }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Ionicons name="person" size={20} color={YT.muted} />
            </View>
          )}
          <Text style={styles.channel} numberOfLines={1}>
            {video.channelName}
          </Text>
          <TouchableOpacity
            style={[styles.subscribe, subscribed && styles.subscribed]}
            onPress={() =>
              notify(toggleSub(video.channelName) ? `Subscribed to ${video.channelName}` : "Unsubscribed")
            }
            accessibilityRole="button"
          >
            <Text style={[styles.subscribeText, subscribed && { color: YT.text }]}>
              {subscribed ? "Subscribed" : "Subscribe"}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Glyph
          icon={liked ? "thumbs-up" : "thumbs-up-outline"}
          label="Like"
          active={liked}
          onPress={() => {
            toggleLiked();
            setDisliked(false);
          }}
        />
        <Glyph
          icon={disliked ? "thumbs-down" : "thumbs-down-outline"}
          label="Dislike"
          active={disliked}
          onPress={() => {
            if (liked) toggleLiked();
            setDisliked((v) => !v);
          }}
        />
        <Glyph icon="arrow-redo-outline" label="Share" onPress={() => shareVideo(video)} />
        {!localUri ? (
          <Glyph icon="download-outline" label="Download" onPress={() => openDownload(video)} />
        ) : null}
        <Glyph icon="ellipsis-horizontal" label="More" onPress={() => openMenu(video)} />
      </View>

      {queue || !localUri ? <QueuePanel video={video} queue={queue} onPlay={onPlay} /> : null}

      {!localUri ? (
        <TouchableOpacity style={styles.commentsCard} activeOpacity={0.8} onPress={onComments}>
          <Text style={styles.commentsHead}>
            Comments{count ? <Text style={styles.commentsCount}>  {count}</Text> : null}
          </Text>
          {first ? (
            <View style={styles.preview}>
              {first.authorAvatar ? (
                <Image source={{ uri: first.authorAvatar }} style={styles.previewAvatar} />
              ) : (
                <View style={[styles.previewAvatar, styles.avatarFallback]} />
              )}
              <Text style={styles.commentPreview} numberOfLines={2}>
                {first.text}
              </Text>
            </View>
          ) : comments.isError || comments.isSuccess ? (
            <Text style={styles.commentPreview}>Tap to view comments</Text>
          ) : (
            <View style={styles.skeletonLine} />
          )}
        </TouchableOpacity>
      ) : null}

      {loading ? <FeedSkeleton count={2} /> : null}
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={localUri ? [] : related}
        keyExtractor={(v) => v.id}
        ListHeaderComponent={header}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => <VideoCard video={item} onPress={(v) => onPlay(v)} onMenu={openMenu} />}
        initialNumToRender={3}
        maxToRenderPerBatch={4}
        windowSize={7}
        ListEmptyComponent={
          localUri || loading ? null : <Text style={styles.none}>No related videos found.</Text>
        }
        ListFooterComponent={<View style={{ height: insets.bottom + 24 }} />}
      />
      <YtSheet visible={infoOpen} onClose={() => setInfoOpen(false)} title="Description" heightRatio={0.66}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 16, gap: 10 }}>
          <Text style={styles.infoTitle}>{video.title}</Text>
          <Text style={styles.meta}>
            {[likes ? `${likes} likes` : "", video.views, video.publishedTime].filter(Boolean).join("  ·  ")}
          </Text>
          <Text style={styles.infoBody} selectable>
            {details?.description || "No description."}
          </Text>
        </ScrollView>
      </YtSheet>
    </View>
  );
}

export default memo(WatchPage);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: YT.bg },
  block: { paddingHorizontal: 12, paddingTop: 12 },
  title: { color: YT.text, fontSize: 18, lineHeight: 24, fontWeight: "700" },
  metaRow: { flexDirection: "row", alignItems: "center", paddingTop: 4 },
  meta: { flexShrink: 1, color: YT.muted, fontSize: 13 },
  moreLink: { color: YT.text, fontSize: 13, fontWeight: "600" },
  channelRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingTop: 14 },
  channel: { flex: 1, color: YT.text, fontSize: 15, fontWeight: "600" },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: YT.surface },
  avatarFallback: { alignItems: "center", justifyContent: "center", backgroundColor: "#3a3a3a" },
  subscribe: { height: 36, paddingHorizontal: 16, borderRadius: 18, backgroundColor: "#f1f1f1", alignItems: "center", justifyContent: "center" },
  subscribed: { backgroundColor: YT.surface },
  subscribeText: { color: "#0f0f0f", fontSize: 14, fontWeight: "600" },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 12, marginTop: 14, paddingHorizontal: 14, borderRadius: 22, backgroundColor: YT.surfaceAlt },
  glyph: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  queue: { marginHorizontal: 12, marginTop: 12, borderRadius: 12, backgroundColor: YT.surface, overflow: "hidden" },
  queueHead: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  queueTitle: { color: YT.text, fontSize: 15, fontWeight: "700" },
  commentsCard: { marginHorizontal: 12, marginTop: 12, marginBottom: 14, padding: 12, borderRadius: 12, backgroundColor: YT.surfaceAlt, gap: 8 },
  commentsHead: { color: YT.text, fontSize: 15, fontWeight: "600" },
  commentsCount: { color: YT.muted, fontSize: 13, fontWeight: "400" },
  preview: { flexDirection: "row", alignItems: "center", gap: 10 },
  previewAvatar: { width: 26, height: 26, borderRadius: 13 },
  commentPreview: { flex: 1, color: YT.text, fontSize: 13, lineHeight: 18 },
  skeletonLine: { height: 12, width: "70%", borderRadius: 4, backgroundColor: "#2a2a2a", marginVertical: 7 },
  none: { color: YT.muted, fontSize: 13, paddingHorizontal: 12 },
  infoTitle: { color: YT.text, fontSize: 17, fontWeight: "700", lineHeight: 23 },
  infoBody: { color: YT.text, fontSize: 14, lineHeight: 20 },
  fsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fsActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  more: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "rgba(255,255,255,0.14)", borderRadius: 10, paddingVertical: 4, paddingLeft: 12, paddingRight: 4 },
  moreText: { color: "#fff", fontSize: 14, fontWeight: "600" },
  moreThumb: { width: 64, height: 36, borderRadius: 6 },
});
