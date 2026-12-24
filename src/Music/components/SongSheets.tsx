import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import YtSheet from "@/YouTube/components/YtSheet";
import { notify, shareVideo } from "@/YouTube/utils";
import { addToQueue, playNext, playRadio } from "../engine";
import { openCard } from "../open";
import { bylineOf } from "../queue";
import { downloadSong, songLink, useSongJob } from "../sources";
import { useMusicLibrary, useMusicSheets } from "../store";
import { MU } from "../theme";
import type { Song } from "../types";
import Cover from "./Cover";
import NameSheet from "./NameSheet";

type IconName = React.ComponentProps<typeof Ionicons>["name"];

function Row({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} accessibilityRole="button">
      <Ionicons name={icon} size={23} color="#fff" />
      <Text style={styles.label}>{label}</Text>
    </TouchableOpacity>
  );
}

function Menu({ song, within }: { song: Song; within?: string }) {
  const close = useMusicSheets((s) => s.close);
  const openPicker = useMusicSheets((s) => s.openPicker);
  const library = useMusicLibrary();
  const liked = library.liked.some((s) => s.id === song.id);
  const later = library.later.some((s) => s.id === song.id);
  const played = library.played.some((p) => p.song.id === song.id);
  const job = useSongJob(song.id);
  const artist = song.artists.find((a) => a.id);
  const run = (action: () => void) => () => {
    close();
    action();
  };
  return (
    <>
      <View style={styles.head}>
        <Cover uri={song.image} size={50} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{song.title}</Text>
          <Text style={styles.by} numberOfLines={1}>{bylineOf(song)}</Text>
        </View>
        <TouchableOpacity onPress={() => notify(library.toggleLiked(song) ? "Added to Liked songs" : "Removed from Liked songs")} hitSlop={10} accessibilityRole="button" accessibilityLabel={liked ? "Unlike" : "Like"}>
          <Ionicons name={liked ? "heart" : "heart-outline"} size={26} color={liked ? MU.ember : "#fff"} />
        </TouchableOpacity>
      </View>
      <ScrollView style={{ maxHeight: 420 }} bounces={false}>
        <Row icon="radio-outline" label="Start radio" onPress={run(() => playRadio(song))} />
        <Row icon="play-forward-outline" label="Play next" onPress={run(() => playNext(song))} />
        <Row icon="list-outline" label="Add to queue" onPress={run(() => addToQueue([song]))} />
        <Row icon={later ? "bookmark" : "bookmark-outline"} label={later ? "Remove from Listen later" : "Save to Listen later"} onPress={run(() => notify(library.toggleLater(song) ? "Saved to Listen later" : "Removed from Listen later"))} />
        <Row icon="add-circle-outline" label="Add to playlist" onPress={() => openPicker(song)} />
        {within ? <Row icon="remove-circle-outline" label="Remove from this playlist" onPress={run(() => library.removeFromPlaylist(within, song.id))} /> : null}
        {job?.status === "completed" ? null : (
          <Row
            icon="arrow-down-circle-outline"
            label="Download"
            onPress={run(async () => {
              const result = await downloadSong(song);
              notify(result.ok ? "Download started" : result.error || "Couldn't start the download");
            })}
          />
        )}
        {song.album?.id ? <Row icon="disc-outline" label="Go to album" onPress={run(() => openCard({ kind: "album", id: song.album!.id!, title: song.album!.name, subtitle: "", image: song.image }))} /> : null}
        {artist ? <Row icon="person-outline" label="Go to artist" onPress={run(() => openCard({ kind: "artist", id: artist.id!, title: artist.name, subtitle: "", image: "" }))} /> : null}
        <Row icon="share-social-outline" label="Share" onPress={run(() => shareVideo({ title: song.title, link: songLink(song.id) }))} />
        {played ? <Row icon="time-outline" label="Remove from history" onPress={run(() => library.forgetPlayed(song.id))} /> : null}
      </ScrollView>
    </>
  );
}

function Picker({ song, onNew }: { song: Song; onNew: () => void }) {
  const playlists = useMusicLibrary((s) => s.playlists);
  const add = useMusicLibrary((s) => s.addToPlaylist);
  const close = useMusicSheets((s) => s.close);
  return (
    <ScrollView style={{ maxHeight: 420 }} bounces={false}>
      <Row icon="add" label="New playlist" onPress={onNew} />
      {playlists.map((p) => (
        <TouchableOpacity
          key={p.id}
          style={styles.row}
          accessibilityRole="button"
          onPress={() => {
            close();
            notify(add(p.id, song) ? `Added to ${p.title}` : `Already in ${p.title}`);
          }}
        >
          <Cover uri={p.songs[0]?.image ?? ""} size={42} />
          <View style={{ flex: 1 }}>
            <Text style={styles.label} numberOfLines={1}>{p.title}</Text>
            <Text style={styles.by}>{p.songs.length} {p.songs.length === 1 ? "song" : "songs"}</Text>
          </View>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

/** The song menu and the playlist picker, one of each for all screens. */
export default function SongSheets() {
  const { menu, within, picker, close } = useMusicSheets();
  const create = useMusicLibrary((s) => s.createPlaylist);
  const [naming, setNaming] = useState<Song | null>(null);
  // Keep the last song while a sheet slides out.
  const [last, setLast] = useState<{ menu?: Song; picker?: Song }>({});
  if (menu && last.menu !== menu) setLast((l) => ({ ...l, menu }));
  if (picker && last.picker !== picker) setLast((l) => ({ ...l, picker }));
  const m = menu ?? last.menu;
  const p = picker ?? last.picker;
  return (
    <>
      <YtSheet visible={!!menu} onClose={close}>{m ? <Menu song={m} within={within} /> : null}</YtSheet>
      <YtSheet visible={!!picker} onClose={close} title="Add to playlist">
        {p ? (
          <Picker
            song={p}
            onNew={() => {
              close();
              setNaming(p);
            }}
          />
        ) : null}
      </YtSheet>
      <NameSheet
        visible={!!naming}
        title="New playlist"
        action="Create"
        onClose={() => setNaming(null)}
        onDone={(name) => {
          create(name, naming ? [naming] : []);
          setNaming(null);
          notify(`Added to ${name.trim()}`);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#3a3a3a" },
  title: { color: "#fff", fontSize: 16, fontWeight: "700" },
  by: { color: MU.muted, fontSize: 13, marginTop: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 18, paddingHorizontal: 20, paddingVertical: 13 },
  label: { color: "#fff", fontSize: 15 },
});
