import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator, BackHandler, FlatList, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions,
} from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import { scheduleOnRN } from "react-native-worklets";
import Slider from "@react-native-community/slider";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatClock, notify, shareVideo } from "@/YouTube/utils";
import {
  cycleRepeat, jumpTo, next, playRadio, previous, removeFromQueue, seek, setExpanded, toggle, toggleShuffle, useCurrentSong, usePlayer, useProgress,
} from "../engine";
import { useLyrics, useRelated } from "../hooks";
import { lineAt } from "../lyrics";
import { openCard } from "../open";
import { artwork } from "../parse";
import { bylineOf } from "../queue";
import { downloadSong, songLink, useSongJob } from "../sources";
import { useMusicLibrary, useMusicPrefs, useMusicSheets } from "../store";
import { MU } from "../theme";
import type { Lyrics, Song } from "../types";
import Cover from "./Cover";
import { ShelfSkeleton, ShelfView, Trouble } from "./Shelves";
import SleepSheet from "./SleepSheet";
import SongRow from "./SongRow";

type Panel = "queue" | "lyrics" | "related";
const PANELS: { key: Panel; label: string }[] = [
  { key: "queue", label: "UP NEXT" },
  { key: "lyrics", label: "LYRICS" },
  { key: "related", label: "RELATED" },
];

function SeekBar() {
  const position = useProgress((s) => s.position);
  const duration = useProgress((s) => s.duration);
  /** Where the thumb is while it is dragged. */
  const [held, setHeld] = useState<number | null>(null);
  return (
    <View>
      <Slider
        style={styles.slider}
        minimumValue={0}
        maximumValue={Math.max(1, duration)}
        value={held ?? position}
        minimumTrackTintColor="#fff"
        maximumTrackTintColor="rgba(255,255,255,0.35)"
        thumbTintColor="#fff"
        onSlidingStart={(v) => setHeld(v)}
        onValueChange={(v) => setHeld((h) => (h === null ? null : v))}
        onSlidingComplete={(v) => {
          seek(v);
          setHeld(null);
        }}
        accessibilityLabel="Position in the song"
      />
      <View style={styles.times}>
        <Text style={styles.time}>{formatClock(held ?? position)}</Text>
        <Text style={styles.time}>{formatClock(duration)}</Text>
      </View>
    </View>
  );
}

function PlayButton({ size }: { size: number }) {
  const playing = usePlayer((s) => s.playing);
  const loading = usePlayer((s) => s.loading);
  return (
    <TouchableOpacity
      onPress={toggle}
      style={[styles.play, { width: size, height: size, borderRadius: size / 2 }]}
      accessibilityRole="button"
      accessibilityLabel={playing ? "Pause" : "Play"}
    >
      {loading && playing ? (
        <ActivityIndicator color="#000" />
      ) : (
        <Ionicons name={playing ? "pause" : "play"} size={size * 0.48} color="#000" style={playing ? null : { marginLeft: 3 }} />
      )}
    </TouchableOpacity>
  );
}

function Action({ icon, label, on, onPress }: { icon: React.ComponentProps<typeof Ionicons>["name"]; label: string; on?: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.action, on && styles.actionOn]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!on }}>
      <Ionicons name={icon} size={18} color={on ? "#000" : "#fff"} />
      <Text style={[styles.actionText, on && { color: "#000" }]}>{label}</Text>
    </TouchableOpacity>
  );
}

function Actions({ song }: { song: Song }) {
  const liked = useMusicLibrary((s) => s.liked.some((x) => x.id === song.id));
  const later = useMusicLibrary((s) => s.later.some((x) => x.id === song.id));
  const { toggleLiked, toggleLater } = useMusicLibrary.getState();
  const openPicker = useMusicSheets((s) => s.openPicker);
  const job = useSongJob(song.id);
  const done = job?.status === "completed";
  const busy = !!job && ["queued", "downloading", "merging", "saving"].includes(job.status);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions} style={{ flexGrow: 0 }}>
      <Action icon={liked ? "heart" : "heart-outline"} label={liked ? "Liked" : "Like"} on={liked} onPress={() => notify(toggleLiked(song) ? "Added to Liked songs" : "Removed from Liked songs")} />
      <Action icon={later ? "bookmark" : "bookmark-outline"} label="Listen later" on={later} onPress={() => notify(toggleLater(song) ? "Saved to Listen later" : "Removed from Listen later")} />
      <Action icon="add-circle-outline" label="Playlist" onPress={() => openPicker(song)} />
      <Action
        icon={done ? "checkmark-circle" : "arrow-down-circle-outline"}
        label={done ? "Downloaded" : busy ? `${Math.round((job?.progress ?? 0) * 100)}%` : "Download"}
        on={done}
        onPress={async () => {
          if (done || busy) return;
          const result = await downloadSong(song);
          notify(result.ok ? "Download started" : result.error || "Couldn't start the download");
        }}
      />
      <Action icon="radio-outline" label="Radio" onPress={() => playRadio(song)} />
      <Action icon="share-social-outline" label="Share" onPress={() => shareVideo({ title: song.title, link: songLink(song.id) })} />
    </ScrollView>
  );
}

const ROW = 64;

function QueuePanel() {
  const songs = usePlayer((s) => s.songs);
  const index = usePlayer((s) => s.index);
  const title = usePlayer((s) => s.title);
  const autoplay = useMusicPrefs((s) => s.autoplay);
  const setAutoplay = useMusicPrefs((s) => s.setAutoplay);
  return (
    <FlatList
      data={songs}
      keyExtractor={(s, i) => s.id + i}
      initialScrollIndex={Math.max(0, Math.min(index, songs.length - 1))}
      getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
      onScrollToIndexFailed={() => {}}
      extraData={index}
      ListFooterComponent={
        <TouchableOpacity style={styles.autoplay} onPress={() => setAutoplay(!autoplay)} accessibilityRole="switch" accessibilityState={{ checked: autoplay }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.autoTitle}>Autoplay</Text>
            <Text style={styles.autoHint}>{autoplay ? "Similar songs follow at the end" : `Stops after ${title || "this list"}`}</Text>
          </View>
          <Ionicons name={autoplay ? "toggle" : "toggle-outline"} size={38} color={autoplay ? "#fff" : MU.muted} />
        </TouchableOpacity>
      }
      renderItem={({ item, index: i }) => (
        <View style={{ height: ROW }}>
          <SongRow
            song={item}
            onPress={() => (i === index ? toggle() : jumpTo(i))}
            right={
              i === index ? <View /> : (
                <TouchableOpacity onPress={() => removeFromQueue(i)} hitSlop={10} style={{ padding: 6 }} accessibilityRole="button" accessibilityLabel={`Remove ${item.title} from the queue`}>
                  <Ionicons name="close" size={20} color={MU.muted} />
                </TouchableOpacity>
              )
            }
          />
        </View>
      )}
    />
  );
}

function SyncedLines({ lyrics }: { lyrics: Lyrics }) {
  const active = useProgress((s) => lineAt(lyrics.synced, s.position));
  const scroll = useRef<ScrollView>(null);
  const tops = useRef<number[]>([]);
  const [height, setHeight] = useState(0);
  /** A finger on the text stops the following for a moment. */
  const touched = useRef(0);
  useEffect(() => {
    if (active < 0 || Date.now() - touched.current < 4000) return;
    scroll.current?.scrollTo({ y: Math.max(0, (tops.current[active] ?? 0) - height * 0.35), animated: true });
  }, [active, height]);
  return (
    <ScrollView
      ref={scroll}
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      onScrollBeginDrag={() => (touched.current = Date.now())}
      contentContainerStyle={[styles.lyrics, { paddingBottom: height * 0.6 }]}
    >
      {lyrics.synced.map((line, i) => (
        <Text
          key={i}
          onLayout={(e) => (tops.current[i] = e.nativeEvent.layout.y)}
          onPress={() => seek(line.at)}
          style={[styles.line, i === active && styles.lineOn, i < active && styles.linePast]}
        >
          {line.text || "♪"}
        </Text>
      ))}
      <Text style={styles.source}>{lyrics.source}</Text>
    </ScrollView>
  );
}

function LyricsPanel({ song }: { song: Song }) {
  const lyrics = useLyrics(song, true);
  if (lyrics.isLoading) return <ActivityIndicator color="#fff" style={{ marginTop: 60 }} />;
  if (lyrics.isError) return <Trouble text="Couldn't load the lyrics." onRetry={() => lyrics.refetch()} />;
  const data = lyrics.data;
  if (data?.synced.length) return <SyncedLines key={song.id} lyrics={data} />;
  if (data?.plain) {
    return (
      <ScrollView contentContainerStyle={styles.lyrics}>
        <Text style={styles.plain}>{data.plain}</Text>
        <Text style={styles.source}>{data.source}</Text>
      </ScrollView>
    );
  }
  return (
    <View style={styles.none}>
      <MaterialCommunityIcons name="text-box-remove-outline" size={40} color={MU.muted} />
      <Text style={styles.autoHint}>No lyrics for this song yet</Text>
    </View>
  );
}

function RelatedPanel({ song }: { song: Song }) {
  const related = useRelated(song.id, true);
  if (related.isLoading) return <ShelfSkeleton />;
  if (related.isError) return <Trouble text="Couldn't load related music." onRetry={() => related.refetch()} />;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
      {(related.data ?? []).map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
    </ScrollView>
  );
}

function Full({ song }: { song: Song }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [sleepOpen, setSleepOpen] = useState(false);
  const title = usePlayer((s) => s.title);
  const shuffled = usePlayer((s) => s.shuffled);
  const repeat = usePlayer((s) => s.repeat);
  const sleep = usePlayer((s) => s.sleep);
  const failed = usePlayer((s) => s.failed);
  const openMenu = useMusicSheets((s) => s.openMenu);
  const y = useSharedValue(height);
  const x = useSharedValue(0);

  const close = useMemo(() => () => setExpanded(false), []);
  const slideAway = () => {
    y.value = withTiming(height, { duration: 220 }, (done) => {
      if (done) scheduleOnRN(close);
    });
  };
  useEffect(() => {
    y.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [y]);
  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      if (panel) setPanel(null);
      else slideAway();
      return true;
    });
    return () => back.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel]);

  const turn = (dx: number) => (dx < 0 ? next() : previous());
  const drag = Gesture.Pan()
    .minDistance(12)
    .onUpdate((e) => {
      const sideways = Math.abs(e.translationX) > Math.abs(e.translationY);
      x.value = sideways ? e.translationX : 0;
      y.value = sideways ? 0 : Math.max(0, e.translationY);
    })
    .onEnd((e) => {
      const sideways = Math.abs(e.translationX) > Math.abs(e.translationY);
      if (!sideways && (e.translationY > 130 || e.velocityY > 900)) {
        scheduleOnRN(slideAway);
        return;
      }
      if (sideways && Math.abs(e.translationX) > 80) scheduleOnRN(turn, e.translationX);
      y.value = withSpring(0, { damping: 22, stiffness: 220 });
      x.value = withSpring(0, { damping: 22, stiffness: 220 });
    });
  const page = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const art = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const cover = Math.min(width - 56, height * 0.4);
  const artist = song.artists[0];
  const openArtist = artist?.id
    ? () => openCard({ kind: "artist", id: artist.id!, title: artist.name, subtitle: "", image: "" })
    : undefined;

  return (
    <Animated.View style={[styles.page, page]} accessibilityViewIsModal>
      <Image source={{ uri: artwork(song.image, 200) }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={40} transition={300} />
      <LinearGradient colors={["rgba(0,0,0,0.35)", "rgba(0,0,0,0.72)", "rgba(0,0,0,0.94)"]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, paddingTop: insets.top + 4, paddingBottom: insets.bottom }}>
        <View style={styles.top}>
          <TouchableOpacity onPress={panel ? () => setPanel(null) : slideAway} style={styles.icon} accessibilityRole="button" accessibilityLabel={panel ? "Back to the player" : "Close player"}>
            <Ionicons name="chevron-down" size={28} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={styles.from}>PLAYING FROM</Text>
            <Text style={styles.fromTitle} numberOfLines={1}>{title || "Your queue"}</Text>
          </View>
          <TouchableOpacity onPress={() => setSleepOpen(true)} style={styles.icon} accessibilityRole="button" accessibilityLabel="Sleep timer">
            <Ionicons name={sleep ? "moon" : "moon-outline"} size={21} color={sleep ? "#ff9a7a" : "#fff"} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => openMenu(song)} style={styles.icon} accessibilityRole="button" accessibilityLabel="More">
            <Ionicons name="ellipsis-vertical" size={21} color="#fff" />
          </TouchableOpacity>
        </View>

        {panel ? (
          <View style={{ flex: 1 }}>
            <View style={styles.small}>
              <Cover uri={song.image} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.smallTitle} numberOfLines={1}>{song.title}</Text>
                <Text style={styles.smallBy} numberOfLines={1}>{bylineOf(song)}</Text>
              </View>
              <PlayButton size={42} />
              <TouchableOpacity onPress={next} style={styles.icon} accessibilityRole="button" accessibilityLabel="Next song">
                <Ionicons name="play-skip-forward" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1 }}>
              {panel === "queue" ? <QueuePanel /> : panel === "lyrics" ? <LyricsPanel song={song} /> : <RelatedPanel song={song} />}
            </View>
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <GestureDetector gesture={drag}>
              <Animated.View style={[styles.artBox, art]}>
                <View style={styles.shadow}>
                  <Cover uri={song.image} size={cover} radius={12} />
                </View>
              </Animated.View>
            </GestureDetector>
            <View style={styles.names}>
              <Text style={styles.title} numberOfLines={2}>{song.title}</Text>
              <Text style={styles.by} numberOfLines={1} onPress={openArtist}>{bylineOf(song)}</Text>
              {failed ? <Text style={styles.failed}>This song couldn't be played. Press play to try again.</Text> : null}
            </View>
            <Actions song={song} />
            <View style={{ paddingHorizontal: 16, marginTop: 10 }}>
              <SeekBar />
            </View>
            <View style={styles.controls}>
              <TouchableOpacity onPress={toggleShuffle} style={styles.icon} accessibilityRole="button" accessibilityLabel="Shuffle" accessibilityState={{ selected: shuffled }}>
                <Ionicons name="shuffle" size={26} color={shuffled ? "#ff9a7a" : "#fff"} />
              </TouchableOpacity>
              <TouchableOpacity onPress={previous} style={styles.icon} accessibilityRole="button" accessibilityLabel="Previous song">
                <Ionicons name="play-skip-back" size={32} color="#fff" />
              </TouchableOpacity>
              <PlayButton size={72} />
              <TouchableOpacity onPress={next} style={styles.icon} accessibilityRole="button" accessibilityLabel="Next song">
                <Ionicons name="play-skip-forward" size={32} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity onPress={cycleRepeat} style={styles.icon} accessibilityRole="button" accessibilityLabel={`Repeat: ${repeat}`}>
                <MaterialCommunityIcons name={repeat === "one" ? "repeat-once" : "repeat"} size={26} color={repeat === "off" ? "#fff" : "#ff9a7a"} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.tabs}>
          {PANELS.map((p) => (
            <TouchableOpacity key={p.key} style={styles.tab} onPress={() => setPanel(panel === p.key ? null : p.key)} accessibilityRole="tab" accessibilityState={{ selected: panel === p.key }}>
              <Text style={[styles.tabText, panel === p.key && { color: "#fff" }]}>{p.label}</Text>
              {panel === p.key ? <View style={styles.tabLine} /> : null}
            </TouchableOpacity>
          ))}
        </View>
      </View>
      <SleepSheet visible={sleepOpen} onClose={() => setSleepOpen(false)} />
    </Animated.View>
  );
}

export default function NowPlaying() {
  const expanded = usePlayer((s) => s.expanded);
  const song = useCurrentSong();
  return expanded && song ? <Full song={song} /> : null;
}

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, backgroundColor: "#0b0b0b", overflow: "hidden", zIndex: 50, elevation: 20 },
  top: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8, height: 52 },
  icon: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  from: { color: "rgba(255,255,255,0.65)", fontSize: 10.5, letterSpacing: 1.2, marginLeft: 44 },
  fromTitle: { color: "#fff", fontSize: 14, fontWeight: "700", marginLeft: 44 },
  artBox: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  shadow: { borderRadius: 12, elevation: 16, shadowColor: "#000", shadowOpacity: 0.5, shadowRadius: 20, backgroundColor: "#111" },
  names: { paddingHorizontal: 26, marginBottom: 14 },
  title: { color: "#fff", fontSize: 24, fontWeight: "800" },
  by: { color: "rgba(255,255,255,0.75)", fontSize: 16, marginTop: 4 },
  failed: { color: "#ffb199", fontSize: 13, marginTop: 8 },
  actions: { paddingHorizontal: 24, gap: 9 },
  action: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: "rgba(255,255,255,0.13)", borderRadius: 20, paddingHorizontal: 14, height: 38 },
  actionOn: { backgroundColor: "#fff" },
  actionText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  slider: { width: "100%", height: 34 },
  times: { flexDirection: "row", justifyContent: "space-between", paddingHorizontal: 14, marginTop: -4 },
  time: { color: "rgba(255,255,255,0.75)", fontSize: 12, fontVariant: ["tabular-nums"] },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, marginTop: 8, marginBottom: 18 },
  play: { backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  tabs: { flexDirection: "row", paddingTop: 4 },
  tab: { flex: 1, alignItems: "center", paddingVertical: 14 },
  tabText: { color: "rgba(255,255,255,0.65)", fontSize: 13, fontWeight: "700", letterSpacing: 0.6 },
  tabLine: { position: "absolute", bottom: 8, width: 44, height: 2, borderRadius: 1, backgroundColor: "#fff" },
  small: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  smallTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  smallBy: { color: "rgba(255,255,255,0.7)", fontSize: 13, marginTop: 2 },
  autoplay: { flexDirection: "row", alignItems: "center", padding: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: MU.line, marginTop: 8 },
  autoTitle: { color: "#fff", fontSize: 15, fontWeight: "700" },
  autoHint: { color: MU.muted, fontSize: 13, marginTop: 2 },
  lyrics: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 40 },
  line: { color: "rgba(255,255,255,0.5)", fontSize: 23, lineHeight: 31, fontWeight: "800", paddingVertical: 8 },
  lineOn: { color: "#fff" },
  linePast: { color: "rgba(255,255,255,0.7)" },
  plain: { color: "#fff", fontSize: 18, lineHeight: 30, fontWeight: "600" },
  source: { color: MU.muted, fontSize: 12, marginTop: 24 },
  none: { alignItems: "center", gap: 12, marginTop: 70 },
});
