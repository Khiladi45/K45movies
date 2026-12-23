import React, { memo, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileAvatar from "@/components/ProfileAvatar";
import { useProfileStore } from "@/store/useProfileStore";
import { useYtLocalCommentsStore } from "../history";
import { useYtComments } from "../hooks";
import { YT } from "../theme";
import type { YtComment } from "../types";
import { notify } from "../utils";

const PANEL = "#212121";
const LINE = "#3d3d3d";
const TIME = /\b(?:\d{1,2}:)?\d{1,2}:\d{2}\b/;
const NONE: never[] = [];

const toSeconds = (clock: string) =>
  clock.split(":").reduce((total, part) => total * 60 + Number(part), 0);

function Avatar({ uri, name, size = 34 }: { uri?: string; name: string; size?: number }) {
  const shape = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={{ uri }} style={shape} contentFit="cover" />
  ) : (
    <View style={[shape, styles.avatarFallback]}>
      <Text style={styles.avatarText}>{(name.replace("@", "")[0] || "?").toUpperCase()}</Text>
    </View>
  );
}

/** Comment text; moments like 1:23 jump to that point of the video. */
function Body({ text, onSeek }: { text: string; onSeek?: (seconds: number) => void }) {
  const [full, setFull] = useState(false);
  const parts = onSeek ? text.split(new RegExp(`(${TIME.source})`)) : [text];
  const long = text.length > 220 || text.split("\n").length > 4;
  return (
    <View>
      <Text style={styles.text} numberOfLines={full || !long ? undefined : 4}>
        {parts.map((part, i) =>
          onSeek && i % 2 === 1 ? (
            <Text key={i} style={styles.link} onPress={() => onSeek(toSeconds(part))}>
              {part}
            </Text>
          ) : (
            part
          ),
        )}
      </Text>
      {long && !full ? (
        <Text style={styles.readMore} onPress={() => setFull(true)}>
          Read more
        </Text>
      ) : null}
    </View>
  );
}

const Row = memo(function Row({
  link,
  comment,
  isReply,
  onSeek,
}: {
  link: string;
  comment: YtComment;
  isReply?: boolean;
  onSeek?: (seconds: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [vote, setVote] = useState(0);
  const replies = useYtComments(link, comment.replyToken, open && !!comment.replyToken);
  const items = replies.data?.pages.flatMap((p) => p.comments) ?? [];
  const count = String(comment.replyCount || "").replace(/[^\d.KMkm]/g, "");
  const hasReplies = !isReply && !!comment.replyToken && !!count && count !== "0";
  return (
    <View style={isReply ? styles.replyRow : styles.row}>
      {isReply ? <View style={styles.elbow} /> : null}
      {hasReplies ? <View style={styles.thread} /> : null}
      <View style={styles.line}>
        <Avatar uri={comment.authorAvatar} name={comment.author} size={isReply ? 24 : 34} />
        <View style={styles.body}>
          <Text style={styles.meta} numberOfLines={1}>
            {comment.author}
            {comment.publishedTime ? ` · ${comment.publishedTime}` : ""}
          </Text>
          <Body text={comment.text} onSeek={onSeek} />
          <View style={styles.foot}>
            <TouchableOpacity
              style={styles.vote}
              hitSlop={8}
              onPress={() => setVote((v) => (v === 1 ? 0 : 1))}
              accessibilityLabel="Like comment"
              accessibilityState={{ selected: vote === 1 }}
            >
              <Ionicons name={vote === 1 ? "thumbs-up" : "thumbs-up-outline"} size={16} color={YT.text} />
              <Text style={styles.footText}>{comment.likes || ""}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              hitSlop={8}
              onPress={() => setVote((v) => (v === -1 ? 0 : -1))}
              accessibilityLabel="Dislike comment"
              accessibilityState={{ selected: vote === -1 }}
            >
              <Ionicons name={vote === -1 ? "thumbs-down" : "thumbs-down-outline"} size={16} color={YT.text} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
      {hasReplies ? (
        <View>
          {open
            ? items.map((r, i) => <Row key={`${r.id}-${i}`} link={link} comment={r} isReply onSeek={onSeek} />)
            : null}
          <View style={styles.moreRow}>
            <View style={styles.elbowMore} />
            <TouchableOpacity
              style={styles.moreBtn}
              onPress={() => {
                if (!open) setOpen(true);
                else if (replies.hasNextPage) replies.fetchNextPage();
                else setOpen(false);
              }}
              accessibilityRole="button"
            >
              {open && (replies.isLoading || replies.isFetchingNextPage) ? (
                <ActivityIndicator color={YT.muted} size="small" />
              ) : (
                <>
                  <Text style={styles.moreText}>
                    {!open
                      ? `${count} ${count === "1" ? "reply" : "replies"}`
                      : replies.hasNextPage
                        ? "Show more replies"
                        : "Hide replies"}
                  </Text>
                  <Ionicons
                    name={open && !replies.hasNextPage ? "chevron-up" : "chevron-down"}
                    size={16}
                    color={YT.text}
                  />
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
});

type Props = {
  visible: boolean;
  onClose: () => void;
  link: string;
  videoId: string;
  onSeek?: (seconds: number) => void;
  /** Beside the video in fullscreen: its parent moves it. */
  docked?: boolean;
};

/**
 * Comments as a full-width panel that fills its parent: everything under the
 * video on the video page, the lower part of the screen in Shorts. The video
 * keeps playing above it. Drag the header down to close.
 */
export default function CommentsPanel({ visible, onClose, link, videoId, onSeek, docked }: Props) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [height, setHeight] = useState(700);
  const slide = useSharedValue(docked ? 0 : 1);
  const [filter, setFilter] = useState("Top");
  const [draft, setDraft] = useState("");
  const list = useRef<FlatList<YtComment>>(null);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      slide.value = withTiming(0, { duration: 300, easing: Easing.bezier(0.2, 0, 0, 1) });
    } else {
      slide.value = withTiming(1, { duration: 220, easing: Easing.in(Easing.cubic) }, (done) => {
        if (done) scheduleOnRN(setMounted, false);
      });
    }
  }, [visible, slide]);

  const base = useYtComments(link, undefined, mounted);
  const sorts = base.data?.pages[0]?.sorts ?? NONE;
  const newest = sorts.find((s: { label: string }) => /new/i.test(s.label))?.token;
  const sorted = useYtComments(link, newest, mounted && filter === "Newest" && !!newest);
  const q = filter === "Newest" && newest ? sorted : base;
  const loaded = q.data?.pages.flatMap((p) => p.comments) ?? [];
  const comments = filter === "Timed" ? loaded.filter((c) => TIME.test(c.text)) : loaded;
  const count = base.data?.pages[0]?.count;
  const filters = ["Top", ...(onSeek ? ["Timed"] : []), ...(newest ? ["Newest"] : [])];

  const mine = useYtLocalCommentsStore((s) => s.byVideo[videoId] ?? NONE);
  const add = useYtLocalCommentsStore((s) => s.add);
  const removeMine = useYtLocalCommentsStore((s) => s.remove);
  const profile = useProfileStore((s) => s.profiles.find((x) => x.id === s.activeProfileId));

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    add(videoId, text);
    setDraft("");
    list.current?.scrollToOffset({ offset: 0, animated: true });
    notify("Saved on this phone. Posting to YouTube needs a YouTube account");
  };

  const drag = Gesture.Pan()
    .enabled(!docked)
    .activeOffsetY(8)
    .onUpdate((e) => {
      slide.value = Math.max(0, e.translationY / height);
    })
    .onEnd((e) => {
      if (e.translationY > height * 0.25 || e.velocityY > 800) scheduleOnRN(onClose);
      else slide.value = withSpring(0, { damping: 24, stiffness: 240 });
    });

  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateY: slide.value * height }] }));

  if (!mounted) return null;

  return (
    <Animated.View
      style={[styles.panel, docked && styles.docked, panelStyle]}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
    >
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <GestureDetector gesture={drag}>
          <View collapsable={false}>
            {docked ? null : <View style={styles.grab} />}
            <View style={styles.head}>
              <Text style={styles.title}>
                Comments{count ? <Text style={styles.count}>  {count}</Text> : null}
              </Text>
              <TouchableOpacity onPress={onClose} hitSlop={12} accessibilityLabel="Close comments">
                <Ionicons name="close" size={26} color={YT.text} />
              </TouchableOpacity>
            </View>
          </View>
        </GestureDetector>
        <View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {filters.map((name) => {
              const on = name === filter;
              return (
                <TouchableOpacity
                  key={name}
                  style={[styles.chip, on && styles.chipOn]}
                  onPress={() => {
                    setFilter(name);
                    list.current?.scrollToOffset({ offset: 0, animated: false });
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                >
                  <Text style={[styles.chipText, on && { color: YT.bg }]}>{name}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <FlatList
          ref={list}
          style={{ flex: 1 }}
          data={comments}
          keyExtractor={(c, i) => `${c.id}-${i}`}
          renderItem={({ item }) => <Row link={link} comment={item} onSeek={onSeek} />}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={8}
          windowSize={7}
          onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
          onEndReachedThreshold={1}
          ListHeaderComponent={
            mine.length > 0 ? (
              <View>
                {mine.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={styles.row}
                    activeOpacity={0.8}
                    onLongPress={() =>
                      Alert.alert("Delete comment?", c.text, [
                        { text: "Cancel", style: "cancel" },
                        { text: "Delete", style: "destructive", onPress: () => removeMine(videoId, c.id) },
                      ])
                    }
                  >
                    <View style={styles.line}>
                      <ProfileAvatar uri={profile?.avatarUri || "preset:dragon"} size={34} />
                      <View style={styles.body}>
                        <Text style={styles.meta}>{profile?.name || "You"} · only on this phone</Text>
                        <Body text={c.text} onSeek={onSeek} />
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null
          }
          ListEmptyComponent={
            q.isLoading ? (
              <View style={{ padding: 16, gap: 20 }}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                    <View style={[styles.bone, { width: 34, height: 34, borderRadius: 17 }]} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <View style={[styles.bone, { width: "40%" }]} />
                      <View style={[styles.bone, { width: "90%" }]} />
                    </View>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>
                  {q.isError
                    ? "Couldn't load comments."
                    : filter === "Timed"
                      ? "No comments mention a moment of this video yet."
                      : "No comments yet."}
                </Text>
                {q.isError ? (
                  <TouchableOpacity style={styles.chip} onPress={() => q.refetch()}>
                    <Text style={styles.chipText}>Try again</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )
          }
          ListFooterComponent={
            q.isFetchingNextPage ? (
              <ActivityIndicator color={YT.muted} style={{ padding: 16 }} />
            ) : (
              <View style={{ height: 16 }} />
            )
          }
        />

        <View style={[styles.composer, docked && { backgroundColor: "#0f0f0f" }, { paddingBottom: insets.bottom + 8 }]}>
          <ProfileAvatar uri={profile?.avatarUri || "preset:dragon"} size={32} />
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Comment..."
            placeholderTextColor={YT.muted}
            multiline
            accessibilityLabel="Write a comment"
          />
          {draft.trim() ? (
            <TouchableOpacity onPress={send} hitSlop={8} accessibilityLabel="Save comment">
              <Ionicons name="send" size={22} color={YT.blue} />
            </TouchableOpacity>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    ...StyleSheet.absoluteFill,
    backgroundColor: PANEL,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    overflow: "hidden",
  },
  docked: { borderTopLeftRadius: 0, borderTopRightRadius: 0, backgroundColor: "#0f0f0f" },
  grab: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#6b6b6b", marginTop: 8 },
  head: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  title: { flex: 1, color: YT.text, fontSize: 19, fontWeight: "700" },
  count: { color: YT.muted, fontSize: 15, fontWeight: "400" },
  chips: { paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  chip: { height: 34, paddingHorizontal: 14, borderRadius: 9, backgroundColor: "#3a3a3a", justifyContent: "center" },
  chipOn: { backgroundColor: YT.text },
  chipText: { color: YT.text, fontSize: 14, fontWeight: "600" },
  row: { paddingHorizontal: 16, paddingVertical: 10 },
  line: { flexDirection: "row", gap: 12 },
  body: { flex: 1, gap: 4 },
  // The thread line runs down from the avatar and curves into every reply.
  thread: { position: "absolute", left: 32, top: 50, bottom: 38, width: 2, backgroundColor: LINE },
  replyRow: { paddingLeft: 46, paddingTop: 12 },
  elbow: { position: "absolute", left: 16, top: 8, width: 22, height: 18, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: LINE, borderBottomLeftRadius: 12 },
  moreRow: { paddingLeft: 46, height: 34, justifyContent: "center" },
  elbowMore: { position: "absolute", left: 16, top: -4, width: 22, height: 22, borderLeftWidth: 2, borderBottomWidth: 2, borderColor: LINE, borderBottomLeftRadius: 12 },
  moreBtn: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", height: 34 },
  moreText: { color: YT.text, fontSize: 13.5, fontWeight: "600" },
  avatarFallback: { backgroundColor: "#3a3a3a", alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  meta: { color: YT.muted, fontSize: 12.5 },
  text: { color: YT.text, fontSize: 14.5, lineHeight: 20 },
  link: { color: YT.blue },
  readMore: { color: YT.muted, fontSize: 13, fontWeight: "600", paddingTop: 2 },
  foot: { flexDirection: "row", alignItems: "center", gap: 22, paddingTop: 6 },
  vote: { flexDirection: "row", alignItems: "center", gap: 6, minWidth: 40 },
  footText: { color: YT.muted, fontSize: 12.5 },
  bone: { height: 12, borderRadius: 4, backgroundColor: "#343434" },
  empty: { padding: 32, alignItems: "center", gap: 14 },
  emptyText: { color: YT.muted, fontSize: 14, textAlign: "center" },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#3a3a3a",
    backgroundColor: PANEL,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 110,
    borderRadius: 20,
    backgroundColor: "#333",
    color: YT.text,
    fontSize: 14.5,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
});
