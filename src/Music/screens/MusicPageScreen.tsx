import React, { useMemo, useState } from "react";
import { ActivityIndicator, Alert, FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { notify, shareVideo } from "@/YouTube/utils";
import Cover from "../components/Cover";
import { MINI_HEIGHT } from "../components/MiniPlayer";
import NameSheet from "../components/NameSheet";
import { ShelfSkeleton, ShelfView, Trouble } from "../components/Shelves";
import SongRow from "../components/SongRow";
import { fetchAllSongs } from "../api";
import { playSongs, shufflePlay } from "../engine";
import { useLocalList, useMoreSongs, usePage } from "../hooks";
import { artwork, uniqueSongs } from "../parse";
import { downloadSong } from "../sources";
import { useMusicLibrary } from "../store";
import { EDGE, MU } from "../theme";
import type { Card, Song } from "../types";

const EMPTY: Record<string, string> = {
  liked: "Tap the heart on a song and it lands here.",
  later: "Save songs to Listen later from a song's menu.",
  recent: "Songs you play appear here.",
  downloads: "Downloaded songs play here without internet.",
};
const MAX_DOWNLOADS = 50;

/** One page for albums, playlists, artists, moods and the lists on this phone. */
export default function MusicPageScreen({ route, navigation }: any) {
  const card: Card = route.params.card;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const local = useLocalList(card.kind === "local" ? card.id : "");
  const page = usePage(card);
  const more = useMoreSongs(page.data?.next);
  const saved = useMusicLibrary((s) => s.saved.some((c) => c.id === card.id));
  const { toggleSaved, renamePlaylist, deletePlaylist, clearPlayed } = useMusicLibrary.getState();
  const [naming, setNaming] = useState(false);
  const [busy, setBusy] = useState(false);

  const data = page.data;
  const artist = card.kind === "artist";
  const listed = card.kind === "album" || card.kind === "playlist" || card.kind === "local";
  const title = local?.title || data?.title || card.title;
  const image = data?.image || card.image || local?.songs[0]?.image || "";
  const subtitle = local?.subtitle ?? data?.subtitle ?? card.subtitle;
  const songs = useMemo<Song[]>(
    () => (local ? local.songs : uniqueSongs([...(data?.songs ?? []), ...(more.data?.pages.flatMap((p) => p.songs) ?? [])])),
    [local, data, more.data],
  );
  const shelves = data?.shelves ?? [];

  const loadMore = () => {
    if (!data?.next || more.isFetching) return;
    if (!more.data) more.refetch();
    else if (more.hasNextPage) more.fetchNextPage();
  };
  /** Starts at once with what is here; long playlists are completed first when shuffling. */
  const everything = async () => {
    if (!data?.next) return songs;
    setBusy(true);
    try {
      return uniqueSongs(await fetchAllSongs(card, data));
    } catch {
      return songs;
    } finally {
      setBusy(false);
    }
  };
  const download = () => {
    const some = songs.slice(0, MAX_DOWNLOADS);
    Alert.alert("Download songs", `Save ${some.length} songs to this phone?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Download",
        onPress: async () => {
          notify(`Downloading ${some.length} songs`);
          let failed = 0;
          for (const song of some) {
            const result = await downloadSong(song);
            if (!result.ok && !/already/.test(result.error || "")) failed += 1;
          }
          if (failed) notify(`${failed} songs couldn't be downloaded`);
        },
      },
    ]);
  };
  const options = () => {
    if (local?.playlistId) {
      const id = local.playlistId;
      Alert.alert(title, undefined, [
        { text: "Rename", onPress: () => setNaming(true) },
        {
          text: "Delete playlist",
          style: "destructive",
          onPress: () =>
            Alert.alert("Delete playlist?", `"${title}" is removed from this phone.`, [
              { text: "Cancel", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: () => { navigation.goBack(); deletePlaylist(id); } },
            ]),
        },
        { text: "Cancel", style: "cancel" },
      ]);
    } else if (card.id === "recent") {
      Alert.alert("Clear history?", "Recently played songs are removed.", [
        { text: "Cancel", style: "cancel" },
        { text: "Clear", style: "destructive", onPress: clearPlayed },
      ]);
    }
  };
  const hasOptions = !!local?.playlistId || (card.id === "recent" && songs.length > 0);
  const art = Math.min(230, width * 0.58);

  const header = (
    <View>
      {card.kind === "mood" ? (
        <View style={{ paddingTop: insets.top + 62, paddingHorizontal: EDGE }}>
          <Text style={styles.title}>{title}</Text>
        </View>
      ) : (
        <View style={[styles.hero, { paddingTop: insets.top + (artist ? 190 : 62) }]}>
          {image ? (
            <Image source={{ uri: artwork(image, artist ? 900 : 200) }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={artist ? 0 : 40} />
          ) : null}
          <LinearGradient colors={artist ? ["rgba(0,0,0,0.25)", "rgba(5,5,5,0.35)", MU.bg] : ["rgba(5,5,5,0.4)", "rgba(5,5,5,0.7)", MU.bg]} style={StyleSheet.absoluteFill} />
          {artist ? null : <Cover uri={image} size={art} radius={10} />}
          <Text style={[styles.title, artist ? styles.artist : styles.centered]} numberOfLines={3}>{title}</Text>
          {subtitle ? <Text style={[styles.under, !artist && styles.centered]} numberOfLines={2}>{subtitle}</Text> : null}
          <View style={[styles.buttons, artist && { justifyContent: "flex-start", alignSelf: "stretch" }]}>
            {card.kind !== "local" ? (
              <TouchableOpacity
                style={styles.round}
                onPress={() => notify(toggleSaved({ ...card, title, image, subtitle: card.subtitle || subtitle }) ? "Saved to Library" : "Removed from Library")}
                accessibilityRole="button"
                accessibilityLabel={saved ? "Remove from Library" : "Save to Library"}
              >
                <Ionicons name={saved ? "checkmark" : "add"} size={24} color="#fff" />
              </TouchableOpacity>
            ) : null}
            {listed && card.id !== "downloads" ? (
              <TouchableOpacity style={styles.round} onPress={download} disabled={!songs.length} accessibilityRole="button" accessibilityLabel="Download songs">
                <Ionicons name="arrow-down" size={22} color="#fff" />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={[styles.play, !songs.length && { opacity: 0.4 }]} disabled={!songs.length || busy} onPress={async () => playSongs(await everything(), 0, title)} accessibilityRole="button">
              {busy ? <ActivityIndicator color="#000" size="small" /> : <Ionicons name="play" size={20} color="#000" />}
              <Text style={styles.playText}>Play</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.round} disabled={!songs.length || busy} onPress={async () => shufflePlay(await everything(), title)} accessibilityRole="button" accessibilityLabel="Shuffle">
              <Ionicons name="shuffle" size={22} color="#fff" />
            </TouchableOpacity>
            {hasOptions ? (
              <TouchableOpacity style={styles.round} onPress={options} accessibilityRole="button" accessibilityLabel="More">
                <Ionicons name="ellipsis-vertical" size={20} color="#fff" />
              </TouchableOpacity>
            ) : card.kind !== "local" ? (
              <TouchableOpacity
                style={styles.round}
                onPress={() => shareVideo({ title, link: `https://music.youtube.com/browse/${card.id}` })}
                accessibilityRole="button"
                accessibilityLabel="Share"
              >
                <Ionicons name="share-social-outline" size={21} color="#fff" />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>
      )}
      {page.isLoading ? <><ShelfSkeleton /><ShelfSkeleton /></> : null}
      {page.isError ? <Trouble text="Couldn't load this page." onRetry={() => page.refetch()} /> : null}
      {artist || card.kind === "mood" ? shelves.map((s, i) => <ShelfView key={s.title + i} shelf={s} />) : null}
      {artist && data?.description ? (
        <View style={{ padding: EDGE, marginTop: 14 }}>
          <Text style={styles.about}>About</Text>
          <Text style={styles.description}>{data.description}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.page}>
      <FlatList
        data={listed ? songs : []}
        keyExtractor={(s) => s.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: insets.bottom + MINI_HEIGHT + 30 }}
        showsVerticalScrollIndicator={false}
        onEndReached={loadMore}
        onEndReachedThreshold={0.6}
        renderItem={({ item, index }) => (
          <SongRow song={item} number={card.kind === "album" ? index + 1 : undefined} within={local?.playlistId} onPress={() => playSongs(songs, index, title)} />
        )}
        ListEmptyComponent={
          listed && !page.isLoading && !page.isError ? (
            <Text style={styles.empty}>{EMPTY[card.id] ?? "No songs here yet. Add some from a song's menu."}</Text>
          ) : null
        }
        ListFooterComponent={
          <>
            {more.isFetching ? <ActivityIndicator color="#fff" style={{ margin: 20 }} /> : null}
            {listed ? shelves.map((s, i) => <ShelfView key={s.title + i} shelf={s} />) : null}
          </>
        }
      />
      <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.back, { top: insets.top + 8 }]} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={24} color="#fff" />
      </TouchableOpacity>
      <NameSheet
        visible={naming}
        title="Rename playlist"
        initial={title}
        action="Save"
        onClose={() => setNaming(false)}
        onDone={(name) => {
          if (local?.playlistId) renamePlaylist(local.playlistId, name);
          setNaming(false);
        }}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: MU.bg },
  back: { position: "absolute", left: 10, width: 42, height: 42, borderRadius: 21, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center" },
  hero: { alignItems: "center", paddingHorizontal: EDGE, paddingBottom: 14 },
  title: { color: "#fff", fontSize: 26, fontWeight: "800", marginTop: 16 },
  centered: { textAlign: "center" },
  artist: { fontSize: 36, alignSelf: "flex-start" },
  under: { color: "#cfcfcf", fontSize: 13.5, marginTop: 6, alignSelf: "stretch" },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 18 },
  round: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(255,255,255,0.13)", alignItems: "center", justifyContent: "center" },
  play: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: "#fff", height: 48, borderRadius: 24, minWidth: 112, paddingHorizontal: 22 },
  playText: { color: "#000", fontSize: 16, fontWeight: "800" },
  empty: { color: MU.muted, fontSize: 14, textAlign: "center", padding: 40 },
  about: { color: "#fff", fontSize: 19, fontWeight: "800", marginBottom: 8 },
  description: { color: MU.muted, fontSize: 14, lineHeight: 21 },
});
