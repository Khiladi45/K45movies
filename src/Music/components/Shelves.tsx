import React, { memo, useMemo } from "react";
import { FlatList, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { playRadio, playSongs, usePlayer } from "../engine";
import { openCard } from "../open";
import { songsOf } from "../parse";
import { bylineOf } from "../queue";
import { useMusicSheets } from "../store";
import { EDGE, MU } from "../theme";
import type { Card, Item, Shelf, Song } from "../types";
import Bars from "./Bars";
import Cover from "./Cover";
import SongRow from "./SongRow";

export function ShelfHead({ title, over, action, onAction }: { title: string; over?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.head}>
      <View style={{ flex: 1 }}>
        {over ? <Text style={styles.over} numberOfLines={1}>{over}</Text> : null}
        <Text style={styles.title} numberOfLines={2} accessibilityRole="header">{title}</Text>
      </View>
      {action ? (
        <TouchableOpacity style={styles.pill} onPress={onAction} accessibilityRole="button" accessibilityLabel={`${action}: ${title}`}>
          <Text style={styles.pillText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const PER_COLUMN = 4;

/** Songs in columns of four that page sideways. */
export const SongColumns = memo(function SongColumns({ title, over, songs, radio }: { title: string; over?: string; songs: Song[]; /** A tap starts a radio instead of this list. */ radio?: boolean }) {
  const { width } = useWindowDimensions();
  const column = width - EDGE * 2 - 14;
  const columns = useMemo(() => {
    const out: Song[][] = [];
    for (let i = 0; i < songs.length; i += PER_COLUMN) out.push(songs.slice(i, i + PER_COLUMN));
    return out;
  }, [songs]);
  if (songs.length === 0) return null;
  return (
    <View style={styles.shelf}>
      <ShelfHead title={title} over={over} action="Play all" onAction={() => playSongs(songs, 0, title)} />
      <FlatList
        horizontal
        data={columns}
        keyExtractor={(c) => c[0].id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={column}
        decelerationRate="fast"
        initialNumToRender={2}
        renderItem={({ item, index }) => (
          <View style={{ width: column }}>
            {item.map((song, i) => (
              <SongRow
                key={song.id}
                song={song}
                onPress={() => (radio ? playRadio(song) : playSongs(songs, index * PER_COLUMN + i, title))}
              />
            ))}
          </View>
        )}
      />
    </View>
  );
});

export const CoverCard = memo(function CoverCard({ item, size, onSong }: { item: Item; size: number; onSong?: (song: Song) => void }) {
  const openMenu = useMusicSheets((s) => s.openMenu);
  const song = item.type === "song" ? item.song : null;
  const card = item.type === "card" ? item.card : null;
  const current = usePlayer((s) => !!song && s.songs[s.index]?.id === song.id);
  const playing = usePlayer((s) => s.playing);
  const title = song?.title ?? card!.title;
  const under = song ? bylineOf(song) : card!.subtitle;
  const round = card?.kind === "artist";
  return (
    <TouchableOpacity
      style={{ width: size }}
      activeOpacity={0.75}
      onPress={() => (song ? (onSong ? onSong(song) : playRadio(song)) : openCard(card!))}
      onLongPress={song ? () => openMenu(song) : undefined}
      accessibilityRole="button"
      accessibilityLabel={[title, under].filter(Boolean).join(", ")}
    >
      <View>
        <Cover uri={song?.image ?? card!.image} size={size} round={round} radius={8} />
        {current ? <Bars playing={playing} /> : null}
      </View>
      <Text style={[styles.cardTitle, round && styles.center]} numberOfLines={round ? 1 : 2}>{title}</Text>
      {under ? <Text style={[styles.cardUnder, round && styles.center]} numberOfLines={round ? 1 : 2}>{under}</Text> : null}
    </TouchableOpacity>
  );
});

export const keyOf = (item: Item) => (item.type === "song" ? item.song.id : item.card.id);

export const CardShelf = memo(function CardShelf({ title, over, items, size = 146, action, onAction }: { title: string; over?: string; items: Item[]; size?: number; action?: string; onAction?: () => void }) {
  const songs = useMemo(() => songsOf(items), [items]);
  if (items.length === 0) return null;
  return (
    <View style={styles.shelf}>
      <ShelfHead title={title} over={over} action={action} onAction={onAction} />
      <FlatList
        horizontal
        data={items}
        keyExtractor={(x, i) => keyOf(x) + i}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.cards}
        initialNumToRender={4}
        windowSize={5}
        renderItem={({ item }) => (
          <CoverCard item={item} size={size} onSong={(song) => playSongs(songs, songs.indexOf(song), title)} />
        )}
      />
    </View>
  );
});

/** A shelf as YouTube Music sends it. */
export const ShelfView = memo(function ShelfView({ shelf }: { shelf: Shelf }) {
  const more = shelf.more;
  // Only pages this app can show: album, playlist and artist ids.
  const card: Card | null =
    more && /^(VL|MPRE)/.test(more.id)
      ? { kind: more.id.startsWith("VL") ? "playlist" : "album", id: more.id, params: more.params, title: shelf.title, subtitle: "", image: "" }
      : null;
  return shelf.look === "songs" ? (
    <SongColumns title={shelf.title} songs={songsOf(shelf.items)} />
  ) : (
    <CardShelf title={shelf.title} items={shelf.items} action={card ? "More" : undefined} onAction={card ? () => openCard(card) : undefined} />
  );
});

/** Pulsing placeholders while a page loads. */
export function ShelfSkeleton() {
  return (
    <View style={styles.shelf}>
      <View style={[styles.bone, { width: 180, height: 22, marginLeft: EDGE, marginBottom: 14 }]} />
      <View style={[styles.cards, { flexDirection: "row" }]}>
        {[0, 1, 2].map((i) => <View key={i} style={[styles.bone, { width: 146, height: 146 }]} />)}
      </View>
    </View>
  );
}

export function Trouble({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View style={styles.trouble}>
      <Ionicons name="cloud-offline-outline" size={40} color={MU.muted} />
      <Text style={styles.troubleText}>{text}</Text>
      {onRetry ? (
        <TouchableOpacity style={styles.retry} onPress={onRetry} accessibilityRole="button">
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shelf: { marginTop: 26 },
  head: { flexDirection: "row", alignItems: "flex-end", paddingHorizontal: EDGE, marginBottom: 10, gap: 12 },
  over: { color: MU.muted, fontSize: 13, marginBottom: 1 },
  title: { color: MU.text, fontSize: 21, fontWeight: "800" },
  pill: { borderWidth: 1, borderColor: "rgba(255,255,255,0.22)", borderRadius: 18, paddingHorizontal: 13, paddingVertical: 6 },
  pillText: { color: MU.text, fontSize: 13, fontWeight: "600" },
  cards: { paddingHorizontal: EDGE, gap: 14 },
  cardTitle: { color: MU.text, fontSize: 14, fontWeight: "600", marginTop: 8, lineHeight: 18 },
  cardUnder: { color: MU.muted, fontSize: 12.5, marginTop: 2, lineHeight: 16 },
  center: { textAlign: "center" },
  bone: { backgroundColor: "#191919", borderRadius: 8 },
  trouble: { alignItems: "center", gap: 14, paddingVertical: 60, paddingHorizontal: 40 },
  troubleText: { color: MU.muted, fontSize: 14, textAlign: "center" },
  retry: { backgroundColor: "#fff", borderRadius: 20, paddingHorizontal: 20, paddingVertical: 9 },
  retryText: { color: "#000", fontWeight: "700" },
});
